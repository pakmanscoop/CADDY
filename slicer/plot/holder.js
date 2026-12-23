/* The pen holder, drawn from a few measurements and made of upright prisms, so it prints as it stands with no
   supports. Two parts:

     base      a flat pad for the toolhead's front cover (double-sided foam tape), with a dovetail rail down its
               front and a stop at the foot of the rail. With the cover's width given, cheeks reach round its sides
               and centre it.
     carriage  rides down the rail and rests on the stop. Its V groove holds a pen of any diameter from 6 to 16 mm
               centred; a rubber band over the pen loops round the two ears. The slide lets the pen float up
               when it meets the paper. A second band from the ears to the base's own pulls it down for pens
               that need pressing (ballpoints).

   Coordinates while drawing the outlines: x across the toolhead, y forward (away from it), z up. */
export const G={tape:1,pad:3,rail:5,gap:0.3,web:3,baseH:50,carH:32,stop:4,padW:44};
/* from the cover's face to the middle of the pen */
export const PENS_OUT=dia=>G.tape+G.pad+G.rail+G.gap+G.web+dia/2*Math.SQRT2;

/* an ear on each side at height z0..z1, its underside sloped so that it prints without support */
const EAR=5;
function ears(half,y0,y1,z0,z1){const out=[];
  for(const s of [-1,1]){const n=10;
    for(let i=0;i<n;i++){const e=EAR*(i+1)/n;out.push({z0:z0-EAR+EAR*i/n,z1:z0-EAR+EAR*(i+1)/n+0.02,p:[[s*(half-1),y0],[s*(half+e),y0],[s*(half+e),y1],[s*(half-1),y1]]})}
    out.push({z0:z0,z1,p:[[s*(half-1),y0],[s*(half+EAR),y0],[s*(half+EAR),y1],[s*(half-1),y1]]});}
  return out}

export function holderPrisms(K){
  const {pad,rail,gap,web,baseH,carH,stop,padW}=G,w=padW/2,n=6,f=9;          /* dovetail: half width at the root and at the face */
  const base=[];
  if(K.coverW>0){const c=K.coverW/2+0.25,o=Math.max(w,c+2.6);base.push({z0:0,z1:baseH,p:[[-o,-9],[-c,-9],[-c,0],[c,0],[c,-9],[o,-9],[o,pad],[n,pad],[f,pad+rail],[-f,pad+rail],[-n,pad],[-o,pad]]})}
  else base.push({z0:0,z1:baseH,p:[[-w,0],[w,0],[w,pad],[n,pad],[f,pad+rail],[-f,pad+rail],[-n,pad],[-w,pad]]});
  const bw=K.coverW>0?Math.max(w,K.coverW/2+2.85):w;
  base.push({z0:0,z1:stop,p:[[-14,pad-0.5],[14,pad-0.5],[14,pad+rail+4],[-14,pad+rail+4]]});
  base.push(...ears(bw,0,pad,10,16));
  /* carriage: y from its own back face */
  const g=gap,b=rail+gap,front=b+web+6,h=15,v=6;
  const car=[{z0:0,z1:carH,p:[[-h,0],[-(n+g*1.4),0],[-(f+g*1.4),b],[f+g*1.4,b],[n+g*1.4,0],[h,0],[h,front],[v,front],[0,b+web],[-v,front],[-h,front]]},
    ...ears(h,front-7,front-1,18,23)];
  return {base,carriage:car}}

/* the fit gauge: 3 mm of the cheeks' outline, to try on the cover before printing the base */
export function gaugePrisms(K){const c=K.coverW/2+0.25,o=c+2.6;return [{z0:0,z1:3,p:[[-o,-9],[-c,-9],[-c,0],[c,0],[c,-9],[o,-9],[o,3],[-o,3]]}]}

/* ---------- outlines to triangles ---------- */
const area=p=>{let a=0;for(let i=0;i<p.length;i++){const q=p[(i+1)%p.length];a+=p[i][0]*q[1]-q[0]*p[i][1]}return a/2};
function ears2(p){                                            /* ear clipping: the outlines have a dozen points and no holes */
  const idx=p.map((_,i)=>i),out=[],cr=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);let guard=1000;
  while(idx.length>3&&guard--){let hit=false;
    for(let i=0;i<idx.length;i++){const A=idx[(i+idx.length-1)%idx.length],B=idx[i],C=idx[(i+1)%idx.length],a=p[A],b=p[B],c=p[C];if(cr(a,b,c)<=1e-9)continue;
      if(idx.some(j=>j!==A&&j!==B&&j!==C&&cr(a,b,p[j])>=-1e-9&&cr(b,c,p[j])>=-1e-9&&cr(c,a,p[j])>=-1e-9))continue;out.push([A,B,C]);idx.splice(i,1);hit=true;break}
    if(!hit)break}
  if(idx.length===3)out.push(idx.slice());return out}
/* triangles (9 numbers each), every prism closed in itself */
export function meshOf(prisms){
  const t=[];
  for(const {z0,z1,p:q} of prisms){const p=area(q)<0?q.slice().reverse():q,n=p.length;
    for(const [a,b,c] of ears2(p)){t.push(...p[a],z1,...p[b],z1,...p[c],z1);t.push(...p[a],z0,...p[c],z0,...p[b],z0)}
    for(let i=0;i<n;i++){const a=p[i],b=p[(i+1)%n];t.push(...a,z0,...b,z0,...b,z1,...a,z0,...b,z1,...a,z1)}}
  return Float32Array.from(t)}
export function holderParts(K){const h=holderPrisms(K),out=[{name:'Pen holder base',pos:meshOf(h.base)},{name:'Pen holder carriage',pos:meshOf(h.carriage)}];
  if(K.coverW>0)out.push({name:'Cover fit gauge',pos:meshOf(gaugePrisms(K))});return out}
export function toSTL(pos){const n=pos.length/9,b=new DataView(new ArrayBuffer(84+50*n));b.setUint32(80,n,true);for(let i=0;i<n;i++)for(let j=0;j<9;j++)b.setFloat32(84+50*i+12+4*j,pos[9*i+j],true);return b.buffer}
