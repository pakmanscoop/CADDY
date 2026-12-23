/* Opens the tool in headless Chromium and uses it: slicing, faces, layers, sections, the panel, saved state,
   themes, a narrow window, the saved print file, several parts and plates (copy, move, arrange, a file per
   plate), and both printer routes (through a stand-in for the desktop app, the real helper and a stand-in
   printer that also says who it is on the network).
     node test/page-check.mjs            needs `playwright` and a local three (see serve.mjs); SHOTS=dir keeps pictures */
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {inflateRawSync} from 'node:zlib';
import {createSocket} from 'node:dgram';
import {serve} from './serve.mjs';
import {fileFaults} from '../engine/studio.js';

const require=createRequire(import.meta.url);
let chromium;try{({chromium}=require('playwright'))}catch{({chromium}=createRequire(process.env.PLAYWRIGHT_DIR||'/opt/node-tools/node_modules/')('playwright'))}
const here=dirname(fileURLToPath(import.meta.url)),work=mkdtempSync(join(tmpdir(),'slicer-check-')),shots=process.env.SHOTS;
let n=0;const ok=(c,what)=>{if(!c)throw new Error('FAILED: '+what);n++;console.log('  ok  '+what)};
const near=(a,b,tol)=>Math.abs(a-b)<=tol;

function unzip(buf){const out={};let i=buf.lastIndexOf(Buffer.from([0x50,0x4b,5,6]));const cnt=buf.readUInt16LE(i+10);let p=buf.readUInt32LE(i+16);
  for(let k=0;k<cnt;k++){const method=buf.readUInt16LE(p+10),csize=buf.readUInt32LE(p+20),nl=buf.readUInt16LE(p+28),el=buf.readUInt16LE(p+30),cl=buf.readUInt16LE(p+32),lo=buf.readUInt32LE(p+42),name=buf.toString('utf8',p+46,p+46+nl);
    const ln=buf.readUInt16LE(lo+26),le=buf.readUInt16LE(lo+28),data=buf.subarray(lo+30+ln+le,lo+30+ln+le+csize);out[name]=method===8?inflateRawSync(data):Buffer.from(data);p+=46+nl+el+cl}
  return out}

/* the stand-in printer, announcing itself on a free UDP port of this machine */
const udp=await new Promise(r=>{const u=createSocket('udp4');u.bind(0,'127.0.0.1',()=>{const p=u.address().port;u.close(()=>r(p))})});
const fake=spawn('python3',[join(here,'fake_printer.py'),work,String(udp)],{stdio:['pipe','pipe','inherit']});
const fakeEvents=[];let fakeBuf='',ports=null;
fake.stdout.on('data',d=>{fakeBuf+=d;let i;while((i=fakeBuf.indexOf('\n'))>=0){const m=JSON.parse(fakeBuf.slice(0,i));fakeBuf=fakeBuf.slice(i+1);if(m.mqtt)ports=m;else fakeEvents.push(m)}});
const until=async(f,what,ms=20000)=>{const end=Date.now()+ms;for(;;){const r=await f();if(r)return r;if(Date.now()>end)throw new Error('FAILED: timed out waiting for '+what);await new Promise(r=>setTimeout(r,100))}};
await until(()=>ports,'the stand-in printer');

const s=await serve(0);ok(s.three,'a local copy of three is served');
const browser=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const errors=[];
async function open(ctxOpts={},init=null){
  const ctx=await browser.newContext({viewport:{width:1280,height:800},acceptDownloads:true,...ctxOpts});const pg=await ctx.newPage();
  pg.on('console',m=>{if(m.type()==='error')errors.push(m.text())});pg.on('pageerror',e=>errors.push('page error: '+e.message));
  if(init)await init(pg);
  await pg.goto(`http://127.0.0.1:${s.port}/`,{waitUntil:'load'});await pg.waitForFunction(()=>window.slicer&&window.slicer.state.M);
  return pg}
const settle=pg=>pg.evaluate(()=>window.slicer.settled());
const state=pg=>pg.evaluate(()=>{const x=window.slicer.state;return {mode:x.mode,layer:x.layer,sel:x.sel,inPage:x.inPage,profile:x.info.profile,P:x.S.P,panel:x.S.panel,marks:[...x.M.marks],size:x.M.pl.size,
  stats:x.stats&&{layers:x.stats.layers,grams:x.stats.grams,total:x.stats.total,mm:x.stats.mm,warn:x.stats.warn,outer:x.stats.byFeature[0].len,sparse:x.stats.byFeature[2].len,top:x.stats.byFeature[4].len}}});
const shot=async(pg,name)=>{if(shots){mkdirSync(shots,{recursive:true});await pg.screenshot({path:join(shots,name+'.png')})}};
/* a box as a binary STL file */
function boxSTL(w,d,h){const v=[[0,0,0],[w,0,0],[w,d,0],[0,d,0],[0,0,h],[w,0,h],[w,d,h],[0,d,h]],f=[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]],b=Buffer.alloc(84+f.length*50);
  b.writeUInt32LE(f.length,80);f.forEach((t,i)=>t.forEach((k,j)=>v[k].forEach((c,q)=>b.writeFloatLE(c,84+i*50+12+j*12+q*4))));return b}
/* the parts and plates as the page has them */
const scene=pg=>pg.evaluate(()=>{const x=window.slicer.state;return {plates:x.plates,now:x.plateNow,tool:x.tool,cur:x.M?x.M.id:null,grams:x.stats?x.stats.grams:0,layers:x.stats?x.stats.layers:0,warn:document.getElementById('sum').textContent,
  parts:x.parts.map(p=>({id:p.id,name:p.name,plate:p.plate,x:p.px,y:p.py,w:p.pl.size[0],d:p.pl.size[1],h:p.pl.size[2]}))}});
const apart=(l,gap)=>l.every((a,i)=>l.every((b,j)=>j<=i||a.plate!==b.plate||Math.abs(a.x-b.x)>=(a.w+b.w)/2+gap-0.011||Math.abs(a.y-b.y)>=(a.d+b.d)/2+gap-0.011));
const onBed=l=>l.every(p=>p.x-p.w/2>=3-0.011&&p.x+p.w/2<=253+0.011&&p.y-p.d/2>=3-0.011&&p.y+p.d/2<=253+0.011&&(p.x+p.w/2<=226+0.011||p.y+p.d/2<=224+0.011));
/* where a print file's G-code lays plastic: [x0, y0, x1, y1] */
function printed(text){let on=false,b=[1e9,1e9,-1e9,-1e9];
  for(const line of text.slice(text.indexOf('; EXECUTABLE_BLOCK_START')).split('\n')){if(line==='; CHANGE_LAYER')on=true;if(line.startsWith('; filament end gcode')||line.startsWith('; MACHINE_END'))on=false;if(!on)continue;
    const m=/^G1 X(-?[\d.]+) Y(-?[\d.]+) (?:Z-?[\d.]+ )?E(-?[\d.]+)/.exec(line);if(!m||+m[3]<=0)continue;b=[Math.min(b[0],+m[1]),Math.min(b[1],+m[2]),Math.max(b[2],+m[1]),Math.max(b[3],+m[2])]}
  return b}
const setRange=(pg,id,v)=>pg.evaluate(([id,v])=>{const r=document.getElementById(id);r.value=v;r.dispatchEvent(new Event('input',{bubbles:true}));r.dispatchEvent(new Event('change',{bubbles:true}))},[id,v]);

try{
  /* ---- 1. first load ---- */
  let pg=await open();await settle(pg);await pg.waitForTimeout(500);
  let a=await state(pg);
  ok(a.profile===true&&!a.inPage,'the A1 profile loads and slicing runs in a worker');
  ok(a.stats.layers===120&&a.stats.warn.length===0,'sample block: 24 mm at 0.2 mm gives 120 layers, no warnings');
  ok(near(a.stats.grams,9.1,0.6),`sample block uses about 9 g (${a.stats.grams.toFixed(2)} g)`);
  ok(await pg.evaluate(()=>document.getElementById('corner').textContent)==='mm · Z up','corner label reads mm · Z up');
  await shot(pg,'01-model');
  /* ---- 2. pick a face, open it ---- */
  await pg.mouse.click(600,470);
  ok((await pg.evaluate(()=>document.getElementById('fn').textContent))==='Face 4 · Front · 942 mm²','clicking the front face selects it: 40 × 24 less the 6 × 6 chamfer corner is 942 mm²');
  await pg.keyboard.press('o');await settle(pg);let b=await state(pg);
  ok(b.marks.length===1&&b.marks[0][1]==='open','O marks the selected face open');
  ok(b.stats.outer<a.stats.outer-4000&&b.stats.grams<a.stats.grams,`the open face loses its wall (outer wall ${Math.round(a.stats.outer)} to ${Math.round(b.stats.outer)} mm)`);
  ok(await pg.evaluate(()=>document.querySelectorAll('#tree [data-face]').length)===1,'the open face is listed in the navigator');
  await shot(pg,'02-open-face');
  /* ---- 3. preview, layers ---- */
  await pg.keyboard.press('Escape');await pg.keyboard.press('r');
  ok((await state(pg)).mode==='preview'&&await pg.evaluate(()=>!document.getElementById('s-layer').hidden),'R shows the toolpaths and the layer strip');
  await setRange(pg,'lr',60);
  ok((await pg.evaluate(()=>document.getElementById('ln').textContent)).startsWith('Layer 60/120 · Z 12.00'),'the layer slider reads layer 60 at Z 12.00');
  await pg.click('#lone');await pg.keyboard.press('ArrowUp');ok((await state(pg)).layer===60,'arrow up steps one layer');await shot(pg,'03-single-layer');await pg.click('#lone');
  /* ---- 4. section ---- */
  await pg.click('#tbar [data-ax=x]');
  ok(await pg.evaluate(()=>!document.getElementById('s-sec').hidden&&document.getElementById('sv').value==='128.0'),'section X starts at the middle of the part (128.0)');
  await setRange(pg,'sr',120);await shot(pg,'04-section');await pg.click('#sflip');await pg.click('#soff');
  ok(await pg.evaluate(()=>document.getElementById('s-sec').hidden),'section turns off');
  for(const k of ['f','h','e','e','d','d','t','t','r'])await pg.keyboard.press(k);
  /* ---- 5. panel and settings ---- */
  await pg.keyboard.press('p');ok(await pg.evaluate(()=>getComputedStyle(document.getElementById('side')).display)==='block','P opens the details panel');
  await pg.evaluate(()=>document.querySelectorAll('#groups details').forEach(d=>d.open=true));
  await setRange(pg,'r-layerHeight',0.1);await settle(pg);let c=await state(pg);
  ok(c.stats.layers===239&&await pg.evaluate(()=>document.getElementById('n-layerHeight').value)==='0.10','layer height 0.1 mm gives 239 layers (a 0.2 mm first layer, then 238 of 0.1) and the number box follows');
  await setRange(pg,'r-layerHeight',0.2);
  await setRange(pg,'r-cellX',4);await setRange(pg,'r-cellZ',16);await settle(pg);let d=await state(pg);
  ok(d.P.cellX===4&&d.P.cellY===8&&d.P.cellZ===16&&d.stats.sparse>b.stats.sparse*1.15,`cell X 4 mm, Z 16 mm: more infill (${Math.round(b.stats.sparse)} to ${Math.round(d.stats.sparse)} mm)`);
  const dens0=+await pg.evaluate(()=>document.getElementById('n-density').value),half=Math.round(dens0/2);await setRange(pg,'r-density',half);await settle(pg);let e=await state(pg);
  const dens1=+await pg.evaluate(()=>document.getElementById('n-density').value);
  ok(near(dens1,half,1)&&near(e.P.cellX/4,dens0/half,0.15)&&near(e.P.cellZ/e.P.cellX,4,0.1),`density ${dens0} % set to ${half} %: the cells grow in proportion (X ${e.P.cellX}, Y ${e.P.cellY}, Z ${e.P.cellZ} mm)`);
  await pg.selectOption('#c-pattern','grid');await settle(pg);ok((await state(pg)).P.pattern==='grid','pattern changes to grid');
  await setRange(pg,'r-m-sz',50);await settle(pg);let f=await state(pg);
  ok(near(f.size[2],12,0.01)&&near(f.size[0],20,0.01)&&f.stats.layers===60,'scale 50 % with the lock on halves all three sizes: 60 layers');
  await pg.click('#b-lock');await setRange(pg,'r-m-sx',100);await settle(pg);f=await state(pg);
  ok(near(f.size[0],40,0.01)&&near(f.size[1],15,0.01),'with the lock off only X changes');
  await setRange(pg,'r-m-px',250);await settle(pg);f=await state(pg);
  ok(f.stats.warn.includes('outside the plate')&&await pg.evaluate(()=>document.getElementById('b-save').disabled&&/outside the plate/i.test(document.getElementById('sum').textContent)),'a part pushed off the plate is flagged and cannot be saved');
  await pg.click('#b-mreset');await settle(pg);await shot(pg,'05-panel');
  /* ---- 6. reload keeps the job ---- */
  await pg.waitForTimeout(600);await pg.reload({waitUntil:'load'});await pg.waitForFunction(()=>window.slicer&&window.slicer.state.M&&window.slicer.state.stats);await settle(pg);let g=await state(pg);
  ok(g.P.pattern==='grid'&&g.marks.length===1&&g.panel.open===true&&near(g.P.cellZ,e.P.cellZ,1e-9),'after a reload the settings, the open face and the panel are back');
  /* ---- 7. the print file ---- */
  const [dl]=await Promise.all([pg.waitForEvent('download'),pg.click('#b-save')]);const file=join(work,'saved.3mf');await dl.saveAs(file);
  ok(dl.suggestedFilename()==='Sample block.gcode.3mf','save offers "Sample block.gcode.3mf"');
  const z=unzip(readFileSync(file)),gcode=z['Metadata/plate_1.gcode'];
  ok(['[Content_Types].xml','_rels/.rels','3D/3dmodel.model','Metadata/plate_1.gcode','Metadata/plate_1.gcode.md5','Metadata/model_settings.config','Metadata/slice_info.config','Metadata/project_settings.config','Metadata/plate_1.json','Metadata/plate_1.png','Metadata/plate_1_small.png'].every(k=>z[k]&&z[k].length),'the file holds the model, G-code, settings and pictures');
  ok(z['Metadata/plate_1.gcode.md5'].toString()===createHash('md5').update(gcode).digest('hex').toUpperCase(),'its checksum matches the G-code inside');
  const text=gcode.toString(),layersIn=(text.match(/^; CHANGE_LAYER$/gm)||[]).length;
  ok(layersIn===g.stats.layers&&text.includes('; total layer number: '+g.stats.layers)&&/^M73 P100 R0$/m.test(text),`the G-code has ${layersIn} layer changes, the layer count header and ends at 100 %`);
  ok(!/\{[a-z_]+[^}\n]*\}/.test(text.slice(text.indexOf('; EXECUTABLE_BLOCK_START')))&&text.includes('; MACHINE_START_GCODE_END'),'no unfilled placeholders are left in the printer start and end code');
  const png=z['Metadata/plate_1.png'];ok(png.readUInt32BE(16)===512&&png.readUInt32BE(20)===512&&png.length>2000,'the plate picture is a real 512 px image');
  const ps=JSON.parse(z['Metadata/project_settings.config']);ok(ps.printer_model==='Bambu Lab A1'&&ps.sparse_infill_pattern!==undefined&&Array.isArray(ps.filament_type),'the settings name the Bambu Lab A1');
  /* ---- 8. dark theme, narrow window ---- */
  await pg.emulateMedia({colorScheme:'dark'});await pg.waitForTimeout(300);await shot(pg,'06-dark');
  await pg.setViewportSize({width:700,height:900});await pg.waitForTimeout(300);
  ok(await pg.evaluate(()=>{const v=document.getElementById('view').getBoundingClientRect(),s=document.getElementById('side').getBoundingClientRect();return Math.abs(v.height-540)<2&&s.top>=v.bottom-1&&getComputedStyle(document.getElementById('grip')).display==='none'}),'below 860 px the view takes 60 % of the height and the panel sits under it');
  await shot(pg,'07-narrow');await pg.context().close();

  /* ---- 9. several parts: copy, move, arrange, plates ---- */
  pg=await open();await settle(pg);const one=(await scene(pg)).grams;
  await pg.keyboard.press('n');await settle(pg);let m=await scene(pg);
  ok(m.parts.length===2&&m.plates===1&&m.cur===m.parts[1].id&&apart(m.parts,6)&&onBed(m.parts),'N copies the part in hand and sets the copy down beside it, 6 mm clear');
  ok(near(m.grams,2*one,0.05)&&m.layers===120&&m.warn==='',`two parts on the plate use twice the filament (${m.grams.toFixed(2)} g)`);
  ok(await pg.evaluate(()=>document.querySelectorAll('#tree [data-part]').length)===2,'both parts are listed in the navigator');
  /* the move tool: drag with the pointer, nudge with the arrows */
  await pg.keyboard.press('m');await pg.keyboard.press('f');await pg.waitForTimeout(200);
  ok((await scene(pg)).tool==='move'&&await pg.evaluate(()=>!document.getElementById('s-move').hidden&&/^Sample block · X [\d.]+ · Y [\d.]+$/.test(document.getElementById('mn').textContent)),'M turns the move tool on and its strip reads the part and where it stands');
  const before=m.parts[1];await pg.mouse.move(640,400);await pg.mouse.down();for(let i=1;i<=8;i++)await pg.mouse.move(640+i*12,400+i*3);await pg.mouse.up();await settle(pg);m=await scene(pg);
  const after=m.parts[1],far=Math.hypot(after.x-before.x,after.y-before.y);
  ok(m.cur===after.id&&far>4&&near(m.parts[0].x,128,1e-9)&&near(m.grams,2*one,0.05),`dragging a part slides it over the plate (${far.toFixed(1)} mm) and the print follows`);
  await pg.keyboard.press('ArrowRight');await pg.keyboard.press('Shift+ArrowUp');await settle(pg);let m2=await scene(pg);
  ok(near(m2.parts[1].x,after.x+1,1e-6)&&near(m2.parts[1].y,after.y+10,1e-6),'the arrows nudge it 1 mm, with Shift 10 mm');
  await shot(pg,'09-move');
  /* one part set on top of the other is flagged, and Arrange sorts it out */
  await pg.evaluate(()=>{const s=window.slicer,[a,b]=s.state.parts;s.moved(b.id,0,0,'start');s.moved(b.id,a.px-b.px+5,a.py-b.py,'move');s.moved(b.id,a.px-b.px+5,a.py-b.py,'end')});await settle(pg);m=await scene(pg);
  ok(/Parts overlap/.test(m.warn)&&!apart(m.parts,0)&&await pg.evaluate(()=>{const c=document.getElementById('corner');return c.textContent==='Parts overlap'&&c.classList.contains('warn')}),'parts standing in each other are flagged, in the summary and in the corner of the view');
  await pg.keyboard.press('a');const said=await pg.evaluate(()=>document.getElementById('corner').textContent);await settle(pg);m=await scene(pg);
  ok(m.warn===''&&apart(m.parts,6)&&onBed(m.parts)&&near((m.parts[0].x+m.parts[1].x)/2,128,0.02)&&said==='2 parts on 1 plate','A arranges them: apart, and the pair in the middle of the plate');
  /* a plate's worth and more */
  await pg.keyboard.press('Escape');ok((await scene(pg)).tool!=='move','Esc puts the move tool down');
  await pg.evaluate(()=>{for(let i=0;i<38;i++)window.slicer.copyPart()});await pg.keyboard.press('a');const t0=Date.now();await settle(pg);m=await scene(pg);const took=Date.now()-t0;
  const per=[0,1].map(k=>m.parts.filter(p=>p.plate===k).length);
  ok(m.parts.length===40&&m.plates===2&&per[0]+per[1]===40&&per[0]>per[1]&&apart(m.parts,6)&&onBed(m.parts),`forty parts arrange onto two plates (${per[0]} and ${per[1]}), all apart, inside the plate and clear of the nozzle check corner`);
  ok(near(m.grams,per[m.now]*one,per[m.now]*0.03),`the plate in use is sliced with its ${per[m.now]} parts (${m.grams.toFixed(1)} g, ${(took/1000).toFixed(1)} s)`);
  await pg.keyboard.press('h');await pg.waitForTimeout(300);await shot(pg,'10-plates');
  /* the other plate */
  await pg.evaluate(()=>{const s=window.slicer;s.take(s.state.parts.find(p=>p.plate===1))});await settle(pg);m=await scene(pg);
  ok(m.now===1&&near(m.grams,per[1]*one,per[1]*0.03)&&await pg.evaluate(n=>document.getElementById('stats').textContent.includes(`Plate2 of 2 · ${n} parts`),per[1]),`taking a part on plate 2 makes it the plate in use: ${per[1]} parts`);
  await pg.keyboard.press('r');await pg.waitForTimeout(300);await shot(pg,'11-plate-2-preview');await pg.keyboard.press('r');
  /* one print file per plate */
  const got=[];pg.on('download',d=>got.push(d));await pg.keyboard.press('Control+Shift+S');await until(()=>got.length===2,'two print files',120000);
  const names=got.map(d=>d.suggestedFilename());
  ok(names[0]===`Sample block and ${per[0]-1} more - plate 1.gcode.3mf`&&names[1]===`Sample block and ${per[1]-1} more - plate 2.gcode.3mf`,'Ctrl+Shift+S saves one print file per plate, named by plate');
  for(let k=0;k<2;k++){const f=join(work,`plate${k}.3mf`);await got[k].saveAs(f);const zz=unzip(readFileSync(f)),gc=zz['Metadata/plate_1.gcode'].toString(),pb=printed(gc),l=m.parts.filter(p=>p.plate===k);
    const want=[Math.min(...l.map(p=>p.x-p.w/2)),Math.min(...l.map(p=>p.y-p.d/2)),Math.max(...l.map(p=>p.x+p.w/2)),Math.max(...l.map(p=>p.y+p.d/2))];
    ok(pb.every((v,i)=>near(v,want[i],0.6))&&pb[0]>=0&&pb[2]<=256,`plate ${k+1}'s file prints on its own plate, where its parts stand (X ${pb[0].toFixed(1)} to ${pb[2].toFixed(1)}, Y ${pb[1].toFixed(1)} to ${pb[3].toFixed(1)})`);
    ok(JSON.parse(zz['Metadata/plate_1.json']).bbox_objects.length===l.length&&zz['Metadata/plate_1.gcode.md5'].toString()===createHash('md5').update(zz['Metadata/plate_1.gcode']).digest('hex').toUpperCase(),`and lists its ${l.length} parts`)}
  ok((await scene(pg)).now===1,'afterwards the plate in use is the one it was');
  /* reload */
  await pg.waitForTimeout(700);await pg.reload({waitUntil:'load'});await pg.waitForFunction(()=>window.slicer&&window.slicer.state.M&&window.slicer.state.stats);await settle(pg);m2=await scene(pg);
  ok(m2.parts.length===40&&m2.plates===2&&m2.now===1&&m2.parts.every((p,i)=>p.plate===m.parts[i].plate&&near(p.x,m.parts[i].x,1e-6)&&near(p.y,m.parts[i].y,1e-6)),'after a reload every part is back on its plate, and so is the plate in use');
  /* removing */
  await pg.keyboard.press('Delete');await settle(pg);m=await scene(pg);ok(m.parts.length===39&&m.now===1&&m.cur!==null,'Delete removes the part in hand and takes the next on its plate');
  await pg.evaluate(()=>{const s=window.slicer;for(const p of s.state.parts.filter(p=>p.plate===1))s.removePart(p)});await settle(pg);m=await scene(pg);
  ok(m.plates===1&&m.now===0&&m.parts.length===per[0],'a plate left empty is closed');
  await pg.context().close();
  /* ---- 10. files: several at once, a tall and a short part, an empty plate ---- */
  pg=await open();await settle(pg);
  await pg.setInputFiles('#file',[{name:'Plate A.stl',mimeType:'model/stl',buffer:boxSTL(30,20,10)},{name:'Post B.STL',mimeType:'model/stl',buffer:boxSTL(10,10,40)}]);
  await pg.waitForFunction(()=>window.slicer.state.parts.length===2&&window.slicer.state.parts[0].name==='Plate A');await settle(pg);m=await scene(pg);
  ok(m.parts.map(p=>p.name).join()==='Plate A,Post B'&&near(m.parts[0].w,30,1e-3)&&near(m.parts[1].h,40,1e-3)&&apart(m.parts,6)&&onBed(m.parts),'two STL files opened together: the sample block makes way and both stand apart on the plate');
  ok(m.layers===200&&m.warn==='','the plate is sliced to the taller part: 200 layers');
  const [dl2]=await Promise.all([pg.waitForEvent('download'),pg.click('#b-save')]);ok(dl2.suggestedFilename()==='Plate A and 1 more.gcode.3mf','with one plate the file is named for its parts only');
  await pg.keyboard.press('Delete');await pg.keyboard.press('Delete');await settle(pg);
  ok(await pg.evaluate(()=>{const x=window.slicer.state;return x.parts.length===0&&!x.M&&!x.stats&&document.getElementById('b-save').disabled&&document.getElementById('t-name').textContent==='No part'}),'with every part removed the plate is empty and nothing can be saved');
  await pg.waitForTimeout(700);await pg.reload({waitUntil:'load'});await pg.waitForFunction(()=>window.slicer&&window.slicer.state.jobId>0);await settle(pg);
  ok(await pg.evaluate(()=>window.slicer.state.parts.length===0),'an emptied plate stays empty after a reload');
  await pg.setInputFiles('#file',[{name:'Plate A.stl',mimeType:'model/stl',buffer:boxSTL(30,20,10)}]);await pg.waitForFunction(()=>window.slicer.state.parts.length===1);await settle(pg);m=await scene(pg);
  ok(m.layers===50&&near(m.parts[0].x,128,1e-6)&&near(m.parts[0].y,128,1e-6),'a file opened onto the empty plate stands in the middle');
  await pg.context().close();

  /* ---- 11. the pen plotter ---- */
  {let pg;pg=await open();await settle(pg);const parts0=await state(pg);
  const drop=(name,text,type='')=>pg.setInputFiles('#file',{name,mimeType:type||'text/plain',buffer:Buffer.from(text)});
  const plotted=()=>pg.evaluate(()=>{const p=window.slicer.plot,j=p.job;return {on:p.on,place:{...p.S.place},stats:j&&j.stats,text:document.getElementById('ln').textContent,stats2:document.getElementById('stats').textContent,sum:document.getElementById('sum').textContent,rows:[...document.querySelectorAll('#tree [data-pen]')].map(r=>r.dataset.pen)}});
  await drop('Rings.svg','<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" width="120mm" height="80mm"><circle cx="40" cy="40" r="30" fill="none" stroke="#d81e5b"/><circle cx="80" cy="40" r="30" fill="none" stroke="#1a1814"/></svg>');
  await pg.waitForFunction(()=>window.slicer.plot.on&&window.slicer.plot.job);await pg.waitForTimeout(500);let w=await plotted();
  ok(near(w.stats.ink,2*2*Math.PI*30,0.6)&&w.stats.strokes===2&&w.rows.join()==='#d81e5b,#1a1814','dropping an SVG opens the plotter: two rings at their real size, a pen for each colour');
  ok(await pg.evaluate(()=>['b-move','b-arr','b-prev','lone'].every(i=>!document.getElementById(i).offsetWidth)&&document.getElementById('b-plot').getAttribute('aria-pressed')==='true'),'the tools for parts step aside');await shot(pg,'10-plot');
  await pg.keyboard.press('ArrowRight');await pg.waitForFunction(x=>window.slicer.plot.job.stats.bounds[0]>x+0.9,w.stats.bounds[0]);ok(true,'an arrow key moves the drawing 1 mm');
  const at=await pg.evaluate(()=>{const j=window.slicer.plot.job.stats.bounds;return [j[0],j[1],j[2],j[3]]}),mid=await pg.evaluate(()=>{const c=document.querySelector('#view canvas').getBoundingClientRect();for(let y=c.top+150;y<c.bottom-150;y+=12)for(let x=c.left+200;x<c.right-200;x+=12)if(!document.elementFromPoint(x,y).closest('.h-ov')){return [c.left+c.width/2,c.top+c.height/2]}});
  await pg.mouse.move(mid[0],mid[1]);await pg.mouse.down();await pg.mouse.move(mid[0]+30,mid[1],{steps:4});await pg.mouse.up();await pg.waitForTimeout(300);
  w=await plotted();ok(Math.hypot(w.stats.bounds[0]-at[0],w.stats.bounds[1]-at[1])>3&&near(w.stats.bounds[2]-w.stats.bounds[0],at[2]-at[0],0.01),'dragging the drawing slides it over the paper');
  await pg.click('#tree [data-pen="#d81e5b"] .eye');await pg.waitForFunction(()=>window.slicer.plot.job.stats.strokes===1);ok(true,'a pen left out is not drawn');await pg.click('#tree [data-pen="#d81e5b"] .eye');
  await setRange(pg,'lr',1);ok(/^5\d? % · #d81e5b/.test((await plotted()).text)||/#d81e5b/.test((await plotted()).text),'the slider runs through the drawing: '+(await plotted()).text);
  const [pd]=await Promise.all([pg.waitForEvent('download'),pg.click('#b-save')]);const pz=unzip(readFileSync(await pd.path())),pgc=pz['Metadata/plate_1.gcode'].toString();
  ok(pd.suggestedFilename()==='Rings - pen plot.gcode.3mf'&&fileFaults(pz).length===0,'the plot saves as a print file that passes Bambu Studio’s own rules');
  ok(!/^M10[49] S[1-9]/m.test(pgc)&&!/^G1 .*E/m.test(pgc)&&(pgc.match(/^M400 U1/gm)||[]).length===2,'it never heats or feeds, and stops once for each pen');
  ok(pz['Metadata/plate_1.png'].length>1000,'its picture is drawn for the printer’s screen');
  await drop('Plate.dxf','0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n4\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nLINE\n8\nCUT\n10\n0\n20\n0\n11\n400\n21\n0\n0\nLINE\n8\nFOLD\n10\n0\n20\n0\n11\n0\n21\n100\n0\nENDSEC\n0\nEOF\n');
  await pg.waitForFunction(()=>window.slicer.plot.src.name==='Plate');await pg.waitForTimeout(300);w=await plotted();ok(w.place.w<=256&&w.stats.bounds[2]<=256&&!w.sum,'a DXF wider than the reach comes in smaller, whole');
  await pg.evaluate(()=>window.slicer.plot.setK('penBy','layer'));await pg.waitForTimeout(200);ok((await plotted()).rows.join()==='CUT,FOLD','a pen for each layer');
  /* a picture: left half black */
  const png=await pg.evaluate(()=>{const c=document.createElement('canvas');c.width=60;c.height=40;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,60,40);x.fillStyle='#000';x.fillRect(0,0,30,40);return c.toDataURL('image/png').split(',')[1]});
  await pg.setInputFiles('#file',{name:'Half.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});await pg.waitForFunction(()=>window.slicer.plot.src.name==='Half');await pg.waitForTimeout(500);
  w=await plotted();ok(w.stats.strokes>50&&near((w.stats.bounds[2]-w.stats.bounds[0])/w.place.w,0.5,0.03),'a picture becomes hatching where it is dark');await shot(pg,'10-plot-picture');
  await drop('Bad.svg','<svg xmlns="http://www.w3.org/2000/svg"><text>hi</text></svg>');await pg.waitForTimeout(300);ok((await pg.evaluate(()=>document.getElementById('corner').textContent))!=='mm · Z up'&&(await pg.evaluate(()=>window.slicer.plot.src.name))==='Half','a drawing with only text in it says so and changes nothing: '+await pg.evaluate(()=>document.getElementById('corner').textContent));
  await pg.waitForTimeout(400);await pg.reload();await pg.waitForFunction(()=>window.slicer&&window.slicer.plot.on&&window.slicer.plot.job&&window.slicer.plot.job.settings);ok((await pg.evaluate(()=>window.slicer.plot.src.name))==='Half','a reload brings the plot back');
  await pg.keyboard.press('w');await settle(pg);await pg.waitForFunction(()=>window.slicer.state.stats);const after=await state(pg);
  ok(after.stats.layers===parts0.stats.layers&&near(after.stats.total,parts0.stats.total,1e-6)&&after.mode==='model','W goes back to the parts, sliced as before');
  await pg.keyboard.press('w');await pg.waitForTimeout(200);await pg.evaluate(()=>document.getElementById('h-add').click());await pg.waitForFunction(()=>!window.slicer.plot.on&&window.slicer.state.parts.length===2);await settle(pg);await pg.waitForFunction(()=>window.slicer.state.stats);
  const hs=await scene(pg);ok(hs.parts.map(p=>p.name).join()==='Pen holder base,Pen holder carriage'&&hs.warn===''&&hs.grams>5&&hs.grams<25,`the pen holder lands on the plate ready to print (${hs.grams.toFixed(1)} g)`);await shot(pg,'10-holder');await pg.context().close();}

  /* ---- 12. as the desktop app: Bambu Connect, then direct to the stand-in printer ---- */
  const home=join(work,'home'),tmp=join(work,'tmp');mkdirSync(home);mkdirSync(tmp);const ran=[],procs=new Map();
  pg=await open({},async pg=>{
    await pg.exposeFunction('__fsWrite',(p,b64)=>{mkdirSync(dirname(p),{recursive:true});writeFileSync(p,Buffer.from(b64,'base64'))});
    await pg.exposeFunction('__fsMkdir',p=>{mkdirSync(p,{recursive:true})});
    await pg.exposeFunction('__fsExists',p=>existsSync(p));
    await pg.exposeFunction('__fsRm',p=>{rmSync(p,{force:true})});
    await pg.exposeFunction('__spawn',(id,cmd,args)=>{ran.push([cmd,...args]);
      if(cmd!=='python3'){setTimeout(()=>pg.evaluate(id=>window.__proc(id,'exit',0),id).catch(()=>{}),20);return}
      const p=spawn('python3',args,{stdio:['pipe','pipe','pipe']});procs.set(id,p);
      p.stdout.on('data',d=>pg.evaluate(([id,d])=>window.__proc(id,'out',d),[id,d.toString()]).catch(()=>{}));
      p.on('exit',code=>pg.evaluate(([id,c])=>window.__proc(id,'exit',c),[id,code]).catch(()=>{}))});
    await pg.exposeFunction('__stdin',(id,text)=>{const p=procs.get(id);if(p)p.stdin.write(text)});
    await pg.exposeFunction('__kill',id=>{const p=procs.get(id);if(p)p.kill()});
    await pg.addInitScript(([home,tmp,ports])=>{
      localStorage.setItem('hash-slicer-1-printer',JSON.stringify({how:'connect',code:'12345678',mqttPort:ports.mqtt,ftpPort:ports.ftp,findPorts:[ports.udp],timelapse:true}));
      const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)},L=new Map();let n=0;
      window.__proc=(id,ev,v)=>{const l=L.get(id);if(l)(l[ev]||[]).forEach(f=>f(v,null))};
      const desktop={install:{state:async()=>'installed'},app:{dock:{setIcon:async u=>{window.__icon=u;return {written:true}}}},
        os:{platform:async()=>'darwin',homedir:async()=>home,tmpdir:async()=>tmp},
        fs:{writeFile:(p,d)=>window.__fsWrite(p,b64(typeof d==='string'?new TextEncoder().encode(d):d)),mkdir:p=>window.__fsMkdir(p),exists:p=>window.__fsExists(p),rm:p=>window.__fsRm(p)},
        shell:{showItemInFolder:async p=>{window.__shown=p}},
        childProcess:{spawn(cmd,args){const id=++n,l={out:[],exit:[],error:[]};L.set(id,l);window.__spawn(id,cmd,args);
          return {pid:Promise.resolve(id),stdout:{on:(e,f)=>l.out.push(f)},stderr:{on(){}},stdin:{write:t=>window.__stdin(id,t),end:async()=>{}},on:(e,f)=>(l[e==='close'?'exit':e]||[]).push(f),kill:()=>window.__kill(id)}}}};
      window.claude={use:async name=>name==='desktop'?desktop:null}},[home,tmp,{...ports,udp}])});
  await settle(pg);await pg.keyboard.press('p');await pg.waitForFunction(()=>document.getElementById('p-go').textContent==='Send to Bambu Connect');
  ok(await pg.evaluate(()=>typeof window.__icon==='string'&&window.__icon.startsWith('data:image/png')),'in the app window the page sets its own icon');
  await pg.click('#p-go');await pg.waitForFunction(()=>/Bambu Connect/.test(document.getElementById('p-msg').textContent));
  const sentFile=join(home,'Documents','Slicer A1','Sample block.gcode.3mf'),openCmd=ran.find(r=>r[0]==='open');
  ok(existsSync(sentFile)&&openCmd&&openCmd[1]===`bambu-connect://import-file?path=${encodeURIComponent(sentFile)}&name=Sample%20block&version=1.0.0`,'Bambu Connect: the file is written to Documents and handed over by its import link');
  ok(await pg.evaluate(()=>/Bambu ConnectNot seen in Applications/.test(document.getElementById('p-st').textContent)),'the Printer block says when Bambu Connect is not on this computer');
  /* direct: the helper starts by itself and hears the printer, so only the access code was ever typed */
  await pg.selectOption('#p-how','lan');
  await pg.waitForFunction(()=>document.getElementById('p-host').value==='127.0.0.1'&&document.getElementById('p-serial').value==='0309TEST0000001',null,{timeout:20000});
  ok(await pg.evaluate(()=>{const t=document.getElementById('p-st').textContent;return /HelperReady/.test(t)&&/PrinterA1 · Bench A1 · 127\.0\.0\.1/.test(t)&&/Access codeSet/.test(t)}),'direct: the printer is found on the network and its address and serial number fill themselves in');
  await pg.waitForFunction(()=>!document.getElementById('p-find').disabled&&document.getElementById('p-find').textContent==='Find printer');
  await pg.evaluate(()=>{document.getElementById('p-lan').open=true;document.getElementById('p-st').scrollIntoView()});await shot(pg,'08-printer-found');
  await pg.click('#p-link');
  await pg.waitForFunction(()=>/Idle/.test(document.getElementById('p-st').textContent),null,{timeout:20000});
  ok(await pg.evaluate(()=>/Nozzle25/.test(document.getElementById('p-st').textContent)&&/Bed23/.test(document.getElementById('p-st').textContent)&&!document.getElementById('p-jog').hidden),'direct: connects through the helper and shows the printer state and temperatures');
  ok(!JSON.stringify(ran).includes('12345678'),'the access code is not on any command line');
  await pg.click('#p-jog [data-ax=Z][data-s="1"]');
  const jog=await until(()=>fakeEvents.find(m=>m.ev==='publish'&&m.msg.print&&m.msg.print.command==='gcode_line'),'the jog');
  ok(jog.msg.print.param.includes('G91 \nG1 Z10.0 F900\n')&&jog.msg.print.param.includes('M211 X1 Y1 Z1'),'Z+ sends a 10 mm relative move with the soft limits on');
  await pg.click('#p-go');
  const stored=await until(()=>fakeEvents.find(m=>m.ev==='stored'),'the upload',60000),job=await until(()=>fakeEvents.find(m=>m.ev==='publish'&&m.msg.print&&m.msg.print.command==='project_file'),'the print request');
  ok(stored.name==='Sample block.gcode.3mf'&&stored.md5===createHash('md5').update(readFileSync(join(work,'Sample block.gcode.3mf'))).digest('hex')&&stored.bytes>50000,`direct: the print file reaches the printer whole (${stored.bytes} bytes)`);
  ok(job.msg.print.url==='ftp:///Sample block.gcode.3mf'&&job.msg.print.subtask_name==='Sample block'&&job.msg.print.timelapse===true&&job.msg.print.bed_type==='textured_plate'&&job.msg.print.use_ams===false,'direct: the print is started with the chosen options');
  await pg.waitForFunction(()=>/Preparing/.test(document.getElementById('p-st').textContent));
  ok(await pg.evaluate(()=>document.getElementById('p-go').disabled&&!document.getElementById('p-stop').disabled&&document.querySelector('#p-jog [data-ax]').disabled),'while it prints, Print and the jog buttons are off and Stop is on');
  await pg.click('#p-stop');await pg.waitForTimeout(150);ok(!fakeEvents.some(m=>m.ev==='publish'&&m.msg.print&&m.msg.print.command==='stop'),'one press on Stop only arms it');
  await pg.click('#p-stop');await until(()=>fakeEvents.find(m=>m.ev==='publish'&&m.msg.print&&m.msg.print.command==='stop'),'the stop');ok(true,'the second press stops the print');
  await shot(pg,'08-printer-linked');await pg.click('#p-link');await pg.waitForTimeout(300);await pg.context().close();
  ok(errors.length===0,'no console errors'+(errors.length?': '+errors.slice(0,3).join(' | '):''));
  console.log(n+' checks passed');
}finally{await browser.close();s.server.close();fake.kill();rmSync(work,{recursive:true,force:true})}
