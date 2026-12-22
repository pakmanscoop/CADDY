/* The 3D view: the A1's plate, the model with its faces, and the sliced toolpaths.
   Navigation follows the CADDY viewer (left drag pans, right drag orbits about the point under the cursor,
   the wheel zooms toward it, the cube turns to a view), with Z up as on the printer.
   Nothing renders unless redraw() is called. Slider moves, feature toggles, face states and sections only
   change a uniform, a draw count or one texel: no geometry is rebuilt and no material recompiled. */
import * as THREE from 'three';

const V3=THREE.Vector3,Q=THREE.Quaternion,UP=new V3(0,0,1),CUBE=136,CM=10;
export const FEATURE_COLOURS=['#e3b505','#7b4fbf','#17a2a2','#2660a4','#d81e5b','#3da35d','#b2401f','#8a8375'];
const hex=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];

const MODEL_VS=`attribute float fid;flat varying float vF;varying vec3 vView;varying vec3 vWorld;
void main(){vec4 w=modelMatrix*vec4(position,1.);vWorld=w.xyz;vec4 mv=viewMatrix*w;vView=mv.xyz;vF=fid;gl_Position=projectionMatrix*mv;}`;
const MODEL_FS=`precision highp float;precision highp sampler2D;
uniform sampler2D uState;uniform vec3 uBase;uniform vec3 uAcc;uniform float uGhost;uniform vec4 uClip;
flat varying float vF;varying vec3 vView;varying vec3 vWorld;
void main(){
  if(dot(vWorld,uClip.xyz)>uClip.w)discard;
  int f=int(vF+.5);vec4 s=texelFetch(uState,ivec2(f%1024,f/1024),0);
  if(uGhost>.5&&s.b<.5&&s.g<.5)discard;
  vec3 n=normalize(cross(dFdx(vView),dFdy(vView)));float l=.6+.4*abs(n.z);
  vec3 c=uBase;
  if(s.r>.5){float h=step(.5,fract((gl_FragCoord.x+gl_FragCoord.y)/9.));c=mix(uBase,uAcc,.5+.35*h);}
  if(s.b>.5)c=mix(c,uAcc,.45);
  c*=l;if(s.g>.5)c+=.07;if(!gl_FrontFacing)c*=.62;
  gl_FragColor=vec4(c,uGhost>.5?.28:1.);}`;
/* One instance per extrusion move: a bead from (x0,y0) to (x1,y1), w wide, h tall, top at z. Twelve corners per
   bead and no normals: the fragment shader takes the facet's direction from the surface itself. */
const PATH_VS=`attribute vec4 iA;attribute vec3 iB;attribute float iF;
uniform vec3 uCol[8];uniform float uVis[8];uniform float uZmin;uniform float uTop;
varying vec3 vCol;varying vec3 vWorld;
void main(){
  int f=int(iF+.5);vec2 d=iA.zw-iA.xy;float L=length(d);vec2 u=L>1e-6?d/L:vec2(1.,0.);vec2 v=vec2(-u.y,u.x);
  float e=.35*iB.y;
  vec3 p=vec3(iA.xy+u*(position.x*(L+e)-.5*e)+v*(position.y*iB.y),iB.x+position.z*iB.z);
  vec3 c=uCol[f];if(abs(iB.x-uTop)<1e-3)c=mix(c,vec3(1.),.22);
  vCol=c;vWorld=p;
  gl_Position=(uVis[f]<.5||iB.x<uZmin)?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);}`;
const PATH_FS=`precision highp float;uniform vec4 uClip;varying vec3 vCol;varying vec3 vWorld;
void main(){if(dot(vWorld,uClip.xyz)>uClip.w)discard;
  vec3 n=normalize(cross(dFdx(vWorld),dFdy(vWorld)));if(dot(n,cameraPosition-vWorld)<0.)n=-n;
  float l=.5+.5*max(dot(n,normalize(vec3(.32,-.48,.82))),0.)+.12*max(n.z,0.);
  gl_FragColor=vec4(vCol*l,1.);}`;

/* The bead: x 0..1 along the move, y across (-.5..+.5), z from 0 (top) to -1 (bottom), with slanted shoulders.
   The underside is left out (it lies on the layer below). */
function beadGeometry(){
  const ring=[[-.3,0],[.3,0],[.5,-.5],[.3,-1],[-.3,-1],[-.5,-.5]],p=[],ix=[];
  for(const x of [0,1])for(const r of ring)p.push(x,r[0],r[1]);
  for(const i of [0,1,2,4,5]){const j=(i+1)%6;ix.push(i,6+i,6+j,i,6+j,j)}                 /* top, shoulders and sides */
  for(let i=1;i<5;i++)ix.push(0,i+1,i,6,6+i,6+i+1);                                        /* the two ends */
  const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);return g}

export function createViewport(view,{bed=[256,256,256],zone=null,onPick,onHover}={}){
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true}),cv=renderer.domElement;
  cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;outline:none;touch-action:none';cv.tabIndex=0;cv.setAttribute('aria-label','3D view');view.prepend(cv);
  const pivotEl=document.createElement('div');pivotEl.style.cssText='position:absolute;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;border-radius:50%;background:var(--acc);pointer-events:none;display:none';view.appendChild(pivotEl);
  const probe=document.createElement('i');probe.style.display='none';view.appendChild(probe);
  const css=v=>{probe.style.color=`var(${v})`;const m=getComputedStyle(probe).color.match(/[\d.]+/g)||[0,0,0];return [m[0]/255,m[1]/255,m[2]/255]};
  const col=a=>new THREE.Color().setRGB(a[0],a[1],a[2],THREE.SRGBColorSpace);
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(30,1,1,5000);cam.up.copy(UP);
  const DPR=()=>Math.min(window.devicePixelRatio||1,2);
  let raf=0;const redraw=()=>{if(!raf)raf=requestAnimationFrame(frame)};

  /* ---------- plate ---------- */
  const plate=new THREE.Group();scene.add(plate);
  const bedC=new V3(bed[0]/2,bed[1]/2,0),bedDiag=Math.hypot(bed[0],bed[1]);
  const lines=(pts,dashed)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    const l=new THREE.LineSegments(g,dashed?new THREE.LineDashedMaterial({dashSize:3,gapSize:2,transparent:true}):new THREE.LineBasicMaterial({transparent:true}));if(dashed)l.computeLineDistances();return l};
  const fine=[],coarse=[];
  for(let x=0;x<=bed[0]+1e-6;x+=8){(x%64===0?coarse:fine).push(x,0,0,x,bed[1],0)}
  for(let y=0;y<=bed[1]+1e-6;y+=8){(y%64===0?coarse:fine).push(0,y,0,bed[0],y,0)}
  const gFine=lines(fine),gCoarse=lines(coarse),rim=lines([0,0,0,bed[0],0,0,bed[0],0,0,bed[0],bed[1],0,bed[0],bed[1],0,0,bed[1],0,0,bed[1],0,0,0,0]);
  const H=bed[2],vol=lines([0,0,0,0,0,H,bed[0],0,0,bed[0],0,H,bed[0],bed[1],0,bed[0],bed[1],H,0,bed[1],0,0,bed[1],H,0,0,H,bed[0],0,H,bed[0],0,H,bed[0],bed[1],H,bed[0],bed[1],H,0,bed[1],H,0,bed[1],H,0,0,H],true);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(bed[0],bed[1]),new THREE.MeshBasicMaterial({transparent:true,opacity:.5,depthWrite:false,side:THREE.DoubleSide}));floor.position.set(bed[0]/2,bed[1]/2,-0.03);floor.renderOrder=-2;
  const ax=[[1,0,0,'#d81e5b'],[0,1,0,'#3da35d'],[0,0,1,'#2660a4']].map(([x,y,z,c])=>{const l=lines([0,0,0,x*24,y*24,z*24]);l.material.color=col(hex(c));l.material.depthTest=false;l.renderOrder=5;return l});
  plate.add(floor,gFine,gCoarse,rim,vol,...ax);
  let zoneL=null;if(zone){const {x0,y0,x1,y1}=zone;zoneL=lines([x0,y0,0,x1,y0,0,x1,y0,0,x1,y1,0,x1,y1,0,x0,y1,0,x0,y1,0,x0,y0,0,x0,y0,0,x1,y1,0,x1,y0,0,x0,y1,0],true);plate.add(zoneL)}

  /* ---------- model ---------- */
  const clip=new THREE.Vector4(0,0,0,1e9);
  const stateTex=new THREE.DataTexture(new Uint8Array(4*1024),1024,1,THREE.RGBAFormat);stateTex.needsUpdate=true;
  const MU={uState:{value:stateTex},uBase:{value:new V3()},uAcc:{value:new V3()},uGhost:{value:0},uClip:{value:clip}};
  const modelMat=new THREE.ShaderMaterial({vertexShader:MODEL_VS,fragmentShader:MODEL_FS,uniforms:MU,side:THREE.DoubleSide});
  const ghostMat=new THREE.ShaderMaterial({vertexShader:MODEL_VS,fragmentShader:MODEL_FS,uniforms:{...MU,uGhost:{value:1}},side:THREE.DoubleSide,transparent:true,depthWrite:false,depthTest:false});
  const model=new THREE.Mesh(new THREE.BufferGeometry(),modelMat);model.matrixAutoUpdate=false;model.frustumCulled=false;model.visible=false;scene.add(model);
  const edgeMat=new THREE.LineBasicMaterial();edgeMat.onBeforeCompile=s=>{s.uniforms.uClip=MU.uClip;
    s.vertexShader='varying vec3 vW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader='uniform vec4 uClip;varying vec3 vW;\n'+s.fragmentShader.replace('void main() {','void main() {\nif(dot(vW,uClip.xyz)>uClip.w)discard;')};
  const edges=new THREE.LineSegments(new THREE.BufferGeometry(),edgeMat);edges.matrixAutoUpdate=false;edges.frustumCulled=false;edges.visible=false;scene.add(edges);
  let nFaces=0,stateData=stateTex.image.data;const MC=bedC.clone();let diag=bedDiag,hasModel=false,mode='model',show={edges:true,plate:true,dims:true};
  function setModel(m){
    model.geometry.dispose();edges.geometry.dispose();hasModel=!!m;
    if(!m){model.geometry=new THREE.BufferGeometry();edges.geometry=new THREE.BufferGeometry();apply();redraw();return}
    const g=new THREE.BufferGeometry(),nt=m.pos.length/9,fid=new Float32Array(3*nt);
    for(let t=0;t<nt;t++)fid[3*t]=fid[3*t+1]=fid[3*t+2]=m.face[t];
    g.setAttribute('position',new THREE.BufferAttribute(m.pos,3));g.setAttribute('fid',new THREE.BufferAttribute(fid,1));model.geometry=g;
    const e=new THREE.BufferGeometry();e.setAttribute('position',new THREE.BufferAttribute(m.edges,3));edges.geometry=e;
    nFaces=m.nFaces;const h=Math.max(1,Math.ceil(nFaces/1024));
    stateData=new Uint8Array(4*1024*h);stateTex.dispose();stateTex.image={data:stateData,width:1024,height:h};stateTex.needsUpdate=true;
    apply();redraw()}
  /* m: 3x4 placement, row by row; size and min of the placed box */
  function setPlacement(m,size,min){
    model.matrix.set(m[0],m[1],m[2],m[3],m[4],m[5],m[6],m[7],m[8],m[9],m[10],m[11],0,0,0,1);model.matrixWorld.copy(model.matrix);edges.matrix.copy(model.matrix);edges.matrixWorld.copy(model.matrix);
    MC.set(min[0]+size[0]/2,min[1]+size[1]/2,min[2]+size[2]/2);diag=Math.max(Math.hypot(size[0],size[1],size[2]),10);redraw()}
  /* flags per face: 1 open, 2 hover, 4 selected. Only the texels that change are written. */
  function setFace(i,flags){if(i<0||i>=nFaces)return;const o=4*i;stateData[o]=flags&1?255:0;stateData[o+1]=flags&2?255:0;stateData[o+2]=flags&4?255:0;stateTex.needsUpdate=true;redraw()}
  function setFaces(arr){for(let i=0;i<nFaces;i++){const o=4*i,f=arr[i];stateData[o]=f&1?255:0;stateData[o+1]=f&2?255:0;stateData[o+2]=f&4?255:0}stateTex.needsUpdate=true;redraw()}

  /* ---------- toolpaths ---------- */
  const PU={uCol:{value:FEATURE_COLOURS.map(h=>new V3(...hex(h)))},uVis:{value:[1,1,1,1,1,1,1,1]},uZmin:{value:-1},uTop:{value:-1},uClip:{value:clip}};
  const pathMat=new THREE.ShaderMaterial({vertexShader:PATH_VS,fragmentShader:PATH_FS,uniforms:PU,side:THREE.DoubleSide});
  const bead=beadGeometry();let paths=null,pv=null;
  const travel=lines([0,0,0,0,0,0]);travel.visible=false;travel.frustumCulled=false;scene.add(travel);let showTravel=false;
  function setPreview(p){
    if(paths){scene.remove(paths);paths.geometry.dispose();paths=null}
    pv=p;
    if(p&&p.feat.length){
      const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',bead.getAttribute('position'));g.setIndex(bead.getIndex());
      const ib=new THREE.InstancedInterleavedBuffer(p.seg,7);
      g.setAttribute('iA',new THREE.InterleavedBufferAttribute(ib,4,0));g.setAttribute('iB',new THREE.InterleavedBufferAttribute(ib,3,4));
      g.setAttribute('iF',new THREE.InstancedBufferAttribute(p.feat,1));g.instanceCount=p.feat.length;
      paths=new THREE.Mesh(g,pathMat);paths.frustumCulled=false;scene.add(paths);
      travel.geometry.dispose();const tg=new THREE.BufferGeometry();tg.setAttribute('position',new THREE.BufferAttribute(p.travel.length?p.travel:new Float32Array(6),3));travel.geometry=tg}
    apply();redraw()}
  /* show layers lo..hi (inclusive); only a count and two uniforms change */
  function setLayers(lo,hi){if(!pv||!paths)return;const n=pv.start.length-1;hi=Math.max(0,Math.min(n-1,hi));lo=Math.max(0,Math.min(hi,lo));
    paths.geometry.instanceCount=pv.start[hi+1];PU.uZmin.value=lo>0?pv.z[lo]-1e-3:-1;PU.uTop.value=hi<n-1?pv.z[hi]:-1;
    travel.geometry.setDrawRange(2*pv.travelStart[lo],2*(pv.travelStart[hi+1]-pv.travelStart[lo]));redraw()}
  function setFeature(f,on){PU.uVis.value[f]=on?1:0;redraw()}
  function setTravel(on){showTravel=on;apply();redraw()}
  function setMode(m){mode=m;apply();redraw()}
  function setShow(o){Object.assign(show,o);apply();redraw()}
  function apply(){const prev=mode==='preview'&&!!paths;
    model.visible=hasModel;model.material=prev?ghostMat:modelMat;model.renderOrder=prev?4:0;edges.visible=hasModel&&show.edges&&!prev;
    if(paths)paths.visible=prev;travel.visible=prev&&showTravel;plate.visible=show.plate;dimL.visible=hasModel&&show.dims&&!!dims}
  /* axis 'x' | 'y' | 'z' | null; everything on the far side of the plane at `at` (flip: near side) is cut away */
  function setSection(axis,at,flip){if(!axis)clip.set(0,0,0,1e9);else{const s=flip?-1:1;clip.set(axis==='x'?s:0,axis==='y'?s:0,axis==='z'?s:0,s*at)}redraw()}

  /* ---------- dimensions: the size of the placed model, drawn on the plate ---------- */
  const dimL=lines(new Array(54).fill(0));dimL.frustumCulled=false;dimL.material.depthTest=false;dimL.renderOrder=6;dimL.visible=false;scene.add(dimL);
  const dimT=[0,1,2].map(()=>{const e=document.createElement('span');e.style.cssText='position:absolute;display:none;transform:translate(-50%,-50%);padding:0 3px;font-size:11px;font-weight:600;line-height:14px;color:var(--acc);background:var(--view);pointer-events:none;font-variant-numeric:tabular-nums;white-space:nowrap';view.appendChild(e);return e});
  const dimP=[new V3(),new V3(),new V3()];let dims=null;
  function setDims(d){dims=d;dimL.visible=hasModel&&show.dims&&!!d;
    if(d){const [x0,y0]=d.min,x1=x0+d.size[0],y1=y0+d.size[1],z1=d.size[2],o=Math.max(3,Math.hypot(...d.size)*0.05),t=o*0.35,a=dimL.geometry.getAttribute('position');
      a.array.set([x0,y0-o,0,x1,y0-o,0, x0,y0-o+t,0,x0,y0-o-t,0, x1,y0-o+t,0,x1,y0-o-t,0,
        x1+o,y0,0,x1+o,y1,0, x1+o-t,y0,0,x1+o+t,y0,0, x1+o-t,y1,0,x1+o+t,y1,0,
        x1+o,y1,0,x1+o,y1,z1, x1+o-t,y1,0,x1+o+t,y1,0, x1+o-t,y1,z1,x1+o+t,y1,z1]);a.needsUpdate=true;
      dimP[0].set((x0+x1)/2,y0-o,0);dimP[1].set(x1+o,(y0+y1)/2,0);dimP[2].set(x1+o,y1,z1/2);
      d.size.forEach((v,i)=>{dimT[i].textContent=v.toFixed(1)})}
    redraw()}
  function placeDims(w,h){const on=dimL.visible&&!!dims;
    for(let i=0;i<3;i++){const e=dimT[i];if(!on){e.style.display='none';continue}
      const v=dimP[i].clone().project(cam);if(v.z>1||v.z<-1){e.style.display='none';continue}
      e.style.display='block';e.style.left=(v.x+1)/2*w+'px';e.style.top=(1-v.y)/2*h+'px'}}

  /* ---------- picking ---------- */
  let picker=null;const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
  function setRay(x,y){const r=cv.getBoundingClientRect();ndc.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);ray.setFromCamera(ndc,cam)}
  function hitAt(x,y){setRay(x,y);if(!picker||!hasModel)return null;const o=ray.ray.origin,d=ray.ray.direction,h=picker(o.x,o.y,o.z,d.x,d.y,d.z);
    if(!h)return null;const p=o.clone().addScaledVector(d,h.t);if(clip.x*p.x+clip.y*p.y+clip.z*p.z>clip.w)return null;return {tri:h.tri,point:p}}
  const bedPlane=new THREE.Plane(UP,0);
  function pointAt(x,y){const h=hitAt(x,y);if(h)return h.point;
    const b=ray.ray.intersectPlane(bedPlane,new V3());if(b&&b.distanceTo(bedC)<bedDiag*1.5)return b;
    const n=cam.getWorldDirection(new V3());return ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n,MC),new V3())||MC.clone()}

  /* ---------- navigation (CADDY's, about Z) ---------- */
  let pivot=MC.clone(),drag=null,tween=null;
  const span=()=>Math.max(diag,bedDiag);
  function orbit(dx,dy){
    const f=cam.getWorldDirection(new V3()),el=Math.asin(THREE.MathUtils.clamp(f.z,-1,1));
    let a=-dy*0.006;a=THREE.MathUtils.clamp(el+a,-Math.PI/2,Math.PI/2)-el;
    const right=new V3(1,0,0).applyQuaternion(cam.quaternion),q=new Q().setFromAxisAngle(UP,-dx*0.006).multiply(new Q().setFromAxisAngle(right,a));
    cam.position.sub(pivot).applyQuaternion(q).add(pivot);cam.quaternion.premultiply(q);redraw()}
  function pan(dx,dy,depth){const r=cv.getBoundingClientRect(),w=2*depth*Math.tan(THREE.MathUtils.degToRad(cam.fov/2))/r.height;
    cam.position.addScaledVector(new V3(1,0,0).applyQuaternion(cam.quaternion),-dx*w).addScaledVector(new V3(0,1,0).applyQuaternion(cam.quaternion),dy*w);redraw()}
  function zoomAt(x,y,k){const p=pointAt(x,y),off=cam.position.clone().sub(p),d=off.length();let s=Math.exp(k);
    s=THREE.MathUtils.clamp(s,Math.max(span()*0.002,0.2)/d,span()*25/d);cam.position.copy(p).addScaledVector(off,s);redraw()}
  const depthOf=p=>Math.max(p.clone().sub(cam.position).dot(cam.getWorldDirection(new V3())),span()*0.01);
  function showPivot(on){if(!on){pivotEl.style.display='none';return}const v=pivot.clone().project(cam),r=cv.getBoundingClientRect();pivotEl.style.display='block';pivotEl.style.left=(v.x+1)/2*r.width+'px';pivotEl.style.top=(1-v.y)/2*r.height+'px'}
  const inCube=(x,y)=>{const r=cv.getBoundingClientRect(),lx=x-r.left,ly=y-r.top;return lx>r.width-CUBE-CM&&lx<r.width-CM&&ly>CM&&ly<CM+CUBE};
  cv.addEventListener('contextmenu',e=>e.preventDefault());
  const touches=new Map();let pinch=null;
  cv.addEventListener('pointerdown',e=>{
    cv.focus({preventScroll:true});
    if(e.button===0&&e.pointerType==='mouse'&&inCube(e.clientX,e.clientY)){cubeClick(e.clientX,e.clientY);return}
    cv.setPointerCapture(e.pointerId);tween=null;
    if(e.pointerType==='touch'){touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(touches.size===2){const [a,b]=[...touches.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),mx:(a.x+b.x)/2,my:(a.y+b.y)/2,depth:depthOf(pointAt((a.x+b.x)/2,(a.y+b.y)/2))};drag=null;return}
      if(inCube(e.clientX,e.clientY)){cubeClick(e.clientX,e.clientY);return}}
    const h=hitAt(e.clientX,e.clientY),mode=e.button===2||e.pointerType==='touch'?'orbit':'pan';
    if(mode==='orbit'){pivot=h?h.point.clone():pointAt(e.clientX,e.clientY);showPivot(true)}
    drag={mode,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,btn:e.button,depth:depthOf(h?h.point:pointAt(e.clientX,e.clientY)),touch:e.pointerType==='touch'}});
  cv.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch'&&touches.has(e.pointerId)){touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pinch&&touches.size===2){const [a,b]=[...touches.values()],d=Math.hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
        zoomAt(mx,my,-Math.log(d/pinch.d));pan(mx-pinch.mx,my-pinch.my,pinch.depth);pinch.d=d;pinch.mx=mx;pinch.my=my;return}}
    if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
      if(drag.mode==='orbit'){orbit(dx,dy);showPivot(true)}else pan(dx,dy,drag.depth);return}
    if(e.pointerType==='mouse')hoverAt(e.clientX,e.clientY)});
  function endPtr(e){
    if(e.pointerType==='touch'){touches.delete(e.pointerId);if(touches.size<2)pinch=null}
    if(!drag)return;const moved=Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy);
    if(moved<5&&(drag.btn===0||drag.touch)&&e.type==='pointerup'&&onPick)onPick(hitAt(e.clientX,e.clientY));
    drag=null;showPivot(false)}
  cv.addEventListener('pointerup',endPtr);cv.addEventListener('pointercancel',endPtr);
  cv.addEventListener('pointerleave',()=>{if(!drag&&onHover)onHover(null)});
  cv.addEventListener('wheel',e=>{e.preventDefault();tween=null;const k=e.deltaMode===1?16:e.deltaMode===2?400:1;zoomAt(e.clientX,e.clientY,e.deltaY*k*(e.ctrlKey?0.01:0.0015))},{passive:false});
  let hq=0;function hoverAt(x,y){if(hq)return;hq=requestAnimationFrame(()=>{hq=0;if(inCube(x,y)){cv.style.cursor='pointer';if(onHover)onHover(null);return}
    const h=hitAt(x,y);cv.style.cursor=h?'pointer':'default';if(onHover)onHover(h)})}

  /* ---------- views ---------- */
  function fitDist(r){const v=THREE.MathUtils.degToRad(cam.fov/2),h=Math.atan(Math.tan(v)*cam.aspect);return r/Math.sin(Math.min(v,h))*1.08}
  function goView(dir,dist,target,upIn){
    const piv=target||(hasModel?MC.clone():bedC.clone()),d=dist||cam.position.distanceTo(piv);dir=dir.clone().normalize();
    const up=upIn||(Math.abs(dir.z)>0.999?new V3(0,dir.z>0?1:-1,0):UP),m=new THREE.Matrix4().lookAt(dir,new V3(),up),q1=new Q().setFromRotationMatrix(m);
    tween={q0:cam.quaternion.clone(),q1,p0:cam.position.clone(),piv,d0:cam.position.distanceTo(piv),d,t0:performance.now(),dur:matchMedia('(prefers-reduced-motion:reduce)').matches?1:380};redraw()}
  const HOME=new V3(1,-1.15,0.8);
  /* home: the whole plate; fit: the model (or the plate when there is none) from where the camera is */
  const home=()=>goView(HOME,fitDist(bedDiag/2),bedC.clone());
  const fit=()=>goView(cam.getWorldDirection(new V3()).negate(),fitDist(hasModel?diag/2:bedDiag/2),hasModel?MC.clone():bedC.clone());
  function stepTween(){if(!tween)return;const k=Math.min(1,(performance.now()-tween.t0)/tween.dur),s=k<.5?2*k*k:1-((-2*k+2)**2)/2,q=new Q().slerpQuaternions(tween.q0,tween.q1,s);
    const goal=new V3(0,0,tween.d0+(tween.d-tween.d0)*s).applyQuaternion(q).add(tween.piv);cam.quaternion.copy(q);cam.position.lerpVectors(tween.p0,goal,s);if(k>=1)tween=null}
  function jump(dir,r,target){const m=new THREE.Matrix4().lookAt(dir.clone().normalize(),new V3(),UP);cam.quaternion.setFromRotationMatrix(m);cam.position.copy(target).addScaledVector(dir.clone().normalize(),fitDist(r))}

  /* ---------- view cube (Z up, -Y front, +X right) ---------- */
  const cubeScene=new THREE.Scene(),cubeCam=new THREE.OrthographicCamera(-1.32,1.32,1.32,-1.32,0.1,20),cubeG=new THREE.Group();cubeScene.add(cubeG);
  const FACES=[['Right',[1,0,0],[0,0,1]],['Left',[-1,0,0],[0,0,1]],['Back',[0,1,0],[0,0,1]],['Front',[0,-1,0],[0,0,1]],['Top',[0,0,1],[0,1,0]],['Bottom',[0,0,-1],[0,-1,0]]];
  const cubeMats=FACES.map(([,n,u])=>{const mat=new THREE.MeshBasicMaterial(),N=new V3(...n),U=new V3(...u),R=new V3().crossVectors(U,N),me=new THREE.Mesh(new THREE.PlaneGeometry(1,1),mat);
    me.matrixAutoUpdate=false;me.matrix.makeBasis(R,U,N).setPosition(N.multiplyScalar(.5));cubeG.add(me);return mat});
  const cubeEdge=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1,1,1)),new THREE.LineBasicMaterial());cubeScene.add(cubeEdge);
  const axes=new THREE.Group();cubeScene.add(axes);
  function faceTex(t,bg,ink,rule){const c=document.createElement('canvas');c.width=c.height=192;const x=c.getContext('2d');x.fillStyle=bg;x.fillRect(0,0,192,192);x.strokeStyle=rule;x.lineWidth=6;x.strokeRect(3,3,186,186);
    x.fillStyle=ink;x.font='600 36px "Source Code Pro",ui-monospace,monospace';x.textAlign='center';x.textBaseline='middle';x.fillText(t.toUpperCase(),96,98);const tx=new THREE.CanvasTexture(c);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=4;return tx}
  function label(t,c){const cn=document.createElement('canvas');cn.width=cn.height=64;const x=cn.getContext('2d');x.fillStyle=c;x.font='600 40px "Source Code Pro",ui-monospace,monospace';x.textAlign='center';x.textBaseline='middle';x.fillText(t,32,34);
    const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(cn),depthTest:false}));s.scale.set(0.32,0.32,1);s.renderOrder=11;return s}
  const rgb=a=>'rgb('+a.map(v=>Math.round(v*255)).join(',')+')';
  function buildCube(){
    const bg=rgb(css('--bg')),ink=rgb(css('--ink')),rule=rgb(css('--gridc'));
    FACES.forEach((f,i)=>{cubeMats[i].map?.dispose();cubeMats[i].map=faceTex(f[0],bg,ink,rule);cubeMats[i].needsUpdate=true});
    cubeEdge.material.color=col(css('--ink'));
    axes.clear();const o=new V3(-0.5,-0.5,-0.5),L=1.3;
    [['X','#d81e5b',new V3(1,0,0)],['Y','#3da35d',new V3(0,1,0)],['Z','#2660a4',new V3(0,0,1)]].forEach(([t,c,d])=>{
      const g=new THREE.BufferGeometry().setFromPoints([o,o.clone().addScaledVector(d,L)]),ln=new THREE.Line(g,new THREE.LineBasicMaterial({color:col(hex(c)),depthTest:false}));ln.renderOrder=10;axes.add(ln);
      const s=label(t,c);s.position.copy(o).addScaledVector(d,L+0.16);axes.add(s)})}
  function cubeClick(x,y){const r=cv.getBoundingClientRect(),lx=x-r.left-(r.width-CUBE-CM),ly=y-r.top-CM;
    ray.setFromCamera(new THREE.Vector2(lx/CUBE*2-1,-ly/CUBE*2+1),cubeCam);const p=ray.ray.intersectBox(new THREE.Box3(new V3(-.5,-.5,-.5),new V3(.5,.5,.5)),new V3());if(!p)return;
    const s=v=>Math.abs(v)>0.32?Math.sign(v):0,d=new V3(s(p.x),s(p.y),s(p.z));if(d.lengthSq()===0)return;goView(d)}

  /* ---------- theme ---------- */
  function retheme(){
    const ink=css('--ink'),grid=css('--gridc'),bg=css('--bg'),mute=css('--mute');
    MU.uBase.value.set(...css('--bg').map((v,i)=>v*0.5+mute[i]*0.5));MU.uAcc.value.set(...css('--acc'));
    edgeMat.color=col(ink);gFine.material.color=col(grid);gCoarse.material.color=col(mute);gCoarse.material.opacity=.55;rim.material.color=col(ink);vol.material.color=col(mute);vol.material.opacity=.5;
    floor.material.color=col(bg);travel.material.color=col(mute);dimL.material.color=col(css('--acc'));if(zoneL){zoneL.material.color=col(mute);zoneL.material.opacity=.8}
    buildCube();redraw()}
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',retheme);
  new MutationObserver(retheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

  /* ---------- size and the one render ---------- */
  function sizeAll(){const w=view.clientWidth,h=view.clientHeight;if(!w||!h)return;if(renderer.getPixelRatio()!==DPR())renderer.setPixelRatio(DPR());renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();redraw()}
  (function watchDpr(){const mq=matchMedia(`(resolution: ${window.devicePixelRatio||1}dppx)`);mq.addEventListener('change',()=>{sizeAll();watchDpr()},{once:true})})();
  new ResizeObserver(sizeAll).observe(view);
  function range(c){const R=span()*1.2,dc=bedC.clone().sub(c.position).dot(c.getWorldDirection(new V3()));c.near=Math.max(span()*2e-4,dc-R);c.far=Math.max(dc+R,c.near+span());c.updateProjectionMatrix()}
  function frame(){raf=0;stepTween();
    const w=view.clientWidth,h=view.clientHeight;range(cam);
    renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);renderer.setClearColor(0x000000,0);renderer.clear(true,true,true);renderer.render(scene,cam);
    const f=cam.getWorldDirection(new V3());cubeCam.position.copy(f).multiplyScalar(-6);cubeCam.quaternion.copy(cam.quaternion);
    renderer.clearDepth();renderer.setScissorTest(true);renderer.setScissor(w-CUBE-CM,h-CUBE-CM,CUBE,CUBE);renderer.setViewport(w-CUBE-CM,h-CUBE-CM,CUBE,CUBE);
    renderer.render(cubeScene,cubeCam);renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);
    placeDims(w,h);if(tween)redraw()}

  /* A picture of what is on the plate, for the printer's screen: RGBA, top row first, clear background. */
  function snapshot(size,colour){
    const rt=new THREE.WebGLRenderTarget(size,size,{samples:4}),c=cam.clone();c.aspect=1;
    const keep={plate:plate.visible,clip:clip.clone(),zmin:PU.uZmin.value,top:PU.uTop.value,count:paths?paths.geometry.instanceCount:0,travel:travel.visible,dims:dimL.visible,base:MU.uBase.value.clone(),edges:edges.visible};
    plate.visible=false;travel.visible=false;dimL.visible=false;if(colour){MU.uBase.value.set(...hex(colour));edges.visible=false}clip.set(0,0,0,1e9);PU.uZmin.value=-1;PU.uTop.value=-1;if(paths&&pv)paths.geometry.instanceCount=pv.feat.length;
    const m=new THREE.Matrix4().lookAt(HOME.clone().normalize(),new V3(),UP);c.quaternion.setFromRotationMatrix(m);c.position.copy(MC).addScaledVector(HOME.clone().normalize(),diag/2/Math.sin(THREE.MathUtils.degToRad(c.fov/2))*1.05);
    c.updateMatrixWorld();range(c);
    renderer.setRenderTarget(rt);renderer.setClearColor(0x000000,0);renderer.clear(true,true,true);renderer.render(scene,c);
    const px=new Uint8Array(4*size*size);renderer.readRenderTargetPixels(rt,0,0,size,size,px);renderer.setRenderTarget(null);rt.dispose();
    plate.visible=keep.plate;travel.visible=keep.travel;dimL.visible=keep.dims;edges.visible=keep.edges;MU.uBase.value.copy(keep.base);clip.copy(keep.clip);PU.uZmin.value=keep.zmin;PU.uTop.value=keep.top;if(paths)paths.geometry.instanceCount=keep.count;
    const out=new Uint8Array(px.length),row=4*size;for(let y=0;y<size;y++)out.set(px.subarray((size-1-y)*row,(size-y)*row),y*row);
    redraw();return {rgba:out,w:size,h:size}}

  retheme();sizeAll();jump(HOME,bedDiag/2,bedC);redraw();
  return {canvas:cv,redraw,setDims,setModel,setPlacement,setFace,setFaces,setPreview,setLayers,setFeature,setTravel,setMode,setShow,setSection,
    setPicker:f=>{picker=f},fit,home,goView,snapshot,retheme,get busy(){return !!tween}}}
