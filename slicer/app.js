/* Slicer A1: the page. State, the navigator, the toolbar and strips, the settings panel, and the link to the
   slicing engine. Everything is live: a changed value re-slices in the background and the view follows.
   There may be several parts on several plates. One part is in hand (M): the model rows, the face strip and the
   dimensions are its. The plate it stands on is the plate in use: the one sliced, previewed, saved and sent. */
import {createViewport,FEATURE_COLOURS} from './viewport.js';
import {parseSTL,analyse,treeOf,rayHit,place,layFlat,sampleBlock} from './mesh.js';
import {SETTINGS,GROUPS,DEFAULTS,FILAMENTS,FEATURES,MACHINE,clampSettings} from './settings.js';
import {arrange,plateOrigin,plateAt} from './arrange.js';
import {pattern} from './engine/infill.js';
import {mountPrinter} from './printer/link.js';
import {mountPlot,isDrawing} from './plot/ui.js';

export const TOOL={name:'Slicer A1',v:'V1.3',date:'2026-12-23'};
const HISTORY=[{v:'V1.3',date:'2026-12-23',note:'Pen plotter (W): SVG, DXF, HPGL and pictures drawn with a pen on the A1, the pen set by touching the paper, a pen for each colour, and a printed pen holder'},
  {v:'V1.2',date:'2026-12-22',note:'Several parts at once: copies, a move tool, automatic arranging over as many plates as it takes, each plate sliced, saved and sent on its own. The printer is found on Wi-Fi'},
  {v:'V1.1',date:'2026-12-22',note:'Print file opens in Bambu Studio: settings table in the A1’s own shape, checked against Bambu Studio’s rules before saving'},{v:'V1.0',date:'2026-12-22',note:'First version'}];

const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const svg=(d,w=14,vb=16,sw=1.2)=>`<svg width="${w}" height="${w}" viewBox="0 0 ${vb} ${vb}" fill="none" stroke="currentColor" stroke-width="${sw}">${d}</svg>`;
const EYE=svg('<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>'),
  EYEOFF=svg('<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><path d="M2.5 13.5 13.5 2.5"/>'),
  CAR=svg('<path d="M2.5 1 5.5 4 2.5 7"/>',8,8),CLOSE=svg('<path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/>',12,12,1.3);
const dur=s=>{s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return h?`${h} h ${m} min`:m?`${m} min ${s%60} s`:`${s} s`};
const decimals=step=>(String(step).split('.')[1]||'').length;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

/* ---------- saved state ---------- */
const KEY='hash-slicer-1';
const store={get(k){try{return JSON.parse(localStorage.getItem(k))||{}}catch{return {}}},set(k,o){try{localStorage.setItem(k,JSON.stringify(o))}catch{}}};
/* a page reload after a new version: the host hands back what snapshot() returned; the browser's own storage wins when it has it */
const hot=(()=>{try{return self.claude&&self.claude.hot||null}catch{return null}})();
const saved={...(()=>{try{return hot&&hot.data&&hot.data.S||{}}catch{return {}}})(),...store.get(KEY)};
const S={P:clampSettings(saved.P||{}),colour:/^#[0-9a-f]{6}$/i.test(saved.colour||'')?saved.colour:'#b2401f',
  show:{edges:true,plate:true,travel:false,dims:true,...saved.show},feat:Array.isArray(saved.feat)&&saved.feat.length===FEATURES.length?saved.feat:FEATURES.map(()=>1),
  panel:{open:false,w:380,...saved.panel},groups:saved.groups||{},lock:saved.lock!==false,plot:saved.plot===true,tree:{faces:true,paths:false,...saved.tree}};
let saveT=0;const persist=()=>{clearTimeout(saveT);saveT=setTimeout(()=>store.set(KEY,S),200)};
try{hot&&hot.snapshot&&hot.snapshot(()=>({S}))}catch{}
addEventListener('pagehide',()=>store.set(KEY,S));
/* Meshes and where the parts stand are kept in the browser's database: 'scene' lists the parts, 'mesh:<id>' holds
   each file's triangles once (copies share it). V1.0 and V1.1 kept one part under 'mesh' and 'job'. */
const idb={db:null,
  open(){return this.db||(this.db=new Promise((res,rej)=>{const r=indexedDB.open('hash-slicer',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}))},
  async get(k){try{const d=await this.open();return await new Promise((res,rej)=>{const q=d.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}catch{return undefined}},
  async put(k,v){try{const d=await this.open();await new Promise((res,rej)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=res;t.onerror=()=>rej(t.error)})}catch{}},
  async del(k){try{const d=await this.open();await new Promise((res,rej)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').delete(k);t.oncomplete=res;t.onerror=()=>rej(t.error)})}catch{}}};

/* ---------- the view ---------- */
const view=$('view'),corner=$('corner'),bar=$('bar'),BED=MACHINE.bed;
const meshes=new Map(),parts=[];          /* meshes: id -> {id,name,pos,an,T}, one per file. parts: every part on every plate */
let plot=null,profile=null,M=null,plateNow=0,sel=-1,hov=-1,hovP=null,tool=null,mode='model',uid=0,jobId=0,doneId=0,waiting=false,stats=null,info={},pv=null,layer=0,atTop=true,single=false;
const sec={axis:null,at:0,flip:false};
const byId=id=>parts.find(p=>p.id===id),onPlate=k=>parts.filter(p=>p.plate===k),plates=()=>parts.reduce((n,p)=>Math.max(n,p.plate+1),1);
const vp=createViewport(view,{bed:BED,zone:MACHINE.wrapZone,onPick:pick,onHover:h=>{const p=h&&tool!=='move'?byId(h.part):null;hover(p,p?p.an.face[h.tri]:-1)},onMove:moved});

function invert(m){const a=m[0],b=m[1],c=m[2],d=m[4],e=m[5],f=m[6],g=m[8],h=m[9],i=m[10],A=e*i-f*h,B=f*g-d*i,C=d*h-e*g,k=1/(a*A+b*B+c*C);
  const r=[A*k,(c*h-b*i)*k,(b*f-c*e)*k,0,B*k,(a*i-c*g)*k,(c*d-a*f)*k,0,C*k,(b*g-a*h)*k,(a*e-b*d)*k,0];
  r[3]=-(r[0]*m[3]+r[1]*m[7]+r[2]*m[11]);r[7]=-(r[4]*m[3]+r[5]*m[7]+r[6]*m[11]);r[11]=-(r[8]*m[3]+r[9]*m[7]+r[10]*m[11]);return r}
/* the pick ray is taken into each part's own space, so a tree is built once per file; the nearest hit wins */
vp.setPicker((ox,oy,oz,dx,dy,dz)=>{if(plot&&plot.on)return plot.hit(ox,oy,oz,dx,dy,dz);let best=null;
  for(const p of parts){const v=p.inv,h=rayHit(p.T,v[0]*ox+v[1]*oy+v[2]*oz+v[3],v[4]*ox+v[5]*oy+v[6]*oz+v[7],v[8]*ox+v[9]*oy+v[10]*oz+v[11],v[0]*dx+v[1]*dy+v[2]*dz,v[4]*dx+v[5]*dy+v[6]*dz,v[8]*dx+v[9]*dy+v[10]*dz);
    if(h&&(!best||h.t<best.t)){best=h;best.part=p.id;best.cut=p.plate===plateNow}}
  return best});

/* ---------- parts: files, copies, where they stand ---------- */
const PLACE0=()=>({q:[0,0,0,1],rz:0,sx:1,sy:1,sz:1,px:BED[0]/2,py:BED[1]/2});
function addMesh(id,name,pos){const m={id,name,pos,an:analyse(pos),T:treeOf(pos)};meshes.set(id,m);return m}
/* geo names the mesh as it is turned and scaled, face names which faces are open: the engine keeps its work under
   these two, so copies that match are cut and planned once */
const geoKey=p=>[p.mesh,p.q.map(v=>+v.toFixed(6)).join(','),p.rz,p.sx,p.sy,p.sz].join('|');
const faceKey=p=>S.P.faceDefault[0]+[...p.marks].sort((a,b)=>a[0]-b[0]).map(([i,v])=>i+v[0]).join(',');
function newPart(mesh,job={}){
  const p={id:'p'+(++uid),mesh:mesh.id,name:job.name||mesh.name,pos:mesh.pos,an:mesh.an,T:mesh.T,...PLACE0(),plate:0,marks:new Map(),out:null};
  for(const k of ['rz','sx','sy','sz','px','py'])if(isFinite(job[k]))p[k]=+job[k];
  if(Number.isInteger(job.plate)&&job.plate>=0)p.plate=job.plate;
  if(Array.isArray(job.q)&&job.q.length===4)p.q=job.q.slice();
  for(const [i,v] of job.marks||[])if(i<mesh.an.faces.length)p.marks.set(i,v);
  parts.push(p);vp.addPart(p.id,{pos:mesh.pos,face:mesh.an.face,edges:mesh.an.edges,nFaces:mesh.an.faces.length});
  p.face=faceKey(p);shape(p);paint(p);return p}
/* the part was turned or scaled: its box and volume, and new triangles for the engine */
function shape(p){const pl=place(p.pos,{...p,px:0,py:0});p.pl={m0:pl.m,size:pl.size,volume:pl.volume};p.geo=geoKey(p);
  p.out=p.plate===plateNow&&!have.geos.has(p.geo)?pl.pos:null;seat(p)}
/* the part was moved: only its matrix changes */
function seat(p){const o=plateOrigin(p.plate,BED),m=p.pl.m0.slice(),s=p.pl.size;m[3]+=p.px+o[0];m[7]+=p.py+o[1];
  p.pl.m=m;p.pl.min=[p.px-s[0]/2,p.py-s[1]/2,0];p.inv=invert(m);
  vp.placePart(p.id,m,s,[p.pl.min[0]+o[0],p.pl.min[1]+o[1],0]);if(p===M)vp.setDims({min:[p.pl.min[0]+o[0],p.pl.min[1]+o[1],0],size:s})}
const gapNow=()=>S.P.partGap+2*S.P.brim;
/* a free place for one more part, beside the others: on the plate in use if there is room, else the next */
function findRoom(p){
  const items=parts.map(q=>q===p?{id:q.id,w:q.pl.size[0],d:q.pl.size[1]}:{id:q.id,w:q.pl.size[0],d:q.pl.size[1],fixed:{plate:q.plate,x:q.px,y:q.py}});
  const u=arrange(items,{bed:BED,gap:gapNow(),keepOut:[MACHINE.wrapZone],turn:false,start:plateNow,near:[BED[0]/2,BED[1]/2]}).get(p.id);
  p.plate=u.plate;p.px=u.x;p.py=u.y;seat(p)}
/* plates are numbered without gaps: one left empty closes up */
function tidy(){const used=[...new Set(parts.map(p=>p.plate))].sort((a,b)=>a-b);
  for(const p of parts){const k=used.indexOf(p.plate);if(k!==p.plate){p.plate=k;seat(p)}}}
/* after any change to what stands where: the view, the lists and the slice follow */
function sync(slice=true){
  if(plot&&plot.on){if(slice)saveScene();return}
  tidy();const k=M?M.plate:0;
  if(k!==plateNow){plateNow=k;stats=null;info={};setPreview(null);shut.clear()}
  vp.setPlates(plates(),plateNow,tool==='move');vp.setCurrent(M?M.id:null,new Set(onPlate(plateNow).map(p=>p.id)));
  if(M)seat(M);else vp.setDims(null);
  $('t-name').textContent=M?M.name:'No part';document.title=(M?M.name+' · ':'')+TOOL.name;
  if(sec.axis)secRange();modelRows();buildTree();faceStrip();moveStrip();statsOut();summaries();
  if(slice){schedule();saveScene()}}
/* take a part in hand */
function take(p){if(p===M)return;const o=M,s=sel;M=p;sel=-1;if(o&&s>=0&&parts.includes(o))vp.setFace(o.id,s,flagsOf(o,s));
  const moved=!!p&&p.plate!==plateNow;sync(moved);if(!moved)saveScene();if(sec.axis)setSection(sec.axis)}
function copyPart(p=M){if(!p)return null;const c=newPart(meshes.get(p.mesh),{name:p.name,q:p.q,rz:p.rz,sx:p.sx,sy:p.sy,sz:p.sz,marks:[...p.marks]});findRoom(c);take(c);sync();return c}
function removePart(p=M){if(!p)return;const i=parts.indexOf(p);if(i<0)return;
  parts.splice(i,1);vp.removePart(p.id);if(hovP===p){hovP=null;hov=-1}
  if(!parts.some(q=>q.mesh===p.mesh)){meshes.delete(p.mesh);idb.del('mesh:'+p.mesh)}
  if(M===p){sel=-1;M=onPlate(p.plate)[0]||parts[Math.min(i,parts.length-1)]||null}
  sync()}
function arrangeAll(){if(!parts.length)return;
  const r=arrange(parts.map(p=>({id:p.id,w:p.pl.size[0],d:p.pl.size[1]})),{bed:BED,gap:gapNow(),keepOut:[MACHINE.wrapZone]});let big=0;
  for(const p of parts){const u=r.get(p.id);p.plate=u.plate;p.px=u.x;p.py=u.y;if(!u.fits)big++;if(u.turned){p.rz=p.rz+90>180?p.rz-270:p.rz+90;shape(p)}else seat(p)}
  sync();vp.home();const n=plates();say(big?'A part is larger than the plate':`${parts.length} part${parts.length>1?'s':''} on ${n} plate${n>1?'s':''}`,!!big)}
let sceneT=0;function saveScene(){clearTimeout(sceneT);sceneT=setTimeout(()=>idb.put('scene',{v:1,cur:parts.indexOf(M),
  parts:parts.map(p=>({mesh:p.mesh,file:meshes.get(p.mesh).name,name:p.name,q:p.q,rz:p.rz,sx:p.sx,sy:p.sy,sz:p.sz,px:p.px,py:p.py,plate:p.plate,marks:[...p.marks]}))}),300)}

/* ---------- faces ---------- */
const isOpen=(p,i)=>{const m=p.marks.get(i);return m?m==='open':S.P.faceDefault==='open'};
const flagsOf=(p,i)=>(isOpen(p,i)?1:0)|(p===hovP&&i===hov?2:0)|(p===M&&i===sel?4:0);
function paint(p){const n=p.an.faces.length,a=new Uint8Array(n);for(let i=0;i<n;i++)a[i]=flagsOf(p,i);vp.setFaces(p.id,a)}
function worldNormal(p,i){const n=p.an.faces[i].n,v=p.inv,x=v[0]*n[0]+v[4]*n[1]+v[8]*n[2],y=v[1]*n[0]+v[5]*n[1]+v[9]*n[2],z=v[2]*n[0]+v[6]*n[1]+v[10]*n[2],l=Math.hypot(x,y,z)||1;return [x/l,y/l,z/l]}
function faceLabel(p,i){const f=p.an.faces[i];if(!f.flat)return 'Curved';const [x,y,z]=worldNormal(p,i),t=0.996;return z>t?'Top':z<-t?'Bottom':y<-t?'Front':y>t?'Back':x<-t?'Left':x>t?'Right':'Slanted'}
function faceArea(p,i){const f=p.an.face,a0=p.pos,m=p.pl.m;let a=0;
  for(let t=0;t<f.length;t++){if(f[t]!==i)continue;const o=9*t,ux=a0[o+3]-a0[o],uy=a0[o+4]-a0[o+1],uz=a0[o+5]-a0[o+2],vx=a0[o+6]-a0[o],vy=a0[o+7]-a0[o+1],vz=a0[o+8]-a0[o+2],
    Ux=m[0]*ux+m[1]*uy+m[2]*uz,Uy=m[4]*ux+m[5]*uy+m[6]*uz,Uz=m[8]*ux+m[9]*uy+m[10]*uz,Vx=m[0]*vx+m[1]*vy+m[2]*vz,Vy=m[4]*vx+m[5]*vy+m[6]*vz,Vz=m[8]*vx+m[9]*vy+m[10]*vz;
    a+=Math.hypot(Uy*Vz-Uz*Vy,Uz*Vx-Ux*Vz,Ux*Vy-Uy*Vx)/2}
  return a}
function tagsOf(p){const f=p.an.face,open=new Uint8Array(p.an.faces.length),tag=new Uint8Array(f.length);for(let i=0;i<open.length;i++)open[i]=isOpen(p,i)?1:0;for(let t=0;t<f.length;t++)tag[t]=open[f[t]];return tag}
function setOpen(i,open,p=M){if(!p||i<0)return;
  if(open===(S.P.faceDefault==='open'))p.marks.delete(i);else p.marks.set(i,open?'open':'covered');
  p.face=faceKey(p);vp.setFace(p.id,i,flagsOf(p,i));buildTree();faceStrip();summaries();schedule();saveScene()}
function hover(p,i){if(p===hovP&&i===hov)return;const op=hovP,oi=hov;hovP=i>=0?p:null;hov=hovP?i:-1;
  if(op&&oi>=0&&parts.includes(op))vp.setFace(op.id,oi,flagsOf(op,oi));if(hovP)vp.setFace(hovP.id,hov,flagsOf(hovP,hov))}
function select(i,toggle){if(!M)return;if(toggle&&i===sel)i=-1;const o=sel;sel=i;if(o>=0)vp.setFace(M.id,o,flagsOf(M,o));if(i>=0)vp.setFace(M.id,i,flagsOf(M,i));faceStrip();treeMarks()}
function flatten(i,p=M){if(!p||i<0)return;p.q=layFlat(p.q,p.an.faces[i].n);shape(p);sync();vp.fit()}
/* a click in the view: a face of the part in hand, another part, another plate, or nothing */
function pick(h,ground){
  if(plot&&plot.on)return;
  const p=h&&byId(h.part);
  if(p){if(tool==='move'){take(p);return}
    const f=p.an.face[h.tri];if(p!==M){take(p);select(f)}else select(f,true);return}
  if(ground&&plates()>1){const k=plateAt(ground.x,ground.y,BED,plates()-1),o=plateOrigin(k,BED),first=onPlate(k)[0];
    if(k!==plateNow&&first&&ground.x>=o[0]&&ground.x<=o[0]+BED[0]&&ground.y>=o[1]&&ground.y<=o[1]+BED[1]){take(first);return}}
  select(-1)}

/* ---------- the move tool ---------- */
let grab=null;
function setTool(t){tool=t||null;vp.setTool(tool);const b=$('b-move'),on=tool==='move';b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);if(on)hover(null,-1);
  vp.setPlates(plates(),plateNow,on);moveStrip()}
/* the view reports a part being dragged: dx, dy from where it was taken hold of */
function moved(id,dx,dy,phase){if(plot.on){plot.drag(dx,dy,phase);return}const p=byId(id);if(!p)return;
  if(phase==='start'){take(p);const o=plateOrigin(p.plate,BED);grab={x:p.px+o[0],y:p.py+o[1]};return}
  if(!grab)return;const X=grab.x+dx,Y=grab.y+dy;
  if(phase==='move'){const o=plateOrigin(p.plate,BED);p.px=X-o[0];p.py=Y-o[1];seat(p);moveStrip();return}
  /* let go: the plate under it, or one more when it is let go where no plate is yet; the same spot on that plate */
  grab=null;const cell=plateAt(X,Y,BED,Infinity),o=plateOrigin(cell,BED);
  p.plate=Math.min(cell,plates());[p.px,p.py]=onto(p,Math.round((X-o[0])*10)/10,Math.round((Y-o[1])*10)/10);seat(p);sync()}
/* a part moved by hand stays whole on its plate */
const onto=(p,x,y)=>{const a=Math.min(p.pl.size[0],BED[0])/2,b=Math.min(p.pl.size[1],BED[1])/2;return [clamp(x,a,BED[0]-a),clamp(y,b,BED[1]-b)]};
function nudge(dx,dy){if(!M)return;[M.px,M.py]=onto(M,M.px+dx,M.py+dy);seat(M);sync()}
function moveStrip(){const on=tool==='move'&&!(plot&&plot.on);$('s-move').hidden=!on;if(!on)return;
  $('mn').textContent=M?`${M.name} · X ${M.px.toFixed(1)} · Y ${M.py.toFixed(1)}${plates()>1?' · Plate '+(M.plate+1):''}`:'Move';
  for(const id of ['mturn','mcopy','mdel'])$(id).disabled=!M}
$('mturn').onclick=()=>{if(!M)return;M.rz=M.rz+90>180?M.rz-270:M.rz+90;shape(M);sync()};
$('mcopy').onclick=()=>copyPart();$('mdel').onclick=()=>removePart();$('moff').onclick=()=>setTool(null);

/* ---------- the engine ---------- */
const files=new Map(),settledQ=[],have={geos:new Set(),faces:new Set()};let fileId=0,timer=0,healed=0;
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
function stalled(){doneId=jobId;stats=null;setPreview(null);statsOut();progress(null);say('Slicing stalled',true);have.geos.clear();have.faces.clear();settledQ.splice(0).forEach(f=>f())}
function schedule(){if(plot&&plot.on)return;waiting=true;clearTimeout(timer);timer=setTimeout(send,80)}
/* the plate in use goes to the engine: each part by its names and its place, with triangles and face tags only
   where the engine has not seen that name yet */
function send(){waiting=false;const id=++jobId,list=onPlate(plateNow);
  if(!list.length){doneId=id;stats=null;info={};setPreview(null);statsOut();buildTree();progress(null);settledQ.splice(0).forEach(f=>f());return}
  const keep=new Set(parts.map(p=>p.geo+'#'+p.face)),used=new Set(parts.map(p=>p.geo)),msg={t:'slice',id,P:S.P,colour:S.colour,parts:[],keep:parts.map(p=>[p.geo,p.face])},tr=[];
  for(const p of list){const k=p.geo+'#'+p.face,o={geo:p.geo,face:p.face,name:p.name,x:p.px,y:p.py,height:p.pl.size[2]};
    if(!have.geos.has(p.geo)){o.pos=p.out||place(p.pos,{...p,px:0,py:0}).pos;tr.push(o.pos.buffer);have.geos.add(p.geo)}
    if(!have.faces.has(k)){o.tag=tagsOf(p);have.faces.add(k)}
    p.out=null;msg.parts.push(o)}
  /* the engine drops what is no longer named: forget the same here */
  for(const k of [...have.faces])if(!keep.has(k))have.faces.delete(k);for(const g of [...have.geos])if(!used.has(g))have.geos.delete(g);
  progress('slice',0);engine.post(msg,tr)}
function onEngine(m){
  if(m.t==='progress'){if(m.id===jobId)progress(m.stage,m.k);return}
  if(m.t==='done'){if(m.id!==jobId)return;doneId=m.id;healed=0;stats=m.empty?null:m.stats;info=m;if(plot.on){progress(null);if(!waiting)settledQ.splice(0).forEach(f=>f());return}setPreview(m.empty?null:m.preview);statsOut();buildTree();progress(null);
    if(!waiting)settledQ.splice(0).forEach(f=>f());return}
  if(m.t==='file'){const f=files.get(m.id);if(f){files.delete(m.id);f.res(m.bytes)}return}
  if(m.t==='error'){const f=files.get(m.id);if(f&&m.for==='export'){files.delete(m.id);f.rej(new Error(m.message))}
    /* the engine lost a mesh this page thought it had: send everything again, once */
    else if(m.for==='slice'&&/without its mesh/.test(m.message)&&!healed++){have.geos.clear();have.faces.clear();schedule()}
    else{console.error('slicer:',m.message);progress(null);say(m.message,true)}}}
const STAGE={slice:'Cutting layers',paths:'Planning paths',gcode:'Writing G-code'};
function progress(stage,k=0){
  if(!stage){bar.classList.remove('on');bar.style.width='0';if(!sayT)corner.textContent='mm · Z up';return}
  const p=stage==='slice'?0.02+0.08*k:stage==='paths'?0.1+0.8*k:0.95;bar.classList.add('on');bar.style.width=(p*100).toFixed(1)+'%';if(!sayT)corner.textContent=STAGE[stage]}
let sayT=0;function say(text,warn){clearTimeout(sayT);corner.textContent=text;corner.classList.toggle('warn',!!warn);sayT=setTimeout(()=>{sayT=0;corner.classList.remove('warn');corner.textContent='mm · Z up'},warn?6000:2500)}
const settled=()=>new Promise(r=>{if(!waiting&&doneId===jobId)r();else settledQ.push(r)});
const safeName=s=>(s.replace(/[^\w\- .]+/g,'_').replace(/^\.+/,'').slice(0,60).trim()||'part');
/* what a plate's print is called: its first part, how many more there are, and its number when there are several plates */
function plateName(k=plateNow){const l=onPlate(k);return l.length?l[0].name+(l.length>1?` and ${l.length-1} more`:'')+(plates()>1?` - plate ${k+1}`:''):''}
/* The print file for the plate in use: waits for the slice to settle, takes the pictures, packs it. */
const makeBytes=(m,thumbs=m.thumbs)=>new Promise((res,rej)=>{const id=++fileId;files.set(id,{res,rej});engine.post({t:'export',id,...m},Object.values(thumbs).map(t=>t.rgba.buffer))});
async function makeFile(want='3mf'){
  if(plot.on)return plot.makeFile(want,safeName);
  if(!onPlate(plateNow).length)throw new Error('No model');await settled();
  if(!stats)throw new Error('Nothing to print');
  if(stats.outside)throw new Error((onPlate(plateNow).length>1?'A part is ':'Model is ')+stats.warn[0]);
  if(want==='3mf'&&!info.profile)throw new Error('A1 profile missing');
  const thumbs={};if(want==='3mf'){const keep=mode;vp.setMode('model');thumbs.plate=vp.snapshot(512,S.colour);thumbs.small=vp.snapshot(128,S.colour);vp.setMode(keep)}
  const bytes=await makeBytes({want,thumbs,colour:S.colour.toUpperCase()});
  const name=plateName();return {name:safeName(name)+(want==='3mf'?'.gcode.3mf':'.gcode.txt'),bytes,stats,part:name,plate:plateNow}}

/* ---------- preview, layers, modes, section ---------- */
const lr=$('lr'),lv=$('lv'),sr=$('sr'),sv=$('sv');
function setPreview(p){pv=p;vp.setPreview(p,plot.on?[0,0]:plateOrigin(plateNow,BED));const n=p?p.start.length-1:0;lr.max=lv.max=Math.max(1,n);if(atTop||layer>n-1)layer=n-1;$('s-layer').hidden=mode!=='preview'||!pv;layerUI()}
function layerUI(){if(!pv)return;const n=pv.start.length-1;layer=Math.max(0,Math.min(n-1,layer));atTop=layer===n-1;lr.value=lv.value=layer+1;
  if(plot.on){$('ln').textContent=plot.line(layer);vp.setLayers(0,layer);return}
  $('ln').textContent=`Layer ${layer+1}/${n} · Z ${pv.z[layer].toFixed(2)} · ${dur(pv.layerTime[layer])}`;vp.setLayers(single?layer:0,layer)}
lr.oninput=()=>{layer=lr.value-1;layerUI()};lv.oninput=()=>{if(lv.value!==''){layer=lv.value-1;layerUI()}};
$('lone').onclick=()=>{single=!single;$('lone').classList.toggle('on',single);$('lone').setAttribute('aria-pressed',single);layerUI()};
function setMode(m){if(plot&&plot.on)m='preview';mode=m;vp.setMode(m);const on=m==='preview';$('b-prev').classList.toggle('on',on);$('b-prev').setAttribute('aria-pressed',on);$('s-layer').hidden=!on||!pv;treeMarks();layerUI()}
/* the section is set in the plate's own millimetres and cuts the parts of the plate in use */
const cutAt=()=>vp.setSection(sec.axis,sec.at+(sec.axis==='z'?0:plateOrigin(plateNow,BED)['xy'.indexOf(sec.axis)]),sec.flip);
function secRange(){if(!sec.axis||!M)return;const k='xyz'.indexOf(sec.axis),lo=M.pl.min[k],hi=lo+M.pl.size[k];
  sr.min=sv.min=(Math.floor(lo*10)/10).toFixed(1);sr.max=sv.max=(Math.ceil(hi*10)/10).toFixed(1);sr.dataset.mid=((lo+hi)/2).toFixed(1);
  sec.at=Math.min(hi,Math.max(lo,sec.at));sr.value=sv.value=sec.at.toFixed(1);sr._paint&&sr._paint();cutAt()}
function setSection(axis){sec.axis=axis;document.querySelectorAll('#tbar [data-ax]').forEach(b=>b.classList.toggle('on',b.dataset.ax===axis));$('s-sec').hidden=!axis;
  if(!axis){vp.setSection(null);return}
  const k='xyz'.indexOf(axis);sec.at=M?M.pl.min[k]+M.pl.size[k]/2:0;sec.flip=false;$('sn').textContent='Section '+axis.toUpperCase();$('sn').style.boxShadow=`inset 0 -2px 0 var(--axis-${axis})`;secRange()}
sr.oninput=()=>{sec.at=+sr.value;sv.value=sr.value;cutAt()};
sv.oninput=()=>{if(sv.value==='')return;sec.at=+sv.value;sr.value=sv.value;sr._paint&&sr._paint();cutAt()};
$('sflip').onclick=()=>{sec.flip=!sec.flip;cutAt()};$('soff').onclick=()=>setSection(null);

/* A slider with a neutral value snaps to it, shows a tick there, and the tick resets it (reads min, max and mid live). */
function magnet(r){const w=document.createElement('span');w.className='h-rng';r.parentNode.insertBefore(w,r);w.appendChild(r);
  const t=document.createElement('button');t.type='button';t.className='h-mid';t.title='Centre';t.setAttribute('aria-label','Reset to centre');w.appendChild(t);
  const mid=()=>r.dataset.mid!==undefined&&r.dataset.mid!==''?+r.dataset.mid:(+r.min+ +r.max)/2;
  const paint=()=>{w.style.setProperty('--mid',(mid()-r.min)/((r.max-r.min)||1));w.classList.toggle('at',Math.abs(r.value-mid())<1e-9)};
  r.addEventListener('input',()=>{const m=mid();if(Math.abs(r.value-m)<=(r.max-r.min)*0.03&&+r.value!==m)r.value=m;paint()},true);
  t.addEventListener('click',()=>{r.value=mid();r.dispatchEvent(new Event('input',{bubbles:true}));r.focus()});r._paint=paint;paint()}
magnet(sr);

/* ---------- face strip ---------- */
function faceStrip(){const on=!!M&&sel>=0&&!(plot&&plot.on);$('s-face').hidden=!on;if(!on)return;
  $('fn').textContent=`Face ${sel+1} · ${faceLabel(M,sel)} · ${faceArea(M,sel).toFixed(0)} mm²`;const o=isOpen(M,sel);$('fopen').classList.toggle('on',o);$('fopen').setAttribute('aria-pressed',o)}
$('fopen').onclick=()=>setOpen(sel,!isOpen(M,sel));$('fflat').onclick=()=>flatten(sel);$('fclr').onclick=()=>select(-1);

/* ---------- navigator: plates and their parts, the faces of the part in hand, the toolpaths ---------- */
const tree=$('tree'),shut=new Set(),ROWS=12;        /* shut: plates whose arrow was turned from where it starts */
function buildTree(){
  if(plot&&plot.on){tree.innerHTML=plot.tree(EYE,EYEOFF)+`<div class="h-tr${S.show.travel?'':' off'}" data-feat="travel"><span class="car"></span><button class="nm"><span class="h-sw" style="background:var(--mute)"></span>Travel<em>${plot.job?(plot.job.stats.travel/1000).toFixed(1)+' m':''}</em></button><button class="eye" title="${S.show.travel?'Hide':'Show'}" aria-label="${S.show.travel?'Hide':'Show'} travel">${S.show.travel?EYE:EYEOFF}</button></div>`;return}
  const defOpen=S.P.faceDefault==='open',n=pv?pv.start.length-1:0,by=stats?stats.byFeature:null,np=plates();
  const car=(id,open)=>`<button class="car${open?' open':''}" data-car="${id}" title="${open?'Collapse':'Expand'}" aria-label="${open?'Collapse':'Expand'}">${CAR}</button>`;
  let h=parts.length?'':`<div class="h-tr off" data-id="none"><span class="car"></span><button class="nm" title="Open STL">No parts</button></div>`;
  /* the plate in use lists its parts (a dozen at most, round the part in hand); the others open on their arrow */
  for(let k=0;k<np&&parts.length;k++){const list=onPlate(k),open=np===1||shut.has(k)!==(k===plateNow),at=Math.max(0,Math.min(list.length-ROWS,list.indexOf(M)-ROWS/2));
    if(np>1)h+=`<div class="h-tr${k===plateNow?' cur':''}" data-plate="${k}">${car('plate'+k,open)}<button class="nm">Plate ${k+1}<em>${list.length} part${list.length>1?'s':''}</em></button></div>`;
    if(open)for(const p of list.slice(at,at+ROWS))h+=`<div class="h-tr${np>1?' sub':''}${p===M&&parts.length>1?' on':''}" data-part="${p.id}"><span class="car"></span><button class="nm" title="Fit (F)">${esc(p.name)}<em>${p.pl.size.map(v=>v.toFixed(0)).join(' × ')}</em></button><button class="eye" title="Remove part" aria-label="Remove ${esc(p.name)}">${CLOSE}</button></div>`;
    if(open&&list.length>ROWS)h+=`<div class="h-tr sub off"><span class="car"></span><span class="nm">${list.length-ROWS} more</span></div>`}
  if(M){const marks=[...M.marks.keys()].sort((a,b)=>a-b);
    h+=`<div class="h-tr" data-id="faces">${car('faces',S.tree.faces)}<button class="nm">${defOpen?'Covered faces':'Open faces'}<em>${marks.length}</em></button></div>`;
    for(const i of marks.slice(0,60))h+=`<div class="h-tr sub" data-face="${i}"${S.tree.faces?'':' hidden'}><span class="car"></span><button class="nm">Face ${i+1}<em>${faceLabel(M,i)}</em></button><button class="eye" title="${defOpen?'Open':'Cover'} this face" aria-label="${defOpen?'Open':'Cover'} face ${i+1}">${CLOSE}</button></div>`}
  if(parts.length){
    h+=`<div class="h-tr" data-id="paths">${car('paths',S.tree.paths)}<button class="nm" title="Toolpaths (R)">Toolpaths<em>${n?n+' layers':''}</em></button></div>`;
    FEATURES.forEach((name,k)=>{if(by&&!by[k].len&&k>5)return;
      h+=`<div class="h-tr sub${S.feat[k]?'':' off'}" data-feat="${k}"${S.tree.paths?'':' hidden'}><span class="car"></span><button class="nm"><span class="h-sw" style="background:${FEATURE_COLOURS[k]}"></span>${name}<em>${by&&by[k].len?dur(by[k].t):''}</em></button><button class="eye" title="${S.feat[k]?'Hide':'Show'}" aria-label="${S.feat[k]?'Hide':'Show'} ${name}">${S.feat[k]?EYE:EYEOFF}</button></div>`});
    h+=`<div class="h-tr sub${S.show.travel?'':' off'}" data-feat="travel"${S.tree.paths?'':' hidden'}><span class="car"></span><button class="nm"><span class="h-sw" style="background:var(--mute)"></span>Travel<em>${stats?(stats.travel/1000).toFixed(1)+' m':''}</em></button><button class="eye" title="${S.show.travel?'Hide':'Show'}" aria-label="${S.show.travel?'Hide':'Show'} travel">${S.show.travel?EYE:EYEOFF}</button></div>`}
  tree.innerHTML=h;treeMarks()}
function treeMarks(){tree.querySelectorAll('[data-face]').forEach(r=>r.classList.toggle('on',+r.dataset.face===sel));const p=tree.querySelector('[data-id=paths]');if(p)p.classList.toggle('on',mode==='preview')}
function setFeat(k,on){S.feat[k]=on?1:0;vp.setFeature(k,on);persist()}
function setTravel(on){S.show.travel=on;vp.setTravel(on);const b=document.querySelector('#tbar [data-tg=travel]');b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);persist()}
tree.addEventListener('click',e=>{const r=e.target.closest('.h-tr');if(!r)return;if(plot.on&&r.dataset.feat===undefined){plot.treeClick(r);return}
  const car=e.target.closest('.car[data-car]');
  if(car&&car.dataset.car.startsWith('plate')){const k=+car.dataset.car.slice(5);if(shut.has(k))shut.delete(k);else shut.add(k);buildTree();return}
  if(car){S.tree[car.dataset.car]=!S.tree[car.dataset.car];persist();buildTree();return}
  if(r.dataset.part!==undefined){const p=byId(r.dataset.part);if(!p)return;if(e.target.closest('.eye')){removePart(p);return}
    if(p===M)select(-1);else take(p);vp.fit();return}
  if(r.dataset.plate!==undefined){const p=onPlate(+r.dataset.plate)[0];if(p&&p.plate!==plateNow)take(p);return}
  if(r.dataset.face!==undefined){const i=+r.dataset.face;if(e.target.closest('.eye'))setOpen(i,!isOpen(M,i));else select(i,true);return}
  if(r.dataset.feat!==undefined){const k=r.dataset.feat;
    if(k==='travel'){setTravel(!S.show.travel);buildTree();return}
    if(e.target.closest('.eye'))setFeat(+k,!S.feat[+k]);
    else{const solo=S.feat.every((v,j)=>!!v===(j===+k));FEATURES.forEach((_,j)=>setFeat(j,solo||j===+k))}       /* the name shows that line type alone; again brings all back */
    if(mode!=='preview')setMode('preview');buildTree();return}
  if(r.dataset.id==='none')$('file').click();
  else if(r.dataset.id==='paths')setMode(mode==='preview'?'model':'preview');
  else if(r.dataset.id==='faces'){S.tree.faces=!S.tree.faces;persist();buildTree()}});
tree.addEventListener('pointerover',e=>{const r=e.target.closest('[data-face]');hover(M,r?+r.dataset.face:-1)});
tree.addEventListener('pointerleave',()=>hover(null,-1));
view.addEventListener('pointermove',e=>{const r=tree.getBoundingClientRect();tree.classList.toggle('near',e.clientX<r.right+40&&e.clientY<r.bottom+40)});

/* ---------- toolbar ---------- */
$('b-open').onclick=()=>$('file').click();
$('b-move').onclick=()=>setTool(tool==='move'?null:'move');$('b-arr').onclick=()=>arrangeAll();
$('b-prev').onclick=()=>setMode(mode==='preview'?'model':'preview');
$('b-fit').onclick=()=>vp.fit();$('b-home').onclick=()=>vp.home();
document.querySelectorAll('#tbar [data-ax]').forEach(b=>b.onclick=()=>setSection(sec.axis===b.dataset.ax?null:b.dataset.ax));
function toggle(k,on=!S.show[k]){if(k==='travel'){setTravel(on);buildTree();return}S.show[k]=on;vp.setShow({[k]:on});
  const b=document.querySelector(`#tbar [data-tg=${k}]`);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);persist()}
document.querySelectorAll('#tbar [data-tg]').forEach(b=>b.onclick=()=>toggle(b.dataset.tg));
$('b-save').onclick=e=>e.shiftKey?saveAll():saveFile();
$('b-send').onclick=()=>{panel(true);$('printer').scrollIntoView({block:'start',behavior:'smooth'})};
async function saveFile(){try{say('Packing');const f=await makeFile('3mf');const how=await printer.save(f);if(how)say(how)}catch(e){say(e.message,true)}}
/* every plate, one print file each (Shift with the save button, or Ctrl+Shift+S) */
async function saveAll(){if(plot.on)return saveFile();const back=M,n=plates();let done=0;
  try{for(let k=0;k<n;k++){const p=onPlate(k)[0];if(!p)continue;take(p);say(`Packing plate ${k+1} of ${n}`);const f=await makeFile('3mf');if(await printer.save(f)!=='')done++}
    say(`${done} print file${done===1?'':'s'} saved`)}
  catch(e){say(e.message,true)}
  finally{if(back&&parts.includes(back))take(back)}}

/* ---------- files ---------- */
/* Opening files adds their parts to what is on the plates; the sample block makes way for the first real file. */
async function loadFiles(list){
  const dr=list.filter(f=>isDrawing(f.name));if(dr.length){if(await plot.load(dr[0]))await setPlot(true);return}
  if(plot.on)await setPlot(false);
  let last=null,n=0;
  for(const f of list){
    let pos;try{pos=parseSTL(await f.arrayBuffer())}catch(e){say('Not an STL file',true);continue}
    if(!pos||pos.length<9){say('No triangles in file',true);continue}
    n++;last=addPart(f.name.replace(/\.stl$/i,''),pos)}
  if(!last)return;
  take(last);sync();setMode('model');if(n>1)vp.home();else vp.fit()}
const loadFile=f=>loadFiles([f]);
function addPart(name,pos){
  if(parts.length&&parts.every(p=>p.mesh==='sample')){for(const p of parts.splice(0))vp.removePart(p.id);meshes.delete('sample');M=null;sel=-1;hovP=null;hov=-1}
  const id='m'+Date.now().toString(36)+(++uid),p=newPart(addMesh(id,name,pos));if(parts.length>1)findRoom(p);idb.put('mesh:'+id,pos.buffer.slice(0));return p}

/* ---------- the pen plotter (W): the same plate, view, save button and printer, with a drawing in place of the parts ---------- */
async function setPlot(on){
  if(on===plot.on)return;const b=$('b-plot');b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);$('app').classList.toggle('plotting',on);S.plot=on;persist();
  if(on){back={mode,tool};select(-1);hover(null,-1);setTool(null);if(sec.axis)setSection(null);clearTimeout(timer);waiting=false;vp.setPlates(1,0,false);vp.setTool('move');for(let k=0;k<8;k++)vp.setFeature(k,true);
    await plot.set(true);setMode('preview');if(!plot.src)setPreview(null);buildTree();statsOut();vp.home()}
  else{await plot.set(false);atTop=true;setTool(null);FEATURES.forEach((_,k)=>vp.setFeature(k,!!S.feat[k]));setPreview(null);stats=null;setMode(back.mode);plateNow=-1;sync();vp.fit()}}
let back={mode:'model'};
$('b-plot').onclick=()=>setPlot(!plot.on);
$('file').onchange=e=>{const fs=[...e.target.files];e.target.value='';if(fs.length)loadFiles(fs)};
let dragN=0;
view.addEventListener('dragenter',e=>{e.preventDefault();dragN++;view.classList.add('drag')});
view.addEventListener('dragover',e=>e.preventDefault());
view.addEventListener('dragleave',()=>{if(--dragN<=0){dragN=0;view.classList.remove('drag')}});
view.addEventListener('drop',e=>{e.preventDefault();dragN=0;view.classList.remove('drag');const all=[...e.dataTransfer.files],stl=all.filter(x=>/\.stl$/i.test(x.name)||isDrawing(x.name));if(stl.length||all.length)loadFiles(stl.length?stl:all.slice(0,1))});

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
/* the faces left unmarked changed sides: every part's tags and colours follow */
function retag(){for(const p of parts){p.face=faceKey(p);paint(p)}buildTree();faceStrip()}
function setP(k,v,from){const before=S.P;let next={...S.P,[k]:v};if(k==='filament'&&FILAMENTS[v])next={...next,...FILAMENTS[v].set};
  S.P=clampSettings(next);
  for(const s of SETTINGS)if(s.k===k||S.P[s.k]!==before[s.k])ctl[s.k].show(S.P[s.k],s.k===k?from:null);
  if(before.faceDefault!==S.P.faceDefault)retag();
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
      dens.r.addEventListener('input',()=>{dens.n.value=(+dens.r.value).toFixed(0)});dens.n.addEventListener('input',()=>{if(dens.n.value!=='')dens.r.value=dens.n.value});
      dens.n.addEventListener('change',()=>dens.show(density(),null));dens.r.addEventListener('change',()=>dens.show(density(),null))}
    for(const s of SETTINGS.filter(x=>x.g===g)){
      const c=s.opts?choice(s,()=>S.P[s.k],(v,from)=>setP(s.k,v,from)):prm(s,()=>S.P[s.k],(v,from)=>setP(s.k,v,from));ctl[s.k]=c;
      if(s.more){if(!more){more=document.createElement('details');more.className='h-more';more.innerHTML='<summary>More</summary><div class="body"></div>';more.open=!!S.groups[g+'+'];more.addEventListener('toggle',()=>{S.groups[g+'+']=more.open;persist()})}more.querySelector('.body').appendChild(c.el)}
      else body.appendChild(c.el);
      if(s.k==='pattern'&&dens)body.appendChild(dens.el)}
    if(g==='Filament'){const el=document.createElement('div');el.className='h-prm one';el.innerHTML=`<label for="c-colour">Colour</label><span class="h-sel"><input type="color" id="c-colour" value="${S.colour}"></span>`;
      el.querySelector('input').addEventListener('input',e=>{S.colour=e.target.value;persist();schedule()});body.appendChild(el)}
    if(more)body.appendChild(more);G.appendChild(d)}
  $('b-def').onclick=()=>{const keep=S.P;S.P=clampSettings({});for(const s of SETTINGS)ctl[s.k].show(S.P[s.k],null);if(keep.faceDefault!==S.P.faceDefault)retag();dens.show(density(),null);dimCells();summaries();persist();schedule()};
  dens.show(density(),null);dimCells();summaries()}

/* ---------- model rows: where the part in hand sits on its plate ---------- */
const MROWS=[{k:'px',l:'Position',u:'mm',a:'x',min:0,max:BED[0],step:0.5,mid:BED[0]/2},{k:'py',l:'Position',u:'mm',a:'y',min:0,max:BED[1],step:0.5,mid:BED[1]/2},
  {k:'rz',l:'Turn',u:'°',a:'z',min:-180,max:180,step:1,mid:0},{k:'sx',l:'Scale',u:'%',a:'x',min:10,max:500,step:1,mid:100,pct:1},{k:'sy',l:'Scale',u:'%',a:'y',min:10,max:500,step:1,mid:100,pct:1},{k:'sz',l:'Scale',u:'%',a:'z',min:10,max:500,step:1,mid:100,pct:1}];
const mctl={};
function modelRows(from){for(const s of MROWS)if(mctl[s.k])mctl[s.k].show(M?M[s.k]*(s.pct?100:1):s.mid,from&&from.k===s.k?from.el:null);
  for(const id of ['b-copy','b-del','b-mreset'])$(id).disabled=!M}
function buildModelRows(){const R=$('mrows');
  for(const s of MROWS){const c=prm({...s,k:'m-'+s.k},()=>M?M[s.k]*(s.pct?100:1):s.mid,(v,el)=>{if(!M)return;
      if(s.pct){v=Math.min(s.max,Math.max(s.min,v))/100;if(S.lock){const k=v/M[s.k];for(const a of ['sx','sy','sz'])M[a]=Math.min(5,Math.max(0.1,M[a]*k))}else M[s.k]=v}
      else M[s.k]=Math.min(s.max,Math.max(s.min,v));
      if(s.k==='px'||s.k==='py')seat(M);else shape(M);
      if(sec.axis)secRange();modelRows({k:s.k,el});buildTree();faceStrip();moveStrip();statsOut();schedule();saveScene()});
    mctl[s.k]=c;R.appendChild(c.el)}
  const lock=$('b-lock'),paint=()=>{lock.classList.toggle('on',S.lock);lock.setAttribute('aria-pressed',S.lock)};lock.onclick=()=>{S.lock=!S.lock;paint();persist()};paint();
  $('b-copy').onclick=()=>copyPart();$('b-del').onclick=()=>removePart();
  $('b-mreset').onclick=()=>{if(!M)return;Object.assign(M,PLACE0());shape(M);sync();vp.fit()}}

/* ---------- print summary ---------- */
let warned='';
function statsOut(){if(plot&&plot.on)return;const d=$('stats'),row=(k,v,u='')=>`<dt>${k}</dt><dd>${v}${u?`<i>${u}</i>`:''}</dd>`,list=onPlate(plateNow),np=plates();let h='';const warn=[];
  if(np>1)h+=row('Plate',`${plateNow+1} of ${np} · ${list.length} part${list.length>1?'s':''}`);
  if(stats){h+=row('Time',dur(stats.total))+row('Filament',`${(stats.mm/1000).toFixed(2)}<i>m</i> ${stats.grams.toFixed(1)}`,'g')+row('Layers',`${stats.layers} · ${S.P.layerHeight.toFixed(2)}`,'mm');warn.push(...stats.warn.map(w=>(list.length>1?'A part is ':'Model is ')+w))}
  if(M){h+=row('Size',M.pl.size.map(v=>v.toFixed(1)).join(' × '),'mm')+row('Volume',(M.pl.volume/1000).toFixed(2),'cm³');
    if(M.an.openEdges)warn.push(`Mesh has ${M.an.openEdges} open edges`);if(info.dropped)warn.push('Some outlines did not close')}
  /* two parts whose boxes run into each other */
  if(list.some((a,i)=>list.some((b,j)=>j>i&&Math.abs(a.px-b.px)<(a.pl.size[0]+b.pl.size[0])/2-0.01&&Math.abs(a.py-b.py)<(a.pl.size[1]+b.pl.size[1])/2-0.01)))warn.push('Parts overlap');
  if(stats&&info.profile===false)warn.push('A1 profile missing: preview only');
  d.innerHTML=h;const w=warn.join(' · ');$('sum').textContent=w;if(w&&w!==warned)say(w,true);warned=w;               /* a new warning is also said in the corner, where it shows with the panel shut */
  $('byf').innerHTML=stats?stats.byFeature.map((b,k)=>b.len?row(FEATURES[k],`${dur(b.t)} · ${(b.len/1000).toFixed(2)}`,'m'):'').join('')+row('Travel',(stats.travel/1000).toFixed(2),'m')+row('Retractions',stats.retracts)+row('First layer',dur(stats.firstLayerTime)):'';
  const sb=$('b-save');sb.disabled=!stats||stats.outside||info.profile===false;sb.title=np>1?`Save print file, plate ${plateNow+1} (Shift: every plate)`:'Save print file'}

/* ---------- keys ---------- */
addEventListener('keydown',e=>{
  const k=e.key.toLowerCase(),typing=e.target.matches&&e.target.matches('input:not([type=range]),select,textarea');
  if((e.metaKey||e.ctrlKey)&&k==='s'){e.preventDefault();if(e.shiftKey)saveAll();else saveFile();return}
  if((e.metaKey||e.ctrlKey)&&k==='o'){e.preventDefault();$('file').click();return}
  if(typing||e.metaKey||e.ctrlKey||e.altKey)return;
  if(k==='w'){setPlot(!plot.on);return}
  if(plot.on&&k.startsWith('arrow')&&!e.target.matches('input')){e.preventDefault();const s=e.shiftKey?10:1;plot.nudge(k==='arrowleft'?-s:k==='arrowright'?s:0,k==='arrowdown'?-s:k==='arrowup'?s:0);return}
  if(plot.on&&!'fhpt'.includes(k))return;
  const [fp,fi]=sel>=0?[M,sel]:[hovP,hov];
  if(k==='f')vp.fit();else if(k==='h')vp.home();else if(k==='p')panel(!S.panel.open);else if(k==='r')setMode(mode==='preview'?'model':'preview');
  else if(k==='e')toggle('edges');else if(k==='t')toggle('travel');else if(k==='d')toggle('dims');
  else if(k==='m')setTool(tool==='move'?null:'move');else if(k==='a')arrangeAll();else if(k==='n')copyPart();
  else if((k==='delete'||k==='backspace')&&!e.target.matches('input'))removePart();
  else if(k==='o'){if(fp&&fi>=0)setOpen(fi,!isOpen(fp,fi),fp)}
  else if(k==='l'){if(fp&&fi>=0){if(fp!==M)take(fp);flatten(fi)}}
  else if(k==='escape'){if(sel>=0)select(-1);else if(tool)setTool(null);else if(sec.axis)setSection(null)}
  else if(k.startsWith('arrow')&&tool==='move'&&M&&mode!=='preview'&&!e.target.matches('input')){e.preventDefault();const s=e.shiftKey?10:1;nudge(k==='arrowleft'?-s:k==='arrowright'?s:0,k==='arrowdown'?-s:k==='arrowup'?s:0)}
  else if((k==='arrowup'||k==='arrowdown')&&mode==='preview'&&pv&&!e.target.matches('input')){e.preventDefault();layer+=(k==='arrowup'?1:-1)*(e.shiftKey?10:1);layerUI()}});

/* ---------- start ---------- */
plot=mountPlot({vp,prm,choice,esc,dur,say,store,idb,makeBytes,title:TOOL.name,P:()=>S.P,prof:()=>profile,preview:p=>setPreview(p),changed:()=>buildTree(),whole:()=>{atTop=true},save:f=>printer.save(f),
  addParts:async list=>{await setPlot(false);let p=null;for(const q of list)p=addPart(q.name,q.pos);take(p);sync();setMode('model');vp.home();say(`${list.length} parts added`)}});
buildPanel();buildModelRows();
const printer=mountPrinter($('printer'),{makeFile,say,store,tool:TOOL,plate:()=>S.P.bedType});
for(const k of ['edges','plate','dims'])toggle(k,S.show[k]);
FEATURES.forEach((_,k)=>vp.setFeature(k,!!S.feat[k]));setTravel(S.show.travel);
panel(S.panel.open);moveStrip();
(async()=>{
  const scene=await idb.get('scene');
  if(scene&&Array.isArray(scene.parts)){
    for(const j of scene.parts){let m=meshes.get(j.mesh);
      if(!m){const buf=j.mesh==='sample'?null:await idb.get('mesh:'+j.mesh);if(j.mesh==='sample')m=addMesh('sample','Sample block',sampleBlock());else if(buf&&buf.byteLength>=36)m=addMesh(j.mesh,j.file||j.name||'Part',new Float32Array(buf))}
      if(m)newPart(m,j)}
    M=parts[scene.cur]||parts[0]||null}
  else{
    /* a part kept by V1.0 or V1.1 moves over; an empty page starts with the sample block */
    const [old,job]=await Promise.all([idb.get('mesh'),idb.get('job')]);
    if(old&&old.pos&&old.pos.byteLength>=36){const id='m'+Date.now().toString(36),name=old.name||'Part';M=newPart(addMesh(id,name,new Float32Array(old.pos)),job&&job.name===name?job:{});
      await idb.put('mesh:'+id,old.pos);idb.del('mesh');idb.del('job')}
    else M=newPart(addMesh('sample','Sample block',sampleBlock()),job&&job.name==='Sample block'?job:{})}
  plateNow=-1;sync();vp.fit();if(S.plot)await setPlot(true);
  try{const r=await fetch(new URL('./profiles/bambu-a1.json',import.meta.url));if(!r.ok)throw new Error(r.status);profile=await r.json();engine.post({t:'profile',prof:profile});if(plot.on)plot.plan();else schedule()}
  catch(e){console.warn('A1 profile not loaded:',e.message)}
})();
/* for tests and the console */
window.slicer={get state(){return {S,M,parts,plates:plates(),plateNow,tool,stats,info,mode,layer,sel,hov,jobId,doneId,inPage:engine.inPage}},vp,makeFile,saveAll,settled,select,setOpen,setMode,setP,setTool,setPlot,plot,
  loadFile,loadFiles,take,copyPart,removePart,arrangeAll,nudge,moved};
