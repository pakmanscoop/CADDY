/* Infill patterns. Each generator works in "pattern space", where a cell is `c` mm square; the caller maps
   pattern space to the bed (stretch in Y, turn by an angle), so one cell size per axis works for every pattern.
   Generators return polylines as flat [u0,v0,u1,v1,...] arrays covering the box b = {u0,v0,u1,v1}.
   Patterns are anchored to the bed origin, never to the part, so layers line up. */

const TAU=Math.PI*2;
function family(b,ang,sp,ph,out){
  /* parallel lines at angle `ang` (rad), `sp` apart, the k-th at distance k·sp + ph from the origin */
  const dx=Math.cos(ang),dy=Math.sin(ang),nx=-dy,ny=dx;
  let lo=Infinity,hi=-Infinity,tl=Infinity,th=-Infinity;
  for(const [u,v] of [[b.u0,b.v0],[b.u1,b.v0],[b.u1,b.v1],[b.u0,b.v1]]){const d=u*nx+v*ny,t=u*dx+v*dy;if(d<lo)lo=d;if(d>hi)hi=d;if(t<tl)tl=t;if(t>th)th=t}
  for(let k=Math.ceil((lo-ph)/sp);k*sp+ph<=hi;k++){const d=k*sp+ph,ox=nx*d,oy=ny*d;
    /* alternate direction so neighbours can be joined end to end */
    if(k&1)out.push([ox+dx*th,oy+dy*th,ox+dx*tl,oy+dy*tl]);else out.push([ox+dx*tl,oy+dy*tl,ox+dx*th,oy+dy*th])}
  return out}

export const PATTERNS={
  /* plain parallel lines, for solid layers */
  rect(b,c){return family(b,0,c,0,[])},
  /* one direction per layer, turning 90° every half Z cell (every layer when zc is 0) */
  lines(b,c,z,i,zc){const flip=zc>0?Math.floor(z/(zc/2)+1e-6)&1:i&1;return family(b,flip?0:Math.PI/2,c,0,[])},
  grid(b,c){return family(b,0,c,0,family(b,Math.PI/2,c,0,[]))},
  triangles(b,c){const h=c*Math.sqrt(3)/2,o=[];family(b,0,h,0,o);family(b,Math.PI/3,h,0,o);family(b,2*Math.PI/3,h,0,o);return o},
  /* three families that slide with height: the cells are cubes standing on a corner, zc tall */
  cubic(b,c,z,i,zc){const h=c*Math.sqrt(3)/2,s=(z/(zc||c*1.5))*h,o=[];family(b,0,h,s,o);family(b,Math.PI/3,h,s,o);family(b,2*Math.PI/3,h,s,o);return o},
  /* hexagons c wide across the flats; each column is drawn by two meanders set w apart, so shared walls sit side by side */
  honeycomb(b,c,z,i,zc,w){const a=c/Math.sqrt(3),o=[],g=Math.min(w,c/4)/2;
    for(let j=Math.floor(b.u0/c)-1;j*c<=b.u1+c;j++)for(const s of [1,-1]){
      const xa=j*c+s*g,xb=j*c+s*(c/2-g),l=[];
      for(let m=Math.floor(b.v0/(3*a))-1;m*3*a<=b.v1+3*a;m++){const v=m*3*a;l.push(xa,v,xa,v+a,xb,v+1.5*a,xb,v+2.5*a)}
      o.push(l)}
    return o},
  gyroid(b,c,z,i,zc){return contour(b,c,z,zc||c,(sx,cx,sy,cy,sz,cz)=>sx*cy+sy*cz+sz*cx)},
  diamond(b,c,z,i,zc){return contour(b,c,z,zc||c,(sx,cx,sy,cy,sz,cz)=>sx*sy*sz+sx*cy*cz+cx*sy*cz+cx*cy*sz)},
};

/* Zero contour of a triply periodic surface at height z, by marching squares on a grid of c/24 (0.15 to 0.6 mm). */
function contour(b,c,z,zc,f){
  const g=Math.min(0.6,Math.max(0.15,c/24)),nu=Math.max(2,Math.ceil((b.u1-b.u0)/g)+1),nv=Math.max(2,Math.ceil((b.v1-b.v0)/g)+1);
  const su=new Float64Array(nu),cu=new Float64Array(nu),sv=new Float64Array(nv),cv=new Float64Array(nv),k=TAU/c,sz=Math.sin(TAU*z/zc),cz=Math.cos(TAU*z/zc);
  for(let a=0;a<nu;a++){const t=(b.u0+a*g)*k;su[a]=Math.sin(t);cu[a]=Math.cos(t)}
  for(let a=0;a<nv;a++){const t=(b.v0+a*g)*k;sv[a]=Math.sin(t);cv[a]=Math.cos(t)}
  const F=new Float64Array(nu*nv);
  for(let q=0;q<nv;q++)for(let p=0;p<nu;p++){const v=f(su[p],cu[p],sv[q],cv[q],sz,cz);F[q*nu+p]=v===0?1e-9:v}
  /* each crossing lives on a grid edge: edge id 2·node for the edge to +u, 2·node+1 for the edge to +v */
  const link=new Map(),add=(e1,e2)=>{let a=link.get(e1);if(a)a.push(e2);else link.set(e1,[e2]);a=link.get(e2);if(a)a.push(e1);else link.set(e2,[e1])};
  for(let q=0;q<nv-1;q++)for(let p=0;p<nu-1;p++){
    const n=q*nu+p,a=F[n]>0,bb=F[n+1]>0,cc=F[n+nu+1]>0,d=F[n+nu]>0,m=(a?1:0)|(bb?2:0)|(cc?4:0)|(d?8:0);
    if(m===0||m===15)continue;
    const B=2*n,R=2*(n+1)+1,T=2*(n+nu),L=2*n+1;
    switch(m){case 1:case 14:add(L,B);break;case 2:case 13:add(B,R);break;case 3:case 12:add(L,R);break;case 4:case 11:add(R,T);break;
      case 6:case 9:add(B,T);break;case 7:case 8:add(L,T);break;
      case 5:case 10:{const mid=(F[n]+F[n+1]+F[n+nu+1]+F[n+nu])/4>0;if((m===5)===mid){add(L,T);add(B,R)}else{add(L,B);add(R,T)}}}}
  const pt=(e,o)=>{const n=e>>1,p=n%nu,q=(n-p)/nu;
    if(e&1){const t=F[n]/(F[n]-F[n+nu]);o.push(b.u0+p*g,b.v0+(q+t)*g)}else{const t=F[n]/(F[n]-F[n+1]);o.push(b.u0+(p+t)*g,b.v0+q*g)}};
  const seen=new Set(),out=[];
  const walk=s=>{const l=[];let prev=-1,e=s;for(;;){seen.add(e);pt(e,l);const nb=link.get(e);let nx=-1;for(const x of nb)if(x!==prev&&!seen.has(x)){nx=x;break}
      if(nx<0){if(nb.length>1&&nb.includes(s)&&e!==s&&l.length>4)pt(s,l);break}prev=e;e=nx}return l};
  for(const [e,nb] of link)if(nb.length===1&&!seen.has(e))out.push(walk(e));      /* open curves first, from their ends */
  for(const e of link.keys())if(!seen.has(e))out.push(walk(e));                    /* then closed ones */
  return out}

/* Map a pattern over a bed-space box: cells cx by cy mm, turned by `deg`. Returns bed-space polylines. */
export function pattern(name,box,cx,cy,deg,z,i,zc,w){
  const gen=PATTERNS[name]||PATTERNS.grid,ky=cy/cx,a=deg*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);
  /* bed -> pattern: turn back by the angle, then undo the Y stretch */
  let u0=Infinity,v0=Infinity,u1=-Infinity,v1=-Infinity;
  for(const [x,y] of [[box.x0,box.y0],[box.x1,box.y0],[box.x1,box.y1],[box.x0,box.y1]]){const u=x*ca+y*sa,v=(-x*sa+y*ca)/ky;if(u<u0)u0=u;if(u>u1)u1=u;if(v<v0)v0=v;if(v>v1)v1=v}
  const ls=gen({u0,v0,u1,v1},cx,z,i,zc,w);
  for(const l of ls)for(let k=0;k<l.length;k+=2){const u=l[k],v=l[k+1]*ky;l[k]=u*ca-v*sa;l[k+1]=u*sa+v*ca}
  return ls}
