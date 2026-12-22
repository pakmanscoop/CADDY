/* Opens the tool in headless Chromium and uses it: slicing, faces, layers, sections, the panel, saved state,
   themes, a narrow window, the saved print file, and both printer routes (through a stand-in for the desktop
   app, the real helper and a stand-in printer).
     node test/page-check.mjs            needs `playwright` and a local three (see serve.mjs); SHOTS=dir keeps pictures */
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {inflateRawSync} from 'node:zlib';
import {serve} from './serve.mjs';

const require=createRequire(import.meta.url);
let chromium;try{({chromium}=require('playwright'))}catch{({chromium}=createRequire(process.env.PLAYWRIGHT_DIR||'/opt/node-tools/node_modules/')('playwright'))}
const here=dirname(fileURLToPath(import.meta.url)),work=mkdtempSync(join(tmpdir(),'slicer-check-')),shots=process.env.SHOTS;
let n=0;const ok=(c,what)=>{if(!c)throw new Error('FAILED: '+what);n++;console.log('  ok  '+what)};
const near=(a,b,tol)=>Math.abs(a-b)<=tol;

function unzip(buf){const out={};let i=buf.lastIndexOf(Buffer.from([0x50,0x4b,5,6]));const cnt=buf.readUInt16LE(i+10);let p=buf.readUInt32LE(i+16);
  for(let k=0;k<cnt;k++){const method=buf.readUInt16LE(p+10),csize=buf.readUInt32LE(p+20),nl=buf.readUInt16LE(p+28),el=buf.readUInt16LE(p+30),cl=buf.readUInt16LE(p+32),lo=buf.readUInt32LE(p+42),name=buf.toString('utf8',p+46,p+46+nl);
    const ln=buf.readUInt16LE(lo+26),le=buf.readUInt16LE(lo+28),data=buf.subarray(lo+30+ln+le,lo+30+ln+le+csize);out[name]=method===8?inflateRawSync(data):Buffer.from(data);p+=46+nl+el+cl}
  return out}

/* the stand-in printer */
const fake=spawn('python3',[join(here,'fake_printer.py'),work],{stdio:['pipe','pipe','inherit']});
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

  /* ---- 9. as the desktop app: Bambu Connect, then direct to the stand-in printer ---- */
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
      localStorage.setItem('hash-slicer-1-printer',JSON.stringify({how:'connect',host:'127.0.0.1',serial:'0309TEST0000001',code:'12345678',mqttPort:ports.mqtt,ftpPort:ports.ftp,timelapse:true}));
      const b64=u=>{let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)},L=new Map();let n=0;
      window.__proc=(id,ev,v)=>{const l=L.get(id);if(l)(l[ev]||[]).forEach(f=>f(v,null))};
      const desktop={install:{state:async()=>'installed'},app:{dock:{setIcon:async u=>{window.__icon=u;return {written:true}}}},
        os:{platform:async()=>'darwin',homedir:async()=>home,tmpdir:async()=>tmp},
        fs:{writeFile:(p,d)=>window.__fsWrite(p,b64(typeof d==='string'?new TextEncoder().encode(d):d)),mkdir:p=>window.__fsMkdir(p),exists:p=>window.__fsExists(p),rm:p=>window.__fsRm(p)},
        shell:{showItemInFolder:async p=>{window.__shown=p}},
        childProcess:{spawn(cmd,args){const id=++n,l={out:[],exit:[],error:[]};L.set(id,l);window.__spawn(id,cmd,args);
          return {pid:Promise.resolve(id),stdout:{on:(e,f)=>l.out.push(f)},stderr:{on(){}},stdin:{write:t=>window.__stdin(id,t),end:async()=>{}},on:(e,f)=>(l[e==='close'?'exit':e]||[]).push(f),kill:()=>window.__kill(id)}}}};
      window.claude={use:async name=>name==='desktop'?desktop:null}},[home,tmp,ports])});
  await settle(pg);await pg.keyboard.press('p');await pg.waitForFunction(()=>document.getElementById('p-go').textContent==='Send to Bambu Connect');
  ok(await pg.evaluate(()=>typeof window.__icon==='string'&&window.__icon.startsWith('data:image/png')),'in the app window the page sets its own icon');
  await pg.click('#p-go');await pg.waitForFunction(()=>/Bambu Connect/.test(document.getElementById('p-msg').textContent));
  const sentFile=join(home,'Documents','Slicer A1','Sample block.gcode.3mf'),openCmd=ran.find(r=>r[0]==='open');
  ok(existsSync(sentFile)&&openCmd&&openCmd[1]===`bambu-connect://import-file?path=${encodeURIComponent(sentFile)}&name=Sample%20block&version=1.0.0`,'Bambu Connect: the file is written to Documents and handed over by its import link');
  await pg.selectOption('#p-how','lan');await pg.click('#p-link');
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
  await shot(pg,'08-printer');await pg.click('#p-link');await pg.waitForTimeout(300);await pg.context().close();
  ok(errors.length===0,'no console errors'+(errors.length?': '+errors.slice(0,3).join(' | '):''));
  console.log(n+' checks passed');
}finally{await browser.close();s.server.close();fake.kill();rmSync(work,{recursive:true,force:true})}
