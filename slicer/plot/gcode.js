/* Pen strokes to a print file for the A1. Nothing here heats the nozzle or feeds filament.

   Heights. The pen is set by letting it down onto the paper while the nozzle waits at a known height above it
   (setZ), so nobody measures or types a pen length: from then on nozzle height minus setZ is pen height.
   The holder's slide lets the pen float upward, so drawing `press` mm lower only lifts the pen in its slide.

   Homing. The A1 finds the plate by touching it with the nozzle (the force sensor in the hotend). A fitted pen
   hangs lower than the nozzle and in front of it, so Z is homed with the nozzle at the plate's front edge, where
   the pen is over nothing. "G28 Z P0" homes where the nozzle stands; Bambu's own start code uses it that way at
   the back edge. */
import {projectSettings} from '../engine/gcode.js';
import {MACHINE} from '../settings.js';
import {PENS_OUT} from './holder.js';

export const HOME_Y=3;                       /* where the nozzle touches the plate, mm from its front edge */
const r3=v=>{const r=Math.round(v*1000)/1000;return r===0?'0':String(r)};

/* where the pen tip is from the nozzle */
export const penOffset=K=>[K.trimX,-(K.coverY+PENS_OUT(K.dia))+K.trimY];
/* where on the plate the pen can draw: the nozzle stays between 0 and 256 on both axes */
export function reach(K){const [ox,oy]=penOffset(K),[W,D]=MACHINE.bed;return [Math.max(0,ox),Math.max(0,oy),Math.min(W,W+ox),Math.min(D,D+oy)]}

const TUNE=n=>['M17','M400 S1','M1006 S1',...n.map(k=>`M1006 A0 B10 L100 C${k} D10 M60 E${k} F10 N60`),'M1006 W'];

/* groups: from planPlot. page: [x0,y0,x1,y1] of the paper. Returns {text, settings, stats, preview}. */
export function makePlot({groups,K,P,prof,page,cut=0}){
  if(!groups.length)return null;
  const [ox,oy]=penOffset(K),area=reach(K),warn=[],setZ=K.paperT+K.setZ,down=setZ-K.press,up=setZ+K.lift,air=K.dry==='on'?10:0,far=setZ+40;
  const X=x=>r3(x-ox),Y=y=>r3(y-oy),vd=K.draw,vt=K.move,ad=K.acc,at=Math.min(8000,Math.max(2000,K.acc*2));
  const run=(L,v,a)=>L<=0?0:L<v*v/a?2*Math.sqrt(L/a):L/v+v/a;
  /* ---- totals ---- */
  let segs=0,count=0,ink=0;const all=[Infinity,Infinity,-Infinity,-Infinity];
  for(const g of groups)for(const l of g.lines){count++;segs+=l.length/2-1;for(let i=0;i<l.length;i+=2){if(i)ink+=Math.hypot(l[i]-l[i-2],l[i+1]-l[i-1]);if(l[i]<all[0])all[0]=l[i];if(l[i]>all[2])all[2]=l[i];if(l[i+1]<all[1])all[1]=l[i+1];if(l[i+1]>all[3])all[3]=l[i+1]}}
  if(-oy-HOME_Y<30)throw new Error('The pen is too close to the nozzle to home with it fitted');
  if(all[0]<area[0]-0.01||all[1]<area[1]-0.01||all[2]>area[2]+0.01||all[3]>area[3]+0.01)throw new Error('A line is outside the pen\'s reach');
  if(cut>0.0005)warn.push(`${cut<0.01?'Under 1':Math.round(cut*100)} % of the lines are outside the paper or the pen's reach and are left out`);
  const parts=Math.min(100,count),share=ink*K.passes/parts;
  const seg=new Float32Array(7*segs),feat=new Uint8Array(segs),start=[0],tr=[],trS=[0],times=[],byPen=[];
  const body=[],b=(...s)=>{for(const x of s)body.push(x)};let ns=0,t=0,t0=0,lifts=0,travel=0,done=0,chunk=0,px=128,py=area[1];
  const marks=[];                                   /* progress lines, filled in once the total is known */
  const frame=()=>K.film==='on'?['M622.1 S1','M1002 judge_flag timelapse_record_flag','M622 J1','M400','M971 S11 C11 O0','M623']:[];

  const hold=why=>K.hold==='ask'?'M400 U1 ; '+why+', then resume':`M400 S${K.hold} ; ${why}`,wait=K.hold==='ask'?20:+K.hold;

  /* ---- start ---- */
  b('M73 P0 R1','G392 S0 ; no clog check','M412 S0 ; no filament check','M104 S0 ; the nozzle stays cold','M140 S'+K.warm,'M106 S0','M106 P2 S0','M106 P3 S0',
    'M17','M204 S6000','M630 S0 P0','G91','M17 Z0.3 ; gentle Z motor while the plate is unknown','G380 S2 Z40 F1200 ; up, whatever is below','G90',
    'M17 X0.65 Y1.2 Z0.6','M960 S5 P1','M220 S100','M221 S100','M73.2 R1.0','M982.2 S1','G28 X','G90','G29.2 S0',
    `G0 X128 F12000`,`G0 Y${HOME_Y} F6000 ; nozzle over the front edge, pen in front of the plate`,'M400','G28 Z P0 T140 ; the nozzle feels for the plate','G1 Z'+r3(far)+' F1200');
  const lv=[[0,ox],[1,oy],[2,ox],[3,oy]].map(([i,o])=>Math.min(251,Math.max(5,Math.min(area[i%2+2],Math.max(area[i%2],page[i]))-o)));   /* the nozzle's side of the paper */
  if(K.level==='on'&&K.penSet==='set'){
    b(...TUNE([49]),hold('pen out: the nozzle now feels the plate all over'),'G1 Z5 F1200','G29.2 S1',`G29 A1 X${r3(lv[0])} Y${r3(lv[1])} I${r3(lv[2]-lv[0])} J${r3(lv[3]-lv[1])}`,'M400','M500','G1 Z'+r3(far)+' F1200')}
  b('G29.2 S1 ; follow the last measured plate','M975 S1 ; vibration control','G21','M83','M211 S','M211 X1 Y1 Z1 ; soft limits on');
  if(K.fan>0)b('M106 S'+Math.round(K.fan*2.55));
  if(K.warm>0)b('M190 S'+K.warm);
  const cx=Math.min(area[2]-5,Math.max(area[0]+5,(page[0]+page[2])/2)),cy=Math.min(area[3]-5,Math.max(area[1]+5,(page[1]+page[3])/2));
  /* the pen is let down onto the paper here: the nozzle stands setZ above it */
  const fit=(name,n)=>{b(`; PEN ${n+1}: ${name}`,'M400','G1 Z'+r3(far)+' F1200',`G0 X${X(cx)} Y${Y(cy)} F12000`,'G1 Z'+r3(setZ)+' F600','M400',...TUNE([44,49]),hold('fit the pen so that it rests on the paper'),'G1 Z'+r3(up+air)+' F1200');t+=wait;px=cx;py=cy};
  const corners=()=>{const q=[[page[0],page[1]],[page[2],page[1]],[page[2],page[3]],[page[0],page[3]]].map(([x,y])=>[Math.min(area[2],Math.max(area[0],x)),Math.min(area[3],Math.max(area[1],y))]);
    b('G1 Z'+r3(up+air)+' F1200');for(const [x,y] of [...q,q[0]]){b(`G0 X${X(x)} Y${Y(y)} F6000`,'M400 S1');t+=3}b(...TUNE([44]),hold('line the paper up'));px=q[0][0];py=q[0][1]};

  /* ---- the drawing ---- */
  groups.forEach((g,gi)=>{
    const nm=g.pen.name.replace(/[^\w #.\-]/g,'_').slice(0,40);
    if(gi>0||K.penSet==='set')fit(nm,gi);else b(`; PEN 1: ${nm}`,'G1 Z'+r3(up+air)+' F1200');
    if(gi===0&&K.trace==='on')corners();
    const p0={ink:0,t,n:g.lines.length};
    for(const l of g.lines){
      const m=l.length,loop=m>=8&&Math.hypot(l[0]-l[m-2],l[1]-l[m-1])<1e-6;
      const d=Math.hypot(l[0]-px,l[1]-py);b('M204 S'+at);
      b(`G0 X${X(l[0])} Y${Y(l[1])} F${Math.round(vt*60)}`,'G1 Z'+r3(down+air)+' F1200');if(K.dwell)b('M400 P'+K.dwell);b('M204 S'+ad,'G1 F'+Math.round(vd*60));
      travel+=d;tr.push(px,py,1.4,l[0],l[1],1.4);t+=run(d,vt,at)+2*(K.press+K.lift)/20+K.dwell/1000+0.05;lifts++;
      let L=0;for(let i=2;i<m;i+=2){const o=7*ns;seg[o]=l[i-2];seg[o+1]=l[i-1];seg[o+2]=l[i];seg[o+3]=l[i+1];seg[o+4]=1;seg[o+5]=K.tip;seg[o+6]=0.2;feat[ns++]=g.index;L+=Math.hypot(l[i]-l[i-2],l[i+1]-l[i-1])}
      for(let c=0;c<K.passes;c++){const back=c%2&&!loop;let ux=0,uy=0;
        for(let i=2;i<m;i+=2){const j=back?m-2-i:i,q=back?m-i:i-2,dx=l[j]-l[q],dy=l[j+1]-l[q+1],s=Math.hypot(dx,dy);if(s<1e-6)continue;b('G1 X'+X(l[j])+' Y'+Y(l[j+1]));
          const c0=ux*dx/s+uy*dy/s,vj=Math.max(9,vd*Math.max(0,c0));if(i>2&&vj<vd)t+=(vd-vj)*(vd-vj)/(ad*vd);ux=dx/s;uy=dy/s;if(i===m-2||loop){px=l[j];py=l[j+1]}}
        t+=run(L,vd,ad)}
      if(K.passes%2===0&&!loop){px=l[0];py=l[1]}else{px=l[m-2];py=l[m-1]}
      b('G1 Z'+r3(up+air)+' F1200');done+=L*K.passes;p0.ink+=L*K.passes;
      if(done>=share*(chunk+1)-1e-6||(gi===groups.length-1&&l===g.lines[g.lines.length-1])){
        start.push(ns);trS.push(tr.length/6);times.push(t-t0);t0=t;chunk++;while(done>=share*(chunk+1)-1e-6&&chunk<parts-1)chunk++;
        marks.push([body.length,t]);b('',`M991 S0 P${start.length-2}`,...frame())}}
    byPen.push({name:g.pen.name,colour:g.pen.colour,len:p0.ink,t:t-p0.t,strokes:p0.n})});
  const n=start.length-1;
  for(const [i,at] of marks)body[i]=`M73 P${Math.min(99,Math.floor(100*at/t))} R${Math.ceil((t-at)/60)}\nM73 L${marks.findIndex(q=>q[0]===i)+1}`;

  /* ---- end: pen up, sheet to the front ---- */
  b('M400','G1 Z'+r3(far)+' F1200','M104 S0','M140 S0','M106 S0','M211 R','G0 X128 Y250 F9000','M400',...TUNE([44,46,49]),'M73 P100 R0','M400','M18 X Y');
  const total=t+90;body[0]='M73 P0 R'+Math.ceil(total/60);

  const S=prof?projectSettings(P,prof,groups[0].pen.colour):null;
  if(S)for(const k of Object.keys(S)){const fill=v=>{S[k]=Array.isArray(S[k])?S[k].map(()=>String(v)):String(v)};
    if(/^nozzle_temperature(_initial_layer)?$/.test(k))fill(30);else if(/_plate_temp(_initial_layer)?$/.test(k))fill(K.warm);else if(/^(fan_min_speed|fan_max_speed)$/.test(k))fill(0)}
  return {body,total,settings:S,colour:groups[0].pen.colour,
    stats:{plot:true,layers:n,maxZ:0.2,printTime:t,total,firstLayerTime:times[0],mm:0,cm3:0,grams:0,travel,retracts:0,slowed:0,lifts,strokes:count,ink:ink*K.passes,byPen,byFeature:[],bounds:all,first:all,outside:false,warn,
      nozzle:[all[0]-ox,all[1]-oy,all[2]-ox,all[3]-oy],z:{set:setZ,down:down+air,up:up+air}},
    preview:{seg,feat,start:Uint32Array.from(start),travel:new Float32Array(tr),travelStart:Uint32Array.from(trS),layerTime:Float64Array.from(times),z:new Float32Array(n).fill(1)}}}

/* The file text around the body. Kept apart so that the preview does not wait for it. */
export function plotText(job,configLine){
  const S=job.settings,clock=s=>{s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+'h ':'')+m+'m '+s%60+'s'};
  const head=['; HEADER_BLOCK_START','; BambuStudio '+(S&&S.version||'02.05.00.66'),'; pen plot written by Slicer A1 (CADDY) for the '+MACHINE.name,
    '; model printing time: '+clock(job.stats.printTime)+'; total estimated time: '+clock(job.total),'; total layer number: '+job.stats.layers,
    '; total filament length [mm] : 0.00','; total filament volume [cm^3] : 0.00','; total filament weight [g] : 0.00','; max_z_height: 0.20','; HEADER_BLOCK_END','','; CONFIG_BLOCK_START'];
  if(S)for(const k of Object.keys(S).sort())head.push('; '+k+' = '+configLine(S[k]));
  return head.join('\n')+'\n; CONFIG_BLOCK_END\n\n; EXECUTABLE_BLOCK_START\n'+job.body.join('\n')+'\n; EXECUTABLE_BLOCK_END\n'}
