/* The slicing job, as messages. It runs in a worker (engine/worker.js) or, where workers are not allowed,
   on the page itself. Messages in:
     {t:'profile', prof}                                   the A1 profile (start G-code, settings table)
     {t:'slice', id, mesh?:{v,pos}, tags?:{v,tag}, P, height, colour}
     {t:'export', id, want:'3mf'|'gcode', thumbs, colour}   pack the last result
   Messages out: progress, done (stats + preview buffers), file, error.
   A newer 'slice' cancels the one running. Work is kept in three stages (outlines, toolpaths, G-code), so a
   speed change re-writes the G-code only and a wall change does not cut the mesh again. */
import {sliceMesh,layerPlan} from './slice.js';
import {prepare,projector,planLayer} from './plan.js';
import {makeGcode} from './gcode.js';
import {pack3mf,png} from './pack3mf.js';
import {PLAN_KEYS} from '../settings.js';

const rnd=seed=>()=>{seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};

/* post(message, transfer): where results go. breathe(): resolves once newer messages have had a chance to arrive. */
export function createEngine(post,breathe){
  let prof=null,latest=0,mesh=null,tags=null,last=null,stage={a:{key:''},b:{key:''}};

  async function run(m){
    const id=m.id,P=m.P,t0=performance.now();
    if(m.mesh)mesh=m.mesh;if(m.tags)tags=m.tags;
    if(!mesh||!tags)return;
    const say=(s,k)=>post({t:'progress',id,stage:s,k});
    const plan=layerPlan(m.height,P.firstLayerHeight,P.layerHeight);
    if(!plan.length){last=null;post({t:'done',id,empty:true});return}
    /* a: outlines */
    const ka=[mesh.v,tags.v,P.layerHeight,P.firstLayerHeight,plan.length].join('|');
    if(stage.a.key!==ka){
      say('slice',0);await breathe();if(id!==latest)return;
      stage.a={key:ka,slices:sliceMesh(mesh.pos,tags.tag,plan.map(l=>l.cut)),proj:projector(mesh.pos,tags.tag)};stage.b={key:''}}
    await breathe();if(id!==latest)return;
    /* b: toolpaths */
    const kb=ka+'|'+PLAN_KEYS.map(k=>P[k]).join('|');
    if(stage.b.key!==kb){
      const {slices,proj}=stage.a,{O,sig}=prepare(slices,P),env={P,plan,slices,O,sig,proj,pos:{x:0,y:0},seams:[],rnd:rnd(7)},layers=new Array(plan.length);
      let tick=performance.now();
      for(let i=0;i<plan.length;i++){
        layers[i]=planLayer(i,env);
        if(performance.now()-tick>40){say('paths',i/plan.length);await breathe();if(id!==latest)return;tick=performance.now()}}
      stage.b={key:kb,layers,dropped:slices.reduce((a,s)=>a+s.dropped,0)}}
    /* c: G-code */
    say('gcode',0);await breathe();if(id!==latest)return;
    const g=makeGcode({layers:stage.b.layers,plan,P,prof,colour:m.colour});
    last={id,P,text:g.text,settings:g.settings,stats:g.stats,colour:m.colour};
    const pv=g.preview,seg=pv.seg.slice(),feat=pv.feat.slice();
    post({t:'done',id,stats:g.stats,dropped:stage.b.dropped,ms:performance.now()-t0,size:g.text.length,profile:!!prof,
      preview:{seg,feat,start:pv.start,travel:pv.travel,travelStart:pv.travelStart,layerTime:pv.layerTime,z:pv.z}},
      [seg.buffer,feat.buffer,pv.start.buffer,pv.travel.buffer,pv.travelStart.buffer,pv.z.buffer])}

  return async m=>{
    try{
      if(m.t==='profile')prof=m.prof;
      else if(m.t==='slice'){latest=m.id;await run(m)}
      else if(m.t==='export'){
        if(!last)throw new Error('nothing sliced yet');
        if(m.want==='gcode'){const bytes=new TextEncoder().encode(last.text);post({t:'file',id:m.id,want:m.want,bytes},[bytes.buffer]);return}
        if(!last.settings)throw new Error('the A1 profile is missing, so no print file can be made');
        const th={};for(const k of Object.keys(m.thumbs||{})){const x=m.thumbs[k];th[k]=x.rgba?await png(x.rgba,x.w,x.h):x}
        const bytes=await pack3mf({gcode:last.text,settings:last.settings,stats:last.stats,P:last.P,colour:m.colour||last.colour,thumbs:th});
        post({t:'file',id:m.id,want:m.want,sliceId:last.id,bytes},[bytes.buffer])}}
    catch(err){post({t:'error',id:m.id,for:m.t,message:String(err&&err.message||err)})}}}
