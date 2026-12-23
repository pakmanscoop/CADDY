/* Toolpaths to G-code for the A1, in the form Bambu Studio writes (header block, layer markers, relative E),
   plus the numbers the page shows: time, filament, and the preview segments. */
import {F,FEATURES} from './plan.js';
import {render} from './template.js';
import {configLine} from './studio.js';
import {MACHINE,FILAMENTS} from '../settings.js';

export const areaOf=(w,h)=>(w-h)*h+Math.PI*h*h/4;            /* cross-section of one bead, mm² */
const r3=v=>{const r=Math.round(v*1000)/1000;return r===0?'0':String(r)};
const r5=v=>String(Math.round(v*1e5)/1e5);
const clock=s=>{s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+'h ':'')+m+'m '+s%60+'s'};
const PLATE={'Textured PEI Plate':'textured_plate','Cool Plate':'cool_plate','Engineering Plate':'eng_plate','High Temp Plate':'hot_plate'};
const PATTERN={gyroid:'gyroid',grid:'grid',lines:'line',triangles:'triangles',cubic:'cubic',honeycomb:'honeycomb',diamond:'crosshatch',solid:'zig-zag',none:'grid'};

/* The full settings table for the print file: the A1 base, the chosen filament, then this job's values. */
export function projectSettings(P,prof,colour){
  const S=JSON.parse(JSON.stringify(prof.settings)),fil=FILAMENTS[P.filament],pf=prof.filaments[P.filament];
  const n=Math.max(1,(S.filament_colour||[]).length);
  /* one value fills a list at the length it has; a filament's own list is repeated for each filament */
  const put=(k,v)=>{if(!(k in S))return;
    if(Array.isArray(S[k]))S[k]=Array.isArray(v)?Array.from({length:n},()=>v.map(String)).flat():Array(Math.max(S[k].length,1)).fill(String(v));
    else S[k]=String(Array.isArray(v)?v[0]??'':v)};
  if(pf){for(const [k,v] of Object.entries(pf.values))put(k,v);put('filament_settings_id',pf.name);put('filament_ids',pf.id)}
  const plate=PLATE[P.bedType]||'textured_plate',cell=(P.cellX+P.cellY)/2;
  const dens=P.pattern==='none'?0:P.pattern==='solid'?100:Math.max(1,Math.min(100,Math.round(200*P.wSparse/cell)));
  const map={layer_height:P.layerHeight,initial_layer_print_height:P.firstLayerHeight,wall_loops:P.wallLoops,top_shell_layers:P.topLayers,bottom_shell_layers:P.bottomLayers,
    sparse_infill_density:dens+'%',sparse_infill_pattern:PATTERN[P.pattern]||'grid',
    outer_wall_line_width:P.wOuter,inner_wall_line_width:P.wInner,sparse_infill_line_width:P.wSparse,internal_solid_infill_line_width:P.wSolid,top_surface_line_width:P.wTop,initial_layer_line_width:P.wFirst,
    outer_wall_speed:P.sOuter,inner_wall_speed:P.sInner,sparse_infill_speed:P.sSparse,internal_solid_infill_speed:P.sSolid,top_surface_speed:P.sTop,bridge_speed:P.sBridge,
    initial_layer_speed:P.sFirst,initial_layer_infill_speed:P.sFirstInfill,travel_speed:P.sTravel,
    default_acceleration:P.aDefault,outer_wall_acceleration:P.aOuter,top_surface_acceleration:P.aTop,initial_layer_acceleration:P.aFirst,travel_acceleration:P.aTravel,
    seam_position:P.seam==='rear'?'back':P.seam,xy_contour_compensation:P.xyComp,xy_hole_compensation:P.holeComp,elefant_foot_compensation:P.elephantFoot,
    brim_width:P.brim,brim_type:P.brim>0?'outer_only':'no_brim',brim_object_gap:P.brimGap,enable_support:0,
    retraction_length:P.retract,retraction_speed:P.retractSpeed,deretraction_speed:P.retractSpeed,z_hop:P.zHop,retraction_minimum_travel:P.retractMin,
    nozzle_temperature:P.nozzleTemp,nozzle_temperature_initial_layer:P.nozzleTempFirst,[plate+'_temp']:P.bedTemp,[plate+'_temp_initial_layer']:P.bedTempFirst,
    filament_flow_ratio:P.flow,filament_max_volumetric_speed:P.maxVol,fan_min_speed:P.fanMin,fan_max_speed:P.fanMax,close_fan_the_first_x_layers:P.fanOffLayers,
    fan_cooling_layer_time:P.fanLayerTime,slow_down_layer_time:P.slowLayerTime,slow_down_min_speed:P.minSpeed,filament_density:P.density,
    filament_type:fil.type,filament_colour:colour||'#B2401F',curr_bed_type:P.bedType};
  for(const [k,v] of Object.entries(map))put(k,v);
  return S}

/* Settings as placeholder values: numbers where they are numbers, plus what the slicer works out itself. */
function templateVars(S,extra,P,x){
  const conv=v=>typeof v==='string'&&/^-?\d+(\.\d+)?$/.test(v)?parseFloat(v):v,V={};
  for(const src of [extra||{},S])for(const [k,v] of Object.entries(src))V[k]=Array.isArray(v)?v.map(conv):conv(v);
  const fil=FILAMENTS[P.filament],flushT=+(S.filament_flush_temp||[0])[0],flushV=+(S.filament_flush_volumetric_speed||[0])[0];
  Object.assign(V,{initial_extruder:0,initial_no_support_extruder:0,current_extruder:0,next_extruder:0,previous_extruder:-1,
    filament_type:[fil.type],nozzle_temperature:[P.nozzleTemp],nozzle_temperature_initial_layer:[P.nozzleTempFirst],
    bed_temperature:[P.bedTemp],bed_temperature_initial_layer:[P.bedTempFirst],bed_temperature_initial_layer_single:P.bedTempFirst,
    curr_bed_type:P.bedType,spiral_mode:false,print_sequence:'by layer',
    flush_temperatures:[flushT>0?flushT:+(S.nozzle_temperature_range_high||[P.nozzleTemp])[0]],flush_volumetric_speeds:[flushV>0?flushV:P.maxVol],
    outer_wall_volumetric_speed:Math.min(P.maxVol,P.sOuter*areaOf(P.wOuter,P.layerHeight)),
    first_layer_print_min:[x.f0[0],x.f0[1]],first_layer_print_size:[x.f0[2]-x.f0[0],x.f0[3]-x.f0[1]],
    first_layer_center_no_wipe_tower:[(x.f0[0]+x.f0[2])/2,(x.f0[1]+x.f0[3])/2],
    in_head_wrap_detect_zone:x.wrap,total_layer_count:x.n,layer_num:0,layer_z:0,max_layer_z:0});
  return V}

/* layers[i] = paths from planLayer; plan[i] = {z,h}. boxes: the extent of each part on the plate, when there are
   several (the nozzle check corner is then tested part by part). Returns {text, stats, preview}. */
export function makeGcode({layers,plan,P,prof,colour,progress,boxes}){
  const n=plan.length,fil=FILAMENTS[P.filament],fa=Math.PI*MACHINE.filamentDia**2/4,k=P.speedScale/100;
  /* ---- extents ---- */
  const f0=[Infinity,Infinity,-Infinity,-Infinity],all=[Infinity,Infinity,-Infinity,-Infinity];let segs=0;
  for(let i=0;i<n;i++)for(const p of layers[i]){const l=p.l;segs+=(l.length>>1)-1;
    for(let q=0;q<l.length;q+=2){const x=l[q],y=l[q+1];if(x<all[0])all[0]=x;if(x>all[2])all[2]=x;if(y<all[1])all[1]=y;if(y>all[3])all[3]=y;
      if(i===0){if(x<f0[0])f0[0]=x;if(x>f0[2])f0[2]=x;if(y<f0[1])f0[1]=y;if(y>f0[3])f0[3]=y}}}
  if(!segs)return null;
  const wz=MACHINE.wrapZone,wrap=(boxes||[all]).some(b=>b[2]>wz.x0&&b[3]>wz.y0&&b[0]<wz.x1&&b[1]<wz.y1),maxZ=plan[n-1].z;
  const S=prof?projectSettings(P,prof,colour):null,V=prof?templateVars(S,prof.extra,P,{f0,wrap,n}):null;

  /* ---- speeds ---- */
  const nominal=[P.sOuter,P.sInner,P.sSparse,P.sSolid,P.sTop,P.sSolid,P.sBridge,P.sFirst];
  const speedOf=(f,w,h,first,slow)=>{
    let v=(first?(f===F.outer||f===F.inner||f===F.brim?P.sFirst:P.sFirstInfill):nominal[f])*k;
    v=Math.min(v,P.maxVol/(areaOf(w,h)*P.flow));
    if(slow<1&&f!==F.bridge)v=Math.max(v*slow,Math.min(v,P.minSpeed));
    return v};
  const accOf=(f,first)=>first?P.aFirst:f===F.outer?P.aOuter:f===F.top?P.aTop:P.aDefault;
  const vt=P.sTravel*k,JERK=9;
  /* time of a straight run of `len` at speed v, with one stop-start shared between its two ends */
  const runTime=(len,v,a)=>len<=0?0:(len<v*v/a?2*Math.sqrt(len/a):len/v+v/a);
  const turnCost=(v,a,cs)=>{const vj=Math.max(v*Math.max(cs,0),Math.min(v,JERK));return (v-vj)*(v-vj)/(a*v)};

  /* ---- one pass over a layer: `o` collects G-code and preview, or is null to time it only ---- */
  const st={x:NaN,y:NaN,z:0,ret:false,f:-1,w:0,feed:0,acc:0,fan:-1};
  const pv={seg:new Float32Array(7*segs),feat:new Uint8Array(segs),n:0,start:new Uint32Array(n+1),tr:[],trStart:new Uint32Array(n+1)};
  const tot={e:0,byF:FEATURES.map(()=>({t:0,len:0,vol:0})),travel:0,retracts:0,capped:0};
  function walk(i,slow,o,fan){
    const L=plan[i],first=i===0,z=L.z+P.zOffset,h=L.h,tacc=first?Math.min(P.aTravel,6000):P.aTravel;let t=0,x=st.x,y=st.y,ret=st.ret,cf=st.f,cw=st.w,feed=st.feed,acc=st.acc,bridge=false;
    const zs=r3(z),zh=r3(z+P.zHop);
    for(const p of layers[i]){
      const l=p.l,f=p.f,v=speedOf(f,p.w,h,first,slow),a=accOf(f,first),d=isNaN(x)?Infinity:Math.hypot(l[0]-x,l[1]-y);
      /* travel to the start; at the start of a layer the nozzle may be anywhere, so it always lifts first */
      const fresh=x!==x;
      if(fresh||d>0.02){
        const need=!ret&&P.retract>0&&(fresh||(!p.hop&&d>P.retractMin)),lift=(ret||need)&&P.zHop>0;
        t+=(fresh?1:runTime(d,vt,tacc))+(need?2*P.retract/P.retractSpeed:0)+(lift?2*P.zHop/30:0);
        if(o){
          if(need){o.push('G1 E-'+r5(P.retract)+' F'+P.retractSpeed*60);tot.retracts++}
          if(lift)o.push('G1 Z'+zh+' F1800');else if(fresh)o.push('G1 Z'+zs+' F1800');
          if(acc!==tacc){o.push('M204 S'+tacc);acc=tacc}
          o.push('G1 X'+r3(l[0])+' Y'+r3(l[1])+' F'+Math.round(vt*60));feed=0;
          if(lift)o.push('G1 Z'+zs+' F1800');
          if(ret||need)o.push('G1 E'+r5(P.retract)+' F'+P.retractSpeed*60);
          if(!fresh){pv.tr.push(x,y,z,l[0],l[1],z);tot.travel+=d}}
        ret=false}
      else if(ret){t+=P.retract/P.retractSpeed;if(o)o.push('G1 E'+r5(P.retract)+' F'+P.retractSpeed*60);ret=false}
      if(o){
        if(f!==cf){o.push('; FEATURE: '+FEATURES[f]);cf=f;cw=0}
        if(p.w!==cw){o.push('; LINE_WIDTH: '+r3(p.w));cw=p.w}
        if(f===F.bridge&&!bridge&&fan<255&&i>=P.fanOffLayers){o.push('M106 S255');bridge=true}
        else if(f!==F.bridge&&bridge){o.push('M106 S'+fan);bridge=false}
        if(acc!==a){o.push('M204 S'+a);acc=a}
        const fd=Math.round(v*60);if(feed!==fd){o.push('G1 F'+fd);feed=fd}}
      /* the path itself */
      const epm=areaOf(p.w,h)*P.flow/fa;let px=l[0],py=l[1],ux=0,uy=0,len=0;
      for(let q=2;q<l.length;q+=2){
        const qx=l[q],qy=l[q+1],dx=qx-px,dy=qy-py,s=Math.hypot(dx,dy);if(s<1e-4)continue;
        const vx=dx/s,vy=dy/s;if(q>2)t+=turnCost(v,a,ux*vx+uy*vy);
        ux=vx;uy=vy;len+=s;
        if(o){o.push('G1 X'+r3(qx)+' Y'+r3(qy)+' E'+r5(s*epm));
          const b=7*pv.n;pv.seg[b]=px;pv.seg[b+1]=py;pv.seg[b+2]=qx;pv.seg[b+3]=qy;pv.seg[b+4]=z;pv.seg[b+5]=p.w;pv.seg[b+6]=h;pv.feat[pv.n++]=f}
        px=qx;py=qy}
      const pt=runTime(len,v,a);t+=pt;
      if(o){tot.e+=len*epm;const b=tot.byF[f];b.t+=pt;b.len+=len;b.vol+=len*areaOf(p.w,h)}
      x=px;y=py}
    if(o){if(bridge)o.push('M106 S'+fan);Object.assign(st,{x,y,z,ret,f:cf,w:cw,feed,acc})}
    return t}

  /* ---- time each layer, then slow short layers down and set the fan ---- */
  const slow=new Float32Array(n).fill(1),fan=new Uint8Array(n),time=new Float64Array(n);
  for(let i=0;i<n;i++){
    st.x=NaN;let t=walk(i,1,null,0);
    if(i>0&&P.slowLayerTime>0&&t<P.slowLayerTime){slow[i]=Math.max(0.05,t/P.slowLayerTime);t=walk(i,slow[i],null,0);tot.capped++}
    time[i]=t;
    const pc=i<P.fanOffLayers?0:t<=P.slowLayerTime?P.fanMax:t<P.fanLayerTime?P.fanMax-(P.fanMax-P.fanMin)*(t-P.slowLayerTime)/Math.max(1,P.fanLayerTime-P.slowLayerTime):P.fanMin;
    fan[i]=Math.round(pc*2.55)}
  let printTime=0;for(let i=0;i<n;i++)printTime+=time[i];
  const total=printTime+MACHINE.prepareTime;

  /* ---- write ---- */
  const body=[],tpl=(src,extra)=>render(src,Object.assign(V,extra)).replace(/\r/g,'').replace(/\n{3,}/g,'\n\n').trim();
  Object.assign(st,{x:NaN,y:NaN,z:0,ret:false,f:-1,w:0,feed:0,acc:0,fan:-1});
  let elapsed=0;
  const m73=()=>'M73 P'+Math.min(99,Math.floor(100*elapsed/printTime))+' R'+Math.max(0,Math.ceil((printTime-elapsed)/60));
  if(prof){
    const lim=key=>+(S[key]||[0])[0];
    body.push('M73 P0 R'+Math.ceil(total/60),
      'M201 X'+lim('machine_max_acceleration_x')+' Y'+lim('machine_max_acceleration_y')+' Z'+lim('machine_max_acceleration_z')+' E'+lim('machine_max_acceleration_e'),
      'M203 X'+lim('machine_max_speed_x')+' Y'+lim('machine_max_speed_y')+' Z'+lim('machine_max_speed_z')+' E'+lim('machine_max_speed_e'),
      'M204 P'+lim('machine_max_acceleration_extruding')+' R'+lim('machine_max_acceleration_retracting')+' T'+lim('machine_max_acceleration_travel'),
      'M205 X'+lim('machine_max_jerk_x').toFixed(2)+' Y'+lim('machine_max_jerk_y').toFixed(2)+' Z'+lim('machine_max_jerk_z').toFixed(2)+' E'+lim('machine_max_jerk_e').toFixed(2),
      'M106 S0','M106 P2 S0','; FEATURE: Custom',tpl(prof.gcode.start),'; MACHINE_START_GCODE_END',tpl((S.filament_start_gcode||[''])[0]),'G90','G21','M83 ; only support relative e')}
  else body.push('; no printer profile: this file has no start sequence and must not be printed','G90','G21','M83');
  for(let i=0;i<n;i++){
    const L=plan[i],o=[];
    o.push('; CHANGE_LAYER','; Z_HEIGHT: '+r3(L.z),'; LAYER_HEIGHT: '+r3(L.h));
    if(!st.ret&&i>0&&P.retract>0){o.push('G1 E-'+r5(P.retract)+' F'+P.retractSpeed*60);st.ret=true}
    if(prof){const x={layer_num:i,layer_z:L.z,max_layer_z:L.z};
      if(i>0&&prof.gcode.timelapse){const s=tpl(prof.gcode.timelapse,x);if(s)o.push(s)}
      o.push(tpl(prof.gcode.layerChange,x))}
    else o.push('M73 L'+(i+1));
    o.push(m73());
    if(i===1){if(P.nozzleTemp!==P.nozzleTempFirst)o.push('M104 S'+P.nozzleTemp);if(P.bedTemp!==P.bedTempFirst)o.push('M140 S'+P.bedTemp)}
    if(fan[i]!==st.fan){o.push('M106 S'+fan[i]);st.fan=fan[i]}
    pv.start[i]=pv.n;pv.trStart[i]=pv.tr.length/6;
    /* the layer-change G-code may have moved the head and changed the acceleration */
    st.x=NaN;st.feed=0;st.acc=0;
    walk(i,slow[i],o,fan[i]);
    elapsed+=time[i];body.push(o.join('\n'));
    if(progress&&(i&15)===0)progress(i/n)}
  pv.start[n]=pv.n;pv.trStart[n]=pv.tr.length/6;
  if(P.retract>0&&!st.ret)body.push('G1 E-'+r5(P.retract)+' F'+P.retractSpeed*60);
  body.push('M106 S0','M106 P2 S0','; FEATURE: Custom');
  if(prof)body.push(tpl((S.filament_end_gcode||[''])[0]),tpl(prof.gcode.end,{layer_num:n-1,layer_z:maxZ,max_layer_z:maxZ}));
  body.push('M73 P100 R0');

  const mm=tot.e,mm3=mm*fa,grams=mm3/1000*P.density;
  /* Bambu Studio reads a print's G-code as its own only below a "; BambuStudio <version>" line, so the file
     carries that line in the settings table's version and says on the next one who wrote it */
  const head=['; HEADER_BLOCK_START','; BambuStudio '+(S&&S.version||'02.05.00.66'),'; written by Slicer A1 (CADDY) for the '+MACHINE.name+(prof?', profile '+prof.built:''),
    '; model printing time: '+clock(printTime)+'; total estimated time: '+clock(total),'; total layer number: '+n,
    '; total filament length [mm] : '+mm.toFixed(2),'; total filament volume [cm^3] : '+mm3.toFixed(2),'; total filament weight [g] : '+grams.toFixed(2),
    '; filament_density: '+P.density,'; filament_diameter: '+MACHINE.filamentDia,'; max_z_height: '+maxZ.toFixed(2),'; HEADER_BLOCK_END',''];
  const conf=['; CONFIG_BLOCK_START'];
  if(S)for(const key of Object.keys(S).sort())conf.push('; '+key+' = '+configLine(S[key]));
  conf.push('; CONFIG_BLOCK_END','');
  const text=head.join('\n')+'\n'+conf.join('\n')+'\n; EXECUTABLE_BLOCK_START\n'+body.join('\n')+'\n; EXECUTABLE_BLOCK_END\n';

  const warn=[];
  if(all[0]<0||all[1]<0||all[2]>MACHINE.bed[0]||all[3]>MACHINE.bed[1])warn.push('outside the plate');
  if(maxZ>MACHINE.bed[2])warn.push('taller than the printer');
  if(wrap)warn.push('in the nozzle check corner');
  return {text,settings:S,
    stats:{layers:n,maxZ,printTime,total,firstLayerTime:time[0],mm,cm3:mm3/1000,grams,travel:tot.travel,retracts:tot.retracts,slowed:tot.capped,
      byFeature:tot.byF,bounds:all,first:f0,outside:warn.length>0&&warn[0]!=='in the nozzle check corner',warn},
    preview:{seg:pv.seg.subarray(0,7*pv.n),feat:pv.feat.subarray(0,pv.n),start:pv.start,travel:new Float32Array(pv.tr),travelStart:pv.trStart,layerTime:time,z:Float32Array.from(plan,l=>l.z)}}}
