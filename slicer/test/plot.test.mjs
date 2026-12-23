/* The pen plotter: files in, order of work, the print file it writes, and the printed pen holder.
     node --test test/plot.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {readDrawing,hatchPicture,testSheet} from '../plot/read.js';
import {planPlot,pensOf,order,clipLine,hatch} from '../plot/plan.js';
import {makePlot,plotText,reach,penOffset,HOME_Y} from '../plot/gcode.js';
import {clampPlot,PLOT} from '../plot/settings.js';
import {holderPrisms,holderParts,toSTL,G,PENS_OUT} from '../plot/holder.js';
import {parseSTL,analyse,place} from '../mesh.js';
import {DEFAULTS} from '../settings.js';
import {createEngine} from '../engine/job.js';
import {configLine,tableFaults} from '../engine/studio.js';

const near=(a,b,t=0.01)=>assert.ok(Math.abs(a-b)<=t,`${a} is not ${b}`);
const len=l=>{let s=0;for(let i=2;i<l.length;i+=2)s+=Math.hypot(l[i]-l[i-2],l[i+1]-l[i-1]);return s};
const total=s=>s.strokes.reduce((a,q)=>a+len(q.closed?[...q.pts,q.pts[0],q.pts[1]]:[...q.pts]),0);
const svg=(body,at='width="100mm" height="100mm" viewBox="0 0 100 100"')=>readDrawing('a.svg',`<svg xmlns="http://www.w3.org/2000/svg" ${at}>${body}</svg>`);
const dxf=(ents,units=4,tables='')=>readDrawing('a.dxf',['0','SECTION','2','HEADER','9','$INSUNITS','70',units,'0','ENDSEC',tables,'0','SECTION','2','ENTITIES',...ents,'0','ENDSEC','0','EOF'].filter(x=>x!=='').join('\n'));

test('SVG: real size, y up, curves within a tenth of a millimetre',()=>{
  const c=svg('<circle cx="50" cy="50" r="20" stroke="#f00" fill="none"/>');near(c.w,40,0.05);near(total(c),2*Math.PI*20,0.2);assert.equal(c.strokes[0].colour,'#ff0000');
  /* 96 px to the inch when no size is given in millimetres */
  near(svg('<path d="M0 0h96" stroke="black"/>','width="96" height="96"').w,25.4,1e-6);
  /* a mark at the top of the page is at the top on paper */
  const t=svg('<path d="M0 0h10" stroke="#111"/><path d="M0 90h10" stroke="#222"/>'),y=k=>t.strokes.find(s=>s.colour===k).pts[1];assert.ok(y('#111111')>y('#222222'));
  near(total(svg('<path d="M10 50 A 40 40 0 0 1 90 50" stroke="black" fill="none"/>')),Math.PI*40,0.2)});
test('SVG: turned and nested groups, shared shapes, hidden parts and styles',()=>{
  const s=svg('<style>.r{stroke:#00f;fill:none}</style><defs><path id="q" d="M0 0h10"/></defs><g transform="translate(10 10) rotate(90)"><use href="#q" class="r"/></g><path d="M0 0h50" stroke="#0f0" style="display:none"/>');
  assert.equal(s.strokes.length,1);assert.equal(s.strokes[0].colour,'#0000ff');near(s.w,0,1e-6);near(s.h,10,1e-6)});
test('DXF: units, layers, colours, bulges and circles',()=>{
  const d=dxf(['0','LINE','8','CUT','62','1','10','0','20','0','11','1','21','0','0','LWPOLYLINE','8','FOLD','90','2','70','1','10','3','20','0','42','1','10','4','20','0','42','1'],1);
  near(d.w,4*25.4,1e-6);near(d.h,25.4,0.05);assert.deepEqual([...new Set(d.strokes.map(s=>s.layer))],['CUT','FOLD']);assert.equal(d.strokes[0].colour,'#ff0000');
  near(len([...d.strokes[1].pts,d.strokes[1].pts[0],d.strokes[1].pts[1]]),Math.PI*25.4,0.3);
  near(total(dxf(['0','ARC','8','0','10','0','20','0','40','10','50','350','51','80'])),Math.PI/2*10,0.05);
  assert.throws(()=>dxf([]),/./)});
test('HPGL: 40 units to the millimetre, a pen for each SP',()=>{
  const d=readDrawing('a.plt','IN;SP1;PU0,0;PD400,0,400,400;PU;SP2;PA0,0;PD0,800;PU;');near(d.w,10);near(d.h,20);assert.equal(pensOf(d).length,2)});
test('a picture: dark parts are hatched more than light ones, white is left alone',()=>{
  const g=new Float32Array(90*30);for(let y=0;y<30;y++)for(let x=0;x<90;x++)g[y*90+x]=x<30?0:x<60?0.55:1;
  const d=hatchPicture({grey:g,w:90,h:30},{w:90,gap:1,levels:4}),b=[0,0,0];for(const s of d.strokes)for(let i=0;i<=20;i++){const x=s.pts[0]+(s.pts[2]-s.pts[0])*i/20;b[Math.min(2,Math.floor(x/30.01))]+=len(s.pts)/21}
  assert.ok(b[0]>1.6*b[1]&&b[1]>0&&b[2]<0.02*b[0],b.join(' '))});

test('order: every line drawn once, far less travel, touching ends joined',()=>{
  let r=7;const rnd=()=>(r=r*16807%2147483647)/2147483647,L=[];for(let i=0;i<600;i++){const x=rnd()*200,y=rnd()*200;L.push(Float64Array.of(x,y,x+3,y+2))}
  const go=l=>{let t=0,x=0,y=0;for(const q of l){t+=Math.hypot(q[0]-x,q[1]-y);x=q[q.length-2];y=q[q.length-1]}return t},o=order(L,[0,0],0);
  near(o.reduce((a,q)=>a+len(q),0),L.reduce((a,q)=>a+len(q),0),1e-6);assert.ok(go(o)<go(L)/10,`${go(o)} against ${go(L)}`);
  const sq=order([[0,0,10,0],[10,10,0,10],[10,0,10,10],[0,10,0,0]].map(l=>Float64Array.from(l)),[0,0],0.1);assert.equal(sq.length,1);near(len(sq[0]),40)});
test('clipping and hatching',()=>{
  const c=clipLine([-5,5,15,5,15,8,5,8],[0,0,10,10]);assert.equal(c.length,2);near(c.reduce((a,q)=>a+len(q),0),15);
  /* a 10 x 10 square with a 4 x 4 hole: area over spacing, less the small gap kept from the edges */
  const h=hatch([[0,0,10,0,10,10,0,10],[3,3,7,3,7,7,3,7]],0.5,30),L=h.reduce((a,q)=>a+len(q),0);assert.ok(L>0.88*84/0.5&&L<84/0.5,String(L))});

const prof=existsSync(new URL('../profiles/bambu-a1.json',import.meta.url))?JSON.parse(readFileSync(new URL('../profiles/bambu-a1.json',import.meta.url))):null;
const art=()=>svg('<circle cx="30" cy="50" r="20" stroke="#ff0000" fill="none"/><rect x="55" y="30" width="40" height="40" fill="#0000ff"/><path d="M0 0 L100 100" stroke="#111"/>');
function job(o={},d=art(),at={}){const K=clampPlot({fill:'lines',...o}),a=reach(K),pg=[20,20,230,170],{groups,cut}=planPlot(d,{x:125,y:95,rot:0,k:1,...at},K,[Math.max(a[0],pg[0]),Math.max(a[1],pg[1]),pg[2],pg[3]],pensOf(d,K.penBy));return {K,groups,j:makePlot({groups,K,P:DEFAULTS,prof,page:pg,cut})}}
/* runs the file on paper: where the nozzle goes, and what is drawn */
function walk(body){let x=0,y=0,z=null,rel=false,homed=false,f=0;const out={moves:[],pauses:0,homes:[]};
  for(const line of body.join('\n').split('\n')){const c=line.split(';')[0].trim();if(!c)continue;
    if(c==='G91')rel=true;else if(c==='G90')rel=false;else if(c.startsWith('M400 U1')||/^M400 S\d\d/.test(c))out.pauses++;
    else if(c.startsWith('G28 Z')){out.homes.push([x,y]);homed=true;z=0}
    else if(/^G[01] /.test(c)){assert.ok(!rel,'moves are absolute');const g=k=>{const m=new RegExp(k+'(-?[\\d.]+)').exec(c);return m?+m[1]:null};assert.equal(g('E'),null,'nothing is fed');if(g('Z')!==null)z=g('Z');if(g('X')!==null)x=g('X');if(g('Y')!==null)y=g('Y');if(g('F'))f=g('F');out.moves.push({x,y,z,homed,f,g:c[1]})}}
  return out}

test('the file: never heats or feeds, homes over the front edge, stays on the machine',()=>{
  for(const o of [{},{penSet:'in'},{dry:'on',trace:'on',level:'on'},{passes:2,hold:'30'},{setZ:8,press:2,paperT:0}]){
    const {j,K}=job(o),b=j.body.join('\n'),w=walk(j.body);
    for(const m of b.matchAll(/M10[49] S(\d+)/g))assert.equal(+m[1],0,'nozzle stays cold');assert.ok(!/^M109|^T\d|M620|M621|G1.* E/m.test(b));
    assert.equal(w.homes.length,1);near(w.homes[0][1],HOME_Y);
    /* the pen is well in front of the plate when Z is homed */
    assert.ok(w.homes[0][1]+penOffset(K)[1]<-20);
    for(const m of w.moves){assert.ok(m.x>=0&&m.x<=256&&m.y>=0&&m.y<=256,`nozzle at ${m.x}, ${m.y}`);if(m.homed)assert.ok(m.z>=Math.min(5,j.stats.z.down)-1e-6,'nozzle stays off the plate')}
    assert.ok(j.stats.z.down>=5,`nozzle ${j.stats.z.down} above the plate while drawing`);assert.ok(!/undefined|NaN|Infinity/.test(b))}});
test('the file draws exactly the planned lines, pen up in between',()=>{
  const {j,K,groups}=job(),[ox,oy]=penOffset(K),w=walk(j.body),{down,up,set}=j.stats.z;near(set-down,K.press);near(up-set,K.lift);
  let ink=0,p=null;for(const m of w.moves){if(p&&p.homed&&(m.x!==p.x||m.y!==p.y)){const d=Math.hypot(m.x-p.x,m.y-p.y);if(m.g==='1'){near(m.z,down,1e-6);ink+=d}else assert.ok(m.z>=up-1e-6,'moves across with the pen up')}p=m}
  const want=groups.reduce((a,g)=>a+g.lines.reduce((s,l)=>s+len(l),0),0);near(ink,want,0.5);near(j.stats.ink,want,1e-6);
  const xs=w.moves.filter(m=>m.g==='1'&&Math.abs(m.z-down)<1e-6).map(m=>[m.x+ox,m.y+oy]);near(Math.min(...xs.map(p=>p[0])),j.stats.bounds[0],0.002);near(Math.max(...xs.map(p=>p[1])),j.stats.bounds[3],0.002)});
test('one stop for each pen, none when the pen is already set, lightest ink first',()=>{
  assert.equal(walk(job().j.body).pauses,3);assert.equal(walk(job({penSet:'in'}).j.body).pauses,2);assert.equal(walk(job({penBy:'one'}).j.body).pauses,1);assert.equal(walk(job({penBy:'one',penSet:'in'}).j.body).pauses,0);
  assert.deepEqual(job().j.stats.byPen.map(p=>p.name),['#ff0000','#0000ff','#111111'])});
test('a pass in the air never touches, two passes draw twice',()=>{
  const {j}=job({dry:'on'});assert.ok(j.stats.z.down>j.stats.z.set+5);near(job({passes:2}).j.stats.ink,2*job().j.stats.ink,1e-6)});
test('lines past the paper are cut off and said so; a pen that could not home is refused',()=>{
  const {j}=job({},art(),{x:30});assert.ok(/left out/.test(j.stats.warn[0]));assert.ok(j.stats.bounds[0]>=20-1e-9);
  assert.throws(()=>job({coverY:10,trimY:20}),/too close/)});
test('preview: one stretch per step, every stretch counted, times add up',()=>{
  const {j}=job(),p=j.preview;assert.equal(p.start[p.start.length-1],p.feat.length);assert.equal(p.seg.length,7*p.feat.length);assert.equal(p.travelStart[p.travelStart.length-1],p.travel.length/6);
  assert.equal(p.layerTime.length,j.stats.layers);near(p.layerTime.reduce((a,b)=>a+b,0),j.stats.printTime,1e-6);assert.equal((j.body.join('\n').match(/^M73 L/gm)||[]).length,j.stats.layers);
  const P=[...j.body.join('\n').matchAll(/^M73 P(\d+)/gm)].map(m=>+m[1]);assert.ok(P.every((v,i)=>!i||v>=P[i-1]),'progress only goes up')});
test('every setting at both ends still makes a safe file',()=>{
  for(const s of PLOT)for(const v of s.opts?s.opts.map(o=>o[0]):[s.min,s.max]){let r;try{r=job({[s.k]:v})}catch(e){if(/too close/.test(e.message))continue;throw e}
    if(!r.j)continue;assert.ok(r.j.stats.z.down>=5||s.k==='setZ',s.k);for(const m of walk(r.j.body).moves)assert.ok(m.x>=0&&m.x<=256&&m.y>=0&&m.y<=256,s.k+' '+v)}});
test('packs into a print file Bambu Studio’s rules accept',{skip:!prof},async()=>{
  const {j}=job();assert.deepEqual(tableFaults(j.settings),[]);assert.ok([].concat(j.settings.nozzle_temperature).every(v=>+v===30));
  const got=[],e=createEngine(m=>got.push(m),async()=>{}),px={rgba:new Uint8Array(4*16*16),w:16,h:16};
  await e({t:'export',id:1,want:'3mf',thumbs:{plate:px,small:px},colour:'#FF0000',job:{text:plotText(j,configLine),settings:j.settings,stats:j.stats,P:DEFAULTS}});
  assert.equal(got[0].t,'file',got[0].message);assert.ok(got[0].bytes.length>5000);
  /* and leaves what was sliced alone: nothing yet */
  await e({t:'export',id:2,want:'gcode'});assert.equal(got[1].t,'error')});

/* ---- the holder ---- */
const inside=(p,x,y)=>{let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++)if(p[i][1]>y!==p[j][1]>y&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])c=!c;return c};
const gapTo=(p,x,y)=>Math.min(...p.map((a,i)=>{const b=p[(i+1)%p.length],dx=b[0]-a[0],dy=b[1]-a[1],t=Math.min(1,Math.max(0,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy)}));
test('holder: closed meshes, flat on the plate, the pen where the G-code expects it',()=>{
  for(const coverW of [0,46,60])for(const p of holderParts({coverW,dia:10})){assert.equal(analyse(p.pos).openEdges,0,p.name);const s=place(p.pos,{});assert.ok(s.size.every(v=>v>2&&v<90));assert.equal(parseSTL(toSTL(p.pos)).length,p.pos.length)}
  /* the pen's middle: the V's foot, 45 degrees either side, r·√2 further out; plus the tape */
  const v=holderPrisms({coverW:0}).carriage[0].p.reduce((a,q)=>q[0]===0?q[1]:a,0);for(const dia of [7,10,16])near(PENS_OUT(dia),G.tape+G.pad+v+dia/2*Math.SQRT2,1e-9)});
test('holder: the carriage slides on the rail with even play and cannot pull off',()=>{
  const h=holderPrisms({coverW:0}),rail=h.base[0].p,car=h.carriage[0].p.map(([x,y])=>[x,y+G.pad]);
  let least=9;for(const [a,b] of car.map((q,i)=>[q,car[(i+1)%car.length]]))for(let k=0;k<=20;k++){const x=a[0]+(b[0]-a[0])*k/20,y=a[1]+(b[1]-a[1])*k/20;if(y<G.pad+0.01)continue;assert.ok(!inside(rail,x,y));least=Math.min(least,gapTo(rail,x,y))}
  assert.ok(least>0.2&&least<0.5,`play ${least}`);
  /* the rail is wider at its face than the groove's mouth, by more than the play */
  const w=(p,y)=>Math.max(...p.filter(q=>Math.abs(q[1]-y)<1e-6&&Math.abs(q[0])<12).map(q=>q[0]));assert.ok(w(rail,G.pad+G.rail)-w(car,G.pad)>2)});
test('test sheet: a 100 mm square and a cross at 20, 20',()=>{const t=testSheet();near(t.w,120);assert.ok(t.strokes.some(s=>s.closed&&Math.abs(total({strokes:[s]})-400)<1e-6));assert.ok(t.strokes.some(s=>s.pts.join()==='10,20,30,20'))});
