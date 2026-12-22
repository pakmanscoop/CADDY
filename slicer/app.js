/* Slicer A1: the page. State, the navigator, the toolbar and strips, the settings panel, and the link to the
   slicing engine. Everything is live: a changed value re-slices in the background and the view follows. */
import {createViewport,FEATURE_COLOURS} from './viewport.js';
import {parseSTL,analyse,treeOf,rayHit,place,layFlat,sampleBlock} from './mesh.js';
import {SETTINGS,GROUPS,DEFAULTS,FILAMENTS,FEATURES,MACHINE,clampSettings} from './settings.js';
import {pattern} from './engine/infill.js';
import {mountPrinter} from './printer/link.js';

export const TOOL={name:'Slicer A1',v:'V1.1',date:'2026-12-22'};
const HISTORY=[{v:'V1.1',date:'2026-12-22',note:'Print file opens in Bambu Studio: settings table in the A1’s own shape, checked against Bambu Studio’s rules before saving'},{v:'V1.0',date:'2026-12-22',note:'First version'}];

const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const svg=(d,w=14,vb=16,sw=1.2)=>`<svg width="${w}" height="${w}" viewBox="0 0 ${vb} ${vb}" fill="none" stroke="currentColor" stroke-width="${sw}">${d}</svg>`;
const EYE=svg('<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>'),
  EYEOFF=svg('<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><path d="M2.5 13.5 13.5 2.5"/>'),
  CAR=svg('<path d="M2.5 1 5.5 4 2.5 7"/>',8,8),CLOSE=svg('<path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/>',12,12,1.3);
const dur=s=>{s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return h?`${h} h ${m} min`:m?`${m} min ${s%60} s`:`${s} s`};
const decimals=step=>(String(step).split('.')[1]||'').length;

/* ---------- saved state ---------- */
const KEY='hash-slicer-1';
const store={get(k){try{return JSON.parse(localStorage.getItem(k))||{}}catch{return {}}},set(k,o){try{localStorage.setItem(k,JSON.stringify(o))}catch{}}};
/* a page reload after a new version: the host hands back what snapshot() returned; the browser's own storage wins when it has it */
const hot=(()=>{try{return self.claude&&self.claude.hot||null}catch{return null}})();
const saved={...(()=>{try{return hot&&hot.data&&hot.data.S||{}}catch{return {}}})(),...store.get(KEY)};
const S={P:clampSettings(saved.P||{}),colour:/^#[0-9a-f]{6}$/i.test(saved.colour||'')?saved.colour:'#b2401f',
  show:{edges:true,plate:true,travel:false,dims:true,...saved.show},feat:Array.isArray(saved.feat)&&saved.feat.length===FEATURES.length?saved.feat:FEATURES.map(()=>1),
  panel:{open:false,w:380,...saved.panel},groups:saved.groups||{},lock:saved.lock!==false,tree:{faces:true,paths:false,...saved.tree}};
let saveT=0;const persist=()=>{clearTimeout(saveT);saveT=setTimeout(()=>store.set(KEY,S),200)};
try{hot&&hot.snapshot&&hot.snapshot(()=>({S}))}catch{}
addEventListener('pagehide',()=>store.set(KEY,S));
const idb={db:null,
  open(){return this.db||(this.db=new Promise((res,rej)=>{const r=indexedDB.open('hash-slicer',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}))},
  async get(k){try{const d=await this.open();return await new Promise((res,rej)=>{const q=d.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}catch{return undefined}},
  async put(k,v){try{const d=await this.open();await new Promise((res,rej)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=res;t.onerror=()=>rej(t.error)})}catch{}}};

/* ---------- the view ---------- */
const view=$('view'),corner=$('corner'),bar=$('bar');
const vp=createViewport(view,{bed:MACHINE.bed,zone:MACHINE.wrapZone,onPick:h=>select(h&&M?M.an.face[h.tri]:-1,true),onHover:h=>hover(h&&M?M.an.face[h.tri]:-1)});
let M=null,sel=-1,hov=-1,mode='model',meshV=0,tagV=0,jobId=0,doneId=0,waiting=false,stats=null,info={},pv=null,layer=0,atTop=true,single=false;
const pend={mesh:null,tags:false},sec={axis:null,at:0,flip:false};

function invert(m){const a=m[0],b=m[1],c=m[2],d=m[4],e=m[5],f=m[6],g=m[8],h=m[9],i=m[10],A=e*i-f*h,B=f*g-d*i,C=d*h-e*g,k=1/(a*A+b*B+c*C);
  const r=[A*k,(c*h-b*i)*k,(b*f-c*e)*k,0,B*k,(a*i-c*g)*k,(c*d-a*f)*k,0,C*k,(b*g-a*h)*k,(a*e-b*d)*k,0];
  r[3]=-(r[0]*m[3]+r[1]*m[7]+r[2]*m[11]);r[7]=-(r[4]*m[3]+r[5]*m[7]+r[6]*m[11]);r[11]=-(r[8]*m[3]+r[9]*m[7]+r[10]*m[11]);return r}
/* the pick ray is taken into the model's own space, so the tree is built once per file */
vp.setPicker((ox,oy,oz,dx,dy,dz)=>{if(!M)return null;const v=M.inv;
  return rayHit(M.T,v[0]*ox+v[1]*oy+v[2]*oz+v[3],v[4]*ox+v[5]*oy+v[6]*oz+v[7],v[8]*ox+v[9]*oy+v[10]*oz+v[11],v[0]*dx+v[1]*dy+v[2]*dz,v[4]*dx+v[5]*dy+v[6]*dz,v[8]*dx+v[9]*dy+v[10]*dz)});

/* ---------- model, placement, faces ---------- */
const PLACE0=()=>({q:[0,0,0,1],rz:0,sx:1,sy:1,sz:1,px:MACHINE.bed[0]/2,py:MACHINE.bed[1]/2});
function setModel(name,pos,job){
  const an=analyse(pos);
  M={name,pos,an,T:treeOf(pos),...PLACE0(),marks:new Map()};
  if(job){for(const k of ['rz','sx','sy','sz','px','py'])if(isFinite(job[k]))M[k]=job[k];if(Array.isArray(job.q)&&job.q.length===4)M.q=job.q;
    for(const [i,v] of job.marks||[])if(i<an.faces.length)M.marks.set(i,v)}
  sel=hov=-1;pv=null;stats=null;vp.setPreview(null);
  vp.setModel({pos,face:an.face,edges:an.edges,nFaces:an.faces.length});
  $('t-name').textContent=name;document.title=name+' · '+TOOL.name;
  pend.tags=true;placeModel();paintFaces();modelRows();buildTree();faceStrip()}
function placeModel(){
  const pl=place(M.pos,M);M.pl={m:pl.m,size:pl.size,min:pl.min,volume:pl.volume};M.inv=invert(pl.m);
  vp.setPlacement(pl.m,pl.size,pl.min);vp.setDims(M.pl);
  pend.mesh={v:++meshV,pos:pl.pos};secRange();statsOut();schedule();saveJob()}
let jobT=0;function saveJob(){clearTimeout(jobT);jobT=setTimeout(()=>M&&idb.put('job',{name:M.name,q:M.q,rz:M.rz,sx:M.sx,sy:M.sy,sz:M.sz,px:M.px,py:M.py,marks:[...M.marks]}),300)}

const isOpen=i=>{const m=M.marks.get(i);return m?m==='open':S.P.faceDefault==='open'};
const flagsOf=i=>(isOpen(i)?1:0)|(i===hov?2:0)|(i===sel?4:0);
function paintFaces(){const n=M.an.faces.length,a=new Uint8Array(n);for(let i=0;i<n;i++)a[i]=flagsOf(i);vp.setFaces(a)}
function worldNormal(i){const n=M.an.faces[i].n,v=M.inv,x=v[0]*n[0]+v[4]*n[1]+v[8]*n[2],y=v[1]*n[0]+v[5]*n[1]+v[9]*n[2],z=v[2]*n[0]+v[6]*n[1]+v[10]*n[2],l=Math.hypot(x,y,z)||1;return [x/l,y/l,z/l]}
function faceLabel(i){const f=M.an.faces[i];if(!f.flat)return 'Curved';const [x,y,z]=worldNormal(i),t=0.996;return z>t?'Top':z<-t?'Bottom':y<-t?'Front':y>t?'Back':x<-t?'Left':x>t?'Right':'Slanted'}
function faceArea(i){const f=M.an.face,p=M.pos,m=M.pl.m;let a=0;
  for(let t=0;t<f.length;t++){if(f[t]!==i)continue;const o=9*t,ux=p[o+3]-p[o],uy=p[o+4]-p[o+1],uz=p[o+5]-p[o+2],vx=p[o+6]-p[o],vy=p[o+7]-p[o+1],vz=p[o+8]-p[o+2],
    Ux=m[0]*ux+m[1]*uy+m[2]*uz,Uy=m[4]*ux+m[5]*uy+m[6]*uz,Uz=m[8]*ux+m[9]*uy+m[10]*uz,Vx=m[0]*vx+m[1]*vy+m[2]*vz,Vy=m[4]*vx+m[5]*vy+m[6]*vz,Vz=m[8]*vx+m[9]*vy+m[10]*vz;
    a+=Math.hypot(Uy*Vz-Uz*Vy,Uz*Vx-Ux*Vz,Ux*Vy-Uy*Vx)/2}
  return a}
function tagsNow(){const f=M.an.face,open=new Uint8Array(M.an.faces.length),tag=new Uint8Array(f.length);for(let i=0;i<open.length;i++)open[i]=isOpen(i)?1:0;for(let t=0;t<f.length;t++)tag[t]=open[f[t]];return tag}
function setOpen(i,open){if(!M||i<0)return;
  if(open===(S.P.faceDefault==='open'))M.marks.delete(i);else M.marks.set(i,open?'open':'covered');
  vp.setFace(i,flagsOf(i));pend.tags=true;buildTree();faceStrip();summaries();schedule();saveJob()}
function hover(i){if(i===hov)return;const o=hov;hov=i;if(o>=0)vp.setFace(o,flagsOf(o));if(i>=0)vp.setFace(i,flagsOf(i))}
function select(i,toggle){if(toggle&&i===sel)i=-1;const o=sel;sel=i;if(o>=0)vp.setFace(o,flagsOf(o));if(i>=0)vp.setFace(i,flagsOf(i));faceStrip();treeMarks()}
function flatten(i){if(!M||i<0)return;M.q=layFlat(M.q,M.an.faces[i].n);placeModel();modelRows();buildTree();faceStrip();vp.fit()}

/* ---------- the engine ---------- */
const files=new Map(),settledQ=[];let fileId=0,timer=0;
const engine=(()=>{
  let w=null,ready=false,direct=null,prof=null,beat=0;const q=[];
  const goDirect=async()=>{w=null;const {createEngine}=await import('./engine/job.js');direct=createEngine(m=>onEngine(m),()=>new Promise(r=>setTimeout(r,0)));q.splice(0).forEach(([m])=>direct(m))};
  const start=()=>{ready=false;
    try{w=new Worker(new URL('./engine/worker.js',import.meta.url),{type:'module'});
      w.onmessage=e=>{beat=performance.now();if(e.data.t==='ready'){ready=true;if(prof)w.postMessage({t:'profile',prof});q.splice(0).forEach(([m,tr])=>w.postMessage(m,tr));return}onEngine(e.data)};
      w.onerror=e=>{if(!ready){e.preventDefault&&e.preventDefault();w.terminate();goDirect()}else onEngine({t:'error',message:e.message||'slicer stopped'})}}
    catch{goDirect()}};
  start();
  /* a worker that never reports in (blocked or failed without an error): slice in the page instead */
  setTimeout(()=>{if(w&&!ready&&!direct){w.terminate();goDirect()}},10000);
  /* a slice that sends no word for a minute is stuck: start a fresh worker, so the next change slices again */
  setInterval(()=>{if(w&&ready&&!waiting&&doneId!==jobId&&performance.now()-beat>60000){w.terminate();start();stalled()}},5000);
  return {post(m,tr=[]){if(m.t==='profile')prof=m.prof;beat=performance.now();if(direct)direct(m);else if(w&&ready)w.postMessage(m,tr);else q.push([m,tr])},get inPage(){return !!direct}}})();
function stalled(){doneId=jobId;stats=null;setPreview(null);statsOut();progress(null);say('Slicing stalled',true);
  if(M){const pl=place(M.pos,M);pend.mesh={v:++meshV,pos:pl.pos};pend.tags=true}settledQ.splice(0).forEach(f=>f())}
function schedule(){if(!M)return;waiting=true;clearTimeout(timer);timer=setTimeout(send,80)}
function send(){waiting=false;const id=++jobId,msg={t:'slice',id,P:S.P,height:M.pl.size[2],colour:S.colour},tr=[];
  if(pend.mesh){msg.mesh=pend.mesh;tr.push(pend.mesh.pos.buffer);pend.mesh=null}
  if(pend.tags){msg.tags={v:++tagV,tag:tagsNow()};pend.tags=false}
  progress('slice',0);engine.post(msg,tr)}
function onEngine(m){
  if(m.t==='progress'){if(m.id===jobId)progress(m.stage,m.k);return}
  if(m.t==='done'){if(m.id!==jobId)return;doneId=m.id;stats=m.empty?null:m.stats;info=m;setPreview(m.empty?null:m.preview);statsOut();buildTree();progress(null);
    if(!waiting)settledQ.splice(0).forEach(f=>f());return}
  if(m.t==='file'){const f=files.get(m.id);if(f){files.delete(m.id);f.res(m.bytes)}return}
  if(m.t==='error'){const f=files.get(m.id);if(f&&m.for==='export'){files.delete(m.id);f.rej(new Error(m.message))}else{console.error('slicer:',m.message);progress(null);say(m.message,true)}}}
const STAGE={slice:'Cutting layers',paths:'Planning paths',gcode:'Writing G-code'};
function progress(stage,k=0){
  if(!stage){bar.classList.remove('on');bar.style.width='0';if(!sayT)corner.textContent='mm · Z up';return}
  const p=stage==='slice'?0.05:stage==='paths'?0.1+0.8*k:0.95;bar.classList.add('on');bar.style.width=(p*100).toFixed(1)+'%';if(!sayT)corner.textContent=STAGE[stage]}
let sayT=0;function say(text,warn){clearTimeout(sayT);corner.textContent=text;corner.classList.toggle('warn',!!warn);sayT=setTimeout(()=>{sayT=0;corner.classList.remove('warn');corner.textContent='mm · Z up'},warn?6000:2500)}
const settled=()=>new Promise(r=>{if(!waiting&&doneId===jobId)r();else settledQ.push(r)});
const safeName=s=>(s.replace(/[^\w\- .]+/g,'_').replace(/^\.+/,'').slice(0,60).trim()||'part');
/* The print file for what is on the plate now: waits for the slice to settle, takes the pictures, packs it. */
async function makeFile(want='3mf'){
  if(!M)throw new Error('No model');await settled();
  if(!stats)throw new Error('Nothing to print');
  if(stats.outside)throw new Error('Model is '+stats.warn[0]);
  if(want==='3mf'&&!info.profile)throw new Error('A1 profile missing');
  const thumbs={};if(want==='3mf'){const keep=mode;vp.setMode('model');thumbs.plate=vp.snapshot(512,S.colour);thumbs.small=vp.snapshot(128,S.colour);vp.setMode(keep)}
  const id=++fileId,bytes=await new Promise((res,rej)=>{files.set(id,{res,rej});engine.post({t:'export',id,want,thumbs,colour:S.colour.toUpperCase()},Object.values(thumbs).map(t=>t.rgba.buffer))});
  return {name:safeName(M.name)+(want==='3mf'?'.gcode.3mf':'.gcode.txt'),bytes,stats,part:M.name}}

/* ---------- preview, layers, modes, section ---------- */
const lr=$('lr'),lv=$('lv'),sr=$('sr'),sv=$('sv');
function setPreview(p){pv=p;vp.setPreview(p);const n=p?p.start.length-1:0;lr.max=lv.max=Math.max(1,n);if(atTop||layer>n-1)layer=n-1;$('s-layer').hidden=mode!=='preview'||!pv;layerUI()}
function layerUI(){if(!pv)return;const n=pv.start.length-1;layer=Math.max(0,Math.min(n-1,layer));atTop=layer===n-1;lr.value=lv.value=layer+1;
  $('ln').textContent=`Layer ${layer+1}/${n} · Z ${pv.z[layer].toFixed(2)} · ${dur(pv.layerTime[layer])}`;vp.setLayers(single?layer:0,layer)}
lr.oninput=()=>{layer=lr.value-1;layerUI()};lv.oninput=()=>{if(lv.value!==''){layer=lv.value-1;layerUI()}};
$('lone').onclick=()=>{single=!single;$('lone').classList.toggle('on',single);$('lone').setAttribute('aria-pressed',single);layerUI()};
function setMode(m){mode=m;vp.setMode(m);const on=m==='preview';$('b-prev').classList.toggle('on',on);$('b-prev').setAttribute('aria-pressed',on);$('s-layer').hidden=!on||!pv;treeMarks();layerUI()}
function secRange(){if(!sec.axis||!M)return;const k='xyz'.indexOf(sec.axis),lo=M.pl.min[k],hi=lo+M.pl.size[k];
  sr.min=sv.min=(Math.floor(lo*10)/10).toFixed(1);sr.max=sv.max=(Math.ceil(hi*10)/10).toFixed(1);sr.dataset.mid=((lo+hi)/2).toFixed(1);
  sec.at=Math.min(hi,Math.max(lo,sec.at));sr.value=sv.value=sec.at.toFixed(1);sr._paint&&sr._paint();vp.setSection(sec.axis,sec.at,sec.flip)}
function setSection(axis){sec.axis=axis;document.querySelectorAll('#tbar [data-ax]').forEach(b=>b.classList.toggle('on',b.dataset.ax===axis));$('s-sec').hidden=!axis;
  if(!axis){vp.setSection(null);return}
  const k='xyz'.indexOf(axis);sec.at=M?M.pl.min[k]+M.pl.size[k]/2:0;sec.flip=false;$('sn').textContent='Section '+axis.toUpperCase();$('sn').style.boxShadow=`inset 0 -2px 0 var(--axis-${axis})`;secRange()}
sr.oninput=()=>{sec.at=+sr.value;sv.value=sr.value;vp.setSection(sec.axis,sec.at,sec.flip)};
sv.oninput=()=>{if(sv.value==='')return;sec.at=+sv.value;sr.value=sv.value;sr._paint&&sr._paint();vp.setSection(sec.axis,sec.at,sec.flip)};
$('sflip').onclick=()=>{sec.flip=!sec.flip;vp.setSection(sec.axis,sec.at,sec.flip)};$('soff').onclick=()=>setSection(null);

/* A slider with a neutral value snaps to it, shows a tick there, and the tick resets it (reads min, max and mid live). */
function magnet(r){const w=document.createElement('span');w.className='h-rng';r.parentNode.insertBefore(w,r);w.appendChild(r);
  const t=document.createElement('button');t.type='button';t.className='h-mid';t.title='Centre';t.setAttribute('aria-label','Reset to centre');w.appendChild(t);
  const mid=()=>r.dataset.mid!==undefined&&r.dataset.mid!==''?+r.dataset.mid:(+r.min+ +r.max)/2;
  const paint=()=>{w.style.setProperty('--mid',(mid()-r.min)/((r.max-r.min)||1));w.classList.toggle('at',Math.abs(r.value-mid())<1e-9)};
  r.addEventListener('input',()=>{const m=mid();if(Math.abs(r.value-m)<=(r.max-r.min)*0.03&&+r.value!==m)r.value=m;paint()},true);
  t.addEventListener('click',()=>{r.value=mid();r.dispatchEvent(new Event('input',{bubbles:true}));r.focus()});r._paint=paint;paint()}
magnet(sr);

/* ---------- face strip ---------- */
function faceStrip(){const on=!!M&&sel>=0;$('s-face').hidden=!on;if(!on)return;
  $('fn').textContent=`Face ${sel+1} · ${faceLabel(sel)} · ${faceArea(sel).toFixed(0)} mm²`;const o=isOpen(sel);$('fopen').classList.toggle('on',o);$('fopen').setAttribute('aria-pressed',o)}
$('fopen').onclick=()=>setOpen(sel,!isOpen(sel));$('fflat').onclick=()=>flatten(sel);$('fclr').onclick=()=>select(-1);

/* ---------- navigator ---------- */
const tree=$('tree');
function buildTree(){if(!M)return;
  const defOpen=S.P.faceDefault==='open',marks=[...M.marks.keys()].sort((a,b)=>a-b),n=pv?pv.start.length-1:0,by=stats?stats.byFeature:null,sz=M.pl.size;
  const car=(id,open)=>`<button class="car${open?' open':''}" data-car="${id}" title="${open?'Collapse':'Expand'}" aria-label="${open?'Collapse':'Expand'}">${CAR}</button>`;
  let h=`<div class="h-tr" data-id="model"><span class="car"></span><button class="nm" title="Fit (F)">${esc(M.name)}<em>${sz.map(v=>v.toFixed(0)).join(' × ')}</em></button></div>`;
  h+=`<div class="h-tr" data-id="faces">${car('faces',S.tree.faces)}<button class="nm">${defOpen?'Covered faces':'Open faces'}<em>${marks.length}</em></button></div>`;
  for(const i of marks.slice(0,60))h+=`<div class="h-tr sub" data-face="${i}"${S.tree.faces?'':' hidden'}><span class="car"></span><button class="nm">Face ${i+1}<em>${faceLabel(i)}</em></button><button class="eye" title="${defOpen?'Open':'Cover'} this face" aria-label="${defOpen?'Open':'Cover'} face ${i+1}">${CLOSE}</button></div>`;
  h+=`<div class="h-tr" data-id="paths">${car('paths',S.tree.paths)}<button class="nm" title="Toolpaths (R)">Toolpaths<em>${n?n+' layers':''}</em></button></div>`;
  FEATURES.forEach((name,k)=>{if(by&&!by[k].len&&k>5)return;
    h+=`<div class="h-tr sub${S.feat[k]?'':' off'}" data-feat="${k}"${S.tree.paths?'':' hidden'}><span class="car"></span><button class="nm"><span class="h-sw" style="background:${FEATURE_COLOURS[k]}"></span>${name}<em>${by&&by[k].len?dur(by[k].t):''}</em></button><button class="eye" title="${S.feat[k]?'Hide':'Show'}" aria-label="${S.feat[k]?'Hide':'Show'} ${name}">${S.feat[k]?EYE:EYEOFF}</button></div>`});
  h+=`<div class="h-tr sub${S.show.travel?'':' off'}" data-feat="travel"${S.tree.paths?'':' hidden'}><span class="car"></span><button class="nm"><span class="h-sw" style="background:var(--mute)"></span>Travel<em>${stats?(stats.travel/1000).toFixed(1)+' m':''}</em></button><button class="eye" title="${S.show.travel?'Hide':'Show'}" aria-label="${S.show.travel?'Hide':'Show'} travel">${S.show.travel?EYE:EYEOFF}</button></div>`;
  tree.innerHTML=h;treeMarks()}
function treeMarks(){tree.querySelectorAll('[data-face]').forEach(r=>r.classList.toggle('on',+r.dataset.face===sel));const p=tree.querySelector('[data-id=paths]');if(p)p.classList.toggle('on',mode==='preview')}
function setFeat(k,on){S.feat[k]=on?1:0;vp.setFeature(k,on);persist()}
function setTravel(on){S.show.travel=on;vp.setTravel(on);const b=document.querySelector('#tbar [data-tg=travel]');b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);persist()}
tree.addEventListener('click',e=>{const r=e.target.closest('.h-tr');if(!r||!M)return;
  const car=e.target.closest('.car[data-car]');if(car){S.tree[car.dataset.car]=!S.tree[car.dataset.car];persist();buildTree();return}
  if(r.dataset.face!==undefined){const i=+r.dataset.face;if(e.target.closest('.eye'))setOpen(i,!isOpen(i));else select(i,true);return}
  if(r.dataset.feat!==undefined){const k=r.dataset.feat;
    if(k==='travel'){setTravel(!S.show.travel);buildTree();return}
    if(e.target.closest('.eye'))setFeat(+k,!S.feat[+k]);
    else{const solo=S.feat.every((v,j)=>!!v===(j===+k));FEATURES.forEach((_,j)=>setFeat(j,solo||j===+k))}       /* the name shows that line type alone; again brings all back */
    if(mode!=='preview')setMode('preview');buildTree();return}
  if(r.dataset.id==='model'){select(-1);vp.fit()}
  else if(r.dataset.id==='paths')setMode(mode==='preview'?'model':'preview');
  else if(r.dataset.id==='faces'){S.tree.faces=!S.tree.faces;persist();buildTree()}});
tree.addEventListener('pointerover',e=>{const r=e.target.closest('[data-face]');hover(r?+r.dataset.face:-1)});
tree.addEventListener('pointerleave',()=>hover(-1));
view.addEventListener('pointermove',e=>{const r=tree.getBoundingClientRect();tree.classList.toggle('near',e.clientX<r.right+40&&e.clientY<r.bottom+40)});

/* ---------- toolbar ---------- */
$('b-open').onclick=()=>$('file').click();
$('b-prev').onclick=()=>setMode(mode==='preview'?'model':'preview');
$('b-fit').onclick=()=>vp.fit();$('b-home').onclick=()=>vp.home();
document.querySelectorAll('#tbar [data-ax]').forEach(b=>b.onclick=()=>setSection(sec.axis===b.dataset.ax?null:b.dataset.ax));
function toggle(k,on=!S.show[k]){if(k==='travel'){setTravel(on);buildTree();return}S.show[k]=on;vp.setShow({[k]:on});
  const b=document.querySelector(`#tbar [data-tg=${k}]`);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);persist()}
document.querySelectorAll('#tbar [data-tg]').forEach(b=>b.onclick=()=>toggle(b.dataset.tg));
$('b-save').onclick=()=>saveFile();
$('b-send').onclick=()=>{panel(true);$('printer').scrollIntoView({block:'start',behavior:'smooth'})};
async function saveFile(){try{say('Packing');const f=await makeFile('3mf');const how=await printer.save(f);if(how)say(how)}catch(e){say(e.message,true)}}

/* ---------- files ---------- */
async function loadFile(f){
  let pos;try{pos=parseSTL(await f.arrayBuffer())}catch(e){say('Not an STL file',true);return}
  if(!pos||pos.length<9){say('No triangles in file',true);return}
  const name=f.name.replace(/\.stl$/i,'');setModel(name,pos);setMode('model');vp.fit();
  idb.put('mesh',{name,pos:pos.buffer.slice(0)})}
$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)loadFile(f)};
let dragN=0;
view.addEventListener('dragenter',e=>{e.preventDefault();dragN++;view.classList.add('drag')});
view.addEventListener('dragover',e=>e.preventDefault());
view.addEventListener('dragleave',()=>{if(--dragN<=0){dragN=0;view.classList.remove('drag')}});
view.addEventListener('drop',e=>{e.preventDefault();dragN=0;view.classList.remove('drag');const f=[...e.dataTransfer.files].find(x=>/\.stl$/i.test(x.name))||e.dataTransfer.files[0];if(f)loadFile(f)});

/* ---------- details panel ---------- */
const app=$('app'),side=$('side'),ptg=$('ptg'),narrow=matchMedia('(max-width:860px)');
function panel(o){S.panel.open=o;const w=Math.round(Math.min(Math.max(S.panel.w,300),Math.min(900,innerWidth*0.6)));
  app.style.gridTemplateColumns=o&&!narrow.matches?`minmax(0,1fr) ${w}px`:'minmax(0,1fr) 0';side.style.display=o?'block':'none';
  ptg.setAttribute('aria-expanded',o);ptg.setAttribute('aria-label',o?'Hide details panel':'Show details panel');ptg.querySelector('svg').style.transform=o?'scaleX(-1)':'';persist()}
ptg.onclick=()=>panel(!S.panel.open);narrow.addEventListener('change',()=>panel(S.panel.open));addEventListener('resize',()=>S.panel.open&&panel(true));
const grip=$('grip');
grip.addEventListener('pointerdown',e=>{grip.setPointerCapture(e.pointerId);const move=ev=>{S.panel.w=innerWidth-ev.clientX;panel(true)},up=()=>{grip.removeEventListener('pointermove',move);grip.removeEventListener('pointerup',up)};
  grip.addEventListener('pointermove',move);grip.addEventListener('pointerup',up)});
grip.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){S.panel.w+=e.key==='ArrowLeft'?16:-16;panel(true);e.preventDefault()}});

/* One parameter row: label (with the axis it acts on), slider and number box in step. Returns {el, show(v, from)}. */
function prm(s,get,set){
  const d=decimals(s.step),el=document.createElement('div');el.className='h-prm';
  const ax=s.a?[...s.a].map(c=>`<u class="${c}">${c.toUpperCase()}</u>`).join('').replace(/<\/u><u/g,'</u><u style="margin-left:-5px"'):'';
  el.innerHTML=`<label for="r-${s.k}">${ax}${esc(s.l)}</label><input type="range" id="r-${s.k}" min="${s.min}" max="${s.max}" step="${s.step}"${s.mid!==undefined?` data-mid="${s.mid}"`:''}><span class="h-num"><input type="number" id="n-${s.k}" min="${s.min}" max="${s.max}" step="${s.step}" aria-label="${esc(s.l)}">${s.u?`<i>${esc(s.u)}</i>`:''}</span>`;
  const r=el.querySelector('input[type=range]'),n=el.querySelector('input[type=number]');
  if(s.mid!==undefined)magnet(r);
  const show=(v,from)=>{if(from!==r){r.value=v;r._paint&&r._paint()}if(from!==n)n.value=(+v).toFixed(d)};
  r.addEventListener('input',()=>set(+r.value,r));n.addEventListener('input',()=>{if(n.value!==''&&isFinite(+n.value))set(+n.value,n)});n.addEventListener('change',()=>show(get(),null));
  show(get(),null);return {el,show,r,n}}
function choice(s,get,set){const el=document.createElement('div');el.className='h-prm one';
  el.innerHTML=`<label for="c-${s.k}">${esc(s.l)}</label><span class="h-sel"><select id="c-${s.k}">${s.opts.map(o=>`<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('')}</select></span>`;
  const c=el.querySelector('select');c.value=get();c.addEventListener('change',()=>set(c.value,c));return {el,show:v=>{c.value=v}}}

const ctl={},sums={};let dens=null;
function setP(k,v,from){const before=S.P;let next={...S.P,[k]:v};if(k==='filament'&&FILAMENTS[v])next={...next,...FILAMENTS[v].set};
  S.P=clampSettings(next);
  for(const s of SETTINGS)if(s.k===k||S.P[s.k]!==before[s.k])ctl[s.k].show(S.P[s.k],s.k===k?from:null);
  if(before.faceDefault!==S.P.faceDefault&&M){pend.tags=true;paintFaces();buildTree();faceStrip()}
  dens.show(density(),null);dimCells();summaries();persist();schedule()}
/* Cell Z only means something for the patterns that change with height; density only where there is a pattern. */
function dimCells(){const p=S.P.pattern,off=p==='none'||p==='solid',flat=['lines','grid','triangles','honeycomb'].includes(p);
  for(const k of ['cellX','cellY'])ctl[k].el.classList.toggle('dim',off);ctl.cellZ.el.classList.toggle('dim',off||flat);dens.el.classList.toggle('dim',off);ctl.infillAngle.el.classList.toggle('dim',off)}
/* Share of the inside that the sparse infill fills, measured on the pattern itself over one Z cell. */
function density(P=S.P){if(P.pattern==='none')return 0;if(P.pattern==='solid')return 100;
  const cx=P.cellX,cy=P.cellY,cz=P.cellZ,X=4*cx,Y=4*cy,N=8;let len=0;
  for(let j=0;j<N;j++)for(const l of pattern(P.pattern,{x0:0,y0:0,x1:X,y1:Y},cx,cy,0,(j+.5)/N*cz,j,cz,P.wSparse))
    for(let k=2;k<l.length;k+=2){let x0=l[k-2],y0=l[k-1],x1=l[k],y1=l[k+1],t0=0,t1=1;const dx=x1-x0,dy=y1-y0;let ok=true;
      for(const [p,q] of [[-dx,x0],[dx,X-x0],[-dy,y0],[dy,Y-y0]]){if(p===0){if(q<0){ok=false;break}}else{const t=q/p;if(p<0){if(t>t1){ok=false;break}if(t>t0)t0=t}else{if(t<t0){ok=false;break}if(t<t1)t1=t}}}
      if(ok)len+=Math.hypot(dx,dy)*(t1-t0)}
  return Math.min(100,100*len*(P.wSparse-P.layerHeight*(1-Math.PI/4))/(X*Y*N))}
function summaries(){const P=S.P,f=(v,d=2)=>(+v).toFixed(d),o=k=>(SETTINGS.find(s=>s.k===k).opts.find(x=>x[0]===P[k])||['',''])[1],n=M?M.marks.size:0;
  const t={Layers:`${f(P.layerHeight)} mm · ${P.topLayers} top · ${P.bottomLayers} bottom`,Walls:`${P.wallLoops} × ${f(P.wOuter)} mm`,
    Infill:P.pattern==='none'||P.pattern==='solid'?o('pattern'):['lines','grid','triangles','honeycomb'].includes(P.pattern)?`${o('pattern')} · ${+f(P.cellX,1)} × ${+f(P.cellY,1)} mm`:`${o('pattern')} · ${+f(P.cellX,1)} × ${+f(P.cellY,1)} × ${+f(P.cellZ,1)} mm`,
    'Open faces':`${n} ${P.faceDefault==='open'?'covered':'open'}`,Tolerance:`${P.xyComp>=0?'+':''}${f(P.xyComp)} · ${P.holeComp>=0?'+':''}${f(P.holeComp)} mm`,
    Speed:`${P.speedScale} % · ${P.sOuter} mm/s`,Filament:`${FILAMENTS[P.filament].name} · ${P.nozzleTemp} °C`,Travel:`${f(P.retract,1)} mm · hop ${f(P.zHop,1)}`,Plate:o('bedType')};
  for(const g of GROUPS)if(sums[g])sums[g].textContent=t[g]||''}
function buildPanel(){
  $('t-date').textContent=new Date().toISOString().slice(0,10);$('t-v').textContent=HISTORY[0].v;$('t-note').textContent=HISTORY[0].note;
  $('t-hist').innerHTML=HISTORY.map(h=>`<li><b>${h.v}</b><span>${h.date}</span><em>${esc(h.note)}</em></li>`).join('');
  $('foot').textContent=`TOOL ${TOOL.v} · ${TOOL.date}`;
  const G=$('groups');
  for(const g of GROUPS){
    const d=document.createElement('details');d.className='h-more grp';d.open=!!S.groups[g];d.innerHTML=`<summary>${g} <b></b></summary><div class="body"></div>`;
    d.addEventListener('toggle',()=>{S.groups[g]=d.open;persist()});sums[g]=d.querySelector('b');const body=d.querySelector('.body');let more=null;
    if(g==='Infill'){dens=prm({k:'density',l:'Density',u:'%',min:2,max:100,step:1},density,v=>{const cur=density();if(!cur||cur>=100||S.P.pattern==='solid')return;const k=cur/v;
      S.P=clampSettings({...S.P,cellX:Math.min(60,S.P.cellX*k),cellY:Math.min(60,S.P.cellY*k),cellZ:Math.min(60,S.P.cellZ*k)});
      for(const c of ['cellX','cellY','cellZ'])ctl[c].show(S.P[c],null);summaries();persist();schedule()});
      const setD=dens.show;dens.r.addEventListener('input',()=>{dens.n.value=(+dens.r.value).toFixed(0)});dens.n.addEventListener('input',()=>{if(dens.n.value!=='')dens.r.value=dens.n.value});
      dens.n.addEventListener('change',()=>dens.show(density(),null));dens.r.addEventListener('change',()=>dens.show(density(),null))}
    for(const s of SETTINGS.filter(x=>x.g===g)){
      const c=s.opts?choice(s,()=>S.P[s.k],(v,from)=>setP(s.k,v,from)):prm(s,()=>S.P[s.k],(v,from)=>setP(s.k,v,from));ctl[s.k]=c;
      if(s.more){if(!more){more=document.createElement('details');more.className='h-more';more.innerHTML='<summary>More</summary><div class="body"></div>';more.open=!!S.groups[g+'+'];more.addEventListener('toggle',()=>{S.groups[g+'+']=more.open;persist()})}more.querySelector('.body').appendChild(c.el)}
      else body.appendChild(c.el);
      if(s.k==='pattern'&&dens)body.appendChild(dens.el)}
    if(g==='Filament'){const el=document.createElement('div');el.className='h-prm one';el.innerHTML=`<label for="c-colour">Colour</label><span class="h-sel"><input type="color" id="c-colour" value="${S.colour}"></span>`;
      el.querySelector('input').addEventListener('input',e=>{S.colour=e.target.value;persist();schedule()});body.appendChild(el)}
    if(more)body.appendChild(more);G.appendChild(d)}
  $('b-def').onclick=()=>{const keep=S.P;S.P=clampSettings({});for(const s of SETTINGS)ctl[s.k].show(S.P[s.k],null);if(keep.faceDefault!==S.P.faceDefault&&M){pend.tags=true;paintFaces();buildTree()}dens.show(density(),null);dimCells();summaries();persist();schedule()};
  dens.show(density(),null);dimCells();summaries()}

/* ---------- model rows: where it sits on the plate ---------- */
const MROWS=[{k:'px',l:'Position',u:'mm',a:'x',min:0,max:MACHINE.bed[0],step:0.5,mid:MACHINE.bed[0]/2},{k:'py',l:'Position',u:'mm',a:'y',min:0,max:MACHINE.bed[1],step:0.5,mid:MACHINE.bed[1]/2},
  {k:'rz',l:'Turn',u:'°',a:'z',min:-180,max:180,step:1,mid:0},{k:'sx',l:'Scale',u:'%',a:'x',min:10,max:500,step:1,mid:100,pct:1},{k:'sy',l:'Scale',u:'%',a:'y',min:10,max:500,step:1,mid:100,pct:1},{k:'sz',l:'Scale',u:'%',a:'z',min:10,max:500,step:1,mid:100,pct:1}];
const mctl={};
function modelRows(from){for(const s of MROWS)if(mctl[s.k])mctl[s.k].show(M?M[s.k]*(s.pct?100:1):s.mid,from&&from.k===s.k?from.el:null)}
function buildModelRows(){const R=$('mrows');
  for(const s of MROWS){const c=prm({...s,k:'m-'+s.k},()=>M?M[s.k]*(s.pct?100:1):s.mid,(v,el)=>{if(!M)return;
      if(s.pct){v=Math.min(s.max,Math.max(s.min,v))/100;if(S.lock){const k=v/M[s.k];for(const a of ['sx','sy','sz'])M[a]=Math.min(5,Math.max(0.1,M[a]*k))}else M[s.k]=v}
      else M[s.k]=Math.min(s.max,Math.max(s.min,v));
      placeModel();modelRows({k:s.k,el});buildTree();faceStrip()});
    mctl[s.k]=c;R.appendChild(c.el)}
  const lock=$('b-lock'),paint=()=>{lock.classList.toggle('on',S.lock);lock.setAttribute('aria-pressed',S.lock)};lock.onclick=()=>{S.lock=!S.lock;paint();persist()};paint();
  $('b-mreset').onclick=()=>{if(!M)return;Object.assign(M,PLACE0());placeModel();modelRows();buildTree();faceStrip();vp.fit()}}

/* ---------- print summary ---------- */
function statsOut(){const d=$('stats'),row=(k,v,u='')=>`<dt>${k}</dt><dd>${v}${u?`<i>${u}</i>`:''}</dd>`;let h='';const warn=[];
  if(stats){h+=row('Time',dur(stats.total))+row('Filament',`${(stats.mm/1000).toFixed(2)}<i>m</i> ${stats.grams.toFixed(1)}`,'g')+row('Layers',`${stats.layers} · ${S.P.layerHeight.toFixed(2)}`,'mm');warn.push(...stats.warn.map(w=>'Model is '+w))}
  if(M){h+=row('Size',M.pl.size.map(v=>v.toFixed(1)).join(' × '),'mm')+row('Volume',(M.pl.volume/1000).toFixed(2),'cm³');
    if(M.an.openEdges)warn.push(`Mesh has ${M.an.openEdges} open edges`);if(info.dropped)warn.push('Some outlines did not close')}
  if(stats&&info.profile===false)warn.push('A1 profile missing: preview only');
  d.innerHTML=h;$('sum').textContent=warn.join(' · ');
  $('byf').innerHTML=stats?stats.byFeature.map((b,k)=>b.len?row(FEATURES[k],`${dur(b.t)} · ${(b.len/1000).toFixed(2)}`,'m'):'').join('')+row('Travel',(stats.travel/1000).toFixed(2),'m')+row('Retractions',stats.retracts)+row('First layer',dur(stats.firstLayerTime)):'';
  $('b-save').disabled=!stats||stats.outside||info.profile===false}

/* ---------- keys ---------- */
addEventListener('keydown',e=>{
  const k=e.key.toLowerCase(),typing=e.target.matches&&e.target.matches('input:not([type=range]),select,textarea');
  if((e.metaKey||e.ctrlKey)&&k==='s'){e.preventDefault();saveFile();return}
  if((e.metaKey||e.ctrlKey)&&k==='o'){e.preventDefault();$('file').click();return}
  if(typing||e.metaKey||e.ctrlKey||e.altKey)return;
  if(k==='f')vp.fit();else if(k==='h')vp.home();else if(k==='p')panel(!S.panel.open);else if(k==='r')setMode(mode==='preview'?'model':'preview');
  else if(k==='e')toggle('edges');else if(k==='t')toggle('travel');else if(k==='d')toggle('dims');
  else if(k==='o'){const i=sel>=0?sel:hov;if(i>=0)setOpen(i,!isOpen(i))}
  else if(k==='l'){const i=sel>=0?sel:hov;if(i>=0)flatten(i)}
  else if(k==='escape'){if(sel>=0)select(-1);else if(sec.axis)setSection(null)}
  else if((k==='arrowup'||k==='arrowdown')&&mode==='preview'&&pv&&!e.target.matches('input')){e.preventDefault();layer+=(k==='arrowup'?1:-1)*(e.shiftKey?10:1);layerUI()}});

/* ---------- start ---------- */
buildPanel();buildModelRows();
const printer=mountPrinter($('printer'),{makeFile,say,store,tool:TOOL,plate:()=>S.P.bedType});
for(const k of ['edges','plate','dims'])toggle(k,S.show[k]);
FEATURES.forEach((_,k)=>vp.setFeature(k,!!S.feat[k]));setTravel(S.show.travel);
panel(S.panel.open);
(async()=>{
  const [mesh,job]=await Promise.all([idb.get('mesh'),idb.get('job')]);
  const mine=name=>job&&job.name===name?job:null;
  if(mesh&&mesh.pos&&mesh.pos.byteLength>=36)setModel(mesh.name||'Part',new Float32Array(mesh.pos),mine(mesh.name||'Part'));else setModel('Sample block',sampleBlock(),mine('Sample block'));
  vp.fit();
  try{const r=await fetch(new URL('./profiles/bambu-a1.json',import.meta.url));if(!r.ok)throw new Error(r.status);engine.post({t:'profile',prof:await r.json()});schedule()}
  catch(e){console.warn('A1 profile not loaded:',e.message)}
})();
/* for tests and the console */
window.slicer={get state(){return {S,M,stats,info,mode,layer,sel,hov,jobId,doneId,inPage:engine.inPage}},vp,makeFile,settled,select,setOpen,setMode,setP,loadFile};
