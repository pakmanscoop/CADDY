/* Mesh to layer outlines. Plain typed-array maths: every triangle is cut by the planes it spans, the cut
   segments are chained into loops, and Clipper unites the loops into a clean region per layer.
   Each cut segment keeps its triangle's tag (1 = open face), so a layer also knows which stretches of its
   outline belong to open faces and which to covered ones. */
import {S,union,clean} from './geom.js';

/* zs: ascending cut heights (mm). pos: 9 floats per triangle. tag: 1 byte per triangle.
   Returns one {region, open, covered, dropped} per height; open/covered are integer polylines
   ({pts, closed}) following the raw outline. */
export function sliceMesh(pos,tag,zs,onProgress){
  const nt=pos.length/9,nl=zs.length,segs=new Array(nl);
  for(let i=0;i<nl;i++)segs[i]=[];
  /* first layer at or above z, by bisection */
  const firstAbove=z=>{let lo=0,hi=nl;while(lo<hi){const m=(lo+hi)>>1;if(zs[m]<z)lo=m+1;else hi=m}return lo};
  const P=[0,0,0,0,0,0,0,0,0];
  for(let t=0;t<nt;t++){
    const o=9*t;let zmin=Infinity,zmax=-Infinity;
    for(let k=0;k<9;k++)P[k]=pos[o+k];
    for(let k=2;k<9;k+=3){if(P[k]<zmin)zmin=P[k];if(P[k]>zmax)zmax=P[k]}
    if(zmax<=zmin)continue;
    /* outward normal in XY; the cut runs with the solid on its left */
    const nx=(P[4]-P[1])*(P[8]-P[2])-(P[5]-P[2])*(P[7]-P[1]),ny=(P[5]-P[2])*(P[6]-P[0])-(P[3]-P[0])*(P[8]-P[2]);
    if(nx===0&&ny===0)continue;
    const g=tag?tag[t]:0;
    for(let i=firstAbove(zmin);i<nl&&zs[i]<zmax;i++){
      const z=zs[i];let w=0,ax=0,ay=0,bx=0,by=0;
      /* a vertex exactly on the plane counts as below it, so every crossing triangle gives exactly one segment */
      for(let e=0;e<3&&w<2;e++){
        let p=3*e,q=3*((e+1)%3);
        if((P[p+2]>z)===(P[q+2]>z))continue;
        if(P[p+2]>z){const s=p;p=q;q=s}                 /* always interpolate from the lower end: both triangles on an edge get the same point */
        const f=(z-P[p+2])/(P[q+2]-P[p+2]),x=Math.round((P[p]+(P[q]-P[p])*f)*S),y=Math.round((P[p+1]+(P[q+1]-P[p+1])*f)*S);
        if(w++===0){ax=x;ay=y}else{bx=x;by=y}}
      if(w<2||(ax===bx&&ay===by))continue;
      if((bx-ax)*-ny+(by-ay)*nx<0)segs[i].push(bx,by,ax,ay,g);else segs[i].push(ax,ay,bx,by,g)}
    if(onProgress&&(t&0xffff)===0)onProgress(t/nt)}
  const out=new Array(nl);
  for(let i=0;i<nl;i++)out[i]=chain(segs[i]);
  return out}

const KEY=(x,y)=>(x+0x2000000)*0x4000000+(y+0x2000000);   /* exact for |coordinate| < 33 554 mm·S, in a double */
function chain(sg){
  const n=sg.length/5,next=new Map(),used=new Uint8Array(n),loops=[];let dropped=0;
  for(let i=0;i<n;i++){const k=KEY(sg[5*i],sg[5*i+1]),o=next.get(k);if(o===undefined)next.set(k,i);else if(typeof o==='number')next.set(k,[o,i]);else o.push(i)}
  const take=k=>{const o=next.get(k);if(o===undefined)return -1;if(typeof o==='number')return used[o]?-1:o;for(const j of o)if(!used[j])return j;return -1};
  /* an end with no exact continuation: the nearest unused start within 0.1 mm (meshes with small cracks) */
  const near=(x,y)=>{let best=-1,bd=100*100;for(let j=0;j<n;j++){if(used[j])continue;const dx=sg[5*j]-x,dy=sg[5*j+1]-y,d=dx*dx+dy*dy;if(d<bd){bd=d;best=j}}return best};
  for(let s=0;s<n;s++){
    if(used[s])continue;
    const pts=[],tags=[];let i=s,closed=false;
    for(;;){used[i]=1;pts.push({X:sg[5*i],Y:sg[5*i+1]});tags.push(sg[5*i+4]);
      const ex=sg[5*i+2],ey=sg[5*i+3];
      if(ex===sg[5*s]&&ey===sg[5*s+1]){closed=true;break}
      let j=take(KEY(ex,ey));
      if(j<0){const dx=ex-sg[5*s],dy=ey-sg[5*s+1];if(dx*dx+dy*dy<=100*100){closed=true;break}j=near(ex,ey)}
      if(j<0){pts.push({X:ex,Y:ey});break}
      i=j}
    if(closed&&pts.length>2)loops.push({pts,tags});else dropped++}
  const region=clean(union(loops.map(l=>l.pts)));
  const open=[],covered=[];
  for(const l of loops)runs(l,open,covered);
  return {region,open,covered,dropped}}

/* Split a loop into maximal stretches of open and of covered segments. tags[k] belongs to the segment pts[k] -> pts[k+1]. */
function runs({pts,tags},open,covered){
  const n=pts.length;let any=0;for(let k=0;k<n;k++)any+=tags[k];
  if(any===0){covered.push({pts,closed:true});return}
  if(any===n){open.push({pts,closed:true});return}
  let s=0;while(tags[s]===tags[(s+n-1)%n])s++;            /* start where the tag changes */
  for(let c=0;c<n;){const g=tags[(s+c)%n],r=[pts[(s+c)%n]];
    while(c<n&&tags[(s+c)%n]===g){c++;r.push(pts[(s+c)%n])}
    (g?open:covered).push({pts:r,closed:false})}}

/* Layer heights: a first layer, then equal layers. A layer is printed when its middle is inside the part,
   so the top lands within half a layer of the model's height. */
export function layerPlan(height,first,layer){
  const out=[];let z=0;
  for(let i=0;;i++){const h=i?layer:first;if(z+h/2>=height-1e-6)break;
    const z1=Math.round((z+h)*1e5)/1e5;out.push({i,z0:z,z:z1,h,cut:z+h/2});z=z1}
  return out}
