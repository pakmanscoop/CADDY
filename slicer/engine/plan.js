/* Layer outlines to toolpaths: walls, open and covered faces, skins and infill, in print order.
   Regions are Clipper integer paths, toolpaths are flat mm arrays [x0,y0,x1,y1,...]. */
import {S,END,union,diff,inter,offset,opening,buffer,islands,clipOpen,bounds,clean,inside,toLine,fromLine,length,simplify,isOuter} from './geom.js';
import {pattern} from './infill.js';

import {FEATURES} from '../settings.js';
export {FEATURES};
export const F={outer:0,inner:1,sparse:2,solid:3,top:4,bottom:5,bridge:6,brim:7};
/* Distance between neighbouring beads of width w and height h (rounded ends overlap). */
export const spacing=(w,h)=>w-h*(1-Math.PI/4);

/* Wall centre-line insets and the depth of the whole wall band. */
export function wallPlan(P,h,first){
  const n=P.wallLoops,wo=first?P.wFirst:P.wOuter,wi=first?P.wFirst:P.wInner,d=[];
  if(n>0){d.push(wo/2);for(let k=1;k<n;k++)d.push(d[k-1]+(k===1?(spacing(wo,h)+spacing(wi,h))/2:spacing(wi,h)))}
  return {n,wo,wi,d,band:n?d[n-1]+spacing(n>1?wi:wo,h)/2:0}}

const sigOf=r=>{let s=r.length|0;for(const p of r){s=(Math.imul(s,31)+p.length)|0;for(const q of p)s=(Math.imul(Math.imul(s,31)+q.X|0,31)+q.Y)|0}return s};

/* Grow outer contours by c and holes by hc (XY size compensation), island by island. */
function compensate(region,c,hc){
  let out=[];
  for(const ex of islands(region)){
    let o=c?offset([ex[0]],c):[ex[0]];
    if(ex.length>1){const hs=ex.slice(1).map(p=>isOuter(p)?p:p.slice().reverse());o=diff(o,hc?offset(hs,hc):hs)}
    out=out.length?union(out,o):o}
  return out}

/* Per-layer outlines after compensation, with a signature so equal neighbours are spotted without clipping. */
export function prepare(slices,P){
  const n=slices.length,O=new Array(n),sig=new Int32Array(n);
  for(let i=0;i<n;i++){let r=slices[i].region;const c=P.xyComp-(i===0?P.elephantFoot:0);
    if(r.length&&(c||P.holeComp))r=compensate(r,c,P.holeComp);
    O[i]=r;sig[i]=sigOf(r)}
  return {O,sig}}

/* XY shadows of the open faces that look up or down, picked by height band; the last answer is kept
   because neighbouring layers usually ask for the same triangles. */
export function projector(pos,tag){
  const up=[],dn=[];
  if(tag)for(let t=0,nt=pos.length/9;t<nt;t++){
    if(!tag[t])continue;
    const o=9*t,ux=pos[o+3]-pos[o],uy=pos[o+4]-pos[o+1],uz=pos[o+5]-pos[o+2],vx=pos[o+6]-pos[o],vy=pos[o+7]-pos[o+1],vz=pos[o+8]-pos[o+2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,len=Math.hypot(nx,ny,nz);
    if(!len||Math.abs(nz)/len<0.05)continue;
    const a={X:Math.round(pos[o]*S),Y:Math.round(pos[o+1]*S)},b={X:Math.round(pos[o+3]*S),Y:Math.round(pos[o+4]*S)},c={X:Math.round(pos[o+6]*S),Y:Math.round(pos[o+7]*S)};
    (nz>0?up:dn).push({z0:Math.min(pos[o+2],pos[o+5],pos[o+8]),z1:Math.max(pos[o+2],pos[o+5],pos[o+8]),p:nz>0?[a,b,c]:[a,c,b]})}
  const pick=list=>{let key='',val=[];
    return (a,b)=>{if(!list.length)return val;
      const sel=[];let k=0;for(let j=0;j<list.length;j++){const t=list[j];if(t.z1>=a&&t.z0<=b){sel.push(t.p);k=(Math.imul(k,31)+j)|0}}
      const kk=sel.length+':'+k;if(kk!==key){key=kk;val=sel.length?offset(union(sel),0.02):[]}
      return val}};
  return {up:pick(up),down:pick(dn),any:up.length+dn.length>0}}

/* Shorten each open run by f mm at both ends: the strip that stays closed there is the frame of the open face. */
function trimRuns(runs,f){
  const open=[],closed=[],fs=f*S;
  for(const r of runs){
    if(r.closed){closed.push(r.pts);continue}
    const p=r.pts,seg=[];let tot=0;
    for(let k=1;k<p.length;k++){const d=Math.hypot(p[k].X-p[k-1].X,p[k].Y-p[k-1].Y);seg.push(d);tot+=d}
    if(tot<=2*fs+0.2*S)continue;
    const out=[];let acc=0;
    for(let k=1;k<p.length;k++){const a=acc,b=acc+seg[k-1];acc=b;if(b<=fs||a>=tot-fs||b<=a)continue;
      const at=t=>({X:Math.round(p[k-1].X+(p[k].X-p[k-1].X)*(t-a)/(b-a)),Y:Math.round(p[k-1].Y+(p[k].Y-p[k-1].Y)*(t-a)/(b-a))});
      if(!out.length)out.push(at(Math.max(a,fs)));out.push(at(Math.min(b,tot-fs)))}
    if(out.length>1)open.push(out)}
  return {open,closed}}
function zoneOf(t,d){const a=t.open.length?buffer(t.open,d,END.butt):[],b=t.closed.length?buffer(t.closed,d,END.line):[];
  return a.length&&b.length?union(a,b):a.length?a:b}

/* Cut closed loops by a zone: what stays is whole loops and open pieces. */
function cutLoops(r,zone,minLen){
  const parts=clipOpen(r.map(p=>p.concat([p[0]])),zone,false).map(p=>p.slice()),eq=(a,b)=>a.X===b.X&&a.Y===b.Y;
  /* a loop cut in two places comes back split at its start point as well: join pieces that share an end */
  for(let again=true;again;){again=false;
    for(let a=0;a<parts.length&&!again;a++){const A=parts[a];if(!A||eq(A[0],A[A.length-1]))continue;
      for(let b=0;b<parts.length;b++){const B=parts[b];if(b===a||!B||eq(B[0],B[B.length-1]))continue;
        let m=null;
        if(eq(A[A.length-1],B[0]))m=A.concat(B.slice(1));else if(eq(A[A.length-1],B[B.length-1]))m=A.concat(B.slice(0,-1).reverse());
        else if(eq(A[0],B[B.length-1]))m=B.concat(A.slice(1));else if(eq(A[0],B[0]))m=B.slice().reverse().concat(A.slice(1));
        if(m){parts[a]=m;parts[b]=null;again=true;break}}}}
  const closed=[],open=[];
  for(const p of parts){if(!p||p.length<2)continue;
    if(p.length>3&&eq(p[0],p[p.length-1]))closed.push(p.slice(0,-1));
    else{let len=0;for(let k=1;k<p.length;k++)len+=Math.hypot(p[k].X-p[k-1].X,p[k].Y-p[k-1].Y);if(len>=minLen*S)open.push(p)}}
  return {closed,open}}

/* Seam: the vertex a closed loop starts and ends on. */
function seamAt(l,mode,pos,prev,rnd){
  const n=l.length>>1;
  if(mode==='random')return Math.floor(rnd()*n)%n;
  let x0=Infinity,x1=-Infinity,y1=-Infinity;
  for(let k=0;k<n;k++){const x=l[2*k],y=l[2*k+1];if(x<x0)x0=x;if(x>x1)x1=x;if(y>y1)y1=y}
  let tx=(x0+x1)/2,ty=y1+1000,snap=0;                      /* rear: far behind the loop */
  if(mode==='nearest'){tx=pos.x;ty=pos.y}
  else if(mode==='aligned'){
    /* stay on the seam of the layer below when one is close, otherwise start from a corner at the back */
    let bd=9,bx=0,by=0;
    for(const s of prev)for(let k=0;k<n;k++){const dx=l[2*k]-s[0],dy=l[2*k+1]-s[1],d=dx*dx+dy*dy;if(d<bd){bd=d;bx=s[0];by=s[1]}}
    if(bd<9){tx=bx;ty=by;snap=0.3}else{ty=y1+30;snap=400}}
  let best=0,bs=Infinity;
  for(let k=0;k<n;k++){
    const x=l[2*k],y=l[2*k+1];let c=(x-tx)*(x-tx)+(y-ty)*(y-ty);
    if(snap){const a=2*((k+n-1)%n),b=2*((k+1)%n),ux=x-l[a],uy=y-l[a+1],vx=l[b]-x,vy=l[b+1]-y,
      cs=(ux*vx+uy*vy)/((Math.hypot(ux,uy)*Math.hypot(vx,vy))||1);if(cs<0.9)c-=snap}
    if(c<bs){bs=c;best=k}}
  return best}
/* A closed loop as a path starting at vertex k, stopping `gap` mm short of where it began. */
function fromSeam(l,k,gap){
  const n=l.length>>1,o=new Array(2*n+2);
  for(let j=0;j<=n;j++){const s=2*((k+j)%n);o[2*j]=l[s];o[2*j+1]=l[s+1]}
  let g=gap;
  while(g>0&&o.length>4){const m=o.length,dx=o[m-2]-o[m-4],dy=o[m-1]-o[m-3],d=Math.hypot(dx,dy);
    if(d>g){o[m-2]-=dx/d*g;o[m-1]-=dy/d*g;break}
    g-=d;o.length=m-2}
  return o}

/* Put open lines in a short order from `pos`. link(x0,y0,x1,y1) says what the move between two lines may be:
   0 = it leaves the fill, 1 = it stays inside (travel without retraction), 2 = it runs along the edge and may be printed.
   Returns paths; path.hop is true when the move to it needs no retraction. */
function orderLines(lines,pos,linkMax,link){
  const n=lines.length,out=[];if(!n)return out;
  const cell=Math.max(linkMax,3),grid=new Map(),used=new Uint8Array(n),K=(x,y)=>(Math.floor(x/cell)+32768)*65536+(Math.floor(y/cell)+32768);
  const put=(x,y,e)=>{const k=K(x,y),a=grid.get(k);if(a)a.push(e);else grid.set(k,[e])};
  for(let i=0;i<n;i++){const l=lines[i];put(l[0],l[1],2*i);put(l[l.length-2],l[l.length-1],2*i+1)}
  const end=e=>{const l=lines[e>>1];return e&1?[l[l.length-2],l[l.length-1]]:[l[0],l[1]]};
  let left=n,x=pos.x,y=pos.y,cur=null;
  const nearest=()=>{
    const cx=Math.floor(x/cell),cy=Math.floor(y/cell);let best=-1,bd=Infinity;
    for(let r=0;r<4096;r++){
      if(best>=0&&(r-1)*cell>Math.sqrt(bd))break;
      for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){
        if(Math.max(Math.abs(a),Math.abs(b))!==r)continue;
        const list=grid.get((cx+a+32768)*65536+(cy+b+32768));if(!list)continue;
        for(let j=list.length-1;j>=0;j--){const e=list[j];if(used[e>>1]){list[j]=list[list.length-1];list.pop();continue}
          const p=end(e),d=(p[0]-x)*(p[0]-x)+(p[1]-y)*(p[1]-y);if(d<bd){bd=d;best=e}}}
      if(r>64&&best<0){for(let i=0;i<n;i++)if(!used[i]){for(const e of [2*i,2*i+1]){const p=end(e),d=(p[0]-x)*(p[0]-x)+(p[1]-y)*(p[1]-y);if(d<bd){bd=d;best=e}}}break}}
    return best};
  while(left){
    const e=nearest();if(e<0)break;
    const i=e>>1;used[i]=1;left--;
    let l=lines[i];
    if(e&1){const r=new Array(l.length);for(let k=0,m=l.length;k<m;k+=2){r[k]=l[m-2-k];r[k+1]=l[m-1-k]}l=r}
    const d=Math.hypot(l[0]-x,l[1]-y),q=cur?(d<1e-4?2:link(x,y,l[0],l[1],d<=linkMax)):0;
    if(q===2&&d<=linkMax){if(d<1e-4)for(let k=2;k<l.length;k++)cur.push(l[k]);else for(let k=0;k<l.length;k++)cur.push(l[k])}
    else{cur=l.slice();cur.hop=q>0;out.push(cur)}
    x=l[l.length-2];y=l[l.length-1]}
  pos.x=x;pos.y=y;return out}

/* All toolpaths of layer i. env = {P, plan, slices, O, sig, proj, pos:{x,y}, seams:[], rnd}. */
export function planLayer(i,env){
  const {P,plan,O,sig,slices}=env,L=plan[i],h=L.h,first=i===0,Oi=O[i],n=plan.length,paths=[];
  if(!Oi.length)return paths;
  const W=wallPlan(P,h,first),comp=Math.abs(P.xyComp)+Math.abs(P.holeComp)+(first?P.elephantFoot:0),sl=slices[i];
  const tr=sl.open.length?trimRuns(sl.open,W.band+P.openFrame):null,hasOpen=!!tr&&tr.open.length+tr.closed.length>0;
  const isl=islands(Oi),multi=isl.length>1;
  const islandOf=(X,Y)=>{if(multi){const pt={X,Y};for(let k=0;k<isl.length;k++)if(inside(pt,isl[k]))return k}return 0};
  const pos=env.pos;

  /* ---- brim, first layer only ---- */
  if(first&&P.brim>0){
    const w=P.wFirst,sp=spacing(w,h),nb=Math.max(1,Math.round(P.brim/sp)),outer=union(Oi.filter(isOuter));
    for(let j=nb-1;j>=0;j--)for(const p of clean(offset(outer,P.brimGap+w/2+j*sp),P.resolution)){
      const l=toLine(p,false),k=seamAt(l,'nearest',pos);const o=fromSeam(l,k,0);paths.push({f:F.brim,w,l:o});pos.x=o[o.length-2];pos.y=o[o.length-1]}}

  /* ---- walls ---- */
  const walls=[],keptC=[],keptO=[];
  for(let k=0;k<W.n;k++){
    let r=offset(Oi,-W.d[k]);if(!r.length)break;
    r=clean(r,P.resolution);
    let closed=r,open=[];
    if(hasOpen){const c=cutLoops(r,zoneOf(tr,W.d[k]+comp+0.05),2*W.wo);closed=c.closed;open=c.open}
    for(const p of closed){walls.push({k,l:toLine(p,false),closed:true,isl:islandOf(p[0].X,p[0].Y)});keptC.push(p)}
    for(const p of open){walls.push({k,l:toLine(p,false),closed:false,isl:islandOf(p[0].X,p[0].Y)});keptO.push(p)}}

  /* ---- the area inside the walls; at an open face it runs out to the surface ---- */
  let R=W.n?offset(Oi,-W.band):Oi,lim=null,openZone=null;
  if(hasOpen){
    const half=Math.max(W.wo,W.wi)/2;
    let foot=keptC.length?buffer(keptC,half,END.line):[];
    if(keptO.length){const b=buffer(keptO,half,END.butt);foot=foot.length?union(foot,b):b}
    openZone=zoneOf(tr,W.band+comp+0.3);
    R=opening(diff(union(R,inter(Oi,openZone)),foot),0.04);lim=Oi}

  /* ---- skins: what has nothing above (top) or below (bottom) within the shell layer counts ---- */
  const nT=P.topLayers,nB=P.bottomLayers,lh=P.layerHeight;
  let solidT=[],solidB=[],topS=[],botS=[],allSolid=false;
  if(R.length){
    if(nT>0){
      topS=i+1<n?(sig[i+1]===sig[i]?[]:diff(R,O[i+1])):R;
      if(i+nT>=n)solidT=R;
      else{let same=true;for(let j=1;j<=nT;j++)if(sig[i+j]!==sig[i]){same=false;break}
        if(!same){let cov=O[i+1];for(let j=2;j<=nT&&cov.length;j++)if(sig[i+j]!==sig[i+j-1])cov=inter(cov,O[i+j]);solidT=diff(R,cov)}}}
    if(nB>0){
      botS=i>0?(sig[i-1]===sig[i]?[]:diff(R,O[i-1])):R;
      if(i-nB<0)solidB=R;
      else{let same=true;for(let j=1;j<=nB;j++)if(sig[i-j]!==sig[i]){same=false;break}
        if(!same){let cov=O[i-1];for(let j=2;j<=nB&&cov.length;j++)if(sig[i-j]!==sig[i-j+1])cov=inter(cov,O[i-j]);solidB=diff(R,cov)}}}}
  /* open faces looking up or down leave their skin out */
  let up=[],dn=[];
  if(env.proj&&env.proj.any){
    if(nT>0)up=env.proj.up(L.z0-0.01,L.z+(nT+1)*lh);
    if(nB>0)dn=env.proj.down(L.z0-(nB+1)*lh,L.z+0.01);
    if(up.length){topS=diff(topS,up);solidT=diff(solidT,up)}
    if(dn.length){botS=diff(botS,dn);solidB=diff(solidB,dn)}}
  const ws=first?P.wFirst:P.wSolid,wt=first?P.wFirst:P.wTop,wp=first?P.wFirst:P.wSparse;
  let solid=[],top=[],bottom=[],inner=[],sparse=R;
  if(solidT.length||solidB.length){
    if((solidT===R&&!up.length)||(solidB===R&&!dn.length)){solid=R;allSolid=true}
    else{
      const grow=(x,cut)=>{x=opening(x,0.3*ws);if(!x.length)return x;x=inter(offset(x,ws),R);return cut.length?diff(x,cut):x};
      const a=solidT.length?grow(solidT,up):[],b=solidB.length?grow(solidB,dn):[];
      solid=a.length&&b.length?union(a,b):a.length?a:b}
    if(solid.length){
      bottom=botS.length?(botS===R&&allSolid?R:inter(opening(botS,0.3*ws),solid)):[];
      top=topS.length?(topS===R&&allSolid?R:inter(opening(topS,0.3*wt),solid)):[];
      if(top.length&&bottom.length)top=diff(top,bottom);
      inner=solid;if(top.length)inner=diff(inner,top);if(bottom.length)inner=diff(inner,bottom);
      sparse=allSolid?[]:diff(R,solid)}}
  const dense=P.pattern==='solid';
  if(dense){inner=inner.length&&sparse.length?union(inner,sparse):inner.length?inner:sparse;sparse=[]}

  /* ---- lines for one region ---- */
  const sets=[];
  const fill=(region,f,w,name,cx,cy,ang,zc,linkMax,fam)=>{
    if(!region.length)return;
    let clip=offset(region,-w/2+P.infillOverlap/100*w);
    if(lim&&clip.length)clip=inter(clip,offset(lim,-w/2));
    if(!clip.length)return;
    const b=bounds(clip),raw=pattern(name,{x0:b.x0-1,y0:b.y0-1,x1:b.x1+1,y1:b.y1+1},cx,cy,ang,L.cut,i,zc,w);
    const cut=clipOpen(raw.map(fromLine),clip,true),by=[];
    for(const p of cut){let l=toLine(p,false);if(l.length>4)l=simplify(l,f===F.sparse?0.05:0.02);if(length(l)<0.5*w)continue;
      const k=multi?islandOf(p[0].X,p[0].Y):0,m=l.length;
      /* crossing families (grid, triangles, cubic) are ordered one direction at a time */
      const g=fam?Math.round(((Math.atan2(l[m-1]-l[1],l[m-2]-l[0])%Math.PI)+Math.PI)%Math.PI/(Math.PI/36))%36:0;
      const a=by[k]||(by[k]=new Map());let q=a.get(g);if(!q)a.set(g,q=[]);q.push(l)}
    const safe=offset(clip,0.06),core=f===F.sparse?offset(clip,-1.5*w):null;
    const link=(x0,y0,x1,y1,near)=>{
      let q=2;
      for(const t of [0.5,0.2,0.8]){const pt={X:Math.round((x0+(x1-x0)*t)*S),Y:Math.round((y0+(y1-y0)*t)*S)};
        if(!inside(pt,safe))return 0;
        if(openZone&&P.openEnds==='cut'&&inside(pt,openZone))return 0;
        if(q===2&&near&&core&&core.length&&inside(pt,core))q=1}
      return q};
    sets.push({f,w,by,link,linkMax})};
  const sp=spacing(ws,h),ang=P.solidAngle+(i&1?90:0);
  if(P.pattern!=='none'&&!dense&&sparse.length){
    const flat=P.pattern==='lines'||P.pattern==='grid'||P.pattern==='triangles'||P.pattern==='honeycomb';
    const fam=P.pattern==='grid'||P.pattern==='triangles'||P.pattern==='cubic';
    fill(sparse,F.sparse,wp,P.pattern,P.cellX,P.cellY,P.infillAngle,flat?0:P.cellZ,Math.min(0.8*Math.max(P.cellX,P.cellY),10),fam)}
  fill(inner,F.solid,ws,'rect',sp,sp,ang,0,3*sp);
  if(bottom.length)fill(bottom,first?F.bottom:F.bridge,ws,'rect',sp,sp,ang,0,3*sp);
  if(top.length){const st=spacing(wt,h);fill(top,F.top,wt,'rect',st,st,ang,0,3*st)}

  /* ---- print order: island by island, walls from the inside out, then infill ---- */
  const todo=isl.map((_,k)=>k),seams=[];
  const centre=k=>{const b=bounds([isl[k][0]]);return [(b.x0+b.x1)/2,(b.y0+b.y1)/2]};
  while(todo.length){
    let bi=0,bd=Infinity;
    for(let j=0;j<todo.length;j++){const c=centre(todo[j]),d=(c[0]-pos.x)**2+(c[1]-pos.y)**2;if(d<bd){bd=d;bi=j}}
    const K=todo.splice(bi,1)[0];
    for(let k=W.n-1;k>=0;k--){
      const cand=walls.filter(w=>w.k===k&&w.isl===K);
      while(cand.length){
        let ci=0,cd=Infinity,ce=0;
        for(let j=0;j<cand.length;j++){const l=cand[j].l;
          if(cand[j].closed){for(let q=0;q<l.length;q+=2){const d=(l[q]-pos.x)**2+(l[q+1]-pos.y)**2;if(d<cd){cd=d;ci=j;ce=q>>1}}}
          else{const d0=(l[0]-pos.x)**2+(l[1]-pos.y)**2,m=l.length,d1=(l[m-2]-pos.x)**2+(l[m-1]-pos.y)**2;
            if(d0<cd){cd=d0;ci=j;ce=0}if(d1<cd){cd=d1;ci=j;ce=1}}}
        const w=cand.splice(ci,1)[0];let o;
        if(w.closed){const s=k===0?seamAt(w.l,P.seam,pos,env.seams,env.rnd):ce;o=fromSeam(w.l,s,P.seamGap);if(k===0)seams.push([o[0],o[1]])}
        else if(ce){o=new Array(w.l.length);for(let q=0,m=w.l.length;q<m;q+=2){o[q]=w.l[m-2-q];o[q+1]=w.l[m-1-q]}}
        else o=w.l;
        paths.push({f:k?F.inner:F.outer,w:k?W.wi:W.wo,l:o});pos.x=o[o.length-2];pos.y=o[o.length-1]}}
    for(const s of sets){const groups=s.by[K];if(!groups)continue;
      for(const ls of groups.values())for(const l of orderLines(ls,pos,s.linkMax,s.link))paths.push({f:s.f,w:s.w,l,hop:l.hop})}}
  if(seams.length)env.seams=seams;
  return paths}
