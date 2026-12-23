/* The slicing job, as messages. It runs in a worker (engine/worker.js) or, where workers are not allowed,
   on the page itself. Messages in:
     {t:'profile', prof}                                   the A1 profile (start G-code, settings table)
     {t:'slice', id, parts:[{geo, face, name, x, y, height, pos?, tag?}], keep?:[[geo,face]], P, colour}
                                                           the parts of one plate. geo names a mesh as it is turned
                                                           and scaled, face names which of its faces are open; pos
                                                           (the triangles, standing on z = 0 about their own
                                                           origin) and tag (one byte per triangle) are sent the
                                                           first time a name is used. x, y is where the part's
                                                           origin sits on the plate. keep lists every pair
                                                           still in use, on any plate; the rest is dropped.
     {t:'slice', id, mesh?:{v,pos}, tags?:{v,tag}, P, height, colour}      one part, already in plate coordinates
     {t:'export', id, want:'3mf'|'gcode', thumbs, colour, job?}   pack the last result, or the job given with it
                                                           ({text, settings, stats, P}: a pen plot, made on the page)
   Messages out: progress, done (stats + preview buffers), file, error.
   A newer 'slice' cancels the one running. Work is kept in three stages (outlines, toolpaths, G-code). The first
   two are kept for each geo#face in its own frame, so a speed change re-writes the G-code only, a wall change
   does not cut the mesh again, moving a part plans nothing again, and copies of a part are cut and planned once. */
import {sliceMesh,layerPlan} from './slice.js';
import {prepare,projector,planLayer} from './plan.js';
import {makeGcode} from './gcode.js';
import {pack3mf,png} from './pack3mf.js';
import {PLAN_KEYS} from '../settings.js';

const rnd=seed=>()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};

/* One plate's layers from its parts' own: each part's paths are set down at its place, the parts of a layer in a
   short order that starts with the one the nozzle is over. Returns the layers and each part's extent. */
export function compose(list,n){
  const layers=new Array(n),boxes=list.map(()=>[Infinity,Infinity,-Infinity,-Infinity]);let cx=0,cy=0;
  for(let i=0;i<n;i++){
    const out=[],todo=[];
    for(let k=0;k<list.length;k++){const l=list[k].layers;if(i<l.length&&l[i].length)todo.push(k)}
    while(todo.length){
      let bi=0,bd=Infinity;
      for(let j=0;j<todo.length;j++){const p=list[todo[j]],d=(p.x-cx)*(p.x-cx)+(p.y-cy)*(p.y-cy);if(d<bd){bd=d;bi=j}}
      const k=todo.splice(bi,1)[0],p=list[k],b=boxes[k],dx=p.x,dy=p.y;
      for(const q of p.layers[i]){const s=q.l,m=s.length,l=new Float64Array(m);
        for(let j=0;j<m;j+=2){const x=l[j]=s[j]+dx,y=l[j+1]=s[j+1]+dy;if(x<b[0])b[0]=x;if(x>b[2])b[2]=x;if(y<b[1])b[1]=y;if(y>b[3])b[3]=y}
        out.push({f:q.f,w:q.w,l,hop:q.hop})}
      cx=dx;cy=dy}
    layers[i]=out}
  return {layers,boxes}}

/* post(message, transfer): where results go. breathe(): resolves once newer messages have had a chance to arrive. */
export function createEngine(post,breathe){
  let prof=null,latest=0,kept=null;const geos=new Map(),ents=new Map(),one={geo:'',face:'',pos:null,tag:null};

  async function run(m){
    const id=m.id,P=m.P,t0=performance.now();let list=m.parts,keep=m.keep;
    if(!list){
      if(m.mesh){one.geo='m'+m.mesh.v;one.pos=m.mesh.pos}if(m.tags){one.face='t'+m.tags.v;one.tag=m.tags.tag}
      if(!one.pos||!one.tag)return;
      list=[{geo:one.geo,face:one.face,name:'part',x:0,y:0,height:m.height,pos:one.pos,tag:one.tag}];keep=[]}
    const keyOf=p=>p.geo+'#'+p.face;
    for(const p of list){if(p.pos)geos.set(p.geo,p.pos);let e=ents.get(keyOf(p));if(!e)ents.set(keyOf(p),e={geo:p.geo,tag:null,a:{key:''},b:{key:''}});if(p.tag)e.tag=p.tag}
    if(keep){const k=new Set([...keep.map(x=>x[0]+'#'+x[1]),...list.map(keyOf)]),g=new Set([...keep.map(x=>x[0]),...list.map(p=>p.geo)]);
      for(const x of [...ents.keys()])if(!k.has(x))ents.delete(x);for(const x of [...geos.keys()])if(!g.has(x))geos.delete(x)}
    const es=list.map(p=>ents.get(keyOf(p)));
    if(es.some(e=>!e.tag||!geos.has(e.geo)))throw new Error('a part reached the slicer without its mesh');
    const say=(s,k)=>post({t:'progress',id,stage:s,k});
    const plans=list.map(p=>layerPlan(p.height,P.firstLayerHeight,P.layerHeight)),plan=plans.reduce((a,b)=>b.length>a.length?b:a,[]);
    if(!plan.length){kept=null;post({t:'done',id,empty:true});return}
    const uniq=[...new Set(es)],planOf=new Map(es.map((e,k)=>[e,plans[k]]));              /* copies share one entry */
    /* a: outlines */
    const ka=e=>[P.layerHeight,P.firstLayerHeight,planOf.get(e).length].join('|');
    for(let k=0;k<uniq.length;k++){const e=uniq[k];if(e.a.key===ka(e))continue;
      say('slice',k/uniq.length);await breathe();if(id!==latest)return;
      const pos=geos.get(e.geo);e.a={key:ka(e),slices:sliceMesh(pos,e.tag,planOf.get(e).map(l=>l.cut)),proj:projector(pos,e.tag)};e.b={key:''}}
    await breathe();if(id!==latest)return;
    /* b: toolpaths */
    const kp=PLAN_KEYS.map(k=>P[k]).join('|'),kb=e=>ka(e)+'|'+kp,todo=uniq.filter(e=>e.b.key!==kb(e)),total=todo.reduce((a,e)=>a+planOf.get(e).length,0);
    let made=0,tick=performance.now();
    for(const e of todo){
      const pl=planOf.get(e),{slices,proj}=e.a,{O,sig}=prepare(slices,P),env={P,plan:pl,slices,O,sig,proj,pos:{x:0,y:0},seams:[],rnd:rnd(7)},layers=new Array(pl.length);
      for(let i=0;i<pl.length;i++){
        layers[i]=planLayer(i,env);made++;
        if(performance.now()-tick>40){say('paths',made/total);await breathe();if(id!==latest)return;tick=performance.now()}}
      e.b={key:kb(e),layers,dropped:slices.reduce((a,s)=>a+s.dropped,0)}}
    /* c: G-code */
    say('gcode',0);await breathe();if(id!==latest)return;
    const c=compose(list.map((p,k)=>({x:p.x||0,y:p.y||0,layers:es[k].b.layers})),plan.length);
    const g=makeGcode({layers:c.layers,plan,P,prof,colour:m.colour,boxes:c.boxes});
    if(!g){kept=null;post({t:'done',id,empty:true});return}
    g.stats.parts=list.map((p,k)=>({name:p.name||'part',bounds:c.boxes[k]})).filter(o=>isFinite(o.bounds[0]));
    kept={id,P,text:g.text,settings:g.settings,stats:g.stats,colour:m.colour};
    const pv=g.preview,seg=pv.seg.slice(),feat=pv.feat.slice();
    post({t:'done',id,stats:g.stats,dropped:uniq.reduce((a,e)=>a+e.b.dropped,0),ms:performance.now()-t0,size:g.text.length,profile:!!prof,
      preview:{seg,feat,start:pv.start,travel:pv.travel,travelStart:pv.travelStart,layerTime:pv.layerTime,z:pv.z}},
      [seg.buffer,feat.buffer,pv.start.buffer,pv.travel.buffer,pv.travelStart.buffer,pv.z.buffer])}

  return async m=>{
    try{
      if(m.t==='profile')prof=m.prof;
      else if(m.t==='slice'){latest=m.id;await run(m)}
      else if(m.t==='export'){
        const last=m.job||kept;if(!last)throw new Error('nothing sliced yet');
        if(m.want==='gcode'){const bytes=new TextEncoder().encode(last.text);post({t:'file',id:m.id,want:m.want,bytes},[bytes.buffer]);return}
        if(!last.settings)throw new Error('the A1 profile is missing, so no print file can be made');
        const th={};for(const k of Object.keys(m.thumbs||{})){const x=m.thumbs[k];th[k]=x.rgba?await png(x.rgba,x.w,x.h):x}
        const bytes=await pack3mf({gcode:last.text,settings:last.settings,stats:last.stats,P:last.P,colour:m.colour||last.colour,thumbs:th});
        post({t:'file',id:m.id,want:m.want,sliceId:last.id??null,bytes},[bytes.buffer])}}
    catch(err){post({t:'error',id:m.id,for:m.t,message:String(err&&err.message||err)})}}}
