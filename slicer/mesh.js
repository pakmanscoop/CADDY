/* STL in; faces, pick tree and placed triangles out. Typed arrays throughout, no per-triangle objects. */

/* Binary or ASCII STL -> Float32Array, 9 numbers per triangle. Zero-area triangles are dropped. */
export function parseSTL(buf){
  const dv=new DataView(buf),len=buf.byteLength;let pos;
  const n=len>=84?dv.getUint32(80,true):0;
  if(len>=84&&84+50*n===len){
    pos=new Float32Array(9*n);
    for(let t=0,o=96;t<n;t++,o+=50)for(let k=0;k<9;k++)pos[9*t+k]=dv.getFloat32(o+4*k,true)}
  else{
    const txt=new TextDecoder().decode(buf),re=/vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g,a=[];let m;
    while((m=re.exec(txt)))a.push(+m[1],+m[2],+m[3]);
    if(a.length<9||a.length%9)throw new Error('not an STL file');
    pos=Float32Array.from(a)}
  let w=0;
  for(let t=0;t<pos.length/9;t++){
    const o=9*t,ux=pos[o+3]-pos[o],uy=pos[o+4]-pos[o+1],uz=pos[o+5]-pos[o+2],vx=pos[o+6]-pos[o],vy=pos[o+7]-pos[o+1],vz=pos[o+8]-pos[o+2];
    const cx=uy*vz-uz*vy,cy=uz*vx-ux*vz,cz=ux*vy-uy*vx;
    if(!(cx*cx+cy*cy+cz*cz>1e-16))continue;
    if(w!==o)for(let k=0;k<9;k++)pos[w+k]=pos[o+k];
    w+=9}
  if(!w)throw new Error('no triangles in this file');
  return w===pos.length?pos:pos.slice(0,w)}

/* Faces: flat areas first (so a flat side stays its own face next to a fillet), then smooth areas, split at
   edges sharper than `sharp` degrees. Returns per-triangle face ids, face facts and the face outlines. */
export function analyse(pos,sharp=28){
  const nt=pos.length/9,nv=3*nt;
  /* weld corners that share a place (1 µm grid) */
  const q=new Int32Array(nv*3),vid=new Uint32Array(nv);let size=1;while(size<nv*2)size<<=1;
  const table=new Int32Array(size).fill(-1),mask=size-1;let verts=0;const rep=new Uint32Array(nv);
  for(let i=0;i<nv;i++){
    const x=q[3*i]=Math.round(pos[3*i]*1000),y=q[3*i+1]=Math.round(pos[3*i+1]*1000),z=q[3*i+2]=Math.round(pos[3*i+2]*1000);
    let h=(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&mask;
    for(;;){const j=table[h];if(j<0){table[h]=i;rep[verts]=i;vid[i]=verts++;break}
      if(q[3*j]===x&&q[3*j+1]===y&&q[3*j+2]===z){vid[i]=vid[j];break}h=(h+1)&mask}}
  /* triangle across each edge */
  const adj=new Int32Array(nv).fill(-1);let es=1;while(es<nv*2)es<<=1;const et=new Int32Array(es).fill(-1),em=es-1;
  for(let t=0;t<nt;t++)for(let e=0;e<3;e++){
    const i=3*t+e,a=vid[i],b=vid[3*t+(e+1)%3],lo=a<b?a:b,hi=a<b?b:a;
    let h=(Math.imul(lo,2654435761)^Math.imul(hi,40503))&em;
    for(;;){const j=et[h];if(j<0){et[h]=i;break}
      const tj=(j/3)|0,ej=j-3*tj,c=vid[j],d=vid[3*tj+(ej+1)%3];
      if(adj[j]<0&&((c===lo&&d===hi)||(c===hi&&d===lo))&&tj!==t){adj[j]=t;adj[i]=tj;break}
      h=(h+1)&em}}
  /* normals and areas */
  const nrm=new Float32Array(3*nt),area=new Float32Array(nt);
  for(let t=0;t<nt;t++){const o=9*t,ux=pos[o+3]-pos[o],uy=pos[o+4]-pos[o+1],uz=pos[o+5]-pos[o+2],vx=pos[o+6]-pos[o],vy=pos[o+7]-pos[o+1],vz=pos[o+8]-pos[o+2];
    const cx=uy*vz-uz*vy,cy=uz*vx-ux*vz,cz=ux*vy-uy*vx,l=Math.hypot(cx,cy,cz)||1;nrm[3*t]=cx/l;nrm[3*t+1]=cy/l;nrm[3*t+2]=cz/l;area[t]=l/2}
  const dot=(a,b)=>nrm[3*a]*nrm[3*b]+nrm[3*a+1]*nrm[3*b+1]+nrm[3*a+2]*nrm[3*b+2];
  const cosSharp=Math.cos(sharp*Math.PI/180),cosFlat=Math.cos(1.5*Math.PI/180);
  /* pass 1: coplanar patches, grown from a seed and compared with the seed so they cannot creep round a curve */
  const patch=new Int32Array(nt).fill(-1),stack=[],pArea=[];
  for(let s=0;s<nt;s++){if(patch[s]>=0)continue;const id=pArea.length;let a=0;patch[s]=id;stack.push(s);
    while(stack.length){const t=stack.pop();a+=area[t];for(let e=0;e<3;e++){const u=adj[3*t+e];if(u>=0&&patch[u]<0&&dot(s,u)>=cosFlat){patch[u]=id;stack.push(u)}}}
    pArea.push(a)}
  /* a patch is a real flat face when it has no smooth neighbour, or is at least three times the size of its largest one */
  const big=new Float64Array(pArea.length);
  for(let t=0;t<nt;t++)for(let e=0;e<3;e++){const u=adj[3*t+e];if(u<0)continue;const a=patch[t],b=patch[u];
    if(a!==b&&dot(t,u)>=cosSharp&&pArea[b]>big[a])big[a]=pArea[b]}
  const flat=new Uint8Array(pArea.length);for(let p=0;p<flat.length;p++)flat[p]=pArea[p]>=1&&pArea[p]>=3*big[p]?1:0;
  /* pass 2: faces */
  const face=new Uint32Array(nt),seen=new Uint8Array(nt),faces=[];
  for(let s=0;s<nt;s++){if(seen[s])continue;
    const id=faces.length,f={area:0,n:[0,0,0],c:[0,0,0],tris:0,flat:!!flat[patch[s]]};seen[s]=1;stack.push(s);
    while(stack.length){const t=stack.pop(),o=9*t,a=area[t];face[t]=id;f.area+=a;f.tris++;
      f.n[0]+=nrm[3*t]*a;f.n[1]+=nrm[3*t+1]*a;f.n[2]+=nrm[3*t+2]*a;
      f.c[0]+=(pos[o]+pos[o+3]+pos[o+6])/3*a;f.c[1]+=(pos[o+1]+pos[o+4]+pos[o+7])/3*a;f.c[2]+=(pos[o+2]+pos[o+5]+pos[o+8])/3*a;
      for(let e=0;e<3;e++){const u=adj[3*t+e];if(u<0||seen[u])continue;
        if(f.flat?patch[u]===patch[s]:(!flat[patch[u]]&&dot(t,u)>=cosSharp)){seen[u]=1;stack.push(u)}}}
    const l=Math.hypot(f.n[0],f.n[1],f.n[2])||1;f.n=f.n.map(v=>v/l);f.c=f.c.map(v=>v/(f.area||1));faces.push(f)}
  /* outlines: edges between two faces, and open edges */
  const ed=[];let openEdges=0;
  for(let t=0;t<nt;t++)for(let e=0;e<3;e++){const u=adj[3*t+e];if(u<0)openEdges++;if(u>=0&&(face[u]===face[t]||u<t))continue;
    const a=9*t+3*e,b=9*t+3*((e+1)%3);ed.push(pos[a],pos[a+1],pos[a+2],pos[b],pos[b+1],pos[b+2])}
  return {face,faces,edges:new Float32Array(ed),openEdges}}

/* Bounding-volume tree over triangles, for picking. */
export function treeOf(pos){
  const nt=pos.length/9,idx=new Uint32Array(nt),cen=new Float32Array(3*nt);
  for(let t=0;t<nt;t++){idx[t]=t;const o=9*t;cen[3*t]=(pos[o]+pos[o+3]+pos[o+6])/3;cen[3*t+1]=(pos[o+1]+pos[o+4]+pos[o+7])/3;cen[3*t+2]=(pos[o+2]+pos[o+5]+pos[o+8])/3}
  const max=Math.max(1,2*nt),box=new Float32Array(6*max),link=new Int32Array(2*max);let nodes=0;   /* link: [left child | -first-1, right child | count] */
  const build=(lo,hi)=>{
    const id=nodes++,b=6*id;let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity,cx0=Infinity,cy0=Infinity,cz0=Infinity,cx1=-Infinity,cy1=-Infinity,cz1=-Infinity;
    for(let i=lo;i<hi;i++){const t=idx[i],o=9*t;
      for(let k=0;k<9;k+=3){const x=pos[o+k],y=pos[o+k+1],z=pos[o+k+2];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;if(z<z0)z0=z;if(z>z1)z1=z}
      const x=cen[3*t],y=cen[3*t+1],z=cen[3*t+2];if(x<cx0)cx0=x;if(x>cx1)cx1=x;if(y<cy0)cy0=y;if(y>cy1)cy1=y;if(z<cz0)cz0=z;if(z>cz1)cz1=z}
    box[b]=x0;box[b+1]=y0;box[b+2]=z0;box[b+3]=x1;box[b+4]=y1;box[b+5]=z1;
    const dx=cx1-cx0,dy=cy1-cy0,dz=cz1-cz0,ax=dx>=dy&&dx>=dz?0:dy>=dz?1:2,ext=Math.max(dx,dy,dz);
    if(hi-lo<=6||ext<1e-9){link[2*id]=-lo-1;link[2*id+1]=hi-lo;return id}
    const mid=([cx0,cy0,cz0][ax]+[cx1,cy1,cz1][ax])/2;let i=lo,j=hi-1;
    while(i<=j){if(cen[3*idx[i]+ax]<mid)i++;else{const s=idx[i];idx[i]=idx[j];idx[j]=s;j--}}
    if(i===lo||i===hi)i=(lo+hi)>>1;
    const l=build(lo,i),r=build(i,hi);link[2*id]=l;link[2*id+1]=r;return id};
  if(nt)build(0,nt);
  return {pos,idx,box,link}}

/* Nearest hit of the ray o + t·d (t > 0). Returns {t, tri} or null. */
export function rayHit(T,ox,oy,oz,dx,dy,dz){
  const {pos,idx,box,link}=T;if(!idx.length)return null;
  const ix=1/dx,iy=1/dy,iz=1/dz,st=[0];let best=Infinity,tri=-1;
  while(st.length){
    const id=st.pop(),b=6*id;
    let t0=(box[b]-ox)*ix,t1=(box[b+3]-ox)*ix,lo=Math.min(t0,t1),hi=Math.max(t0,t1);
    t0=(box[b+1]-oy)*iy;t1=(box[b+4]-oy)*iy;lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));
    t0=(box[b+2]-oz)*iz;t1=(box[b+5]-oz)*iz;lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));
    if(!(hi>=Math.max(lo,0))||lo>best)continue;
    const a=link[2*id];
    if(a>=0){st.push(a,link[2*id+1]);continue}
    for(let i=-a-1,e=i+link[2*id+1];i<e;i++){
      const t=idx[i],o=9*t,ax=pos[o],ay=pos[o+1],az=pos[o+2],e1x=pos[o+3]-ax,e1y=pos[o+4]-ay,e1z=pos[o+5]-az,e2x=pos[o+6]-ax,e2y=pos[o+7]-ay,e2z=pos[o+8]-az;
      const px=dy*e2z-dz*e2y,py=dz*e2x-dx*e2z,pz=dx*e2y-dy*e2x,det=e1x*px+e1y*py+e1z*pz;if(det>-1e-12&&det<1e-12)continue;
      const inv=1/det,tx=ox-ax,ty=oy-ay,tz=oz-az,u=(tx*px+ty*py+tz*pz)*inv;if(u<0||u>1)continue;
      const qx=ty*e1z-tz*e1y,qy=tz*e1x-tx*e1z,qz=tx*e1y-ty*e1x,v=(dx*qx+dy*qy+dz*qz)*inv;if(v<0||u+v>1)continue;
      const tt=(e2x*qx+e2y*qy+e2z*qz)*inv;if(tt>1e-7&&tt<best){best=tt;tri=t}}}
  return tri<0?null:{t:best,tri}}

/* Place the model on the plate: turn (quaternion q, then rz degrees about Z), scale along the printer's X, Y and Z,
   rest it on z = 0 and centre it at (px, py). Returns the placed triangles, the 3x4 matrix used and the size. */
export function place(pos,{q=[0,0,0,1],rz=0,sx=1,sy=1,sz=1,px=128,py=128}){
  const [x,y,z,w]=q,c=Math.cos(rz*Math.PI/180),s=Math.sin(rz*Math.PI/180);
  const r=[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];
  const m=[sx*(c*r[0]-s*r[3]),sx*(c*r[1]-s*r[4]),sx*(c*r[2]-s*r[5]),0,sy*(s*r[0]+c*r[3]),sy*(s*r[1]+c*r[4]),sy*(s*r[2]+c*r[5]),0,sz*r[6],sz*r[7],sz*r[8],0];
  const out=new Float32Array(pos.length);let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(let i=0;i<pos.length;i+=3){const a=pos[i],b=pos[i+1],d=pos[i+2],X=m[0]*a+m[1]*b+m[2]*d,Y=m[4]*a+m[5]*b+m[6]*d,Z=m[8]*a+m[9]*b+m[10]*d;
    out[i]=X;out[i+1]=Y;out[i+2]=Z;if(X<x0)x0=X;if(X>x1)x1=X;if(Y<y0)y0=Y;if(Y>y1)y1=Y;if(Z<z0)z0=Z;if(Z>z1)z1=Z}
  m[3]=px-(x0+x1)/2;m[7]=py-(y0+y1)/2;m[11]=-z0;
  let vol=0;
  for(let i=0;i<out.length;i+=3){out[i]+=m[3];out[i+1]+=m[7];out[i+2]+=m[11]}
  for(let o=0;o<out.length;o+=9)vol+=(out[o]*(out[o+4]*out[o+8]-out[o+5]*out[o+7])-out[o+1]*(out[o+3]*out[o+8]-out[o+5]*out[o+6])+out[o+2]*(out[o+3]*out[o+7]-out[o+4]*out[o+6]))/6;
  return {pos:out,m,size:[x1-x0,y1-y0,z1-z0],min:[px-(x1-x0)/2,py-(y1-y0)/2,0],volume:Math.abs(vol)}}

/* The turn that puts direction n (unit) straight down, as a quaternion composed onto q. */
export function layFlat(q,n){
  /* n is in model space; the placed direction is q·n, and we want it at (0,0,-1) */
  const [x,y,z,w]=q,vx=n[0],vy=n[1],vz=n[2],tx=2*(y*vz-z*vy),ty=2*(z*vx-x*vz),tz=2*(x*vy-y*vx);
  const a=[vx+w*tx+(y*tz-z*ty),vy+w*ty+(z*tx-x*tz),vz+w*tz+(x*ty-y*tx)];
  /* shortest turn from a to -Z */
  let rx=-a[1],ry=a[0],rw=1-a[2],rzq=0;                     /* cross(a,(0,0,-1)) = (-ay, ax, 0); w = 1 + dot = 1 - az */
  if(rw<1e-9){rx=1;ry=0;rw=0}                                /* already pointing up: turn half way round X */
  const l=Math.hypot(rx,ry,rzq,rw);rx/=l;ry/=l;rw/=l;
  return [rw*x+rx*w+ry*z-rzq*y,rw*y-rx*z+ry*w+rzq*x,rw*z+rx*y-ry*x+rzq*w,rw*w-rx*x-ry*y-rzq*z]}

/* A sample part for an empty page: a block with a round hole through it and one chamfered edge. */
export function sampleBlock(){
  const t=[],quad=(a,b,c,d)=>t.push(...a,...b,...c,...a,...c,...d),W=40,D=30,H=24,ch=6,R=7,cx=W/2,cy=D/2,N=48;
  /* side profile in XZ (chamfer on the top right edge), extruded along Y, with a hole along Z */
  const prof=[[0,0],[W,0],[W,H-ch],[W-ch,H],[0,H]];
  for(let i=0;i<prof.length;i++){const a=prof[i],b=prof[(i+1)%prof.length];if(i===0||i===3)continue;quad([a[0],0,a[1]],[a[0],D,a[1]],[b[0],D,b[1]],[b[0],0,b[1]])}
  /* front and back (y = 0 and y = D): fan over the profile */
  for(let i=1;i<prof.length-1;i++){const a=prof[0],b=prof[i],c=prof[i+1];t.push(a[0],0,a[1],b[0],0,b[1],c[0],0,c[1],a[0],D,a[1],c[0],D,c[1],b[0],D,b[1])}
  /* bottom (z = 0) and top (z = H, as far as the chamfer), each a rectangle with the hole: every quarter of the
     circle fans to its nearest corner, and four triangles join neighbouring corners */
  const pts=[];for(let k=0;k<N;k++){const a=k/N*2*Math.PI;pts.push([cx+R*Math.cos(a),cy+R*Math.sin(a)])}
  for(const [z,x1,up] of [[0,W,false],[H,W-ch,true]]){
    const cor=[[x1,D],[0,D],[0,0],[x1,0]],tri=(a,b,c)=>up?t.push(a[0],a[1],z,b[0],b[1],z,c[0],c[1],z):t.push(a[0],a[1],z,c[0],c[1],z,b[0],b[1],z);
    for(let k=0;k<N;k++)tri(pts[k],cor[Math.floor(k/(N/4))],pts[(k+1)%N]);
    for(let s=0;s<4;s++)tri(cor[s],cor[(s+1)%4],pts[(s+1)*N/4%N])}
  /* hole wall, facing the axis */
  for(let k=0;k<N;k++){const a=pts[k],b=pts[(k+1)%N];quad([a[0],a[1],0],[a[0],a[1],H],[b[0],b[1],H],[b[0],b[1],0])}
  return new Float32Array(t)}
