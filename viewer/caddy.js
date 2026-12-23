/* CADDY viewer: a 3D sheet for Noah & Grey and Hash Inc. models. One file, loaded by every model page.
   Model pages: import {mount,lathe,meshB64,THREE} from 'caddy'; mount(MODEL);
   Edit this file (or the repo's sources) once and every model updates.
   Params: sliders {key,label,min,max,step,value,unit}; text boxes {type:'text',value,max}; dropdowns {type:'select',options,value} (1.6). */
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {HorizontalBlurShader} from 'three/addons/shaders/HorizontalBlurShader.js';
import {VerticalBlurShader} from 'three/addons/shaders/VerticalBlurShader.js';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
export {THREE};
export const VERSION='1.9.0';
/* Self-update. Pages import caddy3d@1, and browsers may keep that copy for up to 7 days. When loaded from that URL,
   ask the CDN for viewer/version.js (tiny, never browser-cached) and, if a newer 1.x exists, mount with that exact version. */
const CDN='https://cdn.jsdelivr.net/npm/caddy3d@',ALIAS=import.meta.url.startsWith(CDN+'1/');
const newer=(a,b)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];return false};
const LATEST=ALIAS?Promise.race([import(CDN+'1/viewer/version.js?t='+Date.now()).then(m=>m.VERSION),new Promise(r=>setTimeout(r,1500,null))]).catch(()=>null):null;
const V3=THREE.Vector3;
export function lathe(pts){return new THREE.LatheGeometry(pts.map(([r,y])=>new THREE.Vector2(Math.max(r,0),y)),96)}
export function meshB64(v,i){const d=(s,T)=>{const b=atob(s),u=new Uint8Array(b.length);for(let k=0;k<b.length;k++)u[k]=b.charCodeAt(k);return new T(u.buffer)};const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(d(v,Float32Array),3));g.setIndex(new THREE.BufferAttribute(d(i,Uint32Array),1));g.computeVertexNormals();return g}
/* ---------- geometry kernel ----------
   Plain typed-array maths, no per-triangle objects. Everything that walks triangles lives here:
   mass properties, feature edges, and a small bounding-volume tree used for picking and for cutting sections,
   so a pick or a cut only touches the triangles near the ray or the plane. */
const tris=g=>{const p=g.attributes.position.array,ix=g.index?g.index.array:null;return {p,ix,n:Math.floor((ix?ix.length:p.length/3)/3)}};
function measure(g,density){
  const {p,ix,n}=tris(g);let V=0,A=0,mx=0,my=0,mz=0;
  for(let t=0;t<n;t++){
    const a=(ix?ix[3*t]:3*t)*3,b=(ix?ix[3*t+1]:3*t+1)*3,c=(ix?ix[3*t+2]:3*t+2)*3,
      ax=p[a],ay=p[a+1],az=p[a+2],bx=p[b],by=p[b+1],bz=p[b+2],cx=p[c],cy=p[c+1],cz=p[c+2],
      v=(ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx))/6,
      ux=bx-ax,uy=by-ay,uz=bz-az,wx=cx-ax,wy=cy-ay,wz=cz-az,nx=uy*wz-uz*wy,ny=uz*wx-ux*wz,nz=ux*wy-uy*wx;
    V+=v;mx+=v*(ax+bx+cx)/4;my+=v*(ay+by+cy)/4;mz+=v*(az+bz+cz)/4;A+=Math.sqrt(nx*nx+ny*ny+nz*nz)/2}
  const com=new V3(mx,my,mz).divideScalar(V||1);g.computeBoundingBox();const bb=g.boundingBox.clone(),size=bb.getSize(new V3());V=Math.abs(V);
  return {vol:V,area:A,com,bb,size,mass:density?V/1000*density:null}
}
/* Feature edges: an edge is drawn where two faces meet at more than `deg`, or where a face has no neighbour.
   Same result as THREE.EdgesGeometry, about ten times faster (integer hashing instead of string keys). */
function edgesOf(g,deg=28){
  const {p,ix,n}=tris(g),nv=p.length/3,id=new Uint32Array(nv),cosT=Math.cos(deg*Math.PI/180),q=v=>Math.round(v*1e4);
  const size=1<<Math.ceil(Math.log2(nv*2+2)),tab=new Int32Array(size).fill(-1);
  for(let v=0;v<nv;v++){const x=q(p[3*v]),y=q(p[3*v+1]),z=q(p[3*v+2]);let h=(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&(size-1);
    for(;;){const o=tab[h];if(o<0){tab[h]=v;id[v]=v;break}if(q(p[3*o])===x&&q(p[3*o+1])===y&&q(p[3*o+2])===z){id[v]=o;break}h=(h+1)&(size-1)}}
  const nr=new Float32Array(3*n),open=new Map(),out=[],I=[0,0,0];
  const emit=(a,b)=>out.push(p[3*a],p[3*a+1],p[3*a+2],p[3*b],p[3*b+1],p[3*b+2]);
  for(let t=0;t<n;t++){
    for(let j=0;j<3;j++)I[j]=id[ix?ix[3*t+j]:3*t+j];
    if(I[0]===I[1]||I[1]===I[2]||I[2]===I[0])continue;
    const a=3*I[0],b=3*I[1],c=3*I[2],ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],wx=p[c]-p[a],wy=p[c+1]-p[a+1],wz=p[c+2]-p[a+2];
    let nx=uy*wz-uz*wy,ny=uz*wx-ux*wz,nz=ux*wy-uy*wx;const l=Math.hypot(nx,ny,nz)||1;nx/=l;ny/=l;nz/=l;nr[3*t]=nx;nr[3*t+1]=ny;nr[3*t+2]=nz;
    for(let j=0;j<3;j++){const u=I[j],w=I[(j+1)%3],lo=u<w?u:w,hi=u<w?w:u,k=lo*nv+hi,o=open.get(k);
      if(o===undefined)open.set(k,t);
      else if(o>=0){if(nx*nr[3*o]+ny*nr[3*o+1]+nz*nr[3*o+2]<=cosT)emit(lo,hi);open.set(k,-1)}}}
  for(const [k,o] of open)if(o>=0){const hi=k%nv;emit((k-hi)/nv,hi)}
  return new Float32Array(out)
}
/* Bounding-volume tree over a geometry's triangles. Node i keeps its box in B[6i..6i+5]; a leaf keeps
   (first, count) into `ord`, an inner node keeps (right child, -1); its left child is always i+1. */
function treeOf(g){
  const {p,ix,n}=tris(g),ord=new Uint32Array(n),cen=new Float32Array(3*n),tb=new Float32Array(6*n),B=[],L=[];
  for(let t=0;t<n;t++){ord[t]=t;
    for(let k=0;k<3;k++){const a=p[(ix?ix[3*t]:3*t)*3+k],b=p[(ix?ix[3*t+1]:3*t+1)*3+k],c=p[(ix?ix[3*t+2]:3*t+2)*3+k],lo=Math.min(a,b,c),hi=Math.max(a,b,c);tb[6*t+k]=lo;tb[6*t+3+k]=hi;cen[3*t+k]=(lo+hi)/2}}
  const lo=[0,0,0],hi=[0,0,0],cl=[0,0,0],ch=[0,0,0];
  (function split(s,e){
    const i=L.length/2;lo.fill(Infinity);hi.fill(-Infinity);cl.fill(Infinity);ch.fill(-Infinity);
    for(let j=s;j<e;j++){const t=ord[j];for(let k=0;k<3;k++){if(tb[6*t+k]<lo[k])lo[k]=tb[6*t+k];if(tb[6*t+3+k]>hi[k])hi[k]=tb[6*t+3+k];const c=cen[3*t+k];if(c<cl[k])cl[k]=c;if(c>ch[k])ch[k]=c}}
    B.push(lo[0],lo[1],lo[2],hi[0],hi[1],hi[2]);L.push(s,e-s);
    if(e-s<=8)return;
    const ex=ch[0]-cl[0],ey=ch[1]-cl[1],ez=ch[2]-cl[2],ax=ex>=ey&&ex>=ez?0:ey>=ez?1:2,mid=(cl[ax]+ch[ax])/2;
    let a=s,b=e-1;while(a<=b){if(cen[3*ord[a]+ax]<mid)a++;else{const t=ord[a];ord[a]=ord[b];ord[b]=t;b--}}
    if(a===s||a===e)a=(s+e)>>1;
    split(s,a);L[2*i]=L.length/2;L[2*i+1]=-1;split(a,e)
  })(0,n);
  return {p,ix,ord,B:new Float32Array(B),L:new Int32Array(L)}
}
/* Nearest triangle a ray meets, both faces counted. `clip`, when given, is the section plane: points on its
   cut-away side are ignored. Returns {t,back} (back: the ray left the solid through this face) or null. */
function rayHit(T,o,d,tMax,clip){
  const {p,ix,ord,B,L}=T,ox=o.x,oy=o.y,oz=o.z,dx=d.x,dy=d.y,dz=d.z,ix_=1/dx,iy_=1/dy,iz_=1/dz,st=[0];let best=tMax,back=false,found=false;
  while(st.length){const i=st.pop(),b=6*i;
    let t0=(B[b]-ox)*ix_,t1=(B[b+3]-ox)*ix_,lo=Math.min(t0,t1),hi=Math.max(t0,t1);
    t0=(B[b+1]-oy)*iy_;t1=(B[b+4]-oy)*iy_;lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));
    t0=(B[b+2]-oz)*iz_;t1=(B[b+5]-oz)*iz_;lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));
    if(!(hi>=Math.max(lo,0))||lo>best)continue;
    const cnt=L[2*i+1];if(cnt<0){st.push(L[2*i],i+1);continue}
    for(let j=L[2*i],e=j+cnt;j<e;j++){const t=ord[j],a=(ix?ix[3*t]:3*t)*3,b2=(ix?ix[3*t+1]:3*t+1)*3,c=(ix?ix[3*t+2]:3*t+2)*3,
        ax=p[a],ay=p[a+1],az=p[a+2],e1x=p[b2]-ax,e1y=p[b2+1]-ay,e1z=p[b2+2]-az,e2x=p[c]-ax,e2y=p[c+1]-ay,e2z=p[c+2]-az,
        px=dy*e2z-dz*e2y,py=dz*e2x-dx*e2z,pz=dx*e2y-dy*e2x,det=e1x*px+e1y*py+e1z*pz;
      if(det>-1e-12&&det<1e-12)continue;
      const inv=1/det,sx=ox-ax,sy=oy-ay,sz=oz-az,u=(sx*px+sy*py+sz*pz)*inv;if(u<0||u>1)continue;
      const qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x,v=(dx*qx+dy*qy+dz*qz)*inv;if(v<0||u+v>1)continue;
      const tt=(e2x*qx+e2y*qy+e2z*qz)*inv;if(tt<=0||tt>=best)continue;
      if(clip&&clip.normal.x*(ox+dx*tt)+clip.normal.y*(oy+dy*tt)+clip.normal.z*(oz+dz*tt)+clip.constant<-1e-6)continue;
      best=tt;back=det<0;found=true}}
  return found?{t:best,back}:null
}
/* Where a plane cuts the solid: the cut outline as line segments (moved by `shift`, skipped when shift is null)
   and the cut area. Only boxes the plane passes through are opened. */
function planeCut(T,pl,shift){
  const {p,ix,ord,B,L}=T,nx=pl.normal.x,ny=pl.normal.y,nz=pl.normal.z,c0=pl.constant,st=[0],I=[0,0,0],D=[0,0,0],Q=[0,0,0,0,0,0];
  let out=shift?new Float32Array(1024):null,m=0,S=0;const sx=shift?shift.x:0,sy=shift?shift.y:0,sz=shift?shift.z:0,ox=-nx*c0,oy=-ny*c0,oz=-nz*c0;
  while(st.length){const i=st.pop(),b=6*i,
      r=(B[b+3]-B[b])/2*Math.abs(nx)+(B[b+4]-B[b+1])/2*Math.abs(ny)+(B[b+5]-B[b+2])/2*Math.abs(nz),
      dc=nx*(B[b]+B[b+3])/2+ny*(B[b+1]+B[b+4])/2+nz*(B[b+2]+B[b+5])/2+c0;
    if(Math.abs(dc)>r+1e-6)continue;
    const cnt=L[2*i+1];if(cnt<0){st.push(L[2*i],i+1);continue}
    for(let j=L[2*i],e=j+cnt;j<e;j++){const t=ord[j];let pos=0;
      for(let k=0;k<3;k++){const v=(ix?ix[3*t+k]:3*t+k)*3;I[k]=v;D[k]=nx*p[v]+ny*p[v+1]+nz*p[v+2]+c0+1e-7;if(D[k]>0)pos++}
      if(pos===0||pos===3)continue;
      let w=0;for(let k=0;k<3&&w<2;k++){const a=k,b2=(k+1)%3;if((D[a]>0)!==(D[b2]>0)){const f=D[a]/(D[a]-D[b2]),A=I[a],C=I[b2];Q[3*w]=p[A]+(p[C]-p[A])*f;Q[3*w+1]=p[A+1]+(p[C+1]-p[A+1])*f;Q[3*w+2]=p[A+2]+(p[C+2]-p[A+2])*f;w++}}
      if(w<2)continue;
      /* area: signed fan around a point on the plane; each segment is oriented by its triangle's normal */
      const A=I[0],e1x=p[I[1]]-p[A],e1y=p[I[1]+1]-p[A+1],e1z=p[I[1]+2]-p[A+2],e2x=p[I[2]]-p[A],e2y=p[I[2]+1]-p[A+1],e2z=p[I[2]+2]-p[A+2],
        tx=e1y*e2z-e1z*e2y,ty=e1z*e2x-e1x*e2z,tz=e1x*e2y-e1y*e2x,gx=ny*tz-nz*ty,gy=nz*tx-nx*tz,gz=nx*ty-ny*tx,
        ax=Q[0]-ox,ay=Q[1]-oy,az=Q[2]-oz,bx=Q[3]-ox,by=Q[4]-oy,bz=Q[5]-oz,
        s=((ay*bz-az*by)*nx+(az*bx-ax*bz)*ny+(ax*by-ay*bx)*nz)/2;
      S+=((Q[3]-Q[0])*gx+(Q[4]-Q[1])*gy+(Q[5]-Q[2])*gz<0)?-s:s;
      if(out){if(m+6>out.length){const o=new Float32Array(out.length*2);o.set(out);out=o}
        out[m++]=Q[0]+sx;out[m++]=Q[1]+sy;out[m++]=Q[2]+sz;out[m++]=Q[3]+sx;out[m++]=Q[4]+sy;out[m++]=Q[5]+sz}}}
  return {seg:out?out.slice(0,m):null,area:Math.abs(S)}
}
const HEAD=`<link rel="icon" href="data:,"><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Source+Code+Pro:wght@400;500;600&display=swap" rel="stylesheet"><style>
/* CADDY 3D SHEET. Style tokens live here and nowhere else. */
:root{color-scheme:light dark;--bg:light-dark(#f2efe7,#100e0a);--view:light-dark(#e9e5da,#17140f);--ink:light-dark(#1a1814,#f2efe7);--mute:light-dark(#8a8375,#9a9384);--rule:light-dark(rgba(26,24,20,.45),rgba(242,239,231,.3));--gridc:light-dark(#d3cdbf,#2c2820);--hair:.5px solid var(--rule);--acc:#b2401f;--f:"Source Code Pro",ui-monospace,"SF Mono",Menlo,monospace}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:13px/1.5 var(--f);overflow-x:clip}
h1,h2,h3{margin:0;font-weight:500;text-transform:uppercase}
button,input{font:inherit;color:inherit}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
</style>`;
const BODY=`
<style>
.app{display:grid;grid-template-columns:minmax(0,1fr) var(--sw,380px)}
.app.closed{grid-template-columns:minmax(0,1fr) 0}
.app.closed .side{display:none}
.app.drag,.app.drag *{cursor:col-resize!important;user-select:none}
.ptg{right:10px;bottom:10px;width:28px;height:26px;display:grid;place-items:center}
.ptg:hover{color:var(--acc)}
.app:not(.closed) .ptg svg{transform:scaleX(-1)}
.grip{position:sticky;top:0;float:left;margin-left:-5px;width:9px;height:100vh;cursor:col-resize;z-index:5;touch-action:none}
.grip::after{content:'';position:absolute;left:4px;top:0;bottom:0;width:1px;background:transparent;transition:background .12s}
.grip:hover::after,.app.drag .grip::after{background:var(--acc)}
.view{position:sticky;top:0;height:100vh;background:var(--view);overflow:hidden;user-select:none}
.view canvas{display:block;width:100%;height:100%;touch-action:none;outline:none}
.ov{position:absolute;background:color-mix(in srgb,var(--bg) 92%,transparent);border:var(--hair)}
.ov button{background:none;border:0;cursor:pointer;color:inherit}
.tree{opacity:.5;transition:opacity .15s}.tree.near,.tree:focus-within{opacity:1}
.tree{left:12px;top:12px;width:232px;max-height:calc(100% - 84px);overflow:auto;font-size:12px}
.tr{display:flex;align-items:center;min-height:32px;border-bottom:var(--hair)}
.tr:last-child{border-bottom:0}
.tr .car{width:24px;height:32px;display:grid;place-items:center;color:var(--mute);flex:none}
.tr .car svg{transition:transform .15s}.tr .car.open svg{transform:rotate(90deg)}
.tr .nm{flex:1;display:flex;align-items:center;gap:8px;height:32px;padding:0 4px 0 0;text-align:left;text-transform:uppercase;letter-spacing:.06em;white-space:nowrap;overflow:hidden}
.tr .nm em{font-style:normal;color:var(--mute);margin-left:auto}
.tr .eye,.tr .iso{width:32px;height:32px;display:grid;place-items:center;color:var(--mute);flex:none}.tr .iso{width:26px;opacity:0}.tr:hover .iso,.tr .iso:focus-visible,.tr .iso.on{opacity:1}.tr .iso.on{color:var(--acc)}.tr .iso:hover{color:var(--acc)}@media(hover:none){.tr .iso{opacity:1}}
.tr.sub .nm{font-size:11.5px;padding-left:10px}
.tr.off .nm{opacity:.4}
.tr.on{background:var(--ink);color:var(--bg)}.tr.on .eye,.tr.on .car,.tr.on em{color:inherit}
.tr:not(.on) .nm:hover{color:var(--acc)}
.sw{width:11px;height:11px;flex:none;border:1px solid rgba(0,0,0,.25)}
.axb{left:10px;bottom:10px;display:flex;align-items:stretch}
.axb button{width:28px;height:26px;display:grid;place-items:center;font-size:11px;font-weight:600}
.axb button+button{border-left:var(--hair)}
.axb i{width:5px;border-left:var(--hair);border-right:var(--hair);background:var(--view)}
.axb button[data-ax]{box-shadow:inset 0 -2px 0 var(--c)}
.axb button[data-ax].on{background:var(--ink);color:var(--bg)}
.axb button[data-tg]{color:var(--ink)}.axb button[data-tg]:not(.on){color:var(--mute);opacity:.5}
.axb button:hover{color:var(--acc)}
.axb button#rmode{position:relative}.axb button#rmode[data-n]:not([data-n=""])::after{content:attr(data-n);position:absolute;right:2px;top:1px;font-size:8px;line-height:1;font-weight:600}
.axb button#rmode.on{background:var(--ink);color:var(--bg)}
.fbmenu{left:10px;bottom:44px;width:144px;display:none;font-size:12px}.fbmenu.show{display:grid;grid-template-columns:2fr 1fr 1fr}
.fbmenu.show~.secstrip,.fbmenu.show~.secpop{display:none}
.fbmenu button{display:flex;align-items:center;justify-content:center;gap:8px;height:36px;padding:0}
.fbmenu button+button{border-left:var(--hair)}.fbmenu .rd{grid-column:1/-1;border-left:0!important;border-top:var(--hair);justify-content:flex-start;padding:0 10px;color:var(--mute)}.fbmenu .rd svg{color:var(--ink)}
.fbmenu button.on,.fbmenu .rd.on svg{background:var(--ink);color:var(--bg)}.fbmenu button:not(.on):hover{color:var(--acc)}
.axb button#fbb.on{background:var(--acc);color:#fff}
.axb button#fbb{position:relative}.axb button#fbb[data-n]:not([data-n=""])::after{content:attr(data-n);position:absolute;right:1px;top:1px;min-width:11px;height:11px;padding:0 2px;border-radius:6px;background:var(--acc);color:#fff;font-size:8px;line-height:11px;font-weight:600}
.pins{position:absolute;inset:0;pointer-events:none}.view:not(.fbmode):not(.fbon) .pins{display:none}
.pins button{position:absolute;pointer-events:auto;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;border:1.5px solid #fff;background:var(--acc);color:#fff;font:600 10px/1 var(--f);display:grid;place-items:center;cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,.35)}
.fbcard textarea{display:block;width:100%;border:0;border-bottom:var(--hair);background:transparent;padding:8px 10px;font:12px/1.45 var(--f);resize:vertical;outline:none}
.fblist{right:10px;bottom:44px;width:300px;max-height:calc(100% - 210px);display:none;flex-direction:column;font-size:12px;z-index:5}.fblist.show{display:flex}
.fblist header{display:flex;align-items:center;padding:8px 10px;border-bottom:var(--hair);text-transform:uppercase;letter-spacing:.06em}.fblist header b{flex:1;font-weight:500}
.fblist header button{width:28px;height:28px;display:grid;place-items:center}
.fblist ol{list-style:none;margin:0;padding:0;overflow:auto;flex:1}.fblist li{display:flex;border-bottom:var(--hair)}.fblist li.hl{background:color-mix(in srgb,var(--acc) 14%,transparent)}
.fblist li .it{flex:1;display:flex;gap:8px;align-items:flex-start;padding:7px 10px;text-align:left}.fblist li .it i{font-style:normal;width:18px;height:18px;border-radius:50%;background:var(--acc);color:#fff;display:grid;place-items:center;font-size:10px;flex:none}
.fblist .go button{white-space:nowrap;flex:1;display:flex;align-items:center;justify-content:center;gap:6px}.fblist li.done{opacity:.55}.pins button.done{background:var(--bg);color:var(--mute);border-color:var(--mute)}
.fblist li .it span{display:flex;flex-direction:column;min-width:0}.fblist li .it b{font-weight:500;text-transform:uppercase;letter-spacing:.04em;font-size:11px}.fblist li .it em{font-style:normal;color:var(--mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fblist li>button:last-child{width:30px;display:grid;place-items:center;color:var(--mute)}.fblist li .it:hover b{color:var(--acc)}
.fblist .m{padding:10px;margin:0}
.fblist .go{display:flex;gap:6px;padding:8px 10px;border-top:var(--hair)}.fblist .go button{height:30px;padding:0 10px;border:1px solid var(--ink);text-transform:uppercase;letter-spacing:.08em;font-size:11px}
.fblist .go button.pri{background:var(--ink);color:var(--bg)}.fblist .go button:disabled{opacity:.35}.fblist .msg{margin:0;padding:0 10px 8px;color:var(--mute);font-size:11px}.fblist .msg:empty{display:none}
.view.fbmode canvas{cursor:crosshair!important}
.fbsvg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
.fbsvg path{fill:color-mix(in srgb,var(--acc) 12%,transparent);stroke:var(--acc);stroke-width:1.5;stroke-dasharray:5 4;vector-effect:non-scaling-stroke}
.fbcard{width:300px;display:none;font-size:12px;z-index:6}.fbcard.show{display:block}
.fbcard header{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:var(--hair);text-transform:uppercase;letter-spacing:.06em}
.fbcard header b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.fbcard header button,.fbcard .tools button{width:28px;height:28px;display:grid;place-items:center}
.fbcard .shot{position:relative;line-height:0;border-bottom:var(--hair);background:var(--view)}
.fbcard .shot canvas{width:100%;height:auto;touch-action:none}.fbcard .shot canvas.pen{cursor:crosshair}
.fbcard .att[hidden]{display:none}.fbcard .att{display:flex;gap:6px;padding:6px 10px;border-bottom:var(--hair);flex-wrap:wrap}.fbcard .att img{height:44px;border:var(--hair)}
.fbcard .tools{display:flex;align-items:center;border-bottom:var(--hair)}.fbcard .tools button{border-right:var(--hair)}.fbcard .tools button.on{background:var(--ink);color:var(--bg)}
.fbcard .tools span{padding:0 10px;color:var(--mute);font-size:11px}
.fbcard .go{display:flex;align-items:center;gap:8px;padding:8px 10px}.fbcard .go p{margin:0;color:var(--mute);font-size:11px;flex:1}
.fbcard .go button{height:30px;padding:0 12px;border:1px solid var(--ink);text-transform:uppercase;letter-spacing:.1em;font-size:11px}
.fbcard .go button.pri{background:var(--ink);color:var(--bg)}.fbcard .go button:disabled{opacity:.4}
.fbcard .tools button:hover,.fbcard header button:hover{color:var(--acc)}
.axb button#secm.on{background:var(--ink);color:var(--bg)}
.secpop{left:10px;bottom:44px;width:272px;max-height:calc(100% - 200px);overflow:auto;font-size:11.5px;display:none}
.secpop.show{display:block}
.secpop h4{margin:0;padding:8px 10px 6px;font-size:10px;font-weight:500;letter-spacing:.22em;text-transform:uppercase;color:var(--mute)}
.secpop .sl button{display:flex;gap:8px;align-items:baseline;width:100%;min-height:28px;padding:5px 10px;text-align:left;border-top:var(--hair);text-transform:uppercase;letter-spacing:.05em}
.secpop .sl button em{font-style:normal;color:var(--mute);margin-left:auto;text-align:right;text-transform:none;letter-spacing:0}
.secpop .sl button.on{background:var(--ink);color:var(--bg)}.secpop .sl button.on em{color:inherit;opacity:.7}
.secpop .sl button:not(.on):hover{color:var(--acc)}
.secpop .scan{display:flex;align-items:center;gap:0;border-top:var(--hair);padding-left:10px}
.secpop .scan span{color:var(--mute);margin-right:auto}
.secpop .scan button{width:28px;height:28px;border-left:var(--hair);font-weight:600}
.secstrip{left:10px;bottom:44px;display:none;align-items:center;height:28px;font-size:11px}
.secstrip.show{display:flex}
.secpop.show~.secstrip{bottom:auto;display:none}
.secstrip #slab{display:flex;align-items:center;gap:6px;width:228px;height:28px;padding:0 8px;text-transform:uppercase;letter-spacing:.06em;white-space:nowrap;font-variant-numeric:tabular-nums;border:0;border-left:0;cursor:pointer;justify-content:flex-start}
.secstrip #slab b{font-weight:400;overflow:hidden;text-overflow:ellipsis;flex:1;text-align:left}
.secstrip #slab span{flex:none;width:9ch;text-align:right}
.secstrip #slab:hover{color:var(--acc)}
.secstrip input[type=range]{width:120px;height:26px;margin:0 6px;accent-color:var(--ink)}
.secstrip input[type=number]{width:62px;height:26px;border:0;border-left:var(--hair);background:transparent;text-align:right;padding:0 4px;font-size:12px;font-variant-numeric:tabular-nums}
.secstrip i{font-style:normal;color:var(--mute);padding:0 6px 0 2px}
.secstrip button{width:28px;height:28px;display:grid;place-items:center;border-left:var(--hair)}
.secstrip button.on{background:var(--ink);color:var(--bg)}
.secstrip button:hover{color:var(--acc)}
.cubeui{position:absolute;right:10px;top:10px;width:136px;height:136px;pointer-events:none}
.cu{position:absolute;pointer-events:auto;width:22px;height:22px;display:grid;place-items:center;background:none;border:0;padding:0;color:var(--mute);cursor:pointer;opacity:0;visibility:hidden;transition:opacity .12s,visibility .12s}
.cubeui.show .cu{opacity:1;visibility:visible}
@media(hover:none){.cu{opacity:1;visibility:visible}}
.cu:hover{color:var(--acc)}.cu:focus-visible{opacity:1;visibility:visible;outline:2px solid var(--acc)}
.cu.home{left:20px;top:20px;color:var(--ink)}
.pivot{position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;border:1.5px solid var(--acc);border-radius:50%;pointer-events:none;display:none}
.load{position:absolute;inset:0;display:grid;place-items:center;color:var(--mute);text-transform:uppercase;letter-spacing:.1em}
.ov button:focus-visible{outline:2px solid var(--acc);outline-offset:-2px}
@media(max-width:860px){.app,.app.closed{grid-template-columns:minmax(0,1fr)}.view{height:60vh}.tree{width:200px}.grip{display:none}}
</style>
<div class="app closed" id="app">
<div class="view" id="view">
  <div class="load" id="load">Loading model</div>
  <div class="ov tree" id="tree"></div>
  <div class="cubeui" id="cubeui">
    <button class="cu home" id="home" title="Home view (H)" aria-label="Home view"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 7.5 8 2.5l6 5M3.8 6.2V13.5h8.4V6.2M6.6 13.5V9.5h2.8v4"/></svg></button>
  </div>
  <div class="ov axb" id="axb">
    <button data-ax="x" style="--c:#d81e5b" title="Section X" aria-label="Section X centre">X</button><button data-ax="y" style="--c:#3da35d" title="Section Y" aria-label="Section Y centre">Y</button><button data-ax="z" style="--c:#2660a4" title="Section Z" aria-label="Section Z centre">Z</button><button id="secm" title="All sections" aria-label="All sections" aria-expanded="false"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M2 4h12M2 8h12M2 12h12"/><circle cx="5" cy="4" r="1.2" fill="currentColor"/><circle cx="10" cy="8" r="1.2" fill="currentColor"/><circle cx="7" cy="12" r="1.2" fill="currentColor"/></svg></button><i></i>
    <button id="fit" title="Fit all (F)" aria-label="Fit all"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5"/><rect x="5.5" y="5.5" width="5" height="5"/></svg></button>
    <button data-tg="edges" class="on" title="Edges" aria-label="Edges" aria-pressed="true"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M2.5 5 8 2l5.5 3v6L8 14l-5.5-3zM2.5 5 8 8l5.5-3M8 8v6"/></svg></button>
    <button data-tg="grid" class="on" title="Grid" aria-label="Grid" aria-pressed="true"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M2 2h12v12H2zM6 2v12M10 2v12M2 6h12M2 10h12"/></svg></button>
    <button data-tg="box" class="on" title="Selection box" aria-label="Selection box" aria-pressed="true"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2 1.6"><rect x="2.5" y="2.5" width="11" height="11"/></svg></button><button data-tg="ccol" title="Component colours (C)" aria-label="Component colours" aria-pressed="false"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M8 2v12" /><path d="M2 8h12"/><rect x="2" y="2" width="12" height="12"/><path d="M2 2h6v6H2z" fill="currentColor" stroke="none" opacity=".85"/><path d="M8 8h6v6H8z" fill="currentColor" stroke="none" opacity=".45"/></svg></button><button id="rmode" data-n="" title="Render: CAD (R)" aria-label="Render mode: CAD"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2"><circle cx="8" cy="8" r="5.8"/><path d="M5 5.6a3.6 3.6 0 0 1 3-1.6" stroke-linecap="round"/><path d="M2.4 9.2c1.6 1.1 3.5 1.6 5.6 1.6s4-.5 5.6-1.6" opacity=".5"/></svg></button>
<i></i><button id="fbb" title="Feedback notes (M)" aria-label="Feedback notes" data-n="" aria-haspopup="menu" aria-expanded="false"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M2.5 3h11v7.5H7l-3 2.5v-2.5H2.5z"/></svg></button>
  </div>
  <div class="ov fbmenu" id="fbmenu" role="menu" aria-label="Selection tool"></div>
  <svg class="fbsvg" id="fbsvg"></svg>
  <div class="pins" id="pins"></div>
  <div class="ov fbcard" id="fbcard" role="dialog" aria-label="Feedback note"></div>
  <div class="ov fblist" id="fblist" role="dialog" aria-label="Feedback round"></div>
  <button class="ov ptg" id="ptg" title="Details panel (P)" aria-label="Show details panel" aria-expanded="false"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2" y="2.5" width="12" height="11"/><path d="M10 2.5v11M6.8 6 4.8 8l2 2"/></svg></button>
  <div class="ov secpop" id="secpop" role="dialog" aria-label="Sections"></div>
  <div class="ov secstrip" id="secstrip"></div>
  <div class="pivot" id="pivot"></div>
</div>

<style>
.side{border-left:var(--hair);min-height:100vh}
.blk{padding:18px 20px;border-bottom:var(--hair)}
.blk>h2{font-size:11px;letter-spacing:.22em;color:var(--mute);margin-bottom:12px}
.tb{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:var(--ink);border:1px solid var(--ink)}
.tb div{padding:7px 9px;background:var(--bg)}
.tb .w{grid-column:1/-1}
.tb small{display:block;color:var(--mute);font-size:10.5px;letter-spacing:.12em;text-transform:uppercase}
.tb strong{font-weight:600;text-transform:uppercase;letter-spacing:.03em}
.who{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.who h3{font-size:15px;font-weight:600;letter-spacing:.04em}
.who span:last-child{color:var(--mute);font-size:12px;text-transform:uppercase;letter-spacing:.08em;margin-left:auto;text-align:right}
dl.p{display:grid;grid-template-columns:auto minmax(0,1fr);gap:5px 14px;margin:0}
dl.p dt{color:var(--mute);font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;align-self:center}
dl.p dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}
.m{color:var(--mute);font-size:12px;margin:10px 0 0}
.prms{margin-top:16px;border-top:var(--hair);padding-top:14px}
.prm{display:grid;grid-template-columns:minmax(0,1fr) 92px;gap:2px 10px;align-items:center;margin-bottom:10px}
.prm label{grid-column:1/-1;font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--mute)}
.prm input[type=range]{width:100%;height:30px;margin:0;accent-color:var(--ink)}
.prm .ptx,.prm .psel{grid-column:1/-1;width:100%;height:32px;border:var(--hair);border-radius:0;background:transparent;color:var(--ink);font:inherit;font-size:15px;padding:0 7px;box-sizing:border-box}
.prm .ptx:focus,.prm .psel:focus{outline:none;border-color:var(--ink)}
.prm .pta{height:auto;min-height:56px;padding:6px 7px;line-height:1.35;resize:vertical;white-space:pre}
.opt{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:4px}
.opt button,.pbtn{min-height:30px;padding:4px 10px;border:var(--hair);border-radius:0;background:transparent;color:var(--ink);font:inherit;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;text-align:left}
.opt button:hover,.pbtn:hover{border-color:var(--ink)}
.opt button[aria-pressed=true],.pbtn.on{background:var(--ink);color:var(--bg);border-color:var(--ink)}
.opt .sw{width:9px;height:9px}
.gt{display:flex;width:100%;align-items:center;gap:8px;background:none;border:0;border-top:var(--hair);padding:12px 0 10px;font:inherit;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:var(--mute);cursor:pointer;text-align:left}
.gt::after{content:'';flex:none;width:6px;height:6px;border-right:1.2px solid var(--mute);border-bottom:1.2px solid var(--mute);transform:rotate(-45deg);margin:0 3px 0 auto;transition:transform .15s}
.gt[aria-expanded=true]::after{transform:rotate(45deg)}
.gb{padding-top:4px}
.pre{display:flex;flex-wrap:wrap;gap:4px}
.pre>span{display:inline-flex}
.pre .x{padding:4px 9px;margin-left:-1px}
.ph{display:block;color:var(--mute);font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;margin:12px 0 6px}
.prow{display:flex;gap:6px;margin-top:12px}
.prow .ptx{flex:1;min-width:0;height:32px;border:var(--hair);border-radius:0;background:transparent;color:var(--ink);font:inherit;font-size:14px;padding:0 7px}
.prow .ptx:focus{outline:none;border-color:var(--ink)}
.trow{display:flex;gap:8px;align-items:center;padding:6px 0;border-top:var(--hair)}
.trow span{flex:1;min-width:0;font-size:12.5px}.trow small{display:block;color:var(--mute);font-size:11px}
#ptr{margin-top:10px}
.prow[hidden],.blk[hidden]{display:none}
.num{display:flex;align-items:center;border:var(--hair);height:32px}
.num input{width:100%;border:0;background:transparent;padding:0 0 0 7px;font-size:15px;text-align:right;font-variant-numeric:tabular-nums}
.num i{font-style:normal;color:var(--mute);font-size:11px;padding:0 7px 0 4px}
.num:focus-within{border-color:var(--ink)}



details>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:8px}
details>summary::-webkit-details-marker{display:none}
details>summary::after{content:'';flex:none;width:6px;height:6px;border-right:1.2px solid var(--mute);border-bottom:1.2px solid var(--mute);transform:rotate(-45deg);margin:0 3px 0 auto;transition:transform .15s}
details[open]>summary::after{transform:rotate(45deg)}
.more{margin-top:12px}.more>summary{min-height:30px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:var(--mute)}
.more>dl{margin-top:6px}
.vh summary>span{display:block}
.vh summary i{font-style:normal;color:var(--mute);font-size:12px;margin-left:8px}
.vh ol{list-style:none;margin:8px 0 2px;padding:0}
.vh li{display:grid;grid-template-columns:2.6em 7.2em minmax(0,1fr);gap:8px;padding:5px 0;border-top:var(--hair);font-size:12px}
.vh li span,.vh li em{color:var(--mute);font-style:normal}
.pm{margin-top:16px;padding-top:8px;border-top:var(--hair)}
.pm>summary b{margin-left:auto;font-weight:400;color:var(--ink);letter-spacing:0;text-transform:none;font-variant-numeric:tabular-nums;font-size:13px}
.pm>summary::after{margin-left:10px}
.side button:focus-visible,.side input:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
@media(max-width:860px){.side{border-left:0}}
</style>
<aside class="side" id="side"><div class="grip" id="grip" role="separator" aria-orientation="vertical" aria-label="Resize details panel" tabindex="0"></div>
  <section class="blk"><div class="tb" id="tb"></div><div id="tbmore"></div></section>
  <section class="blk" id="cfgblk" hidden><h2>Configuration</h2><div id="cfg"></div></section>
  <section class="blk" id="preblk"><h2>Presets</h2><div id="pre"></div>
    <div class="prow" id="pover" hidden><button type="button" class="pbtn" id="pupd" style="flex:1;justify-content:center"></button></div>
    <div class="prow"><input class="ptx" id="pname" type="text" placeholder="New preset name" aria-label="New preset name" maxlength="60" autocomplete="off"><button type="button" class="pbtn" id="psave">Save as new</button></div>
    <p class="m" id="pmsg" aria-live="polite"></p><div id="ptr"></div></section>
  <section class="blk"><h2>Selection</h2><div id="selbox"></div></section>
  <section class="blk" id="xblk"><h2>Export</h2><div class="pre" id="xb"></div><p class="m" id="xmsg">STL · mm · Z up, standing on the bed as modelled.</p></section>
</aside>
</div>

`;
export function mount(MODEL){
  if(!ALIAS)return mountHere(MODEL);
  return LATEST.then(v=>v&&newer(v,VERSION)?import(CDN+v+'/viewer/caddy.js').then(m=>m.mount(MODEL)):mountHere(MODEL)).catch(()=>mountHere(MODEL))}
function mountHere(MODEL){
document.head.insertAdjacentHTML('beforeend',HEAD);
if(!document.title)document.title=(MODEL.name||'Model')+' · 3D sheet';
document.body.insertAdjacentHTML('afterbegin',BODY);
const $=id=>document.getElementById(id);
/* Section cap colours: strong, distinct hues so neighbouring parts never blend. A part can set cap:'#hex'. */
const CAPS=['#e3b505','#17a2a2','#d81e5b','#3da35d','#2660a4','#7b4fbf','#b2401f','#8a8375'];/* cap colours */
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const fmt=(n,d=1)=>Number.isFinite(n)?n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}):'–';
const probe=document.createElement('i');probe.style.display='none';document.body.append(probe);
const css=v=>{probe.style.color=`var(${v})`;return new THREE.Color(getComputedStyle(probe).color)};
const EYE='<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z"/><circle cx="8" cy="8" r="2"/></svg>';
const EYE_OFF='<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z" opacity=".45"/><path d="M2.5 13.5 13.5 2.5"/></svg>';
const ISO='<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M1.5 5V1.5H5M11 1.5h3.5V5M14.5 11v3.5H11M5 14.5H1.5V11"/><rect x="5.5" y="5.5" width="5" height="5" fill="currentColor" stroke="none"/></svg>';
const CHEV='<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3.5 2 6.5 5 3.5 8"/></svg>';

/* ---------- parameters ---------- */
const isPrm=p=>!!p&&p.key!=null;
const P={};for(const c of MODEL.components){c.params=c.params||[];P[c.id]={};for(const p of c.params)if(isPrm(p))P[c.id][p.key]=p.value}

/* ---------- renderer, scene, camera ---------- */
const view=$('view');
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,stencil:true});
const DPR=()=>Math.min(Math.max(window.devicePixelRatio||1,1),3);renderer.setPixelRatio(DPR());renderer.localClippingEnabled=true;renderer.autoClear=false;
const cv=renderer.domElement;cv.tabIndex=0;view.prepend(cv);
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(30,1,0.1,20000);scene.add(cam);
const hemi=new THREE.HemisphereLight(0xffffff,0x80838a,1.5);scene.add(hemi);
const head=new THREE.DirectionalLight(0xffffff,1.9);head.position.set(0.6,1,1.4);cam.add(head);
const key=new THREE.DirectionalLight(0xffffff,0.7);key.position.set(-1,2,-1);scene.add(key);
const sun=new THREE.DirectionalLight(0xffffff,0);scene.add(sun,sun.target);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
sun.shadow.mapSize.set(2048,2048);
const cut=new THREE.Plane(new V3(0,-1,0),0),CUT=[cut],NONE=[];
let secOn=null,secOff=0,secFlip=false,sel=null,hov=null,diag=100,propsOpen=false;
/* Nothing is drawn until something changes: redraw() asks for one frame. */
let raf=0;const redraw=()=>{if(!raf)raf=requestAnimationFrame(frame)};
const TG={edges:true,grid:true,box:true,ccol:false};
const swc=c=>TG.ccol?c.capCol:c.spec.color;
const MB=new THREE.Box3(),MC=new V3(),AX={x:new V3(1,0,0),y:new V3(0,1,0),z:new V3(0,0,1)};

/* ---------- components with stencil-capped sections ---------- */
/* Section caps: flat fill + thin hatch drawn in screen pixels, so line spacing and weight stay the same at any zoom
   (Fusion style). Pattern is anchored to the model's projected centre so it travels with the part when panning.
   Each component spec gets its own angle and spacing, so touching parts never hatch alike. */
const HATCH=[[45,7],[135,7],[45,11],[135,11],[0,8],[90,8],[60,9],[120,9]];
const srgb=hex=>{const c=new THREE.Color(hex),o={};c.getRGB(o,THREE.SRGBColorSpace);return new V3(o.r,o.g,o.b)};
const HU={org:{value:new THREE.Vector2()},dpr:{value:1}};
function hatchMat(hex,si){const [ang,gap]=HATCH[si%HATCH.length],base=new THREE.Color(hex),fill=new THREE.Color();
  fill.copy(base).lerp(new THREE.Color('#ffffff'),0.22);
  return new THREE.ShaderMaterial({
    uniforms:{org:HU.org,dpr:HU.dpr,fill:{value:srgb('#'+fill.getHexString())},line:{value:srgb('#1a1814')},hi:{value:srgb('#b2401f')},hk:{value:0},
      dir:{value:new THREE.Vector2(Math.cos(ang*Math.PI/180),Math.sin(ang*Math.PI/180))},gap:{value:gap}},
    vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`uniform vec2 org,dir;uniform float dpr,gap,hk;uniform vec3 fill,line,hi;
      void main(){float g=gap*dpr,w=max(1.0,0.9*dpr);float d=dot(gl_FragCoord.xy-org,dir);
        float f=abs(fract(d/g+0.5)-0.5)*g;float a=1.0-smoothstep(w*0.5-0.5,w*0.5+0.5,f);
        vec3 c=mix(fill,hi,hk);gl_FragColor=vec4(mix(c,line,a*0.78),1.0);}`,
    side:THREE.DoubleSide,stencilWrite:true,stencilRef:0,stencilFunc:THREE.NotEqualStencilFunc,
    stencilFail:THREE.ReplaceStencilOp,stencilZFail:THREE.ReplaceStencilOp,stencilZPass:THREE.ReplaceStencilOp})}
const OUTL=new LineMaterial({color:0x1a1814,linewidth:1.25,toneMapped:false});
const comps=[];
MODEL.components.forEach((spec,si)=>{const n=spec.count||1;for(let k=0;k<n;k++){
  const i=comps.length,grp=new THREE.Group(),g0=new THREE.BufferGeometry();
  const mat=new THREE.MeshPhysicalMaterial({color:spec.color,roughness:0.62,metalness:0.05,emissive:new THREE.Color(0xb2401f),emissiveIntensity:0,clipShadows:true});mat.userData.pre=preset(spec);texify(mat);
  const mesh=new THREE.Mesh(g0,mat);mesh.renderOrder=10000+i;
  const edges=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({transparent:true,opacity:0.5,toneMapped:false}));edges.renderOrder=20000+i;
  const sb={depthWrite:false,depthTest:false,colorWrite:false,stencilWrite:true,stencilFunc:THREE.AlwaysStencilFunc,clippingPlanes:CUT};
  const back=new THREE.Mesh(g0,new THREE.MeshBasicMaterial({...sb,side:THREE.BackSide,stencilFail:THREE.IncrementWrapStencilOp,stencilZFail:THREE.IncrementWrapStencilOp,stencilZPass:THREE.IncrementWrapStencilOp}));
  const front=new THREE.Mesh(g0,new THREE.MeshBasicMaterial({...sb,side:THREE.FrontSide,stencilFail:THREE.DecrementWrapStencilOp,stencilZFail:THREE.DecrementWrapStencilOp,stencilZPass:THREE.DecrementWrapStencilOp}));
  const capCol=spec.cap||CAPS[si%CAPS.length];
  const cap=new THREE.Mesh(new THREE.PlaneGeometry(1,1),hatchMat(capCol,si));
  const outl=new LineSegments2(new LineSegmentsGeometry(),OUTL);outl.renderOrder=30000+i;outl.visible=false;
  back.renderOrder=i*3+1;front.renderOrder=i*3+2;cap.renderOrder=i*3+3;
  for(const o of [back,front,cap])o.visible=false;
  grp.add(mesh,edges,back,front,cap,outl);scene.add(grp);
  comps.push({spec,k,i,name:spec.count>1?`${spec.item||spec.name} ${k+1}`:spec.name,grp,mesh,edges,back,front,cap,outl,capCol,geo:g0,props:null,show:true,tree:null,deps:null,cutN:-1,secA:0});
}});
/* tree nodes: single parts, and groups (count specs or shared group name) */
const nodes=[];
for(const c of comps){const g=c.spec.group||(c.spec.count>1?c.spec.name:null);
  if(!g){nodes.push({key:'c'+c.i,name:c.name,comps:[c],spec:c.spec});continue}
  let nd=nodes.find(n=>n.group&&n.name===g);
  if(!nd){nd={key:'g'+nodes.length,name:g,group:true,open:false,comps:[],spec:c.spec};nodes.push(nd)}else if(nd.spec!==c.spec)nd.spec=null;
  nd.comps.push(c)}
const box=new THREE.Box3Helper(new THREE.Box3(),0xb2401f);box.material.transparent=true;box.material.toneMapped=false;box.material.opacity=0.6;box.visible=false;scene.add(box);
let grid=null;

/* ---------- render modes ----------
   0 CAD: flat studio light, no tone mapping (fastest, default).
   1 Studio: room environment reflections, ACES tone mapping, per-material metal/roughness presets, soft contact shadow.
   2 Studio + texture: adds procedural wood grain and turned/brushed metal (solid 3D noise, no UVs needed).
   3 Studio + shadows: adds a real soft shadow from a fixed sun; the shadow map only re-renders when the model or cut changes.
   Mode changes recompile shaders once; nothing here runs per frame except normal drawing. */
function preset(spec){const m=(spec.material||'').toLowerCase();let p;
  if(/brass|bronze|copper|gold/.test(m))p={metalness:1,roughness:.3,kind:2,clearcoat:0};
  else if(/steel|stainless|alumin|iron|titan|chrome|zinc|nickel|metal/.test(m))p={metalness:1,roughness:.36,kind:2,clearcoat:0};
  else if(/glass|borosil|quartz|acrylic|perspex/.test(m))p={metalness:0,roughness:.05,kind:0,clearcoat:1,glass:true};
  else if(/oak|walnut|ash|maple|wood|ply|birch|beech|cherry|teak|bamboo|timber/.test(m))p={metalness:0,roughness:.68,kind:1,clearcoat:.12};
  else if(/ceramic|porcelain|stoneware|clay|glaze/.test(m))p={metalness:0,roughness:.32,kind:0,clearcoat:.6};
  else if(/rubber|silicone|foam|felt|cork/.test(m))p={metalness:0,roughness:.92,kind:0,clearcoat:0};
  else p={metalness:0,roughness:.5,kind:0,clearcoat:0};
  return Object.assign(p,spec.finish||{})}   /* spec.finish:{metalness,roughness,clearcoat,kind:0|1|2} overrides; spec.grain:'x'|'y'|'z' sets the wood/turning axis */
const TU={org:{value:new V3()},on:{value:0}};
function texify(mat){mat.userData.tu={kind:{value:0},ax:{value:new V3(0,1,0)},sc:{value:1}};
  mat.onBeforeCompile=sh=>{Object.assign(sh.uniforms,{tOrg:TU.org,tOn:TU.on,tKind:mat.userData.tu.kind,tAx:mat.userData.tu.ax,tSc:mat.userData.tu.sc});
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvWp=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vWp;uniform vec3 tOrg,tAx;uniform float tOn,tKind,tSc;
float th3(vec3 p){p=fract(p*vec3(443.897,441.423,437.195));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}
float tn3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
  return mix(mix(mix(th3(i),th3(i+vec3(1,0,0)),f.x),mix(th3(i+vec3(0,1,0)),th3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(th3(i+vec3(0,0,1)),th3(i+vec3(1,0,1)),f.x),mix(th3(i+vec3(0,1,1)),th3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float tSeam=0.0;`).replace('#include <color_fragment>',`#include <color_fragment>
if(tOn>0.5&&tKind>0.5){vec3 q=(vWp-tOrg)/tSc;float al=dot(q,tAx);vec3 rp=q-tAx*al;float rad=length(rp);
  if(tKind<1.5){float r=rad/2.6+1.3*tn3(q*0.07)+0.35*tn3(q*0.4);float t=fract(r);float band=smoothstep(0.0,0.18,t)*(1.0-smoothstep(0.45,1.0,t));
    float fib=tn3(vec3(al*0.05)+rp*3.0);diffuseColor.rgb*=mix(1.1,0.74,band)*(0.93+0.14*fib);tSeam=band;}
  else{float st=tn3(vec3(al*2.2+rad*2.2,0.0,0.0))*0.55+tn3(vec3(al*6.0+rad*6.0,3.0,1.0))*0.45;diffuseColor.rgb*=0.975+0.05*st;tSeam=st;}}`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
if(tOn>0.5&&tKind>1.5)roughnessFactor=clamp(roughnessFactor+(tSeam-0.5)*0.14,0.04,1.0);
else if(tOn>0.5&&tKind>0.5)roughnessFactor=clamp(roughnessFactor+tSeam*0.12,0.04,1.0);`)}}
const pmrem=new THREE.PMREMGenerator(renderer);let envTex=null;
/* soft contact shadow (three.js contact-shadow technique): depth from below, blurred, drawn on a ground plane; re-baked only when the model changes */
const CSZ=512,csRT=new THREE.WebGLRenderTarget(CSZ,CSZ),csRTb=new THREE.WebGLRenderTarget(CSZ,CSZ);csRT.texture.generateMipmaps=csRTb.texture.generateMipmaps=false;
const csGrp=new THREE.Group(),csPlane=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(Math.PI/2),new THREE.MeshBasicMaterial({map:csRT.texture,transparent:true,depthWrite:false,toneMapped:false,opacity:0.85}));
csPlane.scale.y=-1;csPlane.renderOrder=1;const csCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);csCam.rotation.x=Math.PI/2;csCam.layers.set(1);
csGrp.add(csPlane,csCam);csGrp.visible=false;scene.add(csGrp);
const csDepth=new THREE.MeshDepthMaterial();csDepth.depthTest=csDepth.depthWrite=false;
csDepth.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );','gl_FragColor = vec4( vec3( 0.0 ), pow( 1.0 - fragCoordZ, 1.6 ) * 0.9 );')};
const hBlur=new THREE.ShaderMaterial(HorizontalBlurShader),vBlur=new THREE.ShaderMaterial(VerticalBlurShader);hBlur.depthTest=vBlur.depthTest=false;
const blurQ=new THREE.Mesh(new THREE.PlaneGeometry(2,2),hBlur),blurCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const shPlane=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),new THREE.ShadowMaterial({opacity:0.22,toneMapped:false,depthWrite:false}));shPlane.receiveShadow=true;shPlane.visible=false;shPlane.renderOrder=1;scene.add(shPlane);
let RM=0,csDirty=true,shDirty=true;try{RM=Math.min(3,Math.max(0,+localStorage.getItem('caddy.rm')||0))}catch(_){}
function blurPass(src,dst,mat,amt){mat.uniforms.tDiffuse.value=src.texture;mat.uniforms[mat===hBlur?'h':'v'].value=amt/256;blurQ.material=mat;renderer.setRenderTarget(dst);renderer.render(blurQ,blurCam)}
function bakeContact(){csDirty=false;if(RM<1)return;
  const w=diag*1.4,H=Math.max(1,MB.max.y-MB.min.y)*0.6;csGrp.position.set(MC.x,MB.min.y+0.02,MC.z);csPlane.scale.set(w,-1,w);
  Object.assign(csCam,{left:-w/2,right:w/2,top:w/2,bottom:-w/2,near:0,far:H});csCam.updateProjectionMatrix();
  for(const c of comps){c.mesh.layers.enable(1);c.mesh.visible=c.show}
  const bg=scene.background,cc=renderer.getClearColor(new THREE.Color()),ca=renderer.getClearAlpha(),tm=renderer.toneMapping;
  scene.overrideMaterial=csDepth;renderer.setClearColor(0x000000,0);renderer.toneMapping=THREE.NoToneMapping;
  renderer.setRenderTarget(csRT);renderer.clear();renderer.render(scene,csCam);scene.overrideMaterial=null;
  blurPass(csRT,csRTb,hBlur,5);blurPass(csRTb,csRT,vBlur,5);blurPass(csRT,csRTb,hBlur,2.2);blurPass(csRTb,csRT,vBlur,2.2);
  renderer.setRenderTarget(null);renderer.setClearColor(cc,ca);renderer.toneMapping=tm}
function fitSun(){const R=diag*0.75;sun.position.copy(MC).add(new V3(0.35,1.7,0.55).normalize().multiplyScalar(diag*1.6));sun.target.position.copy(MC);
  Object.assign(sun.shadow.camera,{left:-R,right:R,top:R,bottom:-R,near:diag*0.2,far:diag*3.2});sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-0.0004;sun.shadow.normalBias=diag*0.0012;sun.shadow.radius=4;
  shPlane.position.set(MC.x,MB.min.y+0.01,MC.z);shPlane.scale.set(diag*2,1,diag*2);shDirty=true}
function setRender(m){RM=(m+4)%4;try{localStorage.setItem('caddy.rm',RM)}catch(_){}
  const real=RM>0,names=['CAD','Studio','Studio + texture','Studio + texture + shadows'];
  if(real&&!envTex)envTex=pmrem.fromScene(new RoomEnvironment(renderer),0.04).texture;
  scene.environment=real?envTex:null;renderer.toneMapping=real?THREE.ACESFilmicToneMapping:THREE.NoToneMapping;renderer.toneMappingExposure=real?0.88:1;
  hemi.intensity=real?0.25:1.5;head.intensity=real?0.7:1.9;key.intensity=real?0.3:0.7;sun.intensity=real?1.5:0;
  sun.castShadow=RM===3;shPlane.visible=RM===3;csGrp.visible=RM>0;TU.on.value=RM>=2?1:0;
  for(const c of comps){const m=c.mesh.material,pr=m.userData.pre;
    m.userData.tu.kind.value=pr.kind||0;m.userData.tu.ax.value.copy(AX[c.spec.grain]||AX.y);
    m.metalness=real?pr.metalness:0.05;m.roughness=real?pr.roughness:0.62;m.clearcoat=real?pr.clearcoat||0:0;m.clearcoatRoughness=0.25;
    m.transparent=real&&!!pr.glass;m.opacity=real&&pr.glass?0.45:1;m.depthWrite=!(real&&pr.glass);m.envMapIntensity=pr.metalness>0.5?1:0.6;
    c.mesh.castShadow=c.mesh.receiveShadow=RM===3;m.needsUpdate=true}
  const b=$('rmode');b.dataset.n=RM?String(RM):'';b.classList.toggle('on',RM>0);b.title=`Render: ${names[RM]} (R)`;b.setAttribute('aria-label','Render mode: '+names[RM]);
  csDirty=true;shDirty=true;redraw()}
$('rmode').addEventListener('click',()=>setRender(RM+1));

/* ---------- measurement ---------- */
function combine(cs){
  const bb=new THREE.Box3(),com=new V3();let vol=0,area=0,mass=0,hasM=true;
  for(const c of cs){const p=c.props;bb.union(p.bb);vol+=p.vol;area+=p.area;com.addScaledVector(p.com,p.vol);if(p.mass==null)hasM=false;else mass+=p.mass}
  com.divideScalar(vol||1);return {vol,area,mass:hasM?mass:null,bb,size:bb.getSize(new V3()),com}
}
const selBB=()=>{const b=new THREE.Box3();if(sel)for(const c of sel.comps)b.union(c.props.bb);return b};

/* ---------- build / rebuild ---------- */
/* Each build() reads P through a recording proxy, so the viewer knows which parameters a part depends on.
   Moving one slider rebuilds only the parts that read it; hiding a part rebuilds nothing. */
let deps=null;const inner={};
const PX=new Proxy(P,{ownKeys:t=>{deps&&deps.add('*');return Reflect.ownKeys(t)},get:(t,id)=>{const o=t[id];if(!o||typeof o!=='object')return o;
  return inner[id]||(inner[id]=new Proxy(o,{ownKeys:u=>{deps&&deps.add(id+'.*');return Reflect.ownKeys(u)},get:(u,k)=>{deps&&deps.add(id+'.'+String(k));return u[k]}}))}});
const treeFor=c=>c.tree||(c.tree=treeOf(c.geo));
function build(changed){
  for(const c of comps){
    if(changed&&c.deps&&!c.deps.has(changed)&&!c.deps.has(changed.split('.')[0]+'.*')&&!c.deps.has('*'))continue;
    deps=c.deps=new Set();const g=c.spec.build(PX,c.k);deps=null;if(!g.attributes.normal)g.computeVertexNormals();
    if(c.geo)c.geo.dispose();c.geo=g;c.tree=null;c.mesh.geometry=c.back.geometry=c.front.geometry=g;
    c.edges.geometry.dispose();c.edges.geometry=new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(edgesOf(g),3));
    c.props=measure(g,c.spec.density)}
  warm()}
function refit(){
  MB.makeEmpty();for(const c of comps)if(c.show)MB.union(c.props.bb);
  if(MB.isEmpty())MB.set(new V3(-1,-1,-1),new V3(1,1,1));
  MB.getCenter(MC);diag=MB.getSize(new V3()).length();
  if(!grid||grid.userData.d!==Math.round(diag)){if(grid){scene.remove(grid);grid.geometry.dispose()}
    const s=Math.ceil(diag*1.6/10)*10;grid=new THREE.GridHelper(s,s/5);grid.userData.d=Math.round(diag);grid.material.transparent=true;grid.material.toneMapped=false;grid.material.opacity=0.35;grid.visible=TG.grid;scene.add(grid);tint()}
  grid.position.set(MC.x,MB.min.y-0.01,MC.z);
  if(sel)box.box.copy(selBB());
  TU.org.value.copy(MC);fitSun();csDirty=true;
  applySection();redraw()
}
function rebuild(changed){build(changed);refit();pDirty()}
/* build the pick/cut trees of big parts in idle time, so the first hover or section is instant */
let warmQ=0;function warm(){if(warmQ)return;warmQ=setTimeout(()=>{warmQ=0;const c=comps.find(c=>!c.tree&&c.geo.attributes.position);if(c){treeFor(c);warm()}},30)}

/* ---------- sections ---------- */
const SECS=[{id:'off',name:'Off'},
  {id:'x',name:'X · centre',axis:'x',centre:true,note:'YZ plane'},
  {id:'y',name:'Y · centre',axis:'y',centre:true,note:'XZ plane'},
  {id:'z',name:'Z · centre',axis:'z',centre:true,note:'XY plane'},
  ...MODEL.sections.map((s,i)=>({id:'c'+i,name:s.name,axis:s.axis,at:s.at,note:s.note}))];
const secPos=s=>(s.centre?MC[s.axis]:s.fixed!=null?s.fixed:s.at(P))+secOff;
/* Live slicing: moving the plane only updates a uniform and the cap transforms (GPU, instant).
   Clipping materials are touched only when a section turns on or off (touching them forces three.js to re-resolve shaders).
   The cut outline is rebuilt at most once per frame, and areas and readouts wait until the slider rests for 120 ms. */
let clipOn=null,outlQ=0,slowT=0;
let cutN=0;   /* goes up whenever the plane or a part changes; a part's cut area is reused while its stamp matches */
function rebuildOutlines(){outlQ=0;const on=!!secOn,sh=cut.normal.clone().multiplyScalar(-diag*1.5e-4);
  for(const c of comps){c.outl.visible=on&&c.show;if(on&&c.show){const {seg,area}=planeCut(treeFor(c),cut,sh);c.secA=area;c.cutN=cutN;
    c.outl.geometry.dispose();const g=new LineSegmentsGeometry();if(seg.length)g.setPositions(seg);c.outl.geometry=g;c.outl.visible=seg.length>0}}redraw()}
function areaOf(c){if(c.cutN!==cutN){c.secA=planeCut(treeFor(c),cut,null).area;c.cutN=cutN}return c.secA}
function applySection(live){
  const on=!!secOn;cutN++;
  /* nudge the plane a hair off the exact value so it never lies on a mesh face or a lathe seam (that is what made caps speckle) */
  if(on){const n=AX[secOn.axis].clone().multiplyScalar(secFlip?1:-1),p=MC.clone();p[secOn.axis]=secPos(secOn)+diag*3.7e-6;cut.setFromNormalAndCoplanarPoint(n,p)}
  const cp=cut.projectPoint(MC,new V3()),q=new THREE.Quaternion().setFromUnitVectors(new V3(0,0,1),cut.normal),S=diag*4;
  const flip=clipOn!==on;clipOn=on;
  for(const c of comps){
    if(flip){c.mesh.material.clippingPlanes=on?CUT:NONE;c.edges.material.clippingPlanes=on?CUT:NONE;c.mesh.material.needsUpdate=c.edges.material.needsUpdate=true}
    for(const o of [c.back,c.front,c.cap])o.visible=on&&c.show;
    c.cap.position.copy(cp);c.cap.quaternion.copy(q);c.cap.scale.set(S,S,1)}
  if(live){if(!outlQ)outlQ=requestAnimationFrame(rebuildOutlines);secLabel();clearTimeout(slowT);slowT=setTimeout(()=>{renderSecCtl();renderPanelProps();shDirty=true;redraw()},120)}
  else{if(outlQ)cancelAnimationFrame(outlQ);rebuildOutlines();renderSecCtl();shDirty=true}
  redraw()
}
function secLabel(){const l=$('slab');if(!l||!secOn)return;l.firstChild.textContent=`${secOn.name} · ${secOn.axis.toUpperCase()}`;l.lastChild.textContent=fmt(secPos(secOn),2)}
function setSection(s){secOn=s&&s.id!=='off'?s:null;secOff=0;secFlip=false;renderSecs();applySection();renderPanelProps()}
let popOpen=false;
function showPop(on){popOpen=on;$('secpop').classList.toggle('show',on);$('secm').classList.toggle('on',on);$('secm').setAttribute('aria-expanded',on);if(on)renderPop()}
function renderSecs(){
  const id=secOn?secOn.id:'off';
  for(const b of $('axb').querySelectorAll('[data-ax]')){const on=id===b.dataset.ax;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}
  if(popOpen)renderPop()}
function renderPop(){
  const id=secOn?secOn.id:'off',list=SECS.filter(s=>s.id!=='off');
  $('secpop').innerHTML=`<h4>Sections</h4><div class="sl">${list.map(s=>`<button data-sec="${s.id}" class="${id===s.id?'on':''}">${esc(s.name)}${s.note?`<em>${esc(s.note)}</em>`:''}</button>`).join('')}</div>
  <div class="scan"><span>Least material${sel?' · '+esc(sel.name):''}</span><button data-scan="x" title="Scan along X">X</button><button data-scan="y" title="Scan along Y">Y</button><button data-scan="z" title="Scan along Z">Z</button></div>`}
function renderSecCtl(){
  const el=$('secstrip');el.classList.toggle('show',!!secOn);if(!secOn){el.innerHTML='';el.dataset.k='';if(popOpen)renderPop();return}
  const span=MB.getSize(new V3())[secOn.axis]/2,at=secPos(secOn);
  if(!el.dataset.k||el.dataset.k!==secOn.id+'|'+span.toFixed(3)){el.dataset.k=secOn.id+'|'+span.toFixed(3);
    el.innerHTML=`<button id="slab" title="Back to the plane's start position" aria-label="Reset offset"><b></b><span></span></button><input type="range" id="soff" aria-label="Offset" min="${-span}" max="${span}" step="0.1"><input id="soffn" type="number" step="0.1" aria-label="Offset in mm"><i>mm</i><button id="sflip" title="Flip side" aria-label="Flip side"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M8 1.5v13M2 5l3.5 3L2 11zM14 5l-3.5 3 3.5 3z"/></svg></button><button id="sface" title="Look at cut" aria-label="Look at cut"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z"/><circle cx="8" cy="8" r="2"/></svg></button><button id="sclose" title="Section off" aria-label="Section off"><svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.3"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg></button>`;
    const set=(v,live)=>{secOff=+v||0;applySection(live);if(live){if(document.activeElement!==$('soffn'))$('soffn').value=secOff}else renderPanelProps()};
    $('soff').oninput=e=>set(e.target.value,true);$('soff').onchange=e=>set(e.target.value,false);$('soffn').onchange=e=>set(e.target.value,false);
    $('sflip').onclick=()=>{secFlip=!secFlip;applySection();renderPanelProps()};
    $('sface').onclick=()=>goView(cut.normal.clone().negate());
    $('sclose').onclick=()=>setSection(null);$('slab').onclick=()=>{secOff=0;applySection();renderPanelProps()}}
  secLabel();
  if(document.activeElement!==$('soff'))$('soff').value=secOff;if(document.activeElement!==$('soffn'))$('soffn').value=secOff;
  $('sflip').classList.toggle('on',secFlip);
  if(popOpen)renderPop()
}
$('secpop').addEventListener('click',e=>{const b=e.target.closest('[data-sec]');if(b){setSection(SECS.find(s=>s.id===b.dataset.sec));showPop(false);return}const k=e.target.closest('[data-scan]');if(k){scan(k.dataset.scan);showPop(false)}});
$('axb').addEventListener('click',e=>{if(e.target.closest('#secm')){showPop(!popOpen);return}const t=e.target.closest('[data-tg]');if(t){toggle(t.dataset.tg);return}const b=e.target.closest('[data-ax]');if(!b)return;setSection(secOn&&secOn.id===b.dataset.ax?null:SECS.find(s=>s.id===b.dataset.ax))});
document.addEventListener('pointerdown',e=>{if(popOpen&&!e.target.closest('#secpop,#secm'))showPop(false)});
function scan(axis){
  const T=sel?sel.comps:comps.filter(c=>c.show),bb=new THREE.Box3();for(const c of T)bb.union(c.props.bb);
  const lo=bb.min[axis],hi=bb.max[axis],m=(hi-lo)*0.06,pl=new THREE.Plane();let best=null;
  for(let k=0;k<=96;k++){const t=lo+m+(hi-lo-2*m)*k/96;pl.set(AX[axis].clone().negate(),t);let a=0;for(const c of T)a+=planeCut(treeFor(c),pl,null).area;if(a>1e-3&&(!best||a<best.a))best={t,a}}
  if(!best)return;
  const i=SECS.findIndex(s=>s.id==='scan'),s={id:'scan',name:`Least · ${sel?sel.name:'assembly'} ${axis.toUpperCase()}`,axis,fixed:best.t,note:`${fmt(best.a,1)} mm² by scan`};
  if(i>=0)SECS[i]=s;else SECS.push(s);setSection(s)
}

/* ---------- component tree (top left) ---------- */
/* isolate: show only these parts; on again (or when they are already alone) shows everything */
const isoOn=cs=>cs.length<comps.length&&comps.every(c=>c.show===cs.includes(c));
const isoBtn=(cs,k,v,n)=>{const on=isoOn(cs);return `<button class="iso${on?' on':''}" data-iso${k}="${v}" title="${on?'Show all':'Isolate'}" aria-label="${on?'Show all':'Isolate '+esc(n)}" aria-pressed="${on}">${ISO}</button>`};
function isolate(cs){const all=isoOn(cs);for(const c of comps)setShow(c,all||cs.includes(c));afterShow()}
function renderTree(){
  const isOn=k=>sel&&sel.key===k;
  $('tree').innerHTML=nodes.map(nd=>{
    const vis=nd.comps.some(c=>c.show);
    let h=`<div class="tr${isOn(nd.key)?' on':''}${vis?'':' off'}"><button class="car${nd.open?' open':''}" ${nd.group?`data-tog="${nd.key}" aria-label="Expand ${esc(nd.name)}" aria-expanded="${nd.open}"`:'tabindex="-1" aria-hidden="true"'}>${nd.group?CHEV:''}</button><button class="nm" data-node="${nd.key}"><span class="sw" style="background:${swc(nd.comps[0])}"></span>${esc(nd.name)}${nd.group?`<em>${nd.comps.length}</em>`:''}</button>${isoBtn(nd.comps,'node',nd.key,nd.name)}<button class="eye" data-eye="${nd.key}" aria-label="${vis?'Hide':'Show'} ${esc(nd.name)}">${vis?EYE:EYE_OFF}</button></div>`;
    if(nd.group&&nd.open)h+=nd.comps.map(c=>`<div class="tr sub${isOn('c'+c.i)?' on':''}${c.show?'':' off'}"><span class="car"></span><button class="nm" data-comp="${c.i}"><span class="sw" style="background:${swc(c)}"></span>${esc(c.name)}</button>${isoBtn([c],'comp',c.i,c.name)}<button class="eye" data-ceye="${c.i}" aria-label="${c.show?'Hide':'Show'} ${esc(c.name)}">${c.show?EYE:EYE_OFF}</button></div>`).join('');
    return h}).join('')}
$('tree').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.tog){const nd=nodes.find(n=>n.key===d.tog);nd.open=!nd.open;renderTree()}
  else if(d.node){const nd=nodes.find(n=>n.key===d.node);select(sel&&sel.key===nd.key?null:selOfNode(nd))}
  else if(d.comp){const c=comps[+d.comp];select(sel&&sel.key==='c'+c.i?null:selOfComp(c))}
  else if(d.isonode){isolate(nodes.find(n=>n.key===d.isonode).comps)}
  else if(d.isocomp){isolate([comps[+d.isocomp]])}
  else if(d.eye){const nd=nodes.find(n=>n.key===d.eye),v=!nd.comps.some(c=>c.show);for(const c of nd.comps)setShow(c,v);afterShow()}
  else if(d.ceye){const c=comps[+d.ceye];setShow(c,!c.show);afterShow()}
});
$('tree').addEventListener('pointerdown',e=>e.stopPropagation());
function setShow(c,v){c.show=v;c.grp.visible=v}
function afterShow(){if(hov&&!hov.show)hov=null;if(sel){sel.comps=sel.comps.filter(c=>c.show);if(!sel.comps.length)sel=null}refit();select(sel)}

/* ---------- panel ---------- */
const VERS=MODEL.versions||[],LAST=VERS[VERS.length-1];
const dstr=t=>{const [y,m,d]=String(t).split('-').map(Number);const dt=y?new Date(y,m-1,d||1):new Date();return dt.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})};
$('tb').innerHTML=`<div class="w"><small>Part</small><strong>${esc(MODEL.name)}</strong></div><div><small>Material</small><strong>${esc(MODEL.material)}</strong></div><div><small>Date</small><strong>${dstr(LAST?LAST.date:'')}</strong></div>`+
  (LAST?`<div class="w"><details class="vh"><summary><span><small>Version history</small><strong>${esc(LAST.v)}</strong><i>${esc(LAST.note||'')}</i></span></summary><ol>${VERS.slice().reverse().map(v=>`<li><b>${esc(v.v)}</b><span>${dstr(v.date)}</span><em>${esc(v.note||'')}</em></li>`).join('')}</ol></details></div>`:'');
$('tbmore').innerHTML=`<details class="more"><summary>Details</summary><dl class="p"><dt>Ref</dt><dd>${esc(MODEL.ref||'–')}</dd><dt>Units</dt><dd>mm · Y up</dd>${MODEL.note?`<dt>Note</dt><dd>${esc(MODEL.note)}</dd>`:''}</dl></details>`;
function propsHTML(pr,extra){
  const s=pr.size;
  const vm=`${fmt(pr.vol/1000,2)} cm³${pr.mass!=null?` · ${fmt(pr.mass,1)} g`:''}`;
  return `<dl class="p"><dt>Size X</dt><dd>${fmt(s.x,2)} mm</dd><dt>Size Y</dt><dd>${fmt(s.y,2)} mm</dd><dt>Size Z</dt><dd>${fmt(s.z,2)} mm</dd>${extra||''}</dl>
  <details class="more pm"${propsOpen?' open':''}><summary>Volume · mass<b>${vm}</b></summary><dl class="p"><dt>Volume</dt><dd>${fmt(pr.vol/1000,2)} cm³</dd>${pr.mass!=null?`<dt>Mass</dt><dd>${fmt(pr.mass,1)} g</dd>`:''}<dt>Surface</dt><dd>${fmt(pr.area/100,1)} cm²</dd><dt>Centre of mass</dt><dd>${fmt(pr.com.x,1)}, ${fmt(pr.com.y,1)}, ${fmt(pr.com.z,1)}</dd></dl></details>`}
document.addEventListener('toggle',e=>{if(e.target.classList&&e.target.classList.contains('pm'))propsOpen=e.target.open},true);
/* Parameter controls. Default: slider + number {key,label,min,max,step,value,unit}.
   type:'text' {key,label,type:'text',value:'…',max:80}: a typed string (P holds the string); lines:3 makes it a multi-line box (line breaks are \n).
   type:'select' {key,label,type:'select',options:['a','b'] or [{value,label}],value}: a list (P holds the option's value).
   type:'reroll' {key,label,type:'reroll',targets:[{key,label,min,max}]}: buttons that set those params (same part) to a new random whole number.
   type:'choice' same options as select, shown as buttons (an option may add color:'#hex' for a swatch).
   Any param: show:P=>bool hides it unless true; label may be a function of P; config:true puts it in the
   Configuration block at the top of the panel (always visible, e.g. "Made in", "Design").
   {g:'Heading'} in a params list starts a folding group (the first group starts open, open:true/false overrides). */
const prmOpts=p=>(p.options||[]).map(o=>o!==null&&typeof o==='object'?{value:o.value,label:o.label!=null?String(o.label):String(o.value),color:o.color}:{value:o,label:String(o)});
const prmLab=p=>{try{return typeof p.label==='function'?String(p.label(P)):String(p.label!=null?p.label:p.key)}catch(_){return String(p.key)}};
const prmShown=p=>{try{return !p.show||!!p.show(P)}catch(_){return true}};
/* a stored value made safe for this param, or undefined */
function prmClean(pr,v){if(pr.type==='reroll')return undefined;if(pr.type==='text')return typeof v==='string'?v.slice(0,pr.max||80):undefined;
  if(pr.type==='select'||pr.type==='choice'){const o=prmOpts(pr).find(o=>String(o.value)===String(v));return o?o.value:undefined}
  if(v===null||v===''||typeof v==='boolean')return undefined;const n=+v;return isFinite(n)?Math.min(pr.max,Math.max(pr.min,n)):undefined}
const hasShow=MODEL.components.some(c=>c.params.some(p=>p.show||typeof p.label==='function'));
function prmHTML(c,p){const v=P[c.id][p.key],L=prmLab(p),lab=`<label for="p_${p.key}">${esc(L)}</label>`;
  if(p.type==='text'&&p.lines>1)return `<div class="prm">${lab}<textarea class="ptx pta" id="p_${p.key}" data-k="${p.key}" rows="${Math.min(12,p.lines)}" maxlength="${p.max||80}" spellcheck="false">${esc(v)}</textarea></div>`;
  if(p.type==='text')return `<div class="prm">${lab}<input class="ptx" type="text" id="p_${p.key}" data-k="${p.key}" maxlength="${p.max||80}" value="${esc(v)}" spellcheck="false" autocomplete="off"></div>`;
  if(p.type==='select')return `<div class="prm">${lab}<select class="psel" id="p_${p.key}" data-k="${p.key}">${prmOpts(p).map(o=>`<option value="${esc(o.value)}"${String(o.value)===String(v)?' selected':''}>${esc(o.label)}</option>`).join('')}</select></div>`;
  if(p.type==='reroll')return `<div class="prm"><label>${esc(L)}</label><div class="opt">${(p.targets||[]).map((t,i)=>`<button type="button" data-k="${p.key}" data-t="${i}" title="Pick a new random ${esc(t.label||t.key).toLowerCase()}">⟳ ${esc(t.label||t.key)}</button>`).join('')}</div></div>`;
  if(p.type==='choice')return `<div class="prm"><label>${esc(L)}</label><div class="opt" role="group" aria-label="${esc(L)}">${prmOpts(p).map(o=>`<button type="button" data-k="${p.key}" data-v="${esc(o.value)}" aria-pressed="${String(o.value)===String(v)}">${o.color?`<span class="sw" style="background:${esc(o.color)}"></span>`:''}${esc(o.label)}</button>`).join('')}</div></div>`;
  return `<div class="prm">${lab}<input type="range" id="p_${p.key}" data-k="${p.key}" min="${p.min}" max="${p.max}" step="${p.step}" value="${v}"><span class="num"><input type="number" data-k="${p.key}" min="${p.min}" max="${p.max}" step="${p.step}" value="${v}" aria-label="${esc(L)}"><i>${esc(p.unit||'')}</i></span></div>`}
/* folding groups: open/closed is remembered per model in this browser */
const GKEY='caddy.groups.'+(MODEL.name||'model');let GP=null;
const gpGet=k=>{if(!GP){try{GP=JSON.parse(localStorage.getItem(GKEY)||'{}')||{}}catch(_){GP={}}}return k in GP?GP[k]:null};
const panelPrms=c=>c.params.some(p=>isPrm(p)&&!p.config);
function paramsHTML(c,cfg){const ps=c.params;let out='',open=false,first=true;
  for(let i=0;i<ps.length;i++){const p=ps[i];
    if(p&&p.g!=null){if(open){out+='</div>';open=false}if(cfg)continue;
      let any=false;for(let j=i+1;j<ps.length&&!(ps[j]&&ps[j].g!=null);j++)if(isPrm(ps[j])&&!ps[j].config&&prmShown(ps[j]))any=true;
      if(!any||!prmShown(p))continue;
      const k=c.id+':'+p.g,st=gpGet(k),on=st==null?(p.open!=null?!!p.open:first):st;first=false;
      out+=`<button type="button" class="gt" data-grp="${esc(k)}" aria-expanded="${on}">${esc(p.g)}</button><div class="gb"${on?'':' hidden'}>`;open=true;continue}
    if(!isPrm(p)||!!p.config!==!!cfg||!prmShown(p))continue;
    out+=prmHTML(c,p)}
  if(open)out+='</div>';return out}
function bindPrms(el,c){
  el.querySelectorAll('[data-grp]').forEach(b=>b.addEventListener('click',()=>{const on=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',String(on));b.nextElementSibling.hidden=!on;gpGet('');GP[b.dataset.grp]=on;try{localStorage.setItem(GKEY,JSON.stringify(GP))}catch(_){}}));
  el.querySelectorAll('[data-k]').forEach(inp=>{const p=c.params.find(p=>p.key===inp.dataset.k);if(!p)return;
    const set=(v,full)=>{P[c.id][p.key]=v;rebuild(c.id+'.'+p.key);if(full)refreshPrms();else renderPanelProps()};
    if(p.type==='text'){let tm=0;inp.addEventListener('input',()=>{clearTimeout(tm);tm=setTimeout(()=>{const v=inp.value.slice(0,p.max||80);if(v===P[c.id][p.key])return;set(v,false)},250)});return}
    if(p.type==='select'){inp.addEventListener('change',()=>{const o=prmOpts(p).find(o=>String(o.value)===inp.value);if(o)set(o.value,true)});return}
    if(p.type==='reroll'){inp.addEventListener('click',()=>{const t=(p.targets||[])[+inp.dataset.t];if(!t)return;const q=c.params.find(q=>isPrm(q)&&q.key===t.key),lo=t.min!=null?t.min:q&&q.min!=null?q.min:1,hi=t.max!=null?t.max:q&&q.max!=null?q.max:999;
      let v=P[c.id][t.key];for(let i=0;i<8&&v===P[c.id][t.key];i++)v=Math.floor(lo+Math.random()*(hi-lo+1));P[c.id][t.key]=v;rebuild(c.id+'.'+t.key);refreshPrms()});return}
    if(p.type==='choice'){inp.addEventListener('click',()=>{const o=prmOpts(p).find(o=>String(o.value)===inp.dataset.v);if(!o||String(o.value)===String(P[c.id][p.key]))return;set(o.value,true)});return}
    inp.addEventListener(inp.type==='range'?'input':'change',e=>{
      const v=Math.min(p.max,Math.max(p.min,+e.target.value||p.min));P[c.id][p.key]=v;
      el.querySelectorAll(`[data-k="${p.key}"]`).forEach(o=>{if(o!==e.target||o.type==='number')o.value=v});rebuild(c.id+'.'+p.key);
      if(inp.type!=='range'&&hasShow)refreshPrms();else renderPanelProps()});
    /* conditions and labels can depend on a slider: redraw the lists when it is let go, not while it moves */
    if(inp.type==='range'&&hasShow)inp.addEventListener('change',()=>refreshPrms())})}
function renderPanel(){
  const el=$('selbox');
  if(!sel){el.innerHTML=`<div class="who"><h3>Assembly</h3><span>${comps.filter(c=>c.show).length} parts</span></div><div id="pp"></div><p class="m">Click a part, or a name at the top left.</p>`}
  else{const c=sel.spec,n=sel.comps.length;
    const sub=c?(c.material||'')+(n>1?` · ${n} parts`:''):`${n} parts`;
    el.innerHTML=`<div class="who"><span class="sw" style="background:${swc(sel.comps[0])}"></span><h3>${esc(sel.name)}</h3><span>${esc(sub)}</span></div><div id="pp"></div>`+
    (c&&panelPrms(c)?`<div class="prms">${sel.shared?`<p class="m" style="margin:0 0 12px">Shared by all ${c.count} ${esc((c.item||c.name).toLowerCase())}s.</p>`:''}${paramsHTML(c,false)}</div>`:c?'<p class="m">No adjustable parameters for this part.</p>':'<p class="m">Mixed parts. Select one to adjust it.</p>');
    if(c)bindPrms(el,c)}
  renderPanelProps()
}
/* Configuration block: params marked config:true, always shown above the selection */
const CFG=MODEL.components.filter(c=>c.params.some(p=>isPrm(p)&&p.config));
function renderConfig(){if(!CFG.length)return;$('cfgblk').hidden=false;const el=$('cfg');
  el.innerHTML=CFG.map((c,i)=>`<div data-cc="${i}">${paramsHTML(c,true)}</div>`).join('');
  el.querySelectorAll('[data-cc]').forEach(d=>bindPrms(d,CFG[+d.dataset.cc]))}
function refreshPrms(){renderConfig();renderPanel()}

/* ---------- presets ----------
   MODEL.presets:[{name,note,params:{compId:{key:value}}}] are the model's own designs (missing keys use the defaults).
   Saved presets: "Save as new" stores the current parameters under a name; click to load; "Save over" appears once
   a loaded preset is changed; × deletes. Nothing is thrown away: deleted and saved-over versions go to the Deleted
   list with Restore, and every delete or save over can be undone. On a Claude artifact with {db:{}} saved presets live
   on the artifact (collection "presets", shared by every browser, readable by Claude); elsewhere in this browser. */
const PRE=(Array.isArray(MODEL.presets)?MODEL.presets:[]).filter(p=>p&&p.name);
const PKEY='caddy.presets.'+(MODEL.name||'model');
const PS={list:[],active:'',snap:'',mod:false,undo:null,trash:false,db:null};
try{PS.list=(JSON.parse(localStorage.getItem(PKEY)||'[]')||[]).filter(x=>x&&x.id&&x.params)}catch(_){PS.list=[]}
const pState=()=>JSON.stringify(P);
const pMod=()=>!!(PS.active&&PS.snap&&pState()!==PS.snap);
const pid=()=>'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function presetP(src){const Q={};for(const c of MODEL.components){Q[c.id]={};const s=src&&src[c.id];
  for(const p of c.params)if(isPrm(p)){let v=s&&p.key in s?prmClean(p,s[p.key]):undefined;Q[c.id][p.key]=v===undefined?p.value:v}}return Q}
function pName(k){if(!k)return '';if(k.startsWith('b:'))return k.slice(2);const x=PS.list.find(x=>'u:'+x.id===k);return x?x.name:''}
function pSave(...xs){if(PS.db){for(const x of xs)PS.db.doc('presets/'+x.id).set(x).catch(e=>flP('Could not save to the model: '+(e&&e.message||e)));return true}
  try{localStorage.setItem(PKEY,JSON.stringify(PS.list));return true}catch(_){flP('This browser blocked saving.');return false}}
function pDrop(x){const i=PS.list.indexOf(x);if(i>=0)PS.list.splice(i,1);if(PS.db)PS.db.doc('presets/'+x.id).delete().catch(()=>{});else pSave()}
const flP=t=>{PS.undo=null;$('pmsg').textContent=t};
function offerUndo(t,fn){PS.undo=fn;$('pmsg').innerHTML=`${esc(t)} <button type="button" class="pbtn" id="pundo" style="margin-left:6px">Undo</button>`}
const dshort=t=>t?new Date(t).toLocaleDateString('en-GB',{day:'2-digit',month:'short'}):'';
function renderPresets(){const mod=PS.mod=pMod();
  const btn=(key,name,title,del)=>`<span><button type="button" class="pbtn${PS.active===key?' on':''}" data-pre="${esc(key)}"${title?` title="${esc(title)}"`:''}>${esc(name)}${PS.active===key&&mod?' •':''}</button>${del?`<button type="button" class="pbtn x" data-pdel="${esc(del)}" title="Delete (you can restore it)" aria-label="Delete ${esc(name)}">×</button>`:''}</span>`;
  const live=PS.list.filter(x=>!x.deleted).sort((a,b)=>(a.created||0)-(b.created||0)),dead=PS.list.filter(x=>x.deleted).sort((a,b)=>b.deleted-a.deleted);
  $('pre').innerHTML=(PRE.length?`<div class="pre">${PRE.map(p=>btn('b:'+p.name,p.name,p.note,null)).join('')}</div>`:'')+
    (live.length?`${PRE.length?'<small class="ph">Saved</small>':''}<div class="pre">${live.map(x=>btn('u:'+x.id,x.name,'',x.id)).join('')}</div>`:PRE.length?'':'<p class="m" style="margin:0">No saved presets yet.</p>');
  const u=PS.active.startsWith('u:')&&live.find(x=>'u:'+x.id===PS.active);
  $('pover').hidden=!(mod&&u);if(mod&&u)$('pupd').textContent=`Save over “${u.name}”`;
  if(!dead.length)PS.trash=false;
  $('ptr').innerHTML=dead.length?`<button type="button" class="pbtn" id="ptrash" aria-expanded="${PS.trash}">${PS.trash?'Hide':'Show'} deleted (${dead.length})</button>`+
    (PS.trash?`<div style="margin-top:8px">${dead.map(x=>`<div class="trow"><span><b>${esc(x.name)}</b><small>${esc(x.why||'deleted')} · ${dshort(x.deleted)}</small></span><button type="button" class="pbtn" data-prest="${esc(x.id)}">Restore</button></div>`).join('')}</div>`:''):''}
function pDirty(){if(typeof PS==='undefined')return;if(pMod()!==PS.mod)renderPresets()}
function loadPreset(k){let src=null;if(k.startsWith('b:')){const b=PRE.find(p=>'b:'+p.name===k);src=b&&b.params}else{const x=PS.list.find(x=>'u:'+x.id===k);src=x&&x.params}
  if(!src&&!k.startsWith('b:'))return;const Q=presetP(src||{});for(const id in Q)Object.assign(P[id],Q[id]);
  PS.active=k;PS.snap=pState();rebuild();refreshPrms();renderTree();renderPresets()}
const pUnique=n=>{let m=n,i=2;while(PS.list.some(x=>!x.deleted&&x.name===m)||PRE.some(p=>p.name===m))m=`${n} ${i++}`;return m};
$('pre').addEventListener('click',e=>{const d=e.target.closest('[data-pdel]');
  if(d){const x=PS.list.find(x=>x.id===d.dataset.pdel);if(!x)return;x.deleted=Date.now();x.why='deleted';if(PS.active==='u:'+x.id){PS.active='';PS.snap=''}pSave(x);renderPresets();
    offerUndo(`“${x.name}” deleted.`,()=>{x.deleted=0;x.why='';x.name=pUnique(x.name);pSave(x);renderPresets();flP(`“${x.name}” is back.`)});return}
  const b=e.target.closest('[data-pre]');if(!b)return;flP('');loadPreset(b.dataset.pre)});
$('pmsg').addEventListener('click',e=>{if(!e.target.closest('#pundo')||!PS.undo)return;const f=PS.undo;PS.undo=null;f()});
$('pupd').addEventListener('click',()=>{const x=PS.active.startsWith('u:')&&PS.list.find(x=>'u:'+x.id===PS.active&&!x.deleted);if(!x)return;
  const old={id:pid(),name:x.name,params:x.params,ver:x.ver||'',created:x.created||Date.now(),deleted:Date.now(),why:'replaced by Save over'},prev=x.params;
  PS.list.push(old);x.params=JSON.parse(pState());x.ver=LAST?LAST.v:'';x.updated=Date.now();pSave(x,old);PS.snap=pState();renderPresets();
  offerUndo(`Saved over “${x.name}”.`,()=>{x.params=prev;pSave(x);pDrop(old);PS.snap=JSON.stringify(presetP(prev));renderPresets();flP(`“${x.name}” is back to how it was. Your current settings are still on screen.`)})});
$('psave').addEventListener('click',()=>{const n=$('pname').value.trim();if(!n){flP('Type a name for the new preset first.');$('pname').focus();return}
  if(PS.list.some(x=>!x.deleted&&x.name===n)||PRE.some(p=>p.name===n)){flP(`A preset called “${n}” already exists. Pick another name, or open it and use Save over.`);$('pname').focus();return}
  const x={id:pid(),name:n,params:JSON.parse(pState()),ver:LAST?LAST.v:'',created:Date.now(),deleted:0,why:''};PS.list.push(x);
  if(pSave(x))flP(`Saved “${n}”.`);PS.active='u:'+x.id;PS.snap=pState();$('pname').value='';renderPresets()});
$('pname').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('psave').click()}});
$('ptr').addEventListener('click',e=>{if(e.target.closest('#ptrash')){PS.trash=!PS.trash;renderPresets();return}
  const b=e.target.closest('[data-prest]');if(!b)return;const x=PS.list.find(x=>x.id===b.dataset.prest);if(!x)return;x.deleted=0;x.why='';x.name=pUnique(x.name);pSave(x);renderPresets();flP(`“${x.name}” restored.`)});
/* ---------- export: binary STL of a part, one member of a group, a whole group, or everything shown ----------
   Y-up model coordinates become Z up (x, -z, y), lowest point on z = 0; a single member is centred on x/y. */
async function saveBlob(blob,name,msg){const dl=window.claude&&window.claude.use?await window.claude.use('downloads').catch(()=>null):null;
  try{if(dl&&dl.save)await dl.save({filename:name,data:blob});else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},4000)}msg('Saved '+name)}catch(e){const c=e&&e.code;msg(c==='declined'?'Download cancelled.':c==='rate_limited'?'Another download is waiting. Try again in a moment.':'Download blocked here: '+(e&&e.message||e))}}
function stlOf(cs,centre){let n=0;for(const c of cs){const g=c.geo;n+=((g.index?g.index.count:g.attributes.position.count)/3)|0}
  const bb=new THREE.Box3(),tb=new THREE.Box3();for(const c of cs){c.mesh.updateWorldMatrix(true,false);if(!c.geo.boundingBox)c.geo.computeBoundingBox();bb.union(tb.copy(c.geo.boundingBox).applyMatrix4(c.mesh.matrixWorld))}
  const cx=centre?(bb.min.x+bb.max.x)/2:0,cz=centre?(bb.min.z+bb.max.z)/2:0,y0=bb.min.y;
  const buf=new ArrayBuffer(84+50*n),dv=new DataView(buf),A=new V3(),B=new V3(),C=new V3(),U=new V3(),W=new V3();let o=84;dv.setUint32(80,n,true);
  const put=v=>{dv.setFloat32(o,v.x-cx,true);dv.setFloat32(o+4,-(v.z-cz),true);dv.setFloat32(o+8,v.y-y0,true);o+=12};
  for(const c of cs){const g=c.geo,p=g.attributes.position,ix=g.index,m=c.mesh.matrixWorld,cnt=ix?ix.count:p.count,at=k=>ix?ix.getX(k):k;
    for(let i=0;i+2<cnt;i+=3){A.fromBufferAttribute(p,at(i)).applyMatrix4(m);B.fromBufferAttribute(p,at(i+1)).applyMatrix4(m);C.fromBufferAttribute(p,at(i+2)).applyMatrix4(m);
      U.subVectors(B,A).cross(W.subVectors(C,A)).normalize();dv.setFloat32(o,U.x,true);dv.setFloat32(o+4,-U.z,true);dv.setFloat32(o+8,U.y,true);o+=12;put(A);put(B);put(C);o+=2}}
  return new Blob([buf],{type:'model/stl'})}
const fname=t=>String(t).replace(/[^\w-]+/g,'-').replace(/^-+|-+$/g,'');
function renderExport(){const X=[];
  for(const nd of nodes){const cs=nd.comps;if(cs.length>1){X.push([`${nd.name} · one`,[cs[0]],true,`${nd.name}-1`]);X.push([`${nd.name} · all ${cs.length}`,cs,false,nd.name])}else X.push([nd.name,cs,true,nd.name])}
  X.push(['Everything shown',null,false,'all']);EXP.list=X;
  const F=(Array.isArray(MODEL.files)?MODEL.files:[]).filter(f=>f&&f.href);EXP.files=F;const XE=(Array.isArray(MODEL.exports)?MODEL.exports:[]).filter(x=>x&&x.build);EXP.ex=XE;
  $('xb').innerHTML=(XE.length?`<small class="ph" style="margin-top:0;width:100%">Print files · current settings</small>${XE.map((x,i)=>`<button type="button" class="pbtn" data-xe="${i}"${x.note?` title="${esc(x.note)}"`:''}>${esc(x.label)}</button>`).join('')}`:'')+(F.length?`<small class="ph" style="${XE.length?'':'margin-top:0;'}width:100%">${XE.length?'Fixed files':'Print files'} (exact CAD${F[0].note?' · '+esc(F[0].note):''})</small>${F.map((f,i)=>`<button type="button" class="pbtn" data-xf="${i}">${esc(f.label||f.href.split('/').pop())}</button>`).join('')}<small class="ph" style="width:100%">From the current settings</small>`:'')+
    X.map((x,i)=>`<button type="button" class="pbtn" data-x="${i}">${esc(x[0])}</button>`).join('')}
const EXP={list:[]};
$('xb').addEventListener('click',async e=>{const xb=e.target.closest('[data-xe]');
  if(xb){const x=EXP.ex[+xb.dataset.xe],m=t=>{$('xmsg').textContent=t};m('Building '+x.label+'…');
    try{const d=await x.build(JSON.parse(JSON.stringify(P)));const fn=typeof x.filename==='function'?x.filename(P):(x.filename||fname(x.label)+'.stl');saveBlob(d instanceof Blob?d:new Blob([d]),fn,m)}catch(err){m('Could not build '+x.label+': '+(err&&err.message||err))}return}
  const fb=e.target.closest('[data-xf]');
  if(fb){const f=EXP.files[+fb.dataset.xf],m=t=>{$('xmsg').textContent=t};m('Fetching…');try{const r=await fetch(f.href);if(!r.ok)throw new Error(r.status);saveBlob(await r.blob(),f.href.split('/').pop(),m)}catch(err){m('Could not fetch '+f.href+': '+(err&&err.message||err))}return}
  const b=e.target.closest('[data-x]');if(!b)return;const x=EXP.list[+b.dataset.x];if(!x)return;const cs=x[1]||comps.filter(c=>c.show);
  if(!cs.length){$('xmsg').textContent='Nothing is shown.';return}
  saveBlob(stlOf(cs,x[2]),`${fname(MODEL.name||'model')}-${fname(x[3])}${LAST?'-'+fname(LAST.v):''}.stl`,t=>{$('xmsg').textContent=t})});
/* saved presets move onto the artifact the first time it is reachable */
function presetsLive(db){let first=true;
  db.collection('presets').onSnapshot(async q=>{if(first&&q.metadata&&q.metadata.fromCache&&!q.docs.length)return;
    const was=!!PS.db;PS.db=db;
    if(first){first=false;const have=new Set(q.docs.map(d=>d.id)),pend=PS.list.filter(x=>!have.has(x.id));
      if(pend.length){for(const x of pend)await db.doc('presets/'+x.id).set(x).catch(()=>{});}
      try{localStorage.removeItem(PKEY)}catch(_){}if(pend.length)return}
    PS.list=q.docs.map(d=>({...d.data(),id:d.id})).filter(x=>x.params);renderPresets();},()=>{})}
function renderPanelProps(){
  const pp=$('pp');if(!pp)return;
  if(sel){let a=0;if(secOn)for(const c of sel.comps)a+=areaOf(c);pp.innerHTML=propsHTML(combine(sel.comps),secOn?`<dt>Section area</dt><dd>${fmt(a,1)} mm²</dd>`:'')}
  else pp.innerHTML=propsHTML(combine(comps.filter(c=>c.show)))
}
function toggle(k){TG[k]=!TG[k];const b=$('axb').querySelector(`[data-tg="${k}"]`);b.classList.toggle('on',TG[k]);b.setAttribute('aria-pressed',TG[k]);
  if(k==='edges')for(const c of comps)c.edges.visible=TG.edges;if(k==='ccol'){for(const c of comps)c.mesh.material.color.set(swc(c));renderTree();renderPanel()}if(k==='grid'&&grid)grid.visible=TG.grid;if(k==='box')box.visible=!!sel&&TG.box;redraw()}

/* ---------- selection & hover ---------- */
const selOfComp=c=>({key:'c'+c.i,name:c.name,comps:[c],spec:c.spec,shared:(c.spec.count||1)>1});
const selOfNode=nd=>nd.group?{key:nd.key,name:nd.name,comps:nd.comps.filter(c=>c.show),spec:nd.spec,shared:false}:selOfComp(nd.comps[0]);
function paint(){const acc=new THREE.Color(0xb2401f),ink=css('--ink');
  for(const c of comps){const s=!!sel&&sel.comps.includes(c);c.mesh.material.emissiveIntensity=s?0.45:c===hov?0.18:0;c.edges.material.color.copy(s?acc:ink);c.edges.material.opacity=s?0.95:0.5;c.cap.material.uniforms.hk.value=s?0.38:c===hov?0.15:0}redraw()}
function select(s){
  if(s&&!s.comps.length)s=null;sel=s;
  if(sel&&sel.comps.length===1){const nd=nodes.find(n=>n.group&&n.comps.includes(sel.comps[0]));if(nd)nd.open=true}
  box.visible=!!sel&&TG.box;if(sel)box.box.copy(selBB());paint();renderPanel();renderTree();if(popOpen)renderPop()}

/* ---------- picking ---------- */
const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
function setRay(x,y){const r=cv.getBoundingClientRect();ndc.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);ray.setFromCamera(ndc,cam)}
function hitAt(x,y){
  setRay(x,y);const o=ray.ray.origin,d=ray.ray.direction,clip=secOn?cut:null;let best=null;
  for(const c of comps){if(!c.show)continue;const h=rayHit(treeFor(c),o,d,best?best.t:Infinity,clip);if(h){h.c=c;best=h}}
  if(!best)return null;
  /* leaving a solid through the cut means the pointer is on the cap, so report the point on the plane */
  const onCap=clip&&best.back&&ray.ray.intersectPlane(cut,new V3());
  return {c:best.c,point:onCap||o.clone().addScaledVector(d,best.t)}}
function pointAt(x,y){const h=hitAt(x,y);if(h)return h.point;const n=cam.getWorldDirection(new V3()),pl=new THREE.Plane().setFromNormalAndCoplanarPoint(n,MC);return ray.ray.intersectPlane(pl,new V3())||MC.clone()}

/* ---------- navigation ---------- */
const Y=new V3(0,1,0);let pivot=MC.clone(),drag=null,tween=null;
function orbit(dx,dy){
  const f=cam.getWorldDirection(new V3()),el=Math.asin(THREE.MathUtils.clamp(f.y,-1,1));
  let a=-dy*0.006;a=THREE.MathUtils.clamp(el+a,-Math.PI/2,Math.PI/2)-el;
  const right=new V3(1,0,0).applyQuaternion(cam.quaternion),q=new THREE.Quaternion().setFromAxisAngle(Y,-dx*0.006).multiply(new THREE.Quaternion().setFromAxisAngle(right,a));
  cam.position.sub(pivot).applyQuaternion(q).add(pivot);cam.quaternion.premultiply(q);redraw()}
function pan(dx,dy,depth){const r=cv.getBoundingClientRect(),w=2*depth*Math.tan(THREE.MathUtils.degToRad(cam.fov/2))/r.height;
  cam.position.addScaledVector(new V3(1,0,0).applyQuaternion(cam.quaternion),-dx*w).addScaledVector(new V3(0,1,0).applyQuaternion(cam.quaternion),dy*w);redraw()}
function zoomAt(x,y,k){const p=pointAt(x,y),off=cam.position.clone().sub(p),d=off.length();let s=Math.exp(k);
  s=THREE.MathUtils.clamp(s,Math.max(diag*0.002,0.2)/d,diag*25/d);cam.position.copy(p).addScaledVector(off,s);redraw()}
function depthOf(p){return Math.max(p.clone().sub(cam.position).dot(cam.getWorldDirection(new V3())),diag*0.01)}
function showPivot(on){const el=$('pivot');if(!on){el.style.display='none';return}const v=pivot.clone().project(cam),r=cv.getBoundingClientRect();el.style.display='block';el.style.left=(v.x+1)/2*r.width+'px';el.style.top=(1-v.y)/2*r.height+'px'}

const CUBE=136,CM=10;
function inCube(x,y){const r=cv.getBoundingClientRect(),lx=x-r.left,ly=y-r.top;return lx>r.width-CUBE-CM&&lx<r.width-CM&&ly>CM&&ly<CM+CUBE}
cv.addEventListener('contextmenu',e=>e.preventDefault());
const touches=new Map();let pinch=null;
cv.addEventListener('pointerdown',e=>{
  if(fbDown(e))return;
  cv.focus({preventScroll:true});
  if(e.button===0&&e.pointerType==='mouse'&&inCube(e.clientX,e.clientY)){cubeClick(e.clientX,e.clientY);return}
  cv.setPointerCapture(e.pointerId);tween=null;
  if(e.pointerType==='touch'){touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(touches.size===2){const [a,b]=[...touches.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),mx:(a.x+b.x)/2,my:(a.y+b.y)/2,depth:depthOf(pointAt((a.x+b.x)/2,(a.y+b.y)/2))};drag=null;return}
    if(inCube(e.clientX,e.clientY)){cubeClick(e.clientX,e.clientY);return}}
  const h=hitAt(e.clientX,e.clientY);
  const mode=e.button===2||(e.pointerType==='touch')?'orbit':'pan';
  if(mode==='orbit'){pivot=h?h.point.clone():pointAt(e.clientX,e.clientY);showPivot(true)}
  drag={mode,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,btn:e.button,depth:depthOf(h?h.point:MC),touch:e.pointerType==='touch'}
});
cv.addEventListener('pointermove',e=>{
  if(fbMove(e))return;
  if(e.pointerType==='touch'&&touches.has(e.pointerId)){touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinch&&touches.size===2){const [a,b]=[...touches.values()],d=Math.hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
      zoomAt(mx,my,-Math.log(d/pinch.d));pan(mx-pinch.mx,my-pinch.my,pinch.depth);pinch.d=d;pinch.mx=mx;pinch.my=my;return}}
  if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
    if(drag.mode==='orbit'){orbit(dx,dy);showPivot(true)}else pan(dx,dy,drag.depth);return}
  if(e.pointerType==='mouse')hoverAt(e.clientX,e.clientY)
});
function endPtr(e){
  if(fbUp(e))return;
  if(e.pointerType==='touch'){touches.delete(e.pointerId);if(touches.size<2)pinch=null}
  if(!drag)return;const moved=Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy);
  if(moved<5&&(drag.btn===0||drag.touch)&&e.type==='pointerup'){const h=hitAt(e.clientX,e.clientY);select(h?selOfComp(h.c):null)}
  drag=null;showPivot(false)}
cv.addEventListener('pointerup',endPtr);cv.addEventListener('pointercancel',endPtr);
cv.addEventListener('pointerleave',()=>{if(hov&&!drag){hov=null;paint()}});
cv.addEventListener('wheel',e=>{e.preventDefault();tween=null;const k=e.deltaMode===1?16:e.deltaMode===2?400:1;zoomAt(e.clientX,e.clientY,e.deltaY*k*(e.ctrlKey?0.01:0.0015))},{passive:false});
let hq=null;function hoverAt(x,y){if(hq)return;hq=requestAnimationFrame(()=>{hq=null;if(inCube(x,y)){cv.style.cursor='pointer';if(hov){hov=null;paint()}return}const h=hitAt(x,y),c=h?h.c:null;cv.style.cursor=c?'pointer':'default';if(c!==hov){hov=c;paint()}})}
let lastHid=[];
function vKey(){if(sel&&sel.comps.length){lastHid=sel.comps.slice();for(const c of lastHid)setShow(c,false);afterShow()}else if(lastHid.length){for(const c of lastHid)setShow(c,true);const back=lastHid;lastHid=[];afterShow();select(back.length===1?selOfComp(back[0]):{key:'v',name:'Selection',comps:back,spec:null,shared:false})}}
document.addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey||e.target.closest('input,textarea,select'))return;if(e.key==='m'||e.key==='M'){fbSetTool(FB.tool?null:'part');return}if(e.key==='Escape'&&(FB.tool||FB.card)){fbCancel();fbSetTool(null);return}if(e.key==='v'||e.key==='V')vKey();else if(e.key==='f'||e.key==='F')fit();else if(e.key==='h'||e.key==='H')home();else if(e.key==='Escape')select(null);else if(e.key==='c'||e.key==='C')toggle('ccol');else if(e.key==='p'||e.key==='P')setPanel(!panelOn);else if(e.key==='r'||e.key==='R')setRender(RM+(e.shiftKey?-1:1))});
$('fit').onclick=()=>fit();$('home').onclick=()=>home();

/* ---------- views ---------- */
function fitDist(){const r=diag/2,v=THREE.MathUtils.degToRad(cam.fov/2),h=Math.atan(Math.tan(v)*cam.aspect);return r/Math.sin(Math.min(v,h))*1.08}
function goView(dir,dist,target,upIn){
  const piv=target||(sel?selBB().getCenter(new V3()):MC.clone()),d=dist||cam.position.distanceTo(piv);dir=dir.clone().normalize();
  const up=upIn||(Math.abs(dir.y)>0.999?new V3(0,0,dir.y>0?-1:1):Y),m=new THREE.Matrix4().lookAt(dir,new V3(),up),q1=new THREE.Quaternion().setFromRotationMatrix(m);
  tween={q0:cam.quaternion.clone(),q1,p0:cam.position.clone(),piv,d0:cam.position.distanceTo(piv),d,t0:performance.now(),dur:matchMedia('(prefers-reduced-motion:reduce)').matches?1:380};redraw()}
view.addEventListener('pointermove',e=>{const r=view.getBoundingClientRect(),lx=e.clientX-r.left,ly=e.clientY-r.top,t=$('tree').getBoundingClientRect();
  $('cubeui').classList.toggle('show',lx>r.width-CUBE-CM-12&&ly<CM+CUBE+12);$('tree').classList.toggle('near',e.clientX<t.right+40&&e.clientY<t.bottom+40)});
view.addEventListener('pointerleave',()=>{$('cubeui').classList.remove('show');$('tree').classList.remove('near')});
function home(){goView(new V3(1,0.8,1.15),fitDist(),MC.clone())}
function fit(){goView(cam.getWorldDirection(new V3()).negate(),fitDist(),MC.clone())}
function stepTween(){if(!tween)return;const k=Math.min(1,(performance.now()-tween.t0)/tween.dur),s=k<.5?2*k*k:1-((-2*k+2)**2)/2,q=new THREE.Quaternion().slerpQuaternions(tween.q0,tween.q1,s);
  const goal=new V3(0,0,tween.d0+(tween.d-tween.d0)*s).applyQuaternion(q).add(tween.piv);cam.quaternion.copy(q);cam.position.lerpVectors(tween.p0,goal,s);if(k>=1)tween=null}

/* ---------- view cube (Y up, +Z front, +X right) ---------- */
const cubeScene=new THREE.Scene(),cubeCam=new THREE.OrthographicCamera(-1.32,1.32,1.32,-1.32,0.1,20);
const FACES=['Right','Left','Top','Bottom','Front','Back'],cubeMats=FACES.map(()=>new THREE.MeshBasicMaterial());
const cube=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),cubeMats);cubeScene.add(cube);
const cubeEdge=new THREE.LineSegments(new THREE.EdgesGeometry(cube.geometry),new THREE.LineBasicMaterial());cubeScene.add(cubeEdge);
const axes=new THREE.Group();cubeScene.add(axes);
function faceTex(t,bg,ink,rule){const c=document.createElement('canvas');c.width=c.height=192;const x=c.getContext('2d');x.fillStyle=bg;x.fillRect(0,0,192,192);x.strokeStyle=rule;x.lineWidth=6;x.strokeRect(3,3,186,186);
  x.fillStyle=ink;x.font='600 36px "Source Code Pro",ui-monospace,monospace';x.textAlign='center';x.textBaseline='middle';x.fillText(t.toUpperCase(),96,98);const tx=new THREE.CanvasTexture(c);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=4;return tx}
function label(t,col){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.fillStyle=col;x.font='600 40px "Source Code Pro",ui-monospace,monospace';x.textAlign='center';x.textBaseline='middle';x.fillText(t,32,34);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),depthTest:false}));s.scale.set(0.32,0.32,1);s.renderOrder=11;return s}
function buildCube(){
  const bg='#'+css('--bg').getHexString(),ink='#'+css('--ink').getHexString(),rule='#'+css('--gridc').getHexString();
  FACES.forEach((f,i)=>{cubeMats[i].map?.dispose();cubeMats[i].map=faceTex(f,bg,ink,rule);cubeMats[i].needsUpdate=true});
  cubeEdge.material.color.set(ink);
  axes.clear();const o=new V3(-0.5,-0.5,-0.5),L=1.3;
  [['X','#d81e5b',new V3(1,0,0)],['Y','#3da35d',new V3(0,1,0)],['Z','#2660a4',new V3(0,0,1)]].forEach(([t,col,d])=>{
    const g=new THREE.BufferGeometry().setFromPoints([o,o.clone().addScaledVector(d,L)]),ln=new THREE.Line(g,new THREE.LineBasicMaterial({color:col,depthTest:false}));ln.renderOrder=10;axes.add(ln);
    const s=label(t,col);s.position.copy(o).addScaledVector(d,L+0.16);axes.add(s)});
  redraw()}
function cubeClick(x,y){const r=cv.getBoundingClientRect(),lx=x-r.left-(r.width-CUBE-CM),ly=y-r.top-CM;
  ray.setFromCamera(new THREE.Vector2(lx/CUBE*2-1,-ly/CUBE*2+1),cubeCam);const h=ray.intersectObject(cube,false)[0];if(!h)return;
  const s=v=>Math.abs(v)>0.32?Math.sign(v):0,d=new V3(s(h.point.x),s(h.point.y),s(h.point.z));if(d.lengthSq()===0)return;goView(d)}

/* ---------- theme ---------- */
function tint(){const ink=css('--ink'),rule=css('--gridc');if(grid){grid.geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(grid.geometry.attributes.position.count*3).map((_,i)=>[rule.r,rule.g,rule.b][i%3]),3));grid.material.vertexColors=true;grid.material.needsUpdate=true}
  for(const c of comps)if(!sel||!sel.comps.includes(c))c.edges.material.color.copy(ink);redraw()}
function retheme(){tint();buildCube();paint()}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',retheme);
new MutationObserver(retheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

/* ---------- size & loop ---------- */
/* re-read the pixel ratio on every resize and when the window moves to another screen, so the canvas never renders at 1x on a Retina display */
function sizeAll(){const w=view.clientWidth,h=view.clientHeight;if(renderer.getPixelRatio()!==DPR())renderer.setPixelRatio(DPR());renderer.setSize(w,h,false);OUTL.resolution.set(w,h);cam.aspect=w/h;cam.updateProjectionMatrix();redraw()}
(function watchDpr(){const mq=matchMedia(`(resolution: ${window.devicePixelRatio||1}dppx)`);mq.addEventListener('change',()=>{sizeAll();watchDpr()},{once:true})})();
new ResizeObserver(sizeAll).observe(view);
function frame(){raf=0;stepTween();renderNow();if(FB.round.length)placePins();if(tween)redraw()}
function renderNow(){const w=view.clientWidth,h=view.clientHeight;
    const R=diag*0.9,dc=MC.clone().sub(cam.position).dot(cam.getWorldDirection(new V3()));
    cam.near=Math.max(diag*2e-4,dc-R);cam.far=Math.max(dc+R,cam.near+diag);cam.updateProjectionMatrix();
    if(secOn){const pr=renderer.getPixelRatio(),v=MC.clone().project(cam);HU.dpr.value=pr;HU.org.value.set((v.x+1)/2*w*pr,(v.y+1)/2*h*pr)}
    if(csDirty)bakeContact();if(shDirty&&RM===3){renderer.shadowMap.needsUpdate=true;shDirty=false}
    renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);renderer.clear(true,true,true);renderer.render(scene,cam);
    const f=cam.getWorldDirection(new V3());cubeCam.position.copy(f).multiplyScalar(-6);cubeCam.quaternion.copy(cam.quaternion);
    renderer.clearDepth();renderer.setScissorTest(true);renderer.setScissor(w-CUBE-CM,h-CUBE-CM,CUBE,CUBE);renderer.setViewport(w-CUBE-CM,h-CUBE-CM,CUBE,CUBE);
    const tm=renderer.toneMapping;renderer.toneMapping=THREE.NoToneMapping;renderer.render(cubeScene,cubeCam);renderer.toneMapping=tm;renderer.setScissorTest(false);renderer.setViewport(0,0,w,h)}

/* ---------- details panel: hidden by default, toggle, drag to resize ---------- */
const app=$('app');let panelOn=false;
const SW_MIN=300,SW_MAX=()=>Math.max(SW_MIN,Math.min(900,innerWidth*0.6));
function setW(w){w=Math.round(Math.min(SW_MAX(),Math.max(SW_MIN,w)));app.style.setProperty('--sw',w+'px');try{localStorage.setItem('caddy.sw',w)}catch(_){};return w}
try{const w=+localStorage.getItem('caddy.sw');if(w)setW(w)}catch(_){}
function setPanel(on){panelOn=on;app.classList.toggle('closed',!on);const b=$('ptg');b.setAttribute('aria-expanded',on);b.setAttribute('aria-label',on?'Hide details panel':'Show details panel');redraw()}
$('ptg').addEventListener('click',()=>setPanel(!panelOn));
$('ptg').addEventListener('pointerdown',e=>e.stopPropagation());
const grip=$('grip');
grip.addEventListener('pointerdown',e=>{e.preventDefault();grip.setPointerCapture(e.pointerId);app.classList.add('drag')});
grip.addEventListener('pointermove',e=>{if(app.classList.contains('drag'))setW(app.getBoundingClientRect().right-e.clientX)});
const endGrip=()=>app.classList.remove('drag');grip.addEventListener('pointerup',endGrip);grip.addEventListener('pointercancel',endGrip);
grip.addEventListener('keydown',e=>{const cur=$('side').getBoundingClientRect().width;if(e.key==='ArrowLeft'){setW(cur+20);e.preventDefault()}else if(e.key==='ArrowRight'){setW(cur-20);e.preventDefault()}});

/* ---------- feedback rounds ----------
   Collect a round of notes, then paste it into the Claude thread in one go.
   Each note: pick a Part, or draw a Rectangle, Ellipse or Lasso area; the viewer snapshots the view with the
   selection marked; draw on it, paste/drop/attach photos (e.g. from the annotation tool) and type the note.
   Notes show as numbered pins on the model and in the round list. On a Claude artifact that declares
   {db:{},assets:{}} every note, photo and the panel settings are saved on the artifact as you go, so Claude
   reads them straight from the thread (collection "notes", doc "state/view") and marks notes done.
   Elsewhere they are kept in this browser.
   "Copy sheet" puts one image with every snapshot and note on the clipboard; "Copy text" puts the notes
   with parts, 3D points, camera and version as text. Paste both into the thread with your message.
   "Save" downloads the image if the clipboard is blocked. */
const FB={tool:null,drag:null,sel:null,card:false,shot:null,pen:false,imgs:[],edit:-1,round:[],listOpen:false};
const RKEY='caddy.round.'+(MODEL.name||'model');
try{FB.round=JSON.parse(localStorage.getItem(RKEY)||'[]')}catch(_){FB.round=[]}
const saveRound=()=>{if(SY.live)return;try{localStorage.setItem(RKEY,JSON.stringify(FB.round))}catch(_){/* quota: keep in memory */}};
const isDone=it=>it.status==='done',nid=()=>'n'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
for(const it of FB.round){if(!it.id)it.id=nid();if(!it.created)it.created=Date.now();if(!it.status)it.status='open'}
/* artifact sync: db + assets when the page runs as a Claude artifact that declares them */
const SY={db:null,as:null,live:false,stateKey:'',stateT:0};
function dataBlob(u){const i=u.indexOf(','),bin=atob(u.slice(i+1)),a=new Uint8Array(bin.length);for(let k=0;k<bin.length;k++)a[k]=bin.charCodeAt(k);return new Blob([a],{type:u.slice(5,u.indexOf(';'))})}
async function upl(u){if(!u||!u.startsWith('data:')||!SY.as)return u;const r=await SY.as.upload(dataBlob(u));return '/_blob/'+r.id}
function syncMsg(t){flMsg(t)}
async function syncPut(it){if(!SY.live)return;try{const shot=await upl(it.shot),imgs=[];for(const u of it.imgs)imgs.push(await upl(u));it.shot=shot;it.imgs=imgs;
    const d={...it};delete d.poly;delete d.at;delete d.n;await SY.db.doc('notes/'+it.id).set(d)}catch(e){syncMsg('Could not save to the model: '+(e&&e.message||e))}}
async function syncDel(it){if(!SY.live||!it||!it.id)return;try{await SY.db.doc('notes/'+it.id).delete();if(SY.as)for(const u of [it.shot,...(it.imgs||[])])if(typeof u==='string'&&u.startsWith('/_blob/'))await SY.as.delete(u.slice(7)).catch(()=>{})}catch(e){syncMsg('Could not delete: '+(e&&e.message||e))}}
function viewState(){return {ver:LAST?LAST.v:'',params:JSON.parse(JSON.stringify(P)),preset:PS.active,presetName:pName(PS.active),presetChanged:pMod(),render:RM,section:secOn?{id:secOn.id,offset:+secOff.toFixed(3),flip:secFlip}:null,hidden:comps.map((c,i)=>c.show?-1:i).filter(i=>i>=0),hiddenParts:comps.filter(c=>!c.show).map(c=>c.name)}}
function applyState(st){if(!st)return;const same=st.ver===(LAST?LAST.v:'');
  if(same&&st.params)for(const id in st.params)if(P[id])for(const k in st.params[id]){const c=MODEL.components.find(c=>c.id===id),pr=c&&c.params.find(p=>isPrm(p)&&p.key===k);if(pr){const v=prmClean(pr,st.params[id][k]);if(v!==undefined)P[id][k]=v}}
  if(same&&st.preset&&typeof st.preset==='string'){const k=st.preset.startsWith('b:')||st.preset.startsWith('u:')?st.preset:'';if(k){PS.active=k;PS.snap=st.presetChanged?'~':pState()}}
  if(same)rebuild();
  if(st.render!=null)setRender(+st.render);
  if(same&&Array.isArray(st.hidden)){for(const i of st.hidden)if(comps[i])setShow(comps[i],false);afterShow()}
  const sc=st.section&&SECS.find(s=>s.id===st.section.id);if(sc){setSection(sc);secOff=+st.section.offset||0;secFlip=!!st.section.flip;applySection();renderSecCtl()}
  SY.stateKey=JSON.stringify(viewState());refreshPrms();renderPresets()}
function stateTick(){if(!SY.live)return;const st=viewState(),k=JSON.stringify(st);if(k===SY.stateKey)return;SY.stateKey=k;
  SY.db.doc('state/view').set({...st,camera:camInfo(),model:MODEL.name,updated:Date.now()}).catch(()=>{})}
async function syncStart(){const C=window.claude;if(!C||!C.use)return;let db=null;try{db=await C.use('db')}catch(_){}if(!db)return;
  SY.db=db;try{SY.as=await C.use('assets')}catch(_){}presetsLive(db);
  try{const s=await db.doc('state/view').get();if(s.exists)applyState(s.data())}catch(_){}
  let first=true;
  db.collection('notes').orderBy('created').onSnapshot(async q=>{if(first&&q.metadata&&q.metadata.fromCache&&!q.docs.length)return;
    const was=SY.live;SY.live=true;
    if(first){first=false;const have=new Set(q.docs.map(d=>d.id)),pending=FB.round.filter(it=>!have.has(it.id));
      if(pending.length){for(const it of pending)await syncPut(it);try{localStorage.removeItem(RKEY)}catch(_){};return}
      try{localStorage.removeItem(RKEY)}catch(_){}}
    if(FB.card&&FB.edit>=0)return;
    FB.round=q.docs.map(d=>({...d.data(),id:d.id}));fbBadge();placePins();if(FB.listOpen)fbList(true);if(!was)fbList(FB.listOpen)},()=>{});
  setInterval(stateTick,2000)}
const FBT=[['part','Click a part or drag a box','<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M2.5 5 8 2l5.5 3v6L8 14l-5.5-3zM2.5 5 8 8l5.5-3M8 8v6"/></svg>'],
  ['ellipse','Drag an ellipse','<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2 1.6"><ellipse cx="8" cy="8" rx="5.8" ry="4.6"/></svg>'],
  ['lasso','Draw a lasso','<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M4 11.5C1.5 10 1.8 4.5 7 3.4s8 1.6 6.8 4.6S7.5 11.6 5.6 11c-1.4-.4-1.9 1.2-.7 2.6"/></svg>']];
const X_ICON='<svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.3"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg>';
function fbMenu(on){const m=$('fbmenu');m.classList.toggle('show',on);$('fbb').setAttribute('aria-expanded',on);
  if(on)m.innerHTML=FBT.map(([k,n,ic])=>`<button role="menuitemradio" aria-checked="${FB.tool===k}" data-fbt="${k}" class="${FB.tool===k?'on':''}" title="${n}" aria-label="${n}">${ic}</button>`).join('')+
    `<button data-fbt="list" class="rd${FB.listOpen?' on':''}" title="Round" aria-label="Round, ${FB.round.length} notes"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M5.5 4h8M5.5 8h8M5.5 12h8"/><path d="M2.5 4h.5M2.5 8h.5M2.5 12h.5" stroke-width="2"/></svg>${FB.round.length}</button>`}
function fbBadge(){const b=$('fbb'),n=FB.round.filter(it=>!isDone(it)).length;b.dataset.n=n?String(n):''}
function fbSetTool(t){FB.tool=t;view.classList.toggle('fbmode',!!t);$('fbb').classList.toggle('on',!!t);fbMenu(false);if(!t)fbShape(null)}
$('fbb').addEventListener('click',()=>{const open=$('fbmenu').classList.contains('show');if(FB.tool&&!open){fbSetTool(null);return}fbMenu(!open)});
$('fbmenu').addEventListener('click',e=>{const b=e.target.closest('[data-fbt]');if(!b)return;if(b.dataset.fbt==='list'){fbMenu(false);fbList(!FB.listOpen);return}fbSetTool(b.dataset.fbt)});
for(const id of ['fbmenu','fbcard','fbb','fblist'])$(id).addEventListener('pointerdown',e=>e.stopPropagation());
document.addEventListener('pointerdown',e=>{if($('fbmenu').classList.contains('show')&&!e.target.closest('#fbmenu,#fbb'))fbMenu(false)});
const local=e=>{const r=cv.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
function shapePts(d=FB.drag){if(!d)return null;const [x0,y0]=d.a,[x1,y1]=d.b;
  if(d.tool==='rect'||d.tool==='part')return [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
  if(d.tool==='ellipse'){const cx=(x0+x1)/2,cy=(y0+y1)/2,rx=Math.abs(x1-x0)/2,ry=Math.abs(y1-y0)/2,o=[];for(let k=0;k<48;k++){const t=k/48*Math.PI*2;o.push([cx+rx*Math.cos(t),cy+ry*Math.sin(t)])}return o}
  return d.pts}
function fbShape(pts){$('fbsvg').innerHTML=pts&&pts.length>2?`<path d="M${pts.map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L')}Z"/>`:''}
function fbDown(e){if(!FB.tool||e.button!==0)return false;if(inCube(e.clientX,e.clientY))return false;
  cv.setPointerCapture(e.pointerId);const p=local(e);FB.drag={tool:FB.tool,a:p,b:p,pts:[p],sx:e.clientX,sy:e.clientY};fbCloseCard();return true}
function fbMove(e){if(!FB.drag)return false;const p=local(e);FB.drag.b=p;if(FB.drag.tool==='lasso'){const l=FB.drag.pts[FB.drag.pts.length-1];if(Math.hypot(p[0]-l[0],p[1]-l[1])>3)FB.drag.pts.push(p)}
  const d=FB.drag;fbShape(Math.hypot(e.clientX-d.sx,e.clientY-d.sy)<6?null:shapePts());return true}
function inPoly(x,y,P){let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const [xi,yi]=P[i],[xj,yj]=P[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)c=!c}return c}
function fbUp(e){if(!FB.drag)return false;const d=FB.drag;FB.drag=null;const r=cv.getBoundingClientRect();
  const moved=Math.hypot(e.clientX-d.sx,e.clientY-d.sy);
  if(moved<6){const h=hitAt(e.clientX,e.clientY);fbShape(null);if(!h)return true;select(selOfComp(h.c));
    fbTarget({kind:'part',parts:[h.c],point:h.point.clone(),poly:null,at:[e.clientX-r.left,e.clientY-r.top]});return true}
  const P=shapePts(d);if(!P||P.length<3){fbShape(null);return true}
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const [x,y] of P){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}
  const cnt=new Map(),acc=new V3();let n=0;const N=14;
  for(let i=0;i<=N;i++)for(let j=0;j<=N;j++){const x=x0+(x1-x0)*i/N,y=y0+(y1-y0)*j/N;if(!inPoly(x,y,P))continue;const h=hitAt(x+r.left,y+r.top);if(!h)continue;cnt.set(h.c,(cnt.get(h.c)||0)+1);acc.add(h.point);n++}
  if(!n){fbShape(null);return true}
  const parts=[...cnt.entries()].sort((a,b)=>b[1]-a[1]).map(x=>x[0]);acc.divideScalar(n);
  if(parts.length===1)select(selOfComp(parts[0]));else select({key:'fb',name:'Selection',comps:parts,spec:null,shared:false});
  fbTarget({kind:'area',parts,point:acc,poly:P,at:[x1,(y0+y1)/2]});return true}
const f1=v=>(Math.round(v*10)/10).toString();
function partNames(names){const nm=[...new Set(names)];return nm.length>3?nm.slice(0,3).join(', ')+` +${nm.length-3}`:nm.join(', ')}
async function snapshot(t){const pr=renderer.getPixelRatio(),W=cv.width,H=cv.height,k=Math.min(1,1400/W);
  const c=document.createElement('canvas');c.width=Math.round(W*k);c.height=Math.round(H*k);const x=c.getContext('2d');
  x.fillStyle=getComputedStyle(view).backgroundColor;x.fillRect(0,0,c.width,c.height);
  /* copy the frame in the same task it was drawn in, before the browser clears the WebGL buffer */
  /* an area shot shows only the dashed outline: the red part highlight would hide it */
  const keep=[sel,hov];if(t.poly){sel=hov=null;paint()}
  box.visible=false;renderNow();x.drawImage(cv,0,0,c.width,c.height);if(t.poly){[sel,hov]=keep;paint()}box.visible=!!sel&&TG.box;redraw();
  const s=pr*k;x.strokeStyle='#b2401f';x.lineWidth=Math.max(2,2*s);x.setLineDash([8*s,6*s]);
  if(t.poly){x.beginPath();t.poly.forEach(([px,py],i)=>i?x.lineTo(px*s,py*s):x.moveTo(px*s,py*s));x.closePath();x.stroke()}
  else{const v=t.point.clone().project(cam),px=(v.x+1)/2*c.width,py=(1-v.y)/2*c.height;x.setLineDash([]);x.beginPath();x.arc(px,py,14*s,0,Math.PI*2);x.stroke()}
  return c}
function camInfo(){const t=cam.position.clone().add(cam.getWorldDirection(new V3()).multiplyScalar(cam.position.distanceTo(MC)));return {pos:[cam.position.x,cam.position.y,cam.position.z].map(f1),look:[t.x,t.y,t.z].map(f1)}}
async function fbTarget(t){FB.sel={kind:t.kind,parts:t.parts.map(c=>c.name),point:[t.point.x,t.point.y,t.point.z].map(f1),poly:t.poly,at:t.at,
    cam:camInfo(),section:secOn?`${secOn.axis.toUpperCase()} ${f1(secPos(secOn))}`:'',render:RM};
  FB.imgs=[];FB.pen=false;FB.edit=-1;FB.shot=await snapshot(t);fbOpenCard('')}
function fbOpenCard(note){const t=FB.sel,el=$('fbcard'),r=view.getBoundingClientRect();FB.card=true;
  el.innerHTML=`<header><b></b><button data-fx="close" title="Cancel (Esc)" aria-label="Cancel">${X_ICON}</button></header>
  <div class="shot"></div><div class="att" hidden></div>
  <div class="tools"><button data-fx="pen" title="Draw on the snapshot" aria-label="Draw on the snapshot"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M3 13l1-3.5 7-7 2.5 2.5-7 7zM9.5 4l2.5 2.5"/></svg></button><button data-fx="clear" title="Clear drawing" aria-label="Clear drawing"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.7 9h5.6l.7-9"/></svg></button><button data-fx="file" title="Attach a photo (or paste / drop one)" aria-label="Attach a photo"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2" y="3" width="12" height="10"/><circle cx="6" cy="6.5" r="1.2"/><path d="M2.5 12l4-4 3 3 2-2 2.5 2.5"/></svg></button><span>Paste or drop a photo</span></div>
  <textarea rows="3" placeholder="What should change here?" aria-label="Note"></textarea>
  <div class="go"><p></p><button class="pri" data-fx="add">${FB.edit>=0?'Save':'Add to round'}</button></div><input type="file" accept="image/*" hidden multiple>`;
  el.querySelector('header b').textContent=`${FB.edit>=0?'#'+(FB.edit+1)+' · ':''}${partNames(t.parts)} · ${t.kind}`;
  el.querySelector('textarea').value=note||'';
  el.querySelector('.shot').append(FB.shot);for(const u of FB.imgs)showAtt(u);
  const cw=300;el.style.left=Math.min(r.width-cw-10,Math.max(10,t.at[0]+16))+'px';
  el.classList.add('show');const ch=el.offsetHeight;el.style.top=Math.max(10,Math.min(r.height-ch-50,t.at[1]-ch/2))+'px';
  el.querySelector('.go p').textContent=`${FB.round.length} in this round`;penWire(FB.shot);el.querySelector('textarea').focus({preventScroll:true})}
function fbCloseCard(){FB.card=false;FB.pen=false;$('fbcard').classList.remove('show')}
function fbCancel(){fbCloseCard();fbShape(null)}
function penWire(c){const x=c.getContext('2d');let on=false,last=null;
  const pt=e=>{const b=c.getBoundingClientRect();return [(e.clientX-b.left)*c.width/b.width,(e.clientY-b.top)*c.height/b.height]};
  c.onpointerdown=e=>{if(!FB.pen)return;on=true;last=pt(e);c.setPointerCapture(e.pointerId)};
  c.onpointermove=e=>{if(!on)return;const p=pt(e);x.strokeStyle='#d81e5b';x.lineWidth=Math.max(3,c.width/300);x.lineCap='round';x.setLineDash([]);x.beginPath();x.moveTo(...last);x.lineTo(...p);x.stroke();last=p};
  c.onpointerup=c.onpointercancel=()=>{on=false}}
const toJpeg=(c,q=0.86)=>c.toDataURL('image/jpeg',q);
async function fileToUrl(file){const im=new Image();im.src=URL.createObjectURL(file);await im.decode();const k=Math.min(1,1400/Math.max(im.width,im.height));
  const c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);return toJpeg(c)}
function showAtt(u){const a=$('fbcard').querySelector('.att');a.hidden=false;const im=document.createElement('img');im.alt='Attached photo';im.src=u;a.append(im)}
async function addImg(file){if(!file||!/^image\//.test(file.type))return;const u=await fileToUrl(file);FB.imgs.push(u);showAtt(u)}
$('fbcard').addEventListener('click',async e=>{const b=e.target.closest('[data-fx]');if(!b)return;const f=b.dataset.fx,el=$('fbcard');
  if(f==='close')fbCancel();
  else if(f==='pen'){FB.pen=!FB.pen;b.classList.toggle('on',FB.pen);FB.shot.classList.toggle('pen',FB.pen)}
  else if(f==='clear'){if(FB.edit>=0&&FB.sel.shot0){const im=new Image();im.src=FB.sel.shot0;await im.decode();FB.shot.getContext('2d').drawImage(im,0,0)}else{const n=await snapshot({point:new V3(...FB.sel.point.map(Number)),poly:FB.sel.poly});FB.shot.getContext('2d').drawImage(n,0,0)}}
  else if(f==='file')el.querySelector('input[type=file]').click();
  else if(f==='add'){const note=el.querySelector('textarea').value.trim();const old=FB.edit>=0?FB.round[FB.edit]:null;
    const item={...FB.sel,note,shot:toJpeg(FB.shot),imgs:FB.imgs.slice(),model:MODEL.name,ver:LAST?LAST.v:'',id:old&&old.id||nid(),created:old&&old.created||Date.now(),status:'open',reply:''};delete item.shot0;
    if(old)FB.round[FB.edit]=item;else FB.round.push(item);saveRound();fbBadge();fbCancel();fbList(true);placePins();syncPut(item)}});
$('fbcard').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();$('fbcard').querySelector('[data-fx=add]').click()}});
$('fbcard').addEventListener('change',e=>{if(e.target.type==='file')for(const f of e.target.files)addImg(f)});
document.addEventListener('paste',e=>{if(!FB.card)return;for(const it of e.clipboardData.items)if(it.type.startsWith('image/')){e.preventDefault();addImg(it.getAsFile())}});
$('fbcard').addEventListener('dragover',e=>e.preventDefault());$('fbcard').addEventListener('drop',e=>{e.preventDefault();for(const f of e.dataTransfer.files)addImg(f)});
/* round list */
function fbList(on){FB.listOpen=on;view.classList.toggle('fbon',on);const el=$('fblist');el.classList.toggle('show',on);if(!on)return;
  const R=FB.round,open=R.filter(it=>!isDone(it)).length,done=R.length-open;
  el.innerHTML=`<header><b>Round · ${open} open${done?` · ${done} done`:''}</b><button data-fl="close" title="Close" aria-label="Close">${X_ICON}</button></header>
  <ol>${R.map((it,i)=>`<li class="${isDone(it)?'done':''}"><button data-fl="edit" data-i="${i}" class="it"><i>${isDone(it)?'✓':i+1}</i><span><b></b><em></em></span></button><button data-fl="del" data-i="${i}" title="Remove" aria-label="Remove note ${i+1}">${X_ICON}</button></li>`).join('')}</ol>
  ${R.length?'':'<p class="m">Pick a selection tool and add notes. They stay here until you clear them.</p>'}
  <div class="go"><button data-fl="save" title="Save the sheet as a PNG" ${open?'':'disabled'}><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10"/></svg>Save</button><button data-fl="sheet" class="pri" title="Copy the sheet to paste in the thread" ${open?'':'disabled'}><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="5.5" y="5.5" width="8" height="8"/><path d="M10.5 3V2.5h-8v8H3"/></svg>Copy</button><button data-fl="clear" title="${done?'Clear done notes':'Clear all notes'}" ${R.length?'':'disabled'}><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.7 9h5.6l.7-9"/></svg>Clear</button></div><p class="msg"></p>`;
  el.querySelectorAll('li').forEach((li,i)=>{const it=R[i];li.querySelector('b').textContent=`${partNames(it.parts)} · ${it.kind}`;li.querySelector('em').textContent=isDone(it)&&it.reply?'Claude: '+it.reply:(it.note||'(no note)')})}
function flMsg(t){const p=$('fblist').querySelector('.msg');if(p)p.textContent=t}
$('fblist').addEventListener('click',async e=>{const b=e.target.closest('[data-fl]');if(!b)return;const f=b.dataset.fl,i=+b.dataset.i;
  if(f==='close')fbList(false);
  else if(f==='del'){const [it]=FB.round.splice(i,1);saveRound();fbBadge();fbList(true);placePins();syncDel(it)}
  else if(f==='edit'){const it=FB.round[i];FB.sel={...it,shot0:it.shot};FB.edit=i;FB.imgs=it.imgs.slice();const im=new Image();im.src=it.shot;await im.decode();
    const c=document.createElement('canvas');c.width=im.width;c.height=im.height;c.getContext('2d').drawImage(im,0,0);FB.shot=c;
    const p=pinXY(it.point);FB.sel.at=p?[p.x,p.y]:[200,200];fbOpenCard(it.note)}
  else if(f==='sheet'){flMsg('Building sheet…');const c=await roundSheet();const blob=await new Promise(r=>c.toBlob(r,'image/png'));
    try{await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);flMsg('Sheet copied. Paste it in the thread.')}catch(_){flMsg('Clipboard blocked here. Use Save.')}}
  else if(f==='save'){const c=await roundSheet();const blob=await new Promise(r=>c.toBlob(r,'image/png'));const name=`${(MODEL.name||'model').replace(/[^\w-]+/g,'-')}-feedback-${LAST?LAST.v:''}.png`;
    const dl=window.claude&&window.claude.use?await window.claude.use('downloads').catch(()=>null):null;
    try{if(dl&&dl.save)await dl.save({filename:name,data:blob});else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click()}flMsg('Saved '+name)}catch(_){flMsg('Download blocked here.')}}
  else if(f==='clear'){const done=FB.round.some(isDone);if(!done&&!b.dataset.sure){b.dataset.sure='1';b.lastChild.textContent='Sure?';flMsg('Click again to clear all notes.');return}
    const old=FB.round.filter(it=>!done||isDone(it));FB.round=FB.round.filter(it=>done&&!isDone(it));saveRound();fbBadge();fbList(true);placePins();old.forEach(syncDel);if(done)flMsg('Done notes cleared.')}});
const openItems=()=>FB.round.map((it,i)=>({...it,n:i+1})).filter(it=>!isDone(it));
function wrap(x,t,w){const words=String(t).split(/\s+/),out=[];let l='';for(const wd of words){const tt=l?l+' '+wd:wd;if(x.measureText(tt).width>w&&l){out.push(l);l=wd}else l=tt}if(l)out.push(l);return out}
async function roundSheet(){const R=openItems(),cols=R.length>1?2:1,W=cols===2?1800:1000,pad=28,cw=(W-pad*(cols+1))/cols,font='"Source Code Pro",ui-monospace,monospace';
  const load=u=>new Promise(r=>{const im=new Image();im.onload=()=>r(im);im.onerror=()=>r(null);im.src=u});
  const items=[];for(const it of R){const shot=await load(it.shot),ph=[];for(const u of it.imgs){const p=await load(u);if(p)ph.push(p)}items.push({it,shot,ph})}
  const m=document.createElement('canvas').getContext('2d');m.font=`22px ${font}`;
  const hOf=o=>{const sh=o.shot?cw*o.shot.height/o.shot.width:0,ph=o.ph.length?Math.min(220,cw/Math.max(1,o.ph.length)*0.75):0,lines=wrap(m,o.it.note||'(no note)',cw-20).length;return 44+sh+(ph?ph+10:0)+lines*30+24};
  const rows=[];for(let i=0;i<items.length;i+=cols)rows.push(items.slice(i,i+cols));
  const rh=rows.map(r=>Math.max(...r.map(hOf))),H=90+rh.reduce((a,b)=>a+b+pad,0)+pad;
  const c=document.createElement('canvas');c.width=W;c.height=Math.ceil(H);const x=c.getContext('2d');
  x.fillStyle='#f2efe7';x.fillRect(0,0,W,H);x.fillStyle='#1a1814';x.font=`600 30px ${font}`;x.fillText(`${(MODEL.name||'Model').toUpperCase()} · ${LAST?LAST.v:''} · FEEDBACK`,pad,56);
  x.font=`20px ${font}`;x.fillStyle='#8a8375';x.fillText(`${R.length} note${R.length===1?'':'s'} · ${new Date().toISOString().slice(0,10)}`,pad,82);
  let y=90+pad;
  rows.forEach((row,ri)=>{row.forEach((o,ci)=>{const x0=pad+ci*(cw+pad);let yy=y;const n=o.it.n;
    x.strokeStyle='rgba(26,24,20,.45)';x.lineWidth=1;x.strokeRect(x0+.5,yy+.5,cw-1,rh[ri]-1);
    x.fillStyle='#b2401f';x.fillRect(x0,yy,44,44);x.fillStyle='#fff';x.font=`600 24px ${font}`;x.textAlign='center';x.fillText(String(n),x0+22,yy+31);x.textAlign='left';
    x.fillStyle='#1a1814';x.font=`500 21px ${font}`;const ttl=`${partNames(o.it.parts)} · ${o.it.kind}`.toUpperCase();x.fillText(wrap(x,ttl,cw-70)[0],x0+56,yy+29);yy+=44;
    if(o.shot){const sh=cw*o.shot.height/o.shot.width;x.drawImage(o.shot,x0,yy,cw,sh);yy+=sh}
    if(o.ph.length){const ph=Math.min(220,cw/o.ph.length*0.75);let px=x0+10;yy+=10;for(const p of o.ph){const pw=ph*p.width/p.height;x.drawImage(p,px,yy,Math.min(pw,cw-20),ph);px+=Math.min(pw,cw-20)+10}yy+=ph}
    x.fillStyle='#1a1814';x.font=`22px ${font}`;yy+=30;for(const l of wrap(x,o.it.note||'(no note)',cw-20)){x.fillText(l,x0+10,yy);yy+=30}});
    y+=rh[ri]+pad});
  return c}
/* numbered pins on the model */
function pinXY(p){const v=new V3(...p.map(Number)).project(cam);if(v.z>1||v.z<-1||Math.abs(v.x)>1.02||Math.abs(v.y)>1.02)return null;return {x:(v.x+1)/2*view.clientWidth,y:(1-v.y)/2*view.clientHeight}}
function placePins(){const el=$('pins'),key=FB.round.map(it=>(it.id||'')+(isDone(it)?'d':'')).join();if(el.dataset.k!==key||el.childElementCount!==FB.round.length){el.dataset.k=key;el.innerHTML=FB.round.map((it,i)=>`<button data-pin="${i}" class="${isDone(it)?'done':''}" title="Note ${i+1}${isDone(it)?' (done)':''}" aria-label="Note ${i+1}">${isDone(it)?'✓':i+1}</button>`).join('')}
  FB.round.forEach((it,i)=>{const b=el.children[i],p=pinXY(it.point);b.style.display=p?'':'none';if(p){b.style.left=p.x+'px';b.style.top=p.y+'px'}})}
$('pins').addEventListener('click',e=>{const b=e.target.closest('[data-pin]');if(!b)return;fbList(true);const li=$('fblist').querySelectorAll('li')[+b.dataset.pin];if(li){li.scrollIntoView({block:'nearest'});li.classList.add('hl');setTimeout(()=>li.classList.remove('hl'),900)}});
fbBadge();

/* ---------- start ---------- */
rebuild();renderSecs();renderConfig();renderPresets();renderExport();select(null);retheme();setRender(RM);
cam.position.copy(MC).add(new V3(1,0.8,1.15).normalize().multiplyScalar(fitDist()));cam.lookAt(MC);
$('load').remove();redraw();
syncStart();
document.fonts.load('600 30px "Source Code Pro"').then(buildCube).catch(()=>{});

}
