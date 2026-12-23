/* Engine checks on simple shapes with known answers.   node --test test/
   The checks that need the A1 profile are skipped until tools/make-profile.mjs has been run. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import {parseSTL,analyse,place,layFlat,sampleBlock,treeOf,rayHit} from '../mesh.js';
import {clampSettings,DEFAULTS,SETTINGS,FEATURES,PLAN_KEYS} from '../settings.js';
import {sliceMesh,layerPlan} from '../engine/slice.js';
import {prepare,projector,planLayer,F} from '../engine/plan.js';
import {makeGcode,areaOf,projectSettings} from '../engine/gcode.js';
import {PATTERNS} from '../engine/infill.js';
import {offset,inside,toInt,area} from '../engine/geom.js';
import {createEngine,compose} from '../engine/job.js';
import {arrange,plateOrigin,plateAt} from '../arrange.js';
import {MACHINE} from '../settings.js';
import {md5,crc32} from '../engine/pack3mf.js';
import {render} from '../engine/template.js';
import {tableFaults,fileFaults,configLine} from '../engine/studio.js';

const profFile=new URL('../profiles/bambu-a1.json',import.meta.url),prof=existsSync(profFile)?JSON.parse(readFileSync(profFile)):null;

/* ---- shapes ---- */
const quad=(t,a,b,c,d)=>t.push(...a,...b,...c,...a,...c,...d);
function box(w,d,h,x0=0,y0=0,t=[]){const x1=x0+w,y1=y0+d;
  quad(t,[x0,y0,0],[x0,y1,0],[x1,y1,0],[x1,y0,0]);quad(t,[x0,y0,h],[x1,y0,h],[x1,y1,h],[x0,y1,h]);
  quad(t,[x0,y0,0],[x1,y0,0],[x1,y0,h],[x0,y0,h]);quad(t,[x1,y1,0],[x0,y1,0],[x0,y1,h],[x1,y1,h]);
  quad(t,[x0,y1,0],[x0,y0,0],[x0,y0,h],[x0,y1,h]);quad(t,[x1,y0,0],[x1,y1,0],[x1,y1,h],[x1,y0,h]);return t}
function cylinder(r,h,n=96){const t=[];for(let k=0;k<n;k++){const a=k/n*2*Math.PI,b=(k+1)/n*2*Math.PI,p=[r*Math.cos(a),r*Math.sin(a)],q=[r*Math.cos(b),r*Math.sin(b)];
    quad(t,[p[0],p[1],0],[q[0],q[1],0],[q[0],q[1],h],[p[0],p[1],h]);t.push(0,0,0,q[0],q[1],0,p[0],p[1],0,0,0,h,p[0],p[1],h,q[0],q[1],h)}return t}
function sphere(r,n=48){const t=[],P=(i,j)=>{const th=i/n*Math.PI,ph=j/(2*n)*2*Math.PI;return [r*Math.sin(th)*Math.cos(ph),r*Math.sin(th)*Math.sin(ph),r*Math.cos(th)]};
  for(let i=0;i<n;i++)for(let j=0;j<2*n;j++){const a=P(i,j),b=P(i+1,j),c=P(i+1,j+1),d=P(i,j+1);if(i>0)t.push(...a,...b,...d);if(i<n-1)t.push(...b,...c,...d)}return t}
const F32=t=>new Float32Array(t);

/* ---- the pipeline, as the worker runs it ---- */
function run(pos,P={},open=()=>false,where={}){
  P=clampSettings(P);const an=analyse(pos),pl=place(pos,where),tag=new Uint8Array(pos.length/9);
  for(let t=0;t<tag.length;t++)tag[t]=open(an.faces[an.face[t]],an.face[t])?1:0;
  const plan=layerPlan(pl.size[2],P.firstLayerHeight,P.layerHeight),slices=sliceMesh(pl.pos,tag,plan.map(l=>l.cut)),proj=projector(pl.pos,tag);
  const {O,sig}=prepare(slices,P),env={P,plan,slices,O,sig,proj,pos:{x:0,y:0},seams:[],rnd:()=>0.5},layers=plan.map((_,i)=>planLayer(i,env));
  const len={},vol={};let total=0;
  layers.forEach((paths,i)=>{for(const p of paths){let s=0;for(let k=2;k<p.l.length;k+=2)s+=Math.hypot(p.l[k]-p.l[k-2],p.l[k+1]-p.l[k-1]);
    len[p.f]=(len[p.f]||0)+s;const v=s*areaOf(p.w,plan[i].h);vol[p.f]=(vol[p.f]||0)+v;total+=v}});
  return {P,an,pl,plan,slices,O,layers,len,vol,total,dropped:slices.reduce((a,s)=>a+s.dropped,0)}}
const hasF=(r,f)=>r.layers.some(l=>l.some(p=>p.f===f));
/* every printed point lies inside the layer outline grown by `tol` */
function stray(r,tol=0.12){let bad=0;r.layers.forEach((paths,i)=>{const big=offset(r.O[i],tol);for(const p of paths)for(let k=0;k<p.l.length;k+=2)if(!inside(toInt(p.l[k],p.l[k+1]),big))bad++});return bad}

test('settings: defaults are inside their ranges and clamp to themselves',()=>{
  assert.deepEqual(clampSettings({}),DEFAULTS);
  for(const s of SETTINGS)if(!s.opts)assert.ok(s.d>=s.min&&s.d<=s.max,s.k);
  for(const k of PLAN_KEYS)assert.ok(k in DEFAULTS,k);
  assert.equal(clampSettings({layerHeight:9,cellX:0}).layerHeight,0.32);
  assert.ok(clampSettings({cellX:0.2}).cellX>=1)});

test('STL: binary and text files read the same triangles',()=>{
  const t=box(10,20,30),n=t.length/9,bin=new ArrayBuffer(84+50*n),dv=new DataView(bin);dv.setUint32(80,n,true);
  for(let i=0;i<n;i++)for(let k=0;k<9;k++)dv.setFloat32(84+50*i+12+4*k,t[9*i+k],true);
  let txt='solid box\n';for(let i=0;i<n;i++){txt+=' facet normal 0 0 0\n  outer loop\n';for(let v=0;v<3;v++)txt+=`   vertex ${t[9*i+3*v]} ${t[9*i+3*v+1]} ${t[9*i+3*v+2].toExponential()}\n`;txt+='  endloop\n endfacet\n'}txt+='endsolid box\n';
  const a=parseSTL(bin),b=parseSTL(new TextEncoder().encode(txt).buffer);
  assert.equal(a.length,108);assert.deepEqual([...a],[...b]);assert.deepEqual([...a],t)});

test('faces: a box has six flat faces, the sample block eight, and nothing is open',()=>{
  const b=analyse(F32(box(10,20,30)));assert.equal(b.faces.length,6);assert.equal(b.openEdges,0);assert.ok(b.faces.every(f=>f.flat));
  assert.deepEqual(b.faces.map(f=>Math.round(f.area)).sort((x,y)=>x-y),[200,200,300,300,600,600]);
  const s=analyse(sampleBlock());assert.equal(s.faces.length,8);assert.equal(s.openEdges,0);assert.equal(s.faces.filter(f=>!f.flat).length,1);
  const c=analyse(F32(cylinder(10,20)));assert.equal(c.faces.length,3,'cylinder: wall, top, bottom')});

test('picking: a ray down the middle of a box hits its top at the right distance',()=>{
  const p=F32(box(10,20,30)),T=treeOf(p),h=rayHit(T,5,10,100,0,0,-1);assert.ok(h&&Math.abs(h.t-70)<1e-4);assert.equal(rayHit(T,50,50,100,0,0,-1),null)});

test('placing: lay flat turns the chosen face down and keeps the volume',()=>{
  const p=sampleBlock(),an=analyse(p),ch=an.faces.findIndex(f=>f.flat&&Math.abs(f.n[0]-Math.SQRT1_2)<1e-3&&Math.abs(f.n[2]-Math.SQRT1_2)<1e-3);assert.ok(ch>=0);
  const a=place(p,{}),b=place(p,{q:layFlat([0,0,0,1],an.faces[ch].n)});
  assert.ok(Math.abs(a.volume-b.volume)<0.05);assert.ok(Math.abs(a.volume-24576.0)<0.5,'40 × 30 × 24 less the chamfer and the 48-sided hole');
  const s=place(p,{sx:2,sy:0.5,sz:1.5});assert.deepEqual(s.size.map(v=>+v.toFixed(3)),[80,15,36]);assert.ok(Math.abs(s.min[2])<1e-6)});

test('layers: count and heights',()=>{
  assert.equal(layerPlan(10,0.2,0.2).length,50);assert.equal(layerPlan(24,0.2,0.1).length,239);
  const l=layerPlan(1,0.3,0.2);assert.deepEqual(l.map(x=>x.z),[0.3,0.5,0.7,0.9]);assert.equal(layerPlan(0.05,0.2,0.2).length,0)});

test('cube: every line type is there, nothing strays outside, and the plastic adds up',()=>{
  const r=run(F32(box(20,20,10)));
  assert.equal(r.plan.length,50);assert.equal(r.dropped,0);
  assert.ok(Math.abs(area(r.O[25])-400)<0.01,'a middle layer is 20 × 20');assert.ok(Math.abs(area(r.O[0])-(20-0.15)**2)<0.05,'the first layer is inset 0.075 all round');
  for(const f of [F.outer,F.inner,F.sparse,F.solid,F.top,F.bottom])assert.ok(hasF(r,f),FEATURES[f]);
  assert.equal(stray(r),0);
  /* outer wall: 50 loops of about 4 × (20 - 0.42) */
  assert.ok(Math.abs(r.len[F.outer]/50-4*(20-0.42))<0.6,`outer wall per layer ${(r.len[F.outer]/50).toFixed(2)}`);
  assert.ok(r.total>0.3*4000&&r.total<0.6*4000,`volume ${r.total.toFixed(0)} of 4000`)});

test('solid cube: the plastic laid equals the volume of the part within 5 %',()=>{
  const r=run(F32(box(20,20,10)),{pattern:'solid'});assert.ok(Math.abs(r.total/4000-1)<0.05,`laid ${r.total.toFixed(0)} mm³ of 4000`);assert.equal(stray(r),0)});

test('cylinder: the outer wall follows the circle',()=>{
  const r=run(F32(cylinder(10,5)));assert.equal(r.plan.length,25);
  const per=r.len[F.outer]/25,want=2*Math.PI*(10-0.21);assert.ok(Math.abs(per/want-1)<0.02,`outer wall ${per.toFixed(2)} mm per layer, circle ${want.toFixed(2)}`);assert.equal(stray(r),0)});

test('sphere: closes on every layer and its cap and base are printed solid',()=>{
  const r=run(F32(sphere(10)));assert.equal(r.dropped,0);assert.equal(r.plan.length,100);assert.equal(stray(r),0);
  const fillOf=i=>{let v=0;for(const p of r.layers[i]){let s=0;for(let k=2;k<p.l.length;k+=2)s+=Math.hypot(p.l[k]-p.l[k-2],p.l[k+1]-p.l[k-1]);v+=s*areaOf(p.w,r.plan[i].h)}return v/(area(r.O[i])*r.plan[i].h)};
  for(const i of [95,96,97,98,99,2])assert.ok(fillOf(i)>0.85&&fillOf(i)<1.12,`layer ${i} is ${(100*fillOf(i)).toFixed(0)} % full`);
  for(const i of [30,50,70])assert.ok(fillOf(i)<0.4,`layer ${i} is sparse (${(100*fillOf(i)).toFixed(0)} %)`);
  assert.ok(r.layers[99].some(p=>p.f===F.top)&&r.layers[90].some(p=>p.f===F.solid))});

test('two towers: nothing is printed across the gap',()=>{
  const t=box(10,10,6);box(10,10,6,20,0,t);const r=run(F32(t));assert.equal(stray(r),0);
  for(const paths of r.layers)for(const p of paths)for(let k=2;k<p.l.length;k+=2){const a=p.l[k-2],b=p.l[k];assert.ok(!(Math.min(a,b)<128-5.5&&Math.max(a,b)>128+5.5),'a line bridges the two towers')}});

test('open top and open bottom lose their skin; an open side loses its wall',()=>{
  const cube=F32(box(30,20,10)),base=run(cube);
  const top=run(cube,{},f=>f.n[2]>0.9);assert.ok(!hasF(top,F.top));assert.ok(hasF(top,F.bottom));
  assert.ok(top.layers[49].some(p=>p.f===F.sparse),'the top layer shows infill');
  const bot=run(cube,{},f=>f.n[2]<-0.9);assert.ok(!hasF(bot,F.bottom));assert.ok(hasF(bot,F.top));
  const side=run(cube,{},f=>f.n[1]<-0.9),lost=(base.len[F.outer]-side.len[F.outer])/50;
  /* the front is 30 wide; the wall keeps a hook of one wall band (0.81) at each end */
  assert.ok(Math.abs(lost-(30-0.42-2*0.81))<0.6,`outer wall shortened by ${lost.toFixed(2)} mm per layer`);
  const mid=side.layers[25],front=128-10;assert.ok(mid.filter(p=>p.f===F.sparse).some(p=>{for(let k=1;k<p.l.length;k+=2)if(p.l[k]<front+0.45)return true;return false}),'infill reaches the open face');
  assert.ok(!mid.some(p=>p.f<=F.inner&&p.l.some((v,k)=>k%2===1&&v<front+0.3)&&(()=>{let n=0;for(let k=0;k<p.l.length;k+=2)if(p.l[k+1]<front+0.3&&p.l[k]>128-15+1.5&&p.l[k]<128+15-1.5)n++;return n>0})()),'no wall runs along the open face');
  assert.equal(stray(side),0);
  const frame=run(cube,{openFrame:3},f=>f.n[1]<-0.9);assert.ok(frame.len[F.outer]-side.len[F.outer]>50*2*3*0.9,'a 3 mm frame keeps 3 mm more wall at each end')});

test('every infill pattern fills the cube, stays inside it, and finishes',()=>{
  for(const pattern of Object.keys(PATTERNS).filter(k=>k!=='rect')){
    const t=Date.now(),r=run(F32(box(30,30,6)),{pattern,cellX:6,cellY:9,cellZ:5});
    assert.ok(r.len[F.sparse]>200,pattern+' lays infill');assert.equal(stray(r),0,pattern+' stays inside');assert.ok(Date.now()-t<20000,pattern+' is quick')}
  const none=run(F32(box(30,30,6)),{pattern:'none'});assert.ok(!hasF(none,F.sparse))});

test('cell size acts on its own axis',()=>{
  const cube=F32(box(40,40,8)),a=run(cube,{pattern:'grid',cellX:10,cellY:10}),b=run(cube,{pattern:'grid',cellX:5,cellY:10}),c=run(cube,{pattern:'grid',cellX:10,cellY:5});
  /* count grid lines on a middle layer by direction: lines along Y are set cellX apart, lines along X cellY apart */
  const count=r=>{let alongX=0,alongY=0;for(const p of r.layers[20])if(p.f===F.sparse)for(let k=2;k<p.l.length;k+=2){const dx=Math.abs(p.l[k]-p.l[k-2]),dy=Math.abs(p.l[k+1]-p.l[k-1]);if(dx>20&&dy<0.5)alongX++;if(dy>20&&dx<0.5)alongY++}return [alongX,alongY]};
  const [ax,ay]=count(a),[bx,by]=count(b),[cx,cy]=count(c);
  assert.ok(by>=2*ay-1&&bx===ax,`cell X 10 to 5 doubles the lines along Y only (${ay} to ${by}; along X ${ax} to ${bx})`);
  assert.ok(cx>=2*ax-1&&cy===ay,`cell Y 10 to 5 doubles the lines along X only (${ax} to ${cx})`);
  /* flat patterns have no Z cell: lines turn 90° every layer. Gyroid repeats every Z cell. */
  const z1=run(F32(box(20,20,4)),{pattern:'lines',cellX:5,cellY:5}),dir=i=>{const p=z1.layers[i].find(p=>p.f===F.sparse);return Math.abs(p.l[2]-p.l[0])>Math.abs(p.l[3]-p.l[1])?'x':'y'};
  assert.equal(dir(8),dir(10));assert.notEqual(dir(8),dir(9));
  const gy=run(F32(box(20,20,12)),{cellX:6,cellY:6,cellZ:4}),first=i=>gy.layers[i].filter(p=>p.f===F.sparse).map(p=>p.l.length).sort().join(),len=i=>Math.round(gy.layers[i].filter(p=>p.f===F.sparse).reduce((a,p)=>{for(let k=2;k<p.l.length;k+=2)a+=Math.hypot(p.l[k]-p.l[k-2],p.l[k+1]-p.l[k-1]);return a},0));
  /* layers one Z cell (4 mm = 20 layers) apart carry the same pattern; half a cell apart they differ */
  assert.ok(Math.abs(len(20)-len(40))<=2,`gyroid repeats after one Z cell (${len(20)} and ${len(40)} mm)`);assert.equal(first(20),first(40));assert.notEqual(first(20),first(25))});

test('regression: gyroid cells 7.6 / 15.2 / 30.4 with an open face finishes (repeated points once stalled the clipper)',()=>{
  const t=Date.now(),r=run(sampleBlock(),{cellX:7.6,cellY:15.2,cellZ:30.4},(f,i)=>i===3);assert.equal(r.plan.length,120);assert.ok(Date.now()-t<15000)});

test('templates: placeholders, conditions and arithmetic',()=>{
  assert.equal(render('M104 S{temp[0]+5} ; [name]',{temp:[200],name:'x'}),'M104 S205 ; x');
  assert.equal(render('{if a>1}yes{else}no{endif}',{a:2}),'yes');assert.throws(()=>render('{missing_thing}',{}))});

test('checksums: MD5 and CRC-32 match the reference values',()=>{
  const b=new TextEncoder().encode('123456789');assert.equal(crc32(b).toString(16),'cbf43926');
  for(const s of ['','a','The quick brown fox jumps over the lazy dog','x'.repeat(1000)])assert.equal(md5(new TextEncoder().encode(s)),createHash('md5').update(s).digest('hex').toUpperCase())});

test('G-code without the profile is marked not printable',()=>{
  const r=run(F32(box(20,20,2))),g=makeGcode({layers:r.layers,plan:r.plan,P:r.P,prof:null});
  assert.ok(g.text.includes('not printable')||g.settings===null);assert.equal(g.stats.layers,10);assert.equal(g.preview.start.length,11)});

test('A1 G-code: header, layer marks, progress, temperatures, extrusion and bounds',{skip:!prof&&'run tools/make-profile.mjs first'},()=>{
  const r=run(F32(box(20,20,10))),g=makeGcode({layers:r.layers,plan:r.plan,P:r.P,prof,colour:'#B2401F'}),t=g.text,body=t.slice(t.indexOf('; EXECUTABLE_BLOCK_START'));
  assert.ok(t.startsWith('; HEADER_BLOCK_START'));assert.ok(t.includes('; total layer number: 50'));assert.ok(t.includes('; CONFIG_BLOCK_START')&&t.includes('; EXECUTABLE_BLOCK_END'));
  assert.equal((body.match(/^; CHANGE_LAYER$/gm)||[]).length,50);assert.equal((body.match(/^M73 L\d+$/gm)||[]).length,50);assert.ok(/^M991 S0 P49/m.test(body));
  assert.ok(body.includes('; MACHINE_START_GCODE_END'));assert.ok(/^M73 P100 R0$/m.test(body));
  assert.equal(body.match(/\{[a-z_]+[^}\n]*\}/),null,'no unfilled placeholder');
  assert.ok(/^M140 S65/m.test(body)&&/M10[49] S220/.test(body),'bed 65 °C and nozzle 220 °C are set');
  /* add up every extrusion in the print moves and compare with the filament the summary reports */
  let e=0,x0=1e9,x1=-1e9,y0=1e9,y1=-1e9,started=false;
  for(const line of body.split('\n')){if(line==='; CHANGE_LAYER')started=true;if(line.startsWith('; filament end gcode')||line.startsWith('; MACHINE_END'))started=false;if(!started||line[0]!=='G')continue;
    const m=/^G1 (?:X(-?[\d.]+) )?(?:Y(-?[\d.]+) )?(?:Z-?[\d.]+ )?E(-?[\d.]+)/.exec(line);if(!m)continue;const de=+m[3];
    if(m[1]!==undefined&&de>0){e+=de;x0=Math.min(x0,+m[1]);x1=Math.max(x1,+m[1]);y0=Math.min(y0,+m[2]);y1=Math.max(y1,+m[2])}}
  assert.ok(Math.abs(e/g.stats.mm-1)<0.01,`extrusion in the file ${e.toFixed(1)} mm, summary ${g.stats.mm.toFixed(1)} mm`);
  assert.ok(x0>118-0.01&&x1<138+0.01&&y0>118-0.01&&y1<138+0.01,`printed between ${x0}..${x1} and ${y0}..${y1}`);
  /* filament length times its cross-section is the plastic volume, less the flow factor */
  const vol=g.stats.mm*Math.PI*1.75*1.75/4;assert.ok(Math.abs(vol/(r.total*r.P.flow)-1)<0.02,`filament volume ${vol.toFixed(0)} against paths ${(r.total*r.P.flow).toFixed(0)}`);
  assert.ok(Math.abs(g.stats.grams-vol/1000*1.26)<0.02);
  assert.equal(makeGcode({layers:r.layers,plan:r.plan,P:r.P,prof,colour:'#B2401F'}).text,t,'the same job gives the same file')});

test('A1 G-code: a part in the nozzle check corner or off the plate is flagged',{skip:!prof&&'run tools/make-profile.mjs first'},()=>{
  const g=p=>{const r=run(F32(box(20,20,1)),{},()=>false,p);return makeGcode({layers:r.layers,plan:r.plan,P:r.P,prof}).stats};
  assert.deepEqual(g({}).warn,[]);assert.ok(g({px:250}).outside);assert.ok(g({px:240,py:240}).warn.includes('in the nozzle check corner'))});

test('print file: through the job messages, as the page does it',{skip:!prof&&'run tools/make-profile.mjs first'},async()=>{
  const got=[],eng=createEngine(m=>got.push(m),()=>new Promise(r=>setTimeout(r,0))),pos=sampleBlock(),an=analyse(pos),pl=place(pos,{}),P=clampSettings({});
  await eng({t:'profile',prof});
  await eng({t:'slice',id:1,mesh:{v:1,pos:pl.pos},tags:{v:1,tag:new Uint8Array(pos.length/9)},P,height:pl.size[2],colour:'#b2401f'});
  const done=got.find(m=>m.t==='done');assert.ok(done&&done.profile&&done.stats.layers===120);assert.equal(done.preview.start[120],done.preview.feat.length);
  /* a speed change reuses the toolpaths: same preview, new time */
  await eng({t:'slice',id:2,P:{...P,speedScale:50},height:pl.size[2],colour:'#b2401f'});const slow=got.filter(m=>m.t==='done')[1];
  assert.equal(slow.preview.feat.length,done.preview.feat.length);assert.ok(slow.stats.printTime>done.stats.printTime*1.3);
  const rgba=new Uint8Array(4*64*64).fill(128);await eng({t:'export',id:9,want:'3mf',thumbs:{plate:{rgba,w:64,h:64},small:{rgba,w:64,h:64}},colour:'#B2401F'});
  const file=got.find(m=>m.t==='file');assert.ok(file,JSON.stringify(got.find(m=>m.t==='error')||{}));const buf=Buffer.from(file.bytes);
  /* read the zip back */
  const z={};let i=buf.lastIndexOf(Buffer.from([0x50,0x4b,5,6])),n=buf.readUInt16LE(i+10),p=buf.readUInt32LE(i+16);
  for(let k=0;k<n;k++){const method=buf.readUInt16LE(p+10),crc=buf.readUInt32LE(p+16),cs=buf.readUInt32LE(p+20),nl=buf.readUInt16LE(p+28),el=buf.readUInt16LE(p+30),cl=buf.readUInt16LE(p+32),lo=buf.readUInt32LE(p+42),name=buf.toString('utf8',p+46,p+46+nl);
    const ln=buf.readUInt16LE(lo+26),le=buf.readUInt16LE(lo+28),raw=buf.subarray(lo+30+ln+le,lo+30+ln+le+cs),data=method===8?inflateRawSync(raw):raw;assert.equal(crc32(data),crc,name+' CRC');z[name]=data;p+=46+nl+el+cl}
  for(const name of ['[Content_Types].xml','_rels/.rels','3D/3dmodel.model','Metadata/plate_1.gcode','Metadata/plate_1.gcode.md5','Metadata/model_settings.config','Metadata/_rels/model_settings.config.rels','Metadata/slice_info.config','Metadata/project_settings.config','Metadata/plate_1.json','Metadata/plate_1.png','Metadata/plate_no_light_1.png','Metadata/plate_1_small.png','Metadata/top_1.png','Metadata/pick_1.png'])assert.ok(z[name]&&z[name].length,name);
  assert.equal(z['Metadata/plate_1.gcode.md5'].toString(),createHash('md5').update(z['Metadata/plate_1.gcode']).digest('hex').toUpperCase());
  const ps=JSON.parse(z['Metadata/project_settings.config']);
  assert.equal(ps.printer_model,'Bambu Lab A1');assert.deepEqual(ps.layer_height,'0.2');assert.equal(ps.sparse_infill_density.endsWith('%'),true);
  for(const k of ['filament_type','filament_colour','nozzle_temperature','filament_settings_id'])assert.ok(Array.isArray(ps[k])&&ps[k].length>=1,k);
  assert.deepEqual(Object.keys(ps).filter(k=>!(k in prof.settings)&&!['filament_colour','curr_bed_type'].includes(k)).slice(0,5),[],'no setting names the profile does not know');
  const info=z['Metadata/slice_info.config'].toString();assert.ok(/printer_model_id" value="N2S"/.test(info)&&/key="prediction" value="\d+"/.test(info)&&/tray_info_idx="GFA00"/.test(info),'slice info names the A1, the time and the filament');
  assert.ok(z['Metadata/plate_1.png'].subarray(1,4).toString()==='PNG');assert.ok(JSON.parse(z['Metadata/plate_1.json']).bed_type);
  /* what Bambu Studio checks before it shows the print: without these it opens the file as empty */
  assert.deepEqual(fileFaults(z),[],'Bambu Studio would accept the file');
  assert.equal(ps.filament_self_index.length,ps.filament_extruder_variant.length);assert.equal(ps.filament_colour.length,1);
  const gc=z['Metadata/plate_1.gcode'].toString();assert.match(gc.split('\n')[1],/^; BambuStudio \d\d\.\d\d\.\d\d\.\d\d$/);
  assert.match(gc,/^; filament_start_gcode = "; filament start gcode\\n/m,'a G-code list entry is quoted, its line breaks escaped');assert.match(gc,/^; filament_settings_id = Bambu PLA Basic @BBL A1$/m);
  assert.ok(JSON.parse(z['Metadata/plate_1.json']).bbox_objects.length===1);assert.match(z['Metadata/model_settings.config'].toString(),/key="filament_maps" value="1"/);
  await eng({t:'export',id:10,want:'gcode'});assert.ok(got.filter(m=>m.t==='file')[1].bytes.length>100000)});

test('print file: the faults Bambu Studio turns a file away for are caught',{skip:!prof&&'run tools/make-profile.mjs first'},()=>{
  const S=JSON.parse(JSON.stringify(prof.settings));assert.deepEqual(tableFaults(S),[]);
  /* the V1.0 fault: six variant rows indexed for five filaments */
  assert.match(tableFaults({...S,filament_self_index:['1','2','3','3','4','5'],filament_extruder_variant:Array(5).fill('Direct Drive Standard'),filament_colour:Array(5).fill('#FFFFFF')}).join('|'),/filament_extruder_variant has 5 entries, filament_self_index has 6/);
  assert.match(tableFaults({...S,layer_height:0.2}).join('|'),/layer_height is not text/);
  assert.match(tableFaults({...S,filament_colour:[]}).join('|'),/filament_colour is empty/);
  assert.match(tableFaults({...S,nozzle_diameter:['0.4','0.4']}).join('|'),/extruder_type has 1 entries for 2 nozzles/);
  /* every filament the tool offers keeps the table loadable */
  for(const f of Object.keys(prof.filaments))assert.deepEqual(tableFaults(projectSettings(clampSettings({filament:f}),prof,'#112233')),[],f);
  const e=s=>new TextEncoder().encode(s),ok={'_rels/.rels':e('<Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>'),
    '3D/3dmodel.model':e('<metadata name="Application">BambuStudio-02.05.00.66</metadata>'),'Metadata/project_settings.config':e(JSON.stringify(S)),
    'Metadata/model_settings.config':e('<plate>\n<metadata key="plater_id" value="1"/>\n<metadata key="gcode_file" value="Metadata/plate_1.gcode"/>\n</plate>'),
    'Metadata/plate_1.gcode':e('; HEADER_BLOCK_START\n; BambuStudio 02.05.00.66\n; HEADER_BLOCK_END\n; CONFIG_BLOCK_START\n'+Array.from({length:90},(_,i)=>'; k'+i+' = 1').join('\n')+'\n; CONFIG_BLOCK_END\nG28\n')};
  assert.deepEqual(fileFaults(ok),[]);
  const bad=(k,v,re)=>assert.match(fileFaults({...ok,[k]:v}).join('|'),re);
  bad('3D/3dmodel.model',e('<metadata name="Application">Slicer A1</metadata>'),/no BambuStudio Application version/);
  bad('Metadata/plate_1.gcode',e('; CADDY slicer\n; CONFIG_BLOCK_START\n; a = 1\n; CONFIG_BLOCK_END\n'),/no "; BambuStudio" line/);
  bad('Metadata/plate_1.gcode',undefined,/missing or empty/);
  bad('Metadata/model_settings.config',e('<plate>\n<metadata key="plater_id" value="2"/>\n<metadata key="gcode_file" value="plate_1.gcode"/>\n</plate>'),/plater_id 2.*not under Metadata/);
  bad('_rels/.rels',e('<Relationships/>'),/names no 3D model part/);
  /* the settings block is written the way Bambu Studio reads it back */
  assert.equal(configLine(['220','220']),'220,220');assert.equal(configLine(['']),'""');assert.equal(configLine(['A b','C;d']),'A b;"C;d"');assert.equal(configLine('G28\nM1'),'G28\\nM1');assert.equal(configLine(['Auto Lift']),'Auto Lift')});

/* ---- several parts ---- */
/* boxes on one plate: `gap` apart, `edge` in from the rim, clear of the kept corner (positions are rounded to 0.01 mm) */
function packed(items,out,{bed=[256,256],gap=6,edge=3,keepOut=[]}={}){
  const u=items.map(it=>{const o=out.get(it.id);return {...o,id:it.id,w:o.turned?it.d:it.w,d:o.turned?it.w:it.d}}),t=0.011;
  for(const a of u){if(!a.fits)continue;
    assert.ok(a.x-a.w/2>=edge-t&&a.x+a.w/2<=bed[0]-edge+t&&a.y-a.d/2>=edge-t&&a.y+a.d/2<=bed[1]-edge+t,`${a.id} is inside the plate`);
    for(const z of keepOut)assert.ok(a.x+a.w/2<=z.x0+t||a.x-a.w/2>=z.x1-t||a.y+a.d/2<=z.y0+t||a.y-a.d/2>=z.y1-t,`${a.id} is clear of the kept corner`);
    for(const b of u)if(b!==a&&b.plate===a.plate&&b.fits)assert.ok(Math.abs(a.x-b.x)>=(a.w+b.w)/2+gap-t||Math.abs(a.y-b.y)>=(a.d+b.d)/2+gap-t,`${a.id} and ${b.id} are ${gap} mm apart`)}
  return u}
const many=(n,w,d)=>Array.from({length:n},(_,i)=>({id:'p'+i,w,d}));

test('plates: rows of four, and the plate under a point',()=>{
  const bed=[256,256];
  assert.deepEqual(plateOrigin(0,bed),[0,0]);assert.deepEqual(plateOrigin(1,bed),[296,0]);assert.deepEqual(plateOrigin(3,bed),[888,0]);assert.deepEqual(plateOrigin(4,bed),[0,-296]);assert.deepEqual(plateOrigin(6,bed),[592,-296]);
  for(let k=0;k<9;k++){const o=plateOrigin(k,bed);assert.equal(plateAt(o[0]+128,o[1]+128,bed,99),k,'the middle of plate '+k);assert.equal(plateAt(o[0]+2,o[1]+250,bed,99),k)}
  assert.equal(plateAt(296+128,128,bed,0),0,'never past the last plate allowed');assert.equal(plateAt(-500,128,bed,5),0);assert.equal(plateAt(5000,128,bed,9),3,'a row ends at its fourth plate')});

test('arrange: parts are set apart, inside the plate, clear of the nozzle check corner',()=>{
  const opt={keepOut:[MACHINE.wrapZone]};
  let it=many(12,60,40),r=arrange(it,opt),u=packed(it,r,opt);
  assert.ok(u.every(a=>a.plate===0&&a.fits),'twelve 60 × 40 parts share one plate');
  /* a group on an empty plate sits in the middle of it */
  const x0=Math.min(...u.map(a=>a.x-a.w/2)),x1=Math.max(...u.map(a=>a.x+a.w/2)),y0=Math.min(...u.map(a=>a.y-a.d/2)),y1=Math.max(...u.map(a=>a.y+a.d/2));
  assert.ok(Math.abs((x0+x1)/2-128)<16&&Math.abs((y0+y1)/2-128)<16,`the group is near the middle (${((x0+x1)/2).toFixed(1)}, ${((y0+y1)/2).toFixed(1)})`);
  assert.deepEqual([...arrange(it,opt)],[...r],'the same parts arrange the same way');
  it=many(30,60,40);r=arrange(it,opt);u=packed(it,r,opt);
  const per=[0,1,2].map(k=>u.filter(a=>a.plate===k).length);assert.equal(per[0]+per[1],30,'thirty need a second plate and no third');assert.ok(per[0]>=16&&per[1]>0,`plates hold ${per[0]} and ${per[1]}`);
  /* one part alone goes to the middle */
  r=arrange([{id:'a',w:40,d:30}],opt);assert.deepEqual([r.get('a').plate,r.get('a').x,r.get('a').y],[0,128,128]);
  /* mixed sizes */
  let seed=5;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;it=Array.from({length:40},(_,i)=>({id:'m'+i,w:10+Math.round(rnd()*70),d:10+Math.round(rnd()*70)}));
  r=arrange(it,opt);u=packed(it,r,opt);assert.equal(r.size,40);assert.ok(Math.max(...u.map(a=>a.plate))<=3)});

test('arrange: a quarter turn where it saves a plate, a part too large on its own plate, parts that stay',()=>{
  const two=[{id:'a',w:240,d:120},{id:'b',w:120,d:240}];
  let r=arrange(two);assert.ok(r.get('a').plate===0&&r.get('b').plate===0&&r.get('b').turned&&!r.get('a').turned,'the second is turned to fit beside the first');packed(two,r);
  r=arrange(two,{turn:false});assert.deepEqual([r.get('a').plate,r.get('b').plate],[0,1],'with turning off it takes a second plate');
  r=arrange(many(6,50,50),{});assert.ok([...r.values()].every(u=>!u.turned),'square parts are never turned');
  /* too large for the plate */
  const big=[{id:'s',w:40,d:40},{id:'L',w:300,d:30},{id:'t',w:40,d:40}];r=arrange(big);
  assert.ok(r.get('L').fits===false&&r.get('L').x===128&&r.get('L').y===128,'a part longer than the plate is set in the middle of a plate and flagged');
  assert.ok(r.get('s').plate!==r.get('L').plate&&r.get('t').plate!==r.get('L').plate&&r.get('s').fits,'nothing shares its plate');
  /* parts that are already placed stay; one more goes beside them, as near the middle as there is room */
  const held=[{id:'h1',w:60,d:60,fixed:{plate:0,x:128,y:128}},{id:'h2',w:60,d:60,fixed:{plate:0,x:60,y:60}},{id:'n',w:60,d:60}];
  r=arrange(held,{near:[128,128],turn:false});const n=r.get('n');assert.equal(r.size,1,'only the new part is given a place');assert.equal(n.plate,0);
  for(const h of held.slice(0,2))assert.ok(Math.abs(n.x-h.fixed.x)>=66-0.011||Math.abs(n.y-h.fixed.y)>=66-0.011,'the new part is clear of '+h.id);
  assert.ok(Math.hypot(n.x-128,n.y-128)<67,'and right beside the part in the middle');
  /* a full plate sends the next part on, starting with the plate asked for */
  const full=[{id:'f',w:250,d:250,fixed:{plate:0,x:128,y:128}},{id:'n',w:50,d:50}];
  assert.equal(arrange(full,{near:[128,128]}).get('n').plate,1);
  assert.equal(arrange([{id:'f',w:100,d:100,fixed:{plate:0,x:128,y:128}},{id:'n',w:50,d:50}],{start:2,near:[128,128]}).get('n').plate,2,'the plate in use is tried first')});

test('compose: each part is set down at its place, the nearest part next, a short part stops',()=>{
  const sq=(f,s)=>({f,w:0.45,hop:false,l:Float64Array.of(-s,-s,s,-s,s,s,-s,s,-s,-s)});
  const A=[[sq(0,5)],[sq(0,5)]],B=[[sq(1,2)],[sq(1,2)],[sq(1,2)],[]],list=[{x:200,y:50,layers:A},{x:20,y:30,layers:B}];
  const c=compose(list,4);
  assert.equal(c.layers.length,4);assert.deepEqual(c.layers.map(l=>l.length),[2,2,1,0]);
  assert.deepEqual(c.layers[0].map(p=>p.f),[1,0],'the first layer starts with the part nearest where the nozzle is');
  assert.deepEqual(c.layers[1].map(p=>p.f),[0,1],'the next layer starts with the part the nozzle is over');
  assert.deepEqual([...c.layers[0][1].l],[195,45,205,45,205,55,195,55,195,45]);assert.deepEqual([...c.layers[2][0].l],[18,28,22,28,22,32,18,32,18,28]);
  assert.deepEqual(c.boxes,[[195,45,205,55],[18,28,22,32]]);
  assert.deepEqual([...A[0][0].l],[-5,-5,5,-5,5,5,-5,5,-5,-5],'the part\'s own paths are left as they were');
  assert.deepEqual(compose([{x:0,y:0,layers:[[]]}],1).boxes[0].map(isFinite),[false,false,false,false])});

test('several parts through the job messages: copies share their work, a move keeps the toolpaths',{skip:!prof&&'run tools/make-profile.mjs first'},async()=>{
  const got=[],eng=createEngine(m=>got.push(m),()=>new Promise(r=>setTimeout(r,0))),P=clampSettings({}),zero=n=>new Uint8Array(n/9);
  const a=place(F32(box(20,20,10)),{px:0,py:0}),b=place(F32(box(10,10,20)),{px:0,py:0});
  const done=()=>got.filter(m=>m.t==='done').pop(),job=(id,parts,keep)=>eng({t:'slice',id,P,colour:'#b2401f',parts,keep});
  await eng({t:'profile',prof});
  /* each alone, for the sums */
  await job(1,[{geo:'A',face:'f0',name:'A',x:128,y:128,height:10,pos:a.pos,tag:zero(a.pos.length)}]);const ga=done().stats;
  await job(2,[{geo:'B',face:'f0',name:'B',x:128,y:128,height:20,pos:b.pos,tag:zero(b.pos.length)}],[['A','f0']]);const gb=done().stats;
  assert.equal(ga.layers,50);assert.equal(gb.layers,100);
  /* two copies of A and one B: neither mesh is sent again */
  const three=[{geo:'A',face:'f0',name:'A',x:60,y:60,height:10},{geo:'A',face:'f0',name:'A',x:120,y:60,height:10},{geo:'B',face:'f0',name:'B',x:180,y:180,height:20}];
  let from=got.length;await job(3,three,[['A','f0'],['B','f0']]);let d=done();
  assert.ok(d.id===3&&d.stats.layers===100,'the plate is as tall as its tallest part');
  assert.ok(!got.slice(from).some(m=>m.t==='progress'&&(m.stage==='slice'||m.stage==='paths')),'parts already cut and planned are not done again');
  assert.ok(Math.abs(d.stats.grams/(2*ga.grams+gb.grams)-1)<0.005,`filament is the sum of the parts (${d.stats.grams.toFixed(2)} g against ${(2*ga.grams+gb.grams).toFixed(2)} g)`);
  assert.equal(d.stats.parts.length,3);assert.deepEqual(d.stats.warn,[]);
  three.forEach((p,k)=>{const s=k<2?10:5,bb=d.stats.parts[k].bounds;assert.ok(bb[0]>=p.x-s-0.01&&bb[0]<p.x-s+0.6&&bb[2]<=p.x+s+0.01&&bb[2]>p.x+s-0.6&&bb[1]>=p.y-s-0.01&&bb[3]<=p.y+s+0.01,`part ${k} is printed at its place (${bb.map(v=>v.toFixed(1))})`)});
  /* the G-code: every printed point lies in one of the three boxes, and above 10 mm only the tall part is printed */
  await eng({t:'export',id:30,want:'gcode'});const text=new TextDecoder().decode(got.filter(m=>m.t==='file').pop().bytes);
  let z=0,on=false,low=0,high=0;const hit=[0,0,0];
  for(const line of text.slice(text.indexOf('; EXECUTABLE_BLOCK_START')).split('\n')){if(line==='; CHANGE_LAYER')on=true;if(line.startsWith('; filament end gcode')||line.startsWith('; MACHINE_END'))on=false;if(!on)continue;
    if(line.startsWith('; Z_HEIGHT: '))z=+line.slice(12);const m=/^G1 X(-?[\d.]+) Y(-?[\d.]+) (?:Z-?[\d.]+ )?E(-?[\d.]+)/.exec(line);if(!m||+m[3]<=0)continue;
    const k=three.findIndex((p,k)=>{const s=(k<2?10:5)+0.01;return Math.abs(+m[1]-p.x)<=s&&Math.abs(+m[2]-p.y)<=s});assert.ok(k>=0,'a printed point outside every part: '+line);hit[k]++;
    if(z>10.01){high++;assert.equal(k,2,'above 10 mm only the tall part prints')}else low++}
  assert.ok(hit.every(n=>n>100)&&high>100&&low>100,`all three parts are printed (${hit})`);
  assert.equal((text.match(/^; CHANGE_LAYER$/gm)||[]).length,100);
  /* a move: same toolpaths, new places, nothing planned again */
  from=got.length;await job(4,three.map((p,k)=>k===1?{...p,x:120,y:150}:p),[['A','f0'],['B','f0']]);const mv=done();
  assert.ok(!got.slice(from).some(m=>m.t==='progress'&&m.stage!=='gcode'));assert.equal(mv.preview.feat.length,d.preview.feat.length);
  assert.ok(Math.abs(mv.stats.parts[1].bounds[1]-140)<0.6&&Math.abs(mv.stats.grams-d.stats.grams)<1e-6,'the moved copy is printed at its new place with the same filament');
  /* the nozzle check corner is judged part by part: two parts either side of it are fine, one in it is not */
  await job(5,[{...three[0],x:240,y:100},{...three[1],x:100,y:240}],[['A','f0'],['B','f0']]);assert.deepEqual(done().stats.warn,[]);
  await job(6,[{...three[0],x:240,y:240},{...three[1],x:100,y:100}],[['A','f0'],['B','f0']]);assert.ok(done().stats.warn.includes('in the nozzle check corner'));
  await job(7,[{...three[0],x:250,y:100},{...three[2]}],[['A','f0'],['B','f0']]);assert.ok(done().stats.outside,'one part over the edge flags the plate');
  /* a face left open on one copy only: that copy gets its own work, the other keeps the shared one */
  const open=zero(a.pos.length),an=analyse(a.pos);for(let t=0;t<open.length;t++)if(an.faces[an.face[t]].n[0]>0.9)open[t]=1;
  from=got.length;await job(8,[three[0],{...three[1],face:'f1',tag:open}],[['A','f0'],['A','f1'],['B','f0']]);const op=done();
  assert.ok(op.stats.grams<2*ga.grams-0.01&&op.stats.grams>ga.grams,'the copy with an open face uses less');
  /* the print file lists every part */
  const rgba=new Uint8Array(4*64*64).fill(128);await job(9,three,[['A','f0'],['B','f0']]);await eng({t:'export',id:31,want:'3mf',thumbs:{plate:{rgba,w:64,h:64},small:{rgba,w:64,h:64}},colour:'#B2401F'});
  const buf=Buffer.from(got.filter(m=>m.t==='file').pop().bytes),zip={};let i=buf.lastIndexOf(Buffer.from([0x50,0x4b,5,6])),n=buf.readUInt16LE(i+10),q=buf.readUInt32LE(i+16);
  for(let k=0;k<n;k++){const method=buf.readUInt16LE(q+10),cs=buf.readUInt32LE(q+20),nl=buf.readUInt16LE(q+28),el=buf.readUInt16LE(q+30),cl=buf.readUInt16LE(q+32),lo=buf.readUInt32LE(q+42),name=buf.toString('utf8',q+46,q+46+nl);
    const ln=buf.readUInt16LE(lo+26),le=buf.readUInt16LE(lo+28),raw=buf.subarray(lo+30+ln+le,lo+30+ln+le+cs);zip[name]=method===8?inflateRawSync(raw):raw;q+=46+nl+el+cl}
  assert.deepEqual(fileFaults(zip),[],'Bambu Studio would accept the file');const pj=JSON.parse(zip['Metadata/plate_1.json']);
  assert.deepEqual(pj.bbox_objects.map(o=>o.name),['A','A','B']);assert.ok(pj.bbox_objects.every(o=>o.bbox[0]>=0&&o.bbox[2]<=256&&o.area>50));
  /* what is no longer on any plate is forgotten; asking for it again without its mesh is an error, not a wrong print */
  await job(10,[three[2]],[['B','f0']]);assert.equal(done().stats.layers,100);
  from=got.length;await job(11,[three[0]],[['A','f0']]);
  assert.match((got.slice(from).find(m=>m.t==='error')||{}).message||'',/without its mesh/);
  await job(12,[{...three[0],pos:a.pos,tag:zero(a.pos.length)}],[['A','f0']]);assert.ok(Math.abs(done().stats.grams-ga.grams)<0.02,'sent again, it prints as before');
  await job(13,[],[]);assert.equal(done().empty,true,'an empty plate is an empty job')});

