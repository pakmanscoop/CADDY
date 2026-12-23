/* The printer block of the panel, and the three ways a print leaves the page:
     1. Bambu Connect: the print file is written to disk and handed to Bambu's own app, which sends it to the
        printer over the internet or the local network. Works with the printer's normal (cloud) mode.
     2. Wi-Fi, direct: a small helper (bridge.py) talks to the printer on the local network: upload, start,
        pause, resume, stop, live status and jogging. Needs LAN-only mode and Developer Mode on the printer.
        The helper also hears the printer say who it is, so the address and serial number fill themselves in
        and only the access code is typed.
     3. Save: the print file as a download, for the SD card or to open in Bambu Connect by hand.
   1 and 2 need this page installed as a desktop app (files and programs are not reachable from a browser tab).
   The access code stays in this browser's storage; it is passed to the helper on its input, never on a command line. */
const KEY='hash-slicer-1-printer';
const I=(d,sw=1.3)=>`<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="${sw}">${d}</svg>`;
const STATE={IDLE:'Idle',PREPARE:'Preparing',RUNNING:'Printing',PAUSE:'Paused',FINISH:'Finished',FAILED:'Stopped',SLICING:'Preparing',OFFLINE:'Offline'};
const PLATE={'Textured PEI Plate':'textured_plate','Cool Plate':'cool_plate','Engineering Plate':'eng_plate','High Temp Plate':'hot_plate'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function mountPrinter(root,{makeFile,say,store,tool,plate=()=>'auto'}){
  const cfg={how:'connect',host:'',serial:'',code:'',levelling:true,flow:false,vibration:false,timelapse:false,ams:'',step:10,...store.get(KEY)};
  const keep=()=>store.set(KEY,cfg);
  root.innerHTML=`<h2>Printer <span class="h-icons" id="p-ctl"><button id="p-pause" title="Pause print" aria-label="Pause print">${I('<path d="M5.5 3.5v9M10.5 3.5v9"/>',1.6)}</button><button id="p-resume" title="Resume print" aria-label="Resume print">${I('<path d="M5 3.5v9l7.5-4.5z"/>')}</button><button id="p-stop" title="Stop print" aria-label="Stop print">${I('<rect x="4" y="4" width="8" height="8"/>')}</button></span></h2>
<dl class="h-p" id="p-st"></dl>
<div class="h-prm one" style="margin-top:12px"><label for="p-how">Send by</label><span class="h-sel"><select id="p-how"><option value="connect">Bambu Connect · internet or Wi-Fi</option><option value="lan">Wi-Fi, direct · LAN mode</option></select></span></div>
<details class="h-more" id="p-lan"><summary>Connection <b id="p-lansum"></b></summary><div style="padding:8px 0 2px">
<div class="h-row" style="margin-bottom:10px"><button class="h-btn s" id="p-find">Find printer</button><span class="h-sel" id="p-pick" style="flex:1" hidden><select id="p-found" aria-label="Printers found"></select></span></div>
<div class="h-prm one"><label for="p-host">Printer address</label><span class="h-sel"><input id="p-host" autocomplete="off" spellcheck="false" inputmode="decimal" placeholder="192.168.1.50"></span></div>
<div class="h-prm one"><label for="p-serial">Serial number</label><span class="h-sel"><input id="p-serial" autocomplete="off" spellcheck="false"></span></div>
<div class="h-prm one"><label for="p-code">Access code</label><span class="h-sel"><input id="p-code" type="password" autocomplete="off" spellcheck="false"></span></div></div></details>
<details class="h-more" id="p-opt"><summary>Before printing <b id="p-optsum"></b></summary><div class="h-row" style="padding:8px 0 10px">
<button class="h-btn s" data-o="levelling" aria-pressed="false">Bed levelling</button><button class="h-btn s" data-o="flow" aria-pressed="false">Flow check</button><button class="h-btn s" data-o="vibration" aria-pressed="false">Vibration check</button><button class="h-btn s" data-o="timelapse" aria-pressed="false">Timelapse</button></div>
<div class="h-prm one"><label for="p-ams">Filament from</label><span class="h-sel"><select id="p-ams"><option value="">Spool holder</option><option value="0">AMS slot 1</option><option value="1">AMS slot 2</option><option value="2">AMS slot 3</option><option value="3">AMS slot 4</option></select></span></div></details>
<div class="h-row" style="margin-top:14px"><button class="h-btn" id="p-go">Print</button><button class="h-btn" id="p-link" hidden>Connect</button><button class="h-btn" id="p-app" hidden>Install app</button></div>
<div class="h-row" id="p-jog" style="margin-top:12px" hidden><span class="h-icons">${[['X',-1],['X',1],['Y',-1],['Y',1],['Z',-1],['Z',1]].map(([a,s])=>`<button data-ax="${a}" data-s="${s}" style="--c:var(--axis-${a.toLowerCase()})" title="Move ${a} ${s>0?'+':'−'}" aria-label="Move ${a} ${s>0?'plus':'minus'}">${a}${s>0?'+':'−'}</button>`).join('')}</span><span class="h-icons" id="p-step"><button data-step="1" title="1 mm steps" aria-label="1 mm steps">1</button><button data-step="10" title="10 mm steps" aria-label="10 mm steps">10</button></span><span class="h-icons"><button id="p-home" title="Home all axes" aria-label="Home all axes">${I('<path d="M2.5 8 8 3l5.5 5M4 7v6.5h8V7"/>')}</button></span></div>
<p class="h-foot" id="p-msg" style="margin-top:12px;text-transform:uppercase" aria-live="polite"></p>`;
  const $=id=>root.querySelector('#'+id),msgEl=$('p-msg');
  const msg=(t,bad)=>{msgEl.textContent=t||'';msgEl.style.color=bad?'var(--acc)':''};

  /* ---------- what this window can do ---------- */
  let desktop=null,downloads=null,inApp=false,platform='',hasConnect=null;
  const ready=(async()=>{
    const use=n=>{try{return window.claude&&window.claude.use?Promise.resolve(window.claude.use(n)).catch(()=>null):Promise.resolve(null)}catch{return Promise.resolve(null)}};
    use('downloads').then(d=>{downloads=d});
    desktop=await Promise.race([use('desktop'),new Promise(r=>setTimeout(()=>r(null),8000))]);
    inApp=!!(desktop&&desktop.fs&&desktop.childProcess);
    if(inApp){try{platform=await desktop.os.platform()}catch{}
      try{const icon=await drawIcon();if(icon)await desktop.app.dock.setIcon(icon)}catch{}
      /* is Bambu's own app there to hand a file to? (looked for on a Mac only, where its place is known) */
      if(platform==='darwin')try{const at='/Applications/Bambu Connect.app';hasConnect=!!(await desktop.fs.exists(at))||!!(await desktop.fs.exists((await desktop.os.homedir())+at))}catch{}}
    paint()})();
  async function drawIcon(){const link=document.querySelector('link[rel=icon]');if(!link)return null;
    const img=new Image();img.src=link.href;await img.decode();const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');
    x.fillStyle=getComputedStyle(document.documentElement).getPropertyValue('--bg-l').trim()||'white';x.fillRect(0,0,256,256);const w=150,h=w*img.height/img.width;x.drawImage(img,(256-w)/2,(256-h)/2,w,h);return c.toDataURL('image/png')}

  /* ---------- saving a file ---------- */
  const sep=()=>platform==='win32'?'\\':'/';
  async function folder(){const home=await desktop.os.homedir(),dir=home+sep()+'Documents'+sep()+'Slicer A1';await desktop.fs.mkdir(dir,{recursive:true}).catch(async e=>{if(!(await desktop.fs.exists(dir)))throw e});return dir}
  async function toDisk(file){const path=(await folder())+sep()+file.name;await desktop.fs.writeFile(path,file.bytes);return path}
  /* Save button: into Documents/Slicer A1 in the app, else as a download. Returns a short line saying what happened. */
  async function save(file){
    await ready;
    if(inApp){const path=await toDisk(file);desktop.shell.showItemInFolder(path).catch(()=>{});return 'Saved in Documents · Slicer A1'}
    if(downloads){try{await downloads.save({filename:file.name,data:new Blob([file.bytes])});return 'Saved'}
      catch(e){if(e&&e.code==='declined')return '';if(e&&e.code!=='unavailable'&&e.code!=='host_unavailable')throw new Error(e.message||'Could not save')}}
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([file.bytes],{type:'application/octet-stream'}));a.href=url;a.download=file.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);return 'Saved'}
  const run=(cmd,args)=>new Promise((res,rej)=>{const p=desktop.childProcess.spawn(cmd,args);p.on('error',rej);p.on('exit',code=>code?rej(new Error(cmd+' ended with '+code)):res())});

  /* ---------- 1. Bambu Connect ---------- */
  async function viaConnect(file){
    const path=await toDisk(file),url=`bambu-connect://import-file?path=${encodeURIComponent(path)}&name=${encodeURIComponent(file.part||file.name)}&version=1.0.0`;
    if(platform==='darwin')await run('open',[url]);else if(platform==='win32')await run('rundll32',['url.dll,FileProtocolHandler',url]);else await run('xdg-open',[url]);
    return 'Handed to Bambu Connect'}

  /* ---------- 2. direct, through the helper ---------- */
  let proc=null,up=false,buf='',status={},busy=false,helper='',starting=null,found=[],finding=false,warmed=false;const waits=[];
  const send=o=>proc?proc.stdin.write(JSON.stringify(o)+'\n'):Promise.reject(new Error('Helper is not running'));
  const until=(test,ms,what)=>new Promise((res,rej)=>{const w={test,res,rej};waits.push(w);setTimeout(()=>{const i=waits.indexOf(w);if(i>=0){waits.splice(i,1);rej(new Error(what+' timed out'))}},ms)});
  function event(m){
    if(m.ev==='link'){up=!!m.up;if(!up){status={};if(m.why)msg(m.why,true)}else msg('Connected');paint()}
    else if(m.ev==='report'){Object.assign(status,m.print);paint()}
    else if(m.ev==='upload')msg(`Sending ${Math.round(m.k*100)} %`);
    else if(m.ev==='found'){if(!found.some(f=>f.serial===m.serial))found.push({host:String(m.host),serial:String(m.serial),model:String(m.model||''),name:String(m.name||''),mode:m.mode});
      if(!cfg.serial||cfg.serial===m.serial)pickPrinter(found.find(f=>f.serial===m.serial));paint()}
    else if(m.ev==='error'&&m.op!=='connect')msg(m.message,true);
    for(let i=waits.length-1;i>=0;i--){const w=waits[i];let r;try{r=w.test(m)}catch(e){waits.splice(i,1);w.rej(e);continue}if(r){waits.splice(i,1);w.res(m)}}}
  /* the printer heard on the network becomes the one to connect to: its address and serial number are filled in */
  function pickPrinter(f){if(!f)return;cfg.host=f.host;cfg.serial=f.serial;keep();$('p-host').value=f.host;$('p-serial').value=f.serial}
  async function findPrinters(){
    if(finding)return found.length;await startHelper();found=[];finding=true;paint();
    const done=until(m=>{if(m.ev==='dead')throw new Error('Helper stopped');if(m.ev==='error'&&m.op==='find')throw new Error(m.message);return m.ev==='find'},45000,'Search');
    try{await send({op:'find',...(cfg.findPorts?{ports:cfg.findPorts,ask:false,seconds:1.5}:{})});await done}finally{finding=false;paint()}
    return found.length}
  /* in the app with direct sending chosen: start the helper and look for the printer without being asked */
  function warm(){if(warmed||!inApp||cfg.how!=='lan')return;warmed=true;
    startHelper().then(findPrinters).then(n=>{if(n&&!up&&!busy)msg(cfg.code?'Printer found':'Printer found · access code needed');if(!cfg.code)$('p-lan').open=true},()=>paint())}
  function startHelper(){if(proc)return Promise.resolve();
    if(!starting){helper='starting';starting=launch().then(()=>{helper='ready'},e=>{helper=/Python/.test(e.message)?'missing':'';throw e}).finally(()=>{starting=null;paint()})}
    return starting}
  async function launch(){
    let src=null;for(const f of ['./bridge.py','./bridge.py.txt']){try{const r=await fetch(new URL(f,import.meta.url));if(r.ok){src=await r.text();break}}catch{}}
    if(!src||!src.includes('def main()'))throw new Error('Helper file is missing');
    const tmp=await desktop.os.tmpdir(),dir=tmp+sep()+'slicer-a1';await desktop.fs.mkdir(dir,{recursive:true}).catch(()=>{});const path=dir+sep()+'bridge.py';await desktop.fs.writeFile(path,src,'utf8');
    const tries=platform==='win32'?[['py',['-3','-u',path]],['python',['-u',path]]]:[['python3',['-u',path]],['/usr/bin/python3',['-u',path]]];
    let err=null;
    for(const [cmd,args] of tries){
      const p=desktop.childProcess.spawn(cmd,args);let dead=false;buf='';
      p.stdout.on('data',chunk=>{buf+=chunk;let i;while((i=buf.indexOf('\n'))>=0){const line=buf.slice(0,i).trim();buf=buf.slice(i+1);if(!line)continue;let m;try{m=JSON.parse(line)}catch{continue}event(m)}});
      p.on('error',e=>{dead=true;err=e;event({ev:'dead'})});
      p.on('exit',()=>{dead=true;if(proc===p){proc=null;up=false;status={};helper='';finding=false;paint()}event({ev:'dead'})});
      proc=p;
      try{await until(m=>{if(m.ev==='dead')throw new Error('Python 3 was not found');return m.ev==='hello'},8000,'Helper');return}
      catch(e){err=e;if(proc===p)proc=null;if(!dead)p.kill().catch(()=>{})}}
    throw new Error(err&&/not found|ENOENT/i.test(err.message)?'Python 3 was not found on this computer':(err?err.message:'Helper did not start'))}
  async function connect(){
    if(!cfg.host||!cfg.serial||!cfg.code){$('p-lan').open=true;throw new Error('Address, serial number and access code are needed')}
    msg('Connecting');await startHelper();
    const done=until(m=>{if(m.ev==='error'&&m.op==='connect')throw new Error(m.message);return m.ev==='link'&&m.up},20000,'Connecting');
    await send({op:'connect',host:cfg.host,serial:cfg.serial,code:cfg.code,...(cfg.mqttPort?{mqtt_port:cfg.mqttPort}:{}),...(cfg.ftpPort?{ftp_port:cfg.ftpPort}:{})});await done}
  function disconnect(){const p=proc;proc=null;up=false;status={};helper='';finding=false;if(p){p.stdin.write('{"op":"quit"}\n').catch(()=>{});setTimeout(()=>p.kill().catch(()=>{}),1500)}msg('');paint()}
  const printing=()=>['RUNNING','PREPARE','PAUSE','SLICING'].includes(status.gcode_state);
  async function viaLan(file){
    if(!up)await connect();
    if(printing())throw new Error('Printer is busy');
    const tmp=await desktop.os.tmpdir(),dir=tmp+sep()+'slicer-a1';await desktop.fs.mkdir(dir,{recursive:true}).catch(()=>{});const path=dir+sep()+file.name;await desktop.fs.writeFile(path,file.bytes);
    const sent=until(m=>{if(m.ev==='error'&&m.op==='upload')throw new Error(m.message);return m.ev==='uploaded'},600000,'Sending');
    await send({op:'upload',path,name:file.name});const u=await sent;
    const ok=until(m=>{if(m.ev==='error'&&m.op==='print')throw new Error(m.message);return m.ev==='sent'&&m.what==='print'},15000,'Starting');
    await send({op:'print',name:u.name,title:file.part||file.name,levelling:cfg.levelling,flow:cfg.flow,vibration:cfg.vibration,timelapse:cfg.timelapse,plate:PLATE[plate()]||'auto',ams:cfg.ams===''?null:+cfg.ams,...file.opts});await ok;
    desktop.fs.rm(path,{force:true}).catch(()=>{});
    return 'Print sent to the printer'}
  const jog=(axis,mm)=>send({op:'gcode',line:`M211 S \nM211 X1 Y1 Z1\nM1002 push_ref_mode\nG91 \nG1 ${axis}${mm.toFixed(1)} F${axis==='Z'?900:3000}\nM1002 pop_ref_mode\nM211 R\n`});

  /* ---------- the block ---------- */
  function paint(){
    const lan=cfg.how==='lan',row=(k,v,u)=>`<dt>${k}</dt><dd>${v}${u?`<i>${u}</i>`:''}</dd>`,s=status;let h='';
    if(lan&&up){const t=v=>isFinite(+v)?(+v).toFixed(0):'–';
      h+=row('State',esc(STATE[s.gcode_state]||s.gcode_state||'Connected'));
      if(s.nozzle_temper!==undefined)h+=row('Nozzle',`${t(s.nozzle_temper)}${s.nozzle_target_temper?' / '+t(s.nozzle_target_temper):''}`,'°C');
      if(s.bed_temper!==undefined)h+=row('Bed',`${t(s.bed_temper)}${s.bed_target_temper?' / '+t(s.bed_target_temper):''}`,'°C');
      if(printing()){h+=row('Progress',`${t(s.mc_percent)}`,'%');if(s.total_layer_num)h+=row('Layer',`${t(s.layer_num)} / ${t(s.total_layer_num)}`);if(s.mc_remaining_time!==undefined)h+=row('Left',t(s.mc_remaining_time),'min');if(s.subtask_name)h+=row('Job',esc(s.subtask_name))}}
    else{
      /* what is there and what is missing, before anything is sent */
      if(!inApp)h+=row('App','Browser tab');
      if(lan&&inApp){const f=found.find(x=>x.serial===cfg.serial);
        h+=row('Helper',helper==='ready'?'Ready':helper==='starting'?'Starting':helper==='missing'?'Python 3 not found':'Not started');
        h+=row('Printer',f?esc([f.model,f.name,f.host].filter(Boolean).join(' · '))+(f.mode==='cloud'?' · LAN mode off':''):finding?'Searching':cfg.host?esc(cfg.host):'Not found');
        h+=row('Access code',cfg.code?'Set':'Missing')}
      if(!lan&&inApp&&hasConnect!==null)h+=row('Bambu Connect',hasConnect?'Found':'Not seen in Applications');
      h+=row('Link',lan?(inApp?'Not connected':'Needs the app'):(inApp?'Bambu Connect':'Save, then Bambu Connect'))}
    $('p-st').innerHTML=h;
    $('p-how').value=cfg.how;$('p-lan').hidden=!lan;$('p-lansum').textContent=cfg.host||'';
    $('p-opt').hidden=!lan;$('p-optsum').textContent=[cfg.levelling&&'levelling',cfg.flow&&'flow',cfg.vibration&&'vibration',cfg.timelapse&&'timelapse'].filter(Boolean).join(' · ')||'nothing';
    root.querySelectorAll('[data-o]').forEach(b=>{const on=!!cfg[b.dataset.o];b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});$('p-ams').value=cfg.ams;
    const live=lan&&up,job=printing();
    $('p-ctl').hidden=!live;$('p-pause').disabled=s.gcode_state!=='RUNNING';$('p-resume').disabled=s.gcode_state!=='PAUSE';$('p-stop').disabled=!job;
    $('p-jog').hidden=!live;root.querySelectorAll('#p-jog button').forEach(b=>{if(!b.dataset.step)b.disabled=job});root.querySelectorAll('#p-step button').forEach(b=>b.classList.toggle('on',+b.dataset.step===cfg.step));
    const go=$('p-go');go.textContent=busy?'Working':lan?'Print':inApp?'Send to Bambu Connect':'Save print file';go.disabled=busy||(lan&&!inApp)||(lan&&job);
    const link=$('p-link');link.hidden=!(lan&&inApp);link.textContent=up?'Disconnect':'Connect';link.disabled=busy;
    const fb=$('p-find');fb.hidden=!inApp;fb.disabled=busy||finding||up;fb.textContent=finding?'Searching':'Find printer';
    const pick=$('p-pick');pick.hidden=found.length<2;if(found.length>1){$('p-found').innerHTML=found.map((f,i)=>`<option value="${i}">${esc([f.model,f.name,f.host].filter(Boolean).join(' · '))}</option>`).join('');$('p-found').value=String(Math.max(0,found.findIndex(f=>f.serial===cfg.serial)))}
    installButton();warm()}
  let appState='';
  async function installButton(){const b=$('p-app');if(inApp||!desktop||!desktop.install){b.hidden=true;if(!inApp&&cfg.how==='lan'&&!msgEl.textContent)msg('Printer control works in the installed app');return}
    if(!appState){try{appState=await desktop.install.state()}catch{appState='unavailable'}}
    const open=appState==='installed'&&desktop.install.open;b.hidden=!(open||appState==='available');b.textContent=open?'Open app':'Install app';
    if(b.hidden&&cfg.how==='lan'&&!msgEl.textContent)msg('Printer control works in the installed app')}
  $('p-app').onclick=()=>{const open=appState==='installed'&&desktop.install.open;desktop.install[open?'open':'request']().then(r=>{if(r==='installed')appState='installed';paint()},e=>msg(e.message,true))};
  $('p-how').onchange=e=>{cfg.how=e.target.value;keep();msg('');paint()};
  for(const [id,k] of [['p-host','host'],['p-serial','serial'],['p-code','code']]){const el=$(id);el.value=cfg[k];el.addEventListener('input',()=>{cfg[k]=el.value.trim();keep();$('p-lansum').textContent=cfg.host})}
  root.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{cfg[b.dataset.o]=!cfg[b.dataset.o];keep();paint()});
  $('p-ams').onchange=e=>{cfg.ams=e.target.value;keep()};
  const act=async f=>{if(busy)return;busy=true;paint();try{const r=await f();if(r)msg(r)}catch(e){msg(e&&e.message||String(e),true)}finally{busy=false;paint()}};
  $('p-go').onclick=()=>act(async()=>{await ready;msg('Packing');const file=await makeFile('3mf');
    if(cfg.how==='lan')return viaLan(file);if(inApp)return viaConnect(file);const r=await save(file);return r?r+' · open it in Bambu Connect':''});
  $('p-link').onclick=()=>act(async()=>{if(up){disconnect();return ''}await connect();return 'Connected'});
  $('p-find').onclick=()=>act(async()=>{const n=await findPrinters();return n?`${n} printer${n>1?'s':''} found`:'No printer found on this network'});
  $('p-found').onchange=e=>{pickPrinter(found[+e.target.value]);paint()};
  $('p-pause').onclick=()=>send({op:'cmd',command:'pause'}).catch(e=>msg(e.message,true));
  $('p-resume').onclick=()=>send({op:'cmd',command:'resume'}).catch(e=>msg(e.message,true));
  let armed=0;$('p-stop').onclick=()=>{const b=$('p-stop');                                  /* two presses: the first arms it for three seconds */
    if(!armed){b.classList.add('on');b.title='Press again to stop the print';armed=setTimeout(()=>{armed=0;b.classList.remove('on');b.title='Stop print'},3000);return}
    clearTimeout(armed);armed=0;b.classList.remove('on');b.title='Stop print';send({op:'cmd',command:'stop'}).catch(e=>msg(e.message,true))};
  root.querySelectorAll('#p-jog [data-ax]').forEach(b=>b.onclick=()=>jog(b.dataset.ax,+b.dataset.s*cfg.step).catch(e=>msg(e.message,true)));
  root.querySelectorAll('#p-step button').forEach(b=>b.onclick=()=>{cfg.step=+b.dataset.step;keep();paint()});
  $('p-home').onclick=()=>send({op:'gcode',line:'G28 \n'}).catch(e=>msg(e.message,true));
  addEventListener('pagehide',()=>{if(proc)proc.stdin.write('{"op":"quit"}\n').catch(()=>{})});
  paint();
  return {save,get status(){return {up,inApp,how:cfg.how,state:status.gcode_state||'',helper,found:found.length}},ready}}
