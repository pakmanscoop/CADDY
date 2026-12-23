/* Where plates stand and where parts go on them. A part is the box of its footprint; nothing here touches a mesh. */

/* Plates stand side by side in rows of four, a hand's width apart, the first at the origin. */
export const PLATE_COLS=4,PLATE_GAP=40;
export const plateOrigin=(k,bed)=>[(k%PLATE_COLS)*(bed[0]+PLATE_GAP),0-Math.floor(k/PLATE_COLS)*(bed[1]+PLATE_GAP)];
/* The plate whose cell holds the point (x, y), never past `max`. */
export function plateAt(x,y,bed,max){
  const c=Math.min(PLATE_COLS-1,Math.max(0,Math.floor((x+PLATE_GAP/2)/(bed[0]+PLATE_GAP)))),r=Math.max(0,Math.floor((bed[1]+PLATE_GAP/2-y)/(bed[1]+PLATE_GAP)));
  return Math.min(max,r*PLATE_COLS+c)}

const inside=(a,b)=>b[0]<=a[0]&&b[1]<=a[1]&&b[2]>=a[2]&&b[3]>=a[3];
/* Take the rectangle r out of a plate's free space: every free rectangle it touches is cut into the (up to four)
   largest rectangles beside it, and rectangles that lie inside another are dropped. */
function carve(p,r){
  const out=[];
  for(const f of p.free){
    if(r[0]>=f[2]-1e-9||r[2]<=f[0]+1e-9||r[1]>=f[3]-1e-9||r[3]<=f[1]+1e-9){out.push(f);continue}
    if(r[0]>f[0]+1e-9)out.push([f[0],f[1],r[0],f[3]]);
    if(r[2]<f[2]-1e-9)out.push([r[2],f[1],f[2],f[3]]);
    if(r[1]>f[1]+1e-9)out.push([f[0],f[1],f[2],r[1]]);
    if(r[3]<f[3]-1e-9)out.push([f[0],r[3],f[2],f[3]])}
  p.free=out.filter((a,i)=>!out.some((b,j)=>j!==i&&inside(a,b)&&(j<i||!inside(b,a))))}
/* Where a w × d box goes in a plate's free space. Packing: the corner of the free rectangle that leaves the least
   along its shorter side, then the longer, then the one nearest the front left. With `near` (one more box beside
   those already there): the free place nearest that point. */
function spot(p,w,d,near){
  let best=null;
  for(const f of p.free){const a=f[2]-f[0]-w,b=f[3]-f[1]-d;if(a<-1e-9||b<-1e-9)continue;
    let x=f[0],y=f[1],c;
    if(near){x=Math.min(f[2]-w,Math.max(f[0],near[0]-w/2));y=Math.min(f[3]-d,Math.max(f[1],near[1]-d/2));c=[(x+w/2-near[0])**2+(y+d/2-near[1])**2,y,x]}
    else c=[Math.min(a,b),Math.max(a,b),y,x];
    if(!best||less(c,best.c))best={c,x,y}}
  return best}
const less=(a,b)=>{for(let i=0;i<a.length;i++){if(a[i]<b[i]-1e-9)return true;if(a[i]>b[i]+1e-9)return false}return false};

/* items: [{id, w, d, fixed?:{plate, x, y}}], sizes in mm, x and y the middle of the box on its plate.
   Boxes are packed the largest first into the free rectangles of a plate (the MaxRects method), `gap` apart and
   `edge` in from the rim, clear of the keepOut rectangles ({x0,y0,x1,y1}; the corner the A1 keeps for its nozzle
   check). A box is turned a quarter only where that saves starting another plate. What fits on no plate so far
   starts the next; a box too large for an empty plate is set in the middle of one of its own (fits: false).
   Fixed boxes stay where they are and the others go round them (as near to `near` as there is room, when it is
   given). A group packed onto an empty plate is moved to the middle of it.
   Returns Map(id -> {plate, x, y, turned, fits}). */
export function arrange(items,{bed=[256,256],gap=6,edge=3,keepOut=[],turn=true,start=0,near=null}={}){
  const h=gap/2,area=[edge-h,edge-h,bed[0]-edge+h,bed[1]-edge+h],plates=[],out=new Map();
  const plate=k=>{while(plates.length<=k){const p={free:[area.slice()],used:[],held:false};for(const z of keepOut)carve(p,[z.x0,z.y0,z.x1,z.y1]);plates.push(p)}return plates[k]};
  for(const it of items)if(it.fixed){const p=plate(it.fixed.plate),{x,y}=it.fixed;p.held=true;carve(p,[x-it.w/2-h,y-it.d/2-h,x+it.w/2+h,y+it.d/2+h])}
  const order=items.filter(it=>!it.fixed).map((it,i)=>({it,i})).sort((a,b)=>Math.max(b.it.w,b.it.d)-Math.max(a.it.w,a.it.d)||b.it.w*b.it.d-a.it.w*a.it.d||a.i-b.i);
  /* plates are tried from `start`, then from the first */
  const seq=function*(){if(start>0)yield start;for(let k=0;;k++)if(k!==start||!start)yield k};
  for(const {it} of order)for(const k of seq()){
    const p=plate(k);let a=spot(p,it.w+gap,it.d+gap,near),t=false;
    if(!a&&turn&&Math.abs(it.w-it.d)>1e-6){a=spot(p,it.d+gap,it.w+gap,near);t=!!a}
    if(a){const w=t?it.d:it.w,d=t?it.w:it.d;carve(p,[a.x,a.y,a.x+w+gap,a.y+d+gap]);
      const u={plate:k,x:a.x+h+w/2,y:a.y+h+d/2,w,d,turned:t,fits:true};p.used.push(u);out.set(it.id,u);break}
    if(!p.used.length&&!p.held){
      const u={plate:k,x:bed[0]/2,y:bed[1]/2,w:it.w,d:it.d,turned:false,fits:false};p.used.push(u);p.free=[];p.held=true;out.set(it.id,u);break}}
  /* a group set down on an empty plate is packed into its front left corner: move it to the middle */
  const hits=(u,dx,dy)=>keepOut.some(z=>u.x+dx-u.w/2-h<z.x1&&u.x+dx+u.w/2+h>z.x0&&u.y+dy-u.d/2-h<z.y1&&u.y+dy+u.d/2+h>z.y0);
  for(const p of plates){if(p.held||!p.used.length)continue;
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const u of p.used){x0=Math.min(x0,u.x-u.w/2);x1=Math.max(x1,u.x+u.w/2);y0=Math.min(y0,u.y-u.d/2);y1=Math.max(y1,u.y+u.d/2)}
    const dx=bed[0]/2-(x0+x1)/2,dy=bed[1]/2-(y0+y1)/2;
    for(const [a,b] of [[dx,dy],[dx,0],[0,dy]])if(!p.used.some(u=>hits(u,a,b))){for(const u of p.used){u.x+=a;u.y+=b}break}}
  for(const u of out.values()){u.x=Math.round(u.x*100)/100;u.y=Math.round(u.y*100)/100;delete u.w;delete u.d}
  return out}
