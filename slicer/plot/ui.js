/* The pen plotter's side of the page: its drawing, pens, paper, settings and summary. It shares the view, the
   layer slider (which becomes progress), the save button and the printer link with the slicer; app.js calls in
   here while the plotter is on. Nothing here touches the parts on the plates. */
import {readDrawing,hatchPicture,testSheet} from './read.js';
import {planPlot,pensOf} from './plan.js';
import {makePlot,plotText,reach} from './gcode.js';
import {holderParts,toSTL} from './holder.js';
import {PLOT,PLOT_GROUPS,PAPERS,clampPlot} from './settings.js';
import {configLine} from '../engine/studio.js';
import {FEATURE_COLOURS} from '../viewport.js';

const KEY='hash-slicer-1-plot',$=id=>document.getElementById(id),clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const PICTURE=/\.(png|jpe?g|webp|gif|bmp)$/i;
export const isDrawing=n=>/\.(svg|dxf|plt|hpgl|hpg)$/i.test(n)||PICTURE.test(n);

/* a picture to at most 400 shades across, on white */
async function greyOf(blob){
  const b=await createImageBitmap(blob),k=Math.min(1,400/Math.max(b.width,b.height)),w=Math.max(1,Math.round(b.width*k)),h=Math.max(1,Math.round(b.height*k)),c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(b,0,0,w,h);const d=x.getImageData(0,0,w,h).data,g=new Float32Array(w*h);
  /* stretched so that the darkest and lightest hundredth are ink and paper */
  for(let i=0;i<g.length;i++)g[i]=(0.3*d[4*i]+0.59*d[4*i+1]+0.11*d[4*i+2])/255;const s=Float32Array.from(g).sort(),lo=s[Math.floor(s.length*0.01)],hi=s[Math.floor(s.length*0.99)]||1;
  if(hi-lo>0.05)for(let i=0;i<g.length;i++)g[i]=clamp((g[i]-lo)/(hi-lo),0,1);return {grey:g,w,h}}

/* cx: what app.js lends: vp, prm, choice, esc, svg icons, dur, say, store, idb, makeBytes, P(), prof(), preview(p),
   changed() (the shared lists and buttons repaint), whole() (the slider to its end), addParts(list), save(file). */
export function mountPlot(cx){
  const {vp,prm,choice,esc,dur,say,store,idb}=cx,old=store.get(KEY);
  const S={K:clampPlot(old.K),paper:PAPERS[old.paper]?old.paper:'a4',land:old.land!==false,groups:old.groups||{},place:{x:128,y:106,rot:0,w:0,...old.place}};
  let on=false,src=null,d=null,pens=[],job=null,fault='',timer=0,grab=null,made=null;const hidden=new Set(old.hidden||[]),ctl={},sums={};
  const persist=()=>store.set(KEY,{...S,hidden:[...hidden]});
  const cut=(a,b)=>[Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])];

  /* the sheet lies centred on what the pen can reach */
  function page(){const r=reach(S.K);if(S.paper==='plate')return r;let [,w,h]=PAPERS[S.paper];if(S.land)[w,h]=[h,w];const x=(r[0]+r[2])/2,y=(r[1]+r[3])/2;return [x-w/2,y-h/2,x+w/2,y+h/2]}
  /* a picture's lines depend on how large it is drawn */
  function drawing(){if(!src)return null;if(!src.pic)return src.d;const key=[S.place.w,S.K.fillGap,S.K.shades].join();if(made&&made.key===key&&made.pic===src.pic)return made.d;made={key,pic:src.pic,d:hatchPicture(src.pic,{w:S.place.w,gap:S.K.fillGap,levels:S.K.shades,colour:'#1a1814'})};return made.d}
  const scale=()=>src&&d?(src.pic?1:S.place.w/Math.max(d.w,1e-6)):1;
  function bounds(){const k=scale(),a=S.place.rot*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a)),w=(d.w*c+d.h*s)*k,h=(d.w*s+d.h*c)*k;return [w,h]}
  function centre(){const a=cut(page(),reach(S.K));S.place.x=+((a[0]+a[2])/2).toFixed(1);S.place.y=+((a[1]+a[3])/2).toFixed(1)}
  /* the largest that fits the paper within reach, 10 mm in from its edges */
  function fitPaper(){if(!d)return;const a=cut(page(),reach(S.K)),[w,h]=bounds(),k=Math.min((a[2]-a[0]-20)/Math.max(w,1e-6),(a[3]-a[1]-20)/Math.max(h,1e-6));S.place.w=+clamp(S.place.w*k,1,1000).toFixed(1);centre();rows();now()}

  function plan(){
    job=null;fault='';d=null;
    try{d=drawing();
      if(d){pens=pensOf(d,S.K.penBy,'#1a1814');const pg=page(),{groups,cut:lost}=planPlot(d,{x:S.place.x,y:S.place.y,rot:S.place.rot,k:scale()},S.K,cut(pg,reach(S.K)),pens,hidden);
        if(groups.length)job=makePlot({groups,K:S.K,P:cx.P(),prof:cx.prof(),page:pg,cut:lost});else fault=pens.length&&pens.every(p=>hidden.has(p.key))?'Every pen is hidden':'The drawing is off the paper'}
      else pens=[]}
    catch(e){fault=e.message;console.error('plot:',e)}
    vp.setPlot({colours:pens.length?pens.map(p=>p.colour):FEATURE_COLOURS,paper:page(),reach:reach(S.K)});cx.preview(job?job.preview:null);out()}
  function now(){clearTimeout(timer);timer=0;if(on)plan();persist()}
  function soon(){clearTimeout(timer);timer=setTimeout(now,60)}

  /* ---- the panel ---- */
  function summaries(){const K=S.K,o=(k,v)=>PLOT.find(s=>s.k===k).opts.find(x=>x[0]===v)[1];
    const t={Pen:`${K.tip} mm · ${K.draw} mm/s`,Lines:o('fill',K.fill),Start:[K.penSet==='in'?'Pen set':'',K.level==='on'?'Level':'',K.trace==='on'?'Corners':'',K.dry==='on'?'In the air':''].filter(Boolean).join(' · ')||'Fit the pen',
      Extras:[K.warm?K.warm+' °C':'',K.fan?'Fan '+K.fan+' %':'',K.film==='on'?'Camera':''].filter(Boolean).join(' · ')||'Off',Holder:`${K.coverY} mm`};
    for(const g of PLOT_GROUPS)if(sums[g])sums[g].textContent=t[g]||''}
  function setK(k,v,from){const b=S.K;S.K=clampPlot({...S.K,[k]:v});for(const s of PLOT)if(s.k===k||S.K[s.k]!==b[s.k])ctl[s.k].show(S.K[s.k],s.k===k?from:null);
    ctl.fillAngle.el.classList.toggle('dim',S.K.fill==='none');summaries();soon()}
  const PR=[{k:'x',l:'Position',u:'mm',a:'x',min:0,max:256,step:0.5,mid:128},{k:'y',l:'Position',u:'mm',a:'y',min:0,max:256,step:0.5,mid:106},{k:'rot',l:'Turn',u:'°',a:'z',min:-180,max:180,step:1,mid:0},{k:'w',l:'Width',u:'mm',min:1,max:500,step:0.5}],pc={};
  function rows(from){for(const s of PR)pc[s.k].show(S.place[s.k],from&&from.k===s.k?from.el:null)}
  function build(){
    const R=$('drows'),size=choice({k:'plot-paper',l:'Paper',opts:Object.entries(PAPERS).map(([k,v])=>[k,v[0]])},()=>S.paper,v=>{S.paper=v;if(d)centre();rows();now()});R.appendChild(size.el);
    for(const s of PR){const c=pc[s.k]=prm({...s,k:'plot-'+s.k},()=>S.place[s.k],(v,el)=>{S.place[s.k]=clamp(v,s.min,s.max);rows({k:s.k,el});soon()});R.appendChild(c.el)}
    const G=$('pgroups');
    for(const g of PLOT_GROUPS){const e=document.createElement('details');e.className='h-more grp';e.open=!!S.groups[g];e.innerHTML=`<summary>${g} <b></b></summary><div class="body"></div>`;e.addEventListener('toggle',()=>{S.groups[g]=e.open;persist()});sums[g]=e.querySelector('b');const body=e.querySelector('.body');let more=null;
      for(const s of PLOT.filter(x=>x.g===g)){const id={...s,k:'plot-'+s.k},c=s.opts?choice(id,()=>S.K[s.k],(v,f)=>setK(s.k,v,f)):prm(id,()=>S.K[s.k],(v,f)=>setK(s.k,v,f));ctl[s.k]=c;
        if(s.more){if(!more){more=document.createElement('details');more.className='h-more';more.innerHTML='<summary>More</summary><div class="body"></div>'}more.querySelector('.body').appendChild(c.el)}else body.appendChild(c.el)}
      if(more)body.appendChild(more);
      if(g==='Holder'){const w=document.createElement('div');w.style.cssText='display:flex;gap:8px;margin:4px 0 10px';w.innerHTML='<button class="h-btn" id="h-add" title="Put the holder’s parts on the plate, ready to print">Print holder</button><button class="h-btn" id="h-stl" title="Save the holder as STL files">Save STL</button>';body.appendChild(w)}
      G.appendChild(e)}
    $('h-add').onclick=()=>cx.addParts(holderParts(S.K));
    $('h-stl').onclick=async()=>{try{for(const p of holderParts(S.K))await cx.save({name:p.name.toLowerCase().replace(/ /g,'-')+'.stl',bytes:new Uint8Array(toSTL(p.pos))});say('Holder saved')}catch(e){say(e.message,true)}};
    $('d-open').onclick=()=>$('file').click();$('d-fit').onclick=fitPaper;$('d-land').onclick=()=>{S.land=!S.land;turnMark();if(d)centre();rows();now()};
    $('d-turn').onclick=()=>{S.place.rot=S.place.rot+90>180?S.place.rot-270:S.place.rot+90;rows();now()};
    $('d-test').onclick=()=>take({name:'Test sheet',d:testSheet()},{kind:'test'});
    $('p-def').onclick=()=>{S.K=clampPlot({});for(const s of PLOT)ctl[s.k].show(S.K[s.k],null);ctl.fillAngle.el.classList.add('dim');summaries();now()};
    ctl.fillAngle.el.classList.toggle('dim',S.K.fill==='none');turnMark();summaries()}
  function turnMark(){$('d-land').classList.toggle('on',S.land);$('d-land').setAttribute('aria-pressed',S.land)}

  /* ---- summary, list, progress line ---- */
  let warned='';
  function out(){
    const row=(k,v,u='')=>`<dt>${k}</dt><dd>${v}${u?`<i>${u}</i>`:''}</dd>`,s=job&&job.stats,warn=[...(s?s.warn:[]),...(src&&fault?[fault]:[])];let h='';
    if(s)h+=row('Time',dur(s.total))+row('Pen down',(s.ink/1000).toFixed(2),'m')+row('Pen lifts',s.lifts)+row('Pens',s.byPen.length);
    if(d){const [w,q]=bounds();h+=row('Size',`${w.toFixed(1)} × ${q.toFixed(1)}`,'mm')}
    const r=reach(S.K);h+=row('Reach',`${(r[2]-r[0]).toFixed(0)} × ${(r[3]-r[1]).toFixed(0)}`,'mm');
    if(src&&src.d&&src.d.notes)warn.push(...src.d.notes);if(s&&!job.settings)warn.push('A1 profile missing: preview only');
    $('stats').innerHTML=h;const w=warn.join(' · ');$('sum').textContent=w;if(w&&w!==warned)say(w,true);warned=w;
    $('byf').innerHTML=s?s.byPen.map(p=>row(esc(p.name),`${dur(p.t)} · ${(p.len/1000).toFixed(2)}`,'m')).join('')+row('Travel',(s.travel/1000).toFixed(2),'m'):'';
    $('t-name').textContent=src?src.name:'No drawing';document.title=(src?src.name+' · ':'')+cx.title;
    for(const id of ['d-fit','d-turn'])$(id).disabled=!d;$('b-save').disabled=!s||!job.settings;$('b-save').title='Save plot file';cx.changed()}
  function tree(eye,eyeOff){
    if(!src)return '<div class="h-tr off" data-id="none"><span class="car"></span><button class="nm" title="Open a drawing">No drawing</button></div>';
    const by=job?new Map(job.stats.byPen.map(p=>[p.name,p])):new Map();
    let h=`<div class="h-tr on" data-id="drawing"><span class="car"></span><button class="nm" title="Fit (F)">${esc(src.name)}<em>${d?bounds().map(v=>v.toFixed(0)).join(' × '):''}</em></button></div>`;
    for(const p of pens){const off=hidden.has(p.key),b=by.get(p.name);h+=`<div class="h-tr sub${off?' off':''}" data-pen="${esc(p.key)}"><span class="car"></span><button class="nm"><span class="h-sw" style="background:${p.colour}"></span>${esc(p.name)}<em>${b?dur(b.t):''}</em></button><button class="eye" title="${off?'Draw':'Leave out'}" aria-label="${off?'Draw':'Leave out'} ${esc(p.name)}">${off?eyeOff:eye}</button></div>`}
    return h}
  function treeClick(r){if(r.dataset.id==='none')$('file').click();else if(r.dataset.id==='drawing')vp.home();else if(r.dataset.pen!==undefined){const k=r.dataset.pen;if(hidden.has(k))hidden.delete(k);else hidden.add(k);now()}}
  function line(i){const n=job.stats.layers,p=job.preview,k=p.feat[Math.max(0,p.start[i+1]-1)]||0,left=p.layerTime.subarray(i+1).reduce((a,b)=>a+b,0);return `${Math.round(100*(i+1)/n)} % · ${pens[k]?pens[k].name:'Pen'} · ${dur(left)} left`}

  /* ---- drawings in ---- */
  function take(s,keep){src=s;cx.whole();hidden.clear();made=null;S.place.rot=0;
    const r=cut(page(),reach(S.K)),W=r[2]-r[0]-20,H=r[3]-r[1]-20;
    if(s.pic)S.place.w=+Math.min(W,H*s.pic.w/s.pic.h).toFixed(1);
    else{const k=Math.min(1,W/Math.max(s.d.w,1e-6),H/Math.max(s.d.h,1e-6));S.place.w=+(s.d.w*k).toFixed(2);if(S.place.w<1)S.place.w=Math.max(s.d.w,0.01)}
    centre();rows();if(keep)idb.put('plot',{name:s.name,...keep});now();vp.home()}
  async function load(f){
    try{const name=f.name.replace(/\.[^.]+$/,'');
      if(PICTURE.test(f.name)){const pic=await greyOf(f);take({name,pic},{kind:'pic',pic})}
      else{const text=await f.text();take({name,d:readDrawing(f.name,text)},{kind:'text',file:f.name,text})}
      return true}
    catch(e){say(e.message||'This drawing could not be read',true);return false}}
  async function restore(){if(src)return;const k=await idb.get('plot');if(src||!k)return;
    try{const s={name:k.name};if(k.kind==='pic')s.pic=k.pic;else s.d=k.kind==='test'?testSheet():readDrawing(k.file,k.text);src=s;for(const x of old.hidden||[])hidden.add(x);if(!(S.place.w>0)){take(s);return}rows();now()}catch{}}

  build();rows();
  return {get on(){return on},get job(){return job},get src(){return src},S,page,load,tree,treeClick,line,plan:now,fitPaper,setK,summaries,
    async set(v){on=v;if(v){await restore();if(on)now()}else{clearTimeout(timer);vp.setPlot(null);warned=''}},
    /* the drawing dragged on the plate */
    hit(ox,oy,oz,dx,dy,dz){if(!d||!job||dz>=0)return null;const t=-oz/dz,x=ox+t*dx,y=oy+t*dy,b=job.stats.bounds,m=2;return x>b[0]-m&&x<b[2]+m&&y>b[1]-m&&y<b[3]+m?{t,tri:0,part:'drawing',cut:false}:null},
    drag(dx,dy,phase){if(phase==='start'){grab={x:S.place.x,y:S.place.y};return}if(!grab)return;S.place.x=+clamp(grab.x+dx,0,256).toFixed(1);S.place.y=+clamp(grab.y+dy,0,256).toFixed(1);vp.slidePlot(S.place.x-grab.x,S.place.y-grab.y);rows();if(phase==='end'){grab=null;now()}},
    nudge(dx,dy){if(!d)return;S.place.x=clamp(S.place.x+dx,0,256);S.place.y=clamp(S.place.y+dy,0,256);rows();soon()},
    async makeFile(want,safe){if(timer)now();if(!job)throw new Error(fault||'No drawing');if(want==='3mf'&&!job.settings)throw new Error('A1 profile missing');
      const thumbs=want==='3mf'?{plate:vp.snapshot(512),small:vp.snapshot(128)}:{},name=src.name+' - pen plot',colour=job.colour.toUpperCase();
      const bytes=await cx.makeBytes({want,thumbs,colour,job:{text:plotText(job,configLine),settings:job.settings,stats:job.stats,P:cx.P()}});
      return {name:safe(name)+(want==='3mf'?'.gcode.3mf':'.gcode.txt'),bytes,stats:job.stats,part:name,plate:0,opts:{levelling:false,flow:false,vibration:false,ams:null,timelapse:S.K.film==='on'}}}}}
