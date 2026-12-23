/* The 3D view: the A1's plates, the parts with their faces, and the sliced toolpaths of one plate.
   Navigation follows the CADDY viewer (left drag pans, right drag orbits about the point under the cursor,
   the wheel zooms toward it, the cube turns to a view), with Z up as on the printer. With the move tool on,
   a left drag that starts on a part slides that part over the plates instead.
   Nothing renders unless redraw() is called. Slider moves, feature toggles, face states and sections only
   change a uniform, a draw count or one texel, and moving a part changes one matrix: no geometry is rebuilt
   and no material recompiled. */
import * as THREE from 'three';
import {plateOrigin} from './arrange.js';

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
   bead and no normals: the fragment shader takes the facet's direction from the surface itself. uOff is where
   the plate the paths belong to stands. */
const PATH_VS=`attribute vec4 iA;attribute vec3 iB;attribute float iF;
uniform vec3 uCol[8];uniform float uVis[8];uniform float uZmin;uniform float uTop;uniform vec2 uOff;
varying vec3 vCol;varying vec3 vWorld;
void main(){
  int f=int(iF+.5);vec2 d=iA.zw-iA.xy;float L=length(d);vec2 u=L>1e-6?d/L:vec2(1.,0.);vec2 v=vec2(-u.y,u.x);
  float e=.35*iB.y;
  vec3 p=vec3(uOff+iA.xy+u*(position.x*(L+e)-.5*e)+v*(position.y*iB.y),iB.x+position.z*iB.z);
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

/* onPick(hit, ground): a click; hit = {part, tri, point} or null, ground = where the click meets z = 0.
   onHover(hit). onMove(part, dx, dy, phase): the move tool dragging a part; phase 'start' | 'move' | 'end'. */
export function createViewport(view,{bed=[256,256,256],zone=null,onPick,onHover,onMove}={}){
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true}),cv=renderer.domElement;
  cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;outline:none;touch-action:none';cv.tabIndex=0;cv.setAttribute('aria-label','3D view');view.prepend(cv);
  const pivotEl=document.createElement('div');pivotEl.style.cssText='position:absolute;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;border-radius:50%;background:var(--acc);pointer-events:none;display:none';view.appendChild(pivotEl);
  const probe=document.createElement('i');probe.style.display='none';view.appendChild(probe);
  const css=v=>{probe.style.color=`var(${v})`;const m=getComputedStyle(probe).color.match(/[\d.]+/g)||[0,0,0];return [m[0]/255,m[1]/255,m[2]/255]};
  const col=a=>new THREE.Color().setRGB(a[0],a[1],a[2],THREE.SRGBColorSpace);
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(30,1,1,5000);cam.up.copy(UP);
  const DPR=()=>Math.min(window.devicePixelRatio||1,2);
  let raf=0;const redraw=()=>{if(!raf)raf=requestAnimationFrame(frame)};

  /* ---------- plates: one drawing, set down once for each plate ---------- */
  const decor=new THREE.Group();scene.add(decor);
  const bedDiag=Math.hypot(bed[0],bed[1]),allC=new V3(bed[0]/2,bed[1]/2,0);let allDiag=bedDiag;   /* every plate together */
  const lineGeo=pts=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));return g};
  const lines=(pts,dashed)=>{const l=new THREE.LineSegments(lineGeo(pts),dashed?new THREE.LineDashedMaterial({dashSize:3,gapSize:2,transparent:true}):new THREE.LineBasicMaterial({transparent:true}));if(dashed)l.computeLineDistances();return l};
  const fine=[],coarse=[];
  for(let x=0;x<=bed[0]+1e-6;x+=8){(x%64===0?coarse:fine).push(x,0,0,x,bed[1],0)}
  for(let y=0;y<=bed[1]+1e-6;y+=8){(y%64===0?coarse:fine).push(0,y,0,bed[0],y,0)}
  const RIM=[0,0,0,bed[0],0,0,bed[0],0,0,bed[0],bed[1],0,bed[0],bed[1],0,0,bed[1],0,0,bed[1],0,0,0,0];
  const gFine=lines(fine),gCoarse=lines(coarse),rim=lines(RIM),rimNow=new THREE.LineBasicMaterial({transparent:true});
  const H=bed[2],vol=lines([0,0,0,0,0,H,bed[0],0,0,bed[0],0,H,bed[0],bed[1],0,bed[0],bed[1],H,0,bed[1],0,0,bed[1],H,0,0,H,bed[0],0,H,bed[0],0,H,bed[0],bed[1],H,bed[0],bed[1],H,0,bed[1],H,0,bed[1],H,0,0,H],true);
  const floorG=new THREE.PlaneGeometry(bed[0],bed[1]),floorM=new THREE.MeshBasicMaterial({transparent:true,opacity:.5,depthWrite:false,side:THREE.DoubleSide});
  const ax=new THREE.Group();[[1,0,0,'#d81e5b'],[0,1,0,'#3da35d'],[0,0,1,'#2660a4']].forEach(([x,y,z,c])=>{const l=lines([0,0,0,x*24,y*24,z*24]);l.material.color=col(hex(c));l.material.depthTest=false;l.renderOrder=5;ax.add(l)});
  let zoneL=null;if(zone){const {x0,y0,x1,y1}=zone;zoneL=lines([x0,y0,0,x1,y0,0,x1,y0,0,x1,y1,0,x1,y1,0,x0,y1,0,x0,y1,0,x0,y0,0,x0,y0,0,x1,y1,0,x1,y0,0,x0,y1,0],true)}
  const ghost=lines(RIM,true);ghost.visible=false;
  decor.add(vol,ax,ghost);
  const plates=[],tags=[];let nowPlate=0,ghostOn=false;
  const tagEl=()=>{const e=document.createElement('span');e.style.cssText='position:absolute;display:none;transform:translate(0,-50%);padding:0 4px;font-size:11px;font-weight:600;line-height:14px;letter-spacing:.08em;pointer-events:none;font-variant-numeric:tabular-nums;white-space:nowrap;text-transform:uppercase';view.appendChild(e);return e};
  /* n plates, the one in use, and whether the place for one more is shown (while a part is being moved) */
  function setPlates(n,now,more){
    while(plates.length<n){const g=new THREE.Group(),o=plateOrigin(plates.length,bed),fl=new THREE.Mesh(floorG,floorM);fl.position.set(bed[0]/2,bed[1]/2,-0.03);fl.renderOrder=-2;
      const r=new THREE.LineSegments(rim.geometry,rim.material);g.add(fl,new THREE.LineSegments(gFine.geometry,gFine.material),new THREE.LineSegments(gCoarse.geometry,gCoarse.material),r);
      if(zoneL){const z=new THREE.LineSegments(zoneL.geometry,zoneL.material);g.add(z)}
      g.userData.rim=r;g.position.set(o[0],o[1],0);decor.add(g);plates.push(g)}
    while(plates.length>n)decor.remove(plates.pop());
    nowPlate=Math.min(now,n-1);ghostOn=!!more;
    plates.forEach((g,k)=>{g.userData.rim.material=k===nowPlate&&n>1?rimNow:rim.material});
    const o=plateOrigin(nowPlate,bed),go=plateOrigin(n,bed);vol.position.set(o[0],o[1],0);ax.position.set(o[0],o[1],0);ghost.position.set(go[0],go[1],0);ghost.visible=ghostOn;
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(let k=0;k<n+(ghostOn?1:0);k++){const p=plateOrigin(k,bed);x0=Math.min(x0,p[0]);y0=Math.min(y0,p[1]);x1=Math.max(x1,p[0]+bed[0]);y1=Math.max(y1,p[1]+bed[1])}
    allC.set((x0+x1)/2,(y0+y1)/2,0);allDiag=Math.hypot(x1-x0,y1-y0);
    const want=n>1||ghostOn?n+(ghostOn?1:0):0;while(tags.length<want)tags.push(tagEl());while(tags.length>want)tags.pop().remove();
    tags.forEach((e,k)=>{e.textContent=k<n?'Plate '+(k+1):'+';e.style.color=k===nowPlate?'var(--acc)':'var(--mute)'});
    redraw()}

  /* ---------- parts ---------- */
  const clip=new THREE.Vector4(0,0,0,1e9),FREE=new THREE.Vector4(0,0,0,1e9);
  const MU={uBase:{value:new V3()},uAcc:{value:new V3()}};
  const cutLines=m=>{m.onBeforeCompile=s=>{s.uniforms.uClip={value:clip};
    s.vertexShader='varying vec3 vW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader='uniform vec4 uClip;varying vec3 vW;\n'+s.fragmentShader.replace('void main() {','void main() {\nif(dot(vW,uClip.xyz)>uClip.w)discard;')};return m};
  const edgeMat=cutLines(new THREE.LineBasicMaterial()),edgeFree=new THREE.LineBasicMaterial();     /* outlines on the plate in use follow the section */
  const parts=new Map(),geos=new Map();
  const MC=allC.clone();let diag=bedDiag,focus=null,mode='model',show={edges:true,plate:true,dims:true};
  /* m: {pos, face, edges, nFaces}. Copies of one mesh share its buffers. */
  function addPart(id,m){
    let G=geos.get(m.pos);
    if(!G){const g=new THREE.BufferGeometry(),nt=m.pos.length/9,fid=new Float32Array(3*nt);
      for(let t=0;t<nt;t++)fid[3*t]=fid[3*t+1]=fid[3*t+2]=m.face[t];
      g.setAttribute('position',new THREE.BufferAttribute(m.pos,3));g.setAttribute('fid',new THREE.BufferAttribute(fid,1));
      const e=new THREE.BufferGeometry();e.setAttribute('position',new THREE.BufferAttribute(m.edges,3));geos.set(m.pos,G={g,e,refs:0})}
    G.refs++;
    const h=Math.max(1,Math.ceil(m.nFaces/1024)),data=new Uint8Array(4*1024*h),tex=new THREE.DataTexture(data,1024,h,THREE.RGBAFormat);tex.needsUpdate=true;
    const mat=g=>new THREE.ShaderMaterial({vertexShader:MODEL_VS,fragmentShader:MODEL_FS,uniforms:{uState:{value:tex},uBase:MU.uBase,uAcc:MU.uAcc,uGhost:{value:g?1:0},uClip:{value:FREE}},side:THREE.DoubleSide,...(g?{transparent:true,depthWrite:false,depthTest:false}:{})});
    const solid=mat(false),mesh=new THREE.Mesh(G.g,solid),edges=new THREE.LineSegments(G.e,edgeFree);
    for(const o of [mesh,edges]){o.matrixAutoUpdate=false;o.frustumCulled=false}
    scene.add(mesh,edges);parts.set(id,{pos:m.pos,mesh,edges,tex,data,n:m.nFaces,solid,ghost:mat(true),min:[0,0,0],size:[1,1,1],on:false});apply();redraw()}
  function removePart(id){const p=parts.get(id);if(!p)return;parts.delete(id);scene.remove(p.mesh,p.edges);p.solid.dispose();p.ghost.dispose();p.tex.dispose();
    const G=geos.get(p.pos);if(G&&--G.refs<=0){G.g.dispose();G.e.dispose();geos.delete(p.pos)}
    if(focus===id)focus=null;apply();redraw()}
  /* m: 3x4 placement in the view's coordinates, row by row; size and min of the placed box */
  function placePart(id,m,size,min){const p=parts.get(id);if(!p)return;
    p.mesh.matrix.set(m[0],m[1],m[2],m[3],m[4],m[5],m[6],m[7],m[8],m[9],m[10],m[11],0,0,0,1);p.mesh.matrixWorld.copy(p.mesh.matrix);p.edges.matrix.copy(p.mesh.matrix);p.edges.matrixWorld.copy(p.mesh.matrix);
    p.min=min;p.size=size;if(id===focus)aim();redraw()}
  function aim(){const p=parts.get(focus);if(!p)return;MC.set(p.min[0]+p.size[0]/2,p.min[1]+p.size[1]/2,p.min[2]+p.size[2]/2);diag=Math.max(Math.hypot(p.size[0],p.size[1],p.size[2]),10)}
  /* the part in hand (fit and the pivot aim at it) and the parts of the plate in use (they take the section, and
     turn to glass under the toolpaths) */
  function setCurrent(id,on){focus=parts.has(id)?id:null;for(const [k,p] of parts)p.on=on.has(k);aim();apply();redraw()}
  /* flags per face: 1 open, 2 hover, 4 selected. Only the texels that change are written. */
  function setFace(id,i,flags){const p=parts.get(id);if(!p||i<0||i>=p.n)return;const o=4*i,d=p.data;d[o]=flags&1?255:0;d[o+1]=flags&2?255:0;d[o+2]=flags&4?255:0;p.tex.needsUpdate=true;redraw()}
  function setFaces(id,arr){const p=parts.get(id);if(!p)return;const d=p.data;for(let i=0;i<p.n;i++){const o=4*i,f=arr[i];d[o]=f&1?255:0;d[o+1]=f&2?255:0;d[o+2]=f&4?255:0}p.tex.needsUpdate=true;redraw()}

  /* ---------- toolpaths ---------- */
  const PU={uCol:{value:FEATURE_COLOURS.map(h=>new V3(...hex(h)))},uVis:{value:[1,1,1,1,1,1,1,1]},uZmin:{value:-1},uTop:{value:-1},uOff:{value:new THREE.Vector2()},uClip:{value:clip}};
  const pathMat=new THREE.ShaderMaterial({vertexShader:PATH_VS,fragmentShader:PATH_FS,uniforms:PU,side:THREE.DoubleSide});
  const bead=beadGeometry();let paths=null,pv=null;
  const travel=lines([0,0,0,0,0,0]);travel.visible=false;travel.frustumCulled=false;scene.add(travel);let showTravel=false;
  /* p: the preview of one plate, in that plate's own coordinates; at: where the plate stands */
  function setPreview(p,at=[0,0]){
    if(paths){scene.remove(paths);paths.geometry.dispose();paths=null}
    pv=p;
    if(p&&p.feat.length){
      const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',bead.getAttribute('position'));g.setIndex(bead.getIndex());
      const ib=new THREE.InstancedInterleavedBuffer(p.seg,7);
      g.setAttribute('iA',new THREE.InterleavedBufferAttribute(ib,4,0));g.setAttribute('iB',new THREE.InterleavedBufferAttribute(ib,3,4));
      g.setAttribute('iF',new THREE.InstancedBufferAttribute(p.feat,1));g.instanceCount=p.feat.length;
      paths=new THREE.Mesh(g,pathMat);paths.frustumCulled=false;scene.add(paths);PU.uOff.value.set(at[0],at[1]);travel.position.set(at[0],at[1],0);
      travel.geometry.dispose();const tg=new THREE.BufferGeometry();tg.setAttribute('position',new THREE.BufferAttribute(p.travel.length?p.travel:new Float32Array(6),3));travel.geometry=tg}
    apply();redraw()}
  /* show layers lo..hi (inclusive); only a count and two uniforms change */
  function setLayers(lo,hi){if(!pv||!paths)return;const n=pv.start.length-1;hi=Math.max(0,Math.min(n-1,hi));lo=Math.max(0,Math.min(hi,lo));
    paths.geometry.instanceCount=pv.start[hi+1];PU.uZmin.value=lo>0?pv.z[lo]-1e-3:-1;PU.uTop.value=hi<n-1?pv.z[hi]:-1;
    travel.geometry.setDrawRange(2*pv.travelStart[lo],2*(pv.travelStart[hi+1]-pv.travelStart[lo]));redraw()}
  /* a pen plot's look: a colour per pen in place of the line types', the parts put away, the sheet of paper and
     the edge of the pen's reach drawn on the plate. o: {colours, paper:[x0,y0,x1,y1], reach} or null to go back. */
  let plot=null;const RECT=[0,0,0,1,0,0,1,0,0,1,1,0,1,1,0,0,1,0,0,1,0,0,0,0],sheetM=new THREE.MeshBasicMaterial({color:col([0.98,0.975,0.96]),side:THREE.DoubleSide}),
    sheet=new THREE.Mesh(new THREE.PlaneGeometry(1,1).translate(.5,.5,0),sheetM),sheetL=lines(RECT);let reachL=null;
  for(const o of [sheet,sheetL]){o.visible=false;o.frustumCulled=false;scene.add(o)}
  function setPlot(o){plot=o||null;sheet.visible=sheetL.visible=!!o;if(reachL){scene.remove(reachL);reachL.geometry.dispose();reachL=null}
    (o?o.colours:FEATURE_COLOURS).forEach((h,i)=>{if(i<8)PU.uCol.value[i].set(...hex(h))});
    if(o){const b=(m,[x0,y0,x1,y1],z)=>{m.position.set(x0,y0,z);m.scale.set(x1-x0,y1-y0,1)};b(sheet,o.paper,0.4);b(sheetL,o.paper,0.5);
      const [x0,y0,x1,y1]=o.reach;reachL=lines([x0,y0,.8,x1,y0,.8,x1,y0,.8,x1,y1,.8,x1,y1,.8,x0,y1,.8,x0,y1,.8,x0,y0,.8],true);reachL.material.color=col(css('--acc'));scene.add(reachL)}
    apply();redraw()}
  /* slides the drawn paths while the drawing is dragged; the next preview puts them there for good */
  function slidePlot(dx,dy){PU.uOff.value.set(dx,dy);travel.position.set(dx,dy,0);redraw()}
  function setFeature(f,on){PU.uVis.value[f]=on?1:0;redraw()}
  function setTravel(on){showTravel=on;apply();redraw()}
  function setMode(m){mode=m;apply();redraw()}
  function setShow(o){Object.assign(show,o);apply();redraw()}
  function apply(){const prev=mode==='preview'&&!!paths;
    for(const p of parts.values()){const g=prev&&p.on,c=p.on?clip:FREE;p.mesh.material=g?p.ghost:p.solid;p.mesh.renderOrder=g?4:0;p.mesh.visible=!plot;p.edges.visible=show.edges&&!g&&!plot;p.edges.material=p.on?edgeMat:edgeFree;
      p.solid.uniforms.uClip.value=c;p.ghost.uniforms.uClip.value=c}
    if(paths)paths.visible=prev;travel.visible=prev&&showTravel;decor.visible=show.plate;dimL.visible=!!focus&&show.dims&&!!dims&&!plot}
  /* axis 'x' | 'y' | 'z' | null; everything on the far side of the plane at `at` (flip: near side) is cut away */
  function setSection(axis,at,flip){if(!axis)clip.set(0,0,0,1e9);else{const s=flip?-1:1;clip.set(axis==='x'?s:0,axis==='y'?s:0,axis==='z'?s:0,s*at)}redraw()}

  /* ---------- dimensions: the size of the part in hand, drawn on the plate ---------- */
  const dimL=lines(new Array(54).fill(0));dimL.frustumCulled=false;dimL.material.depthTest=false;dimL.renderOrder=6;dimL.visible=false;scene.add(dimL);
  const dimT=[0,1,2].map(()=>{const e=document.createElement('span');e.style.cssText='position:absolute;display:none;transform:translate(-50%,-50%);padding:0 3px;font-size:11px;font-weight:600;line-height:14px;color:var(--acc);background:var(--view);pointer-events:none;font-variant-numeric:tabular-nums;white-space:nowrap';view.appendChild(e);return e});
  const dimP=[new V3(),new V3(),new V3()],tagP=new V3();let dims=null;
  function setDims(d){dims=d;dimL.visible=!!focus&&show.dims&&!!d&&!plot;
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
      e.style.display='block';e.style.left=(v.x+1)/2*w+'px';e.style.top=(1-v.y)/2*h+'px'}
    /* plate numbers, under the front left corner of each plate */
    tags.forEach((e,k)=>{const o=plateOrigin(k,bed),v=tagP.set(o[0],o[1]-9,0).project(cam);if(!show.plate||v.z>1||v.z<-1){e.style.display='none';return}
      e.style.display='block';e.style.left=(v.x+1)/2*w+'px';e.style.top=(1-v.y)/2*h+'px'})}

  /* ---------- picking ---------- */
  let picker=null,tool=null;const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
  function setRay(x,y){const r=cv.getBoundingClientRect();ndc.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);ray.setFromCamera(ndc,cam)}
  /* the picker answers {t, tri, part, cut}; cut says the part takes the section */
  function hitAt(x,y){setRay(x,y);if(!picker)return null;const o=ray.ray.origin,d=ray.ray.direction,h=picker(o.x,o.y,o.z,d.x,d.y,d.z);
    if(!h)return null;const p=o.clone().addScaledVector(d,h.t);if(h.cut&&clip.x*p.x+clip.y*p.y+clip.z*p.z>clip.w)return null;return {tri:h.tri,part:h.part,point:p}}
  const bedPlane=new THREE.Plane(UP,0);
  function groundAt(){const b=ray.ray.intersectPlane(bedPlane,new V3());return b&&b.distanceTo(allC)<allDiag*1.5?b:null}
  function pointAt(x,y){const h=hitAt(x,y);if(h)return h.point;
    const b=groundAt();if(b)return b;
    const n=cam.getWorldDirection(new V3());return ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n,MC),new V3())||MC.clone()}

  /* ---------- navigation (CADDY's, about Z) ---------- */
  let pivot=MC.clone(),drag=null,tween=null;
  const span=()=>Math.max(diag,allDiag);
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
  /* the move tool: where the cursor's ray meets the level the part was taken hold of */
  const slide=new THREE.Plane(UP,0),slideP=new V3();
  function slideTo(x,y){setRay(x,y);const p=ray.ray.intersectPlane(slide,slideP);if(!p||p.distanceTo(cam.position)>span()*20)return false;
    drag.dx=p.x-drag.from.x;drag.dy=p.y-drag.from.y;return true}
  cv.addEventListener('contextmenu',e=>e.preventDefault());
  const touches=new Map();let pinch=null;
  cv.addEventListener('pointerdown',e=>{
    cv.focus({preventScroll:true});
    if(e.button===0&&e.pointerType==='mouse'&&inCube(e.clientX,e.clientY)){cubeClick(e.clientX,e.clientY);return}
    cv.setPointerCapture(e.pointerId);tween=null;
    if(e.pointerType==='touch'){touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(touches.size===2){const [a,b]=[...touches.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),mx:(a.x+b.x)/2,my:(a.y+b.y)/2,depth:depthOf(pointAt((a.x+b.x)/2,(a.y+b.y)/2))};
        if(drag&&drag.mode==='move'&&drag.live&&onMove)onMove(drag.part,0,0,'end');drag=null;return}
      if(inCube(e.clientX,e.clientY)){cubeClick(e.clientX,e.clientY);return}}
    const h=hitAt(e.clientX,e.clientY),touch=e.pointerType==='touch';
    if(tool==='move'&&h&&(e.button===0||touch)){slide.constant=-h.point.z;
      drag={mode:'move',part:h.part,from:h.point.clone(),dx:0,dy:0,live:false,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,btn:0,touch};cv.style.cursor='grabbing';return}
    const mode=e.button===2||touch?'orbit':'pan';
    if(mode==='orbit'){pivot=h?h.point.clone():pointAt(e.clientX,e.clientY);showPivot(true)}
    drag={mode,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,btn:e.button,depth:depthOf(h?h.point:pointAt(e.clientX,e.clientY)),touch}});
  cv.addEventListener('pointermove',e=>{
    if(e.pointerType==='touch'&&touches.has(e.pointerId)){touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pinch&&touches.size===2){const [a,b]=[...touches.values()],d=Math.hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
        zoomAt(mx,my,-Math.log(d/pinch.d));pan(mx-pinch.mx,my-pinch.my,pinch.depth);pinch.d=d;pinch.mx=mx;pinch.my=my;return}}
    if(drag&&drag.mode==='move'){
      if(!drag.live){if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<5)return;drag.live=true;if(onMove)onMove(drag.part,0,0,'start')}
      if(slideTo(e.clientX,e.clientY)&&onMove)onMove(drag.part,drag.dx,drag.dy,'move');return}
    if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
      if(drag.mode==='orbit'){orbit(dx,dy);showPivot(true)}else pan(dx,dy,drag.depth);return}
    if(e.pointerType==='mouse')hoverAt(e.clientX,e.clientY)});
  function endPtr(e){
    if(e.pointerType==='touch'){touches.delete(e.pointerId);if(touches.size<2)pinch=null}
    if(!drag)return;const d=drag,moved=Math.hypot(e.clientX-d.sx,e.clientY-d.sy);drag=null;showPivot(false);
    if(d.mode==='move'){cv.style.cursor='grab';if(d.live){if(onMove)onMove(d.part,d.dx,d.dy,'end');return}}
    if(moved<5&&(d.btn===0||d.touch)&&e.type==='pointerup'&&onPick){const h=hitAt(e.clientX,e.clientY);onPick(h,h?null:groundAt())}}
  cv.addEventListener('pointerup',endPtr);cv.addEventListener('pointercancel',endPtr);
  cv.addEventListener('pointerleave',()=>{if(!drag&&onHover)onHover(null)});
  cv.addEventListener('wheel',e=>{e.preventDefault();tween=null;const k=e.deltaMode===1?16:e.deltaMode===2?400:1;zoomAt(e.clientX,e.clientY,e.deltaY*k*(e.ctrlKey?0.01:0.0015))},{passive:false});
  let hq=0;function hoverAt(x,y){if(hq)return;hq=requestAnimationFrame(()=>{hq=0;if(inCube(x,y)){cv.style.cursor='pointer';if(onHover)onHover(null);return}
    const h=hitAt(x,y);cv.style.cursor=h?(tool==='move'?'grab':'pointer'):'default';if(onHover)onHover(h)})}

  /* ---------- views ---------- */
  function fitDist(r){const v=THREE.MathUtils.degToRad(cam.fov/2),h=Math.atan(Math.tan(v)*cam.aspect);return r/Math.sin(Math.min(v,h))*1.08}
  function goView(dir,dist,target,upIn){
    const piv=target||(focus?MC.clone():allC.clone()),d=dist||cam.position.distanceTo(piv);dir=dir.clone().normalize();
    const up=upIn||(Math.abs(dir.z)>0.999?new V3(0,dir.z>0?1:-1,0):UP),m=new THREE.Matrix4().lookAt(dir,new V3(),up),q1=new Q().setFromRotationMatrix(m);
    tween={q0:cam.quaternion.clone(),q1,p0:cam.position.clone(),piv,d0:cam.position.distanceTo(piv),d,t0:performance.now(),dur:matchMedia('(prefers-reduced-motion:reduce)').matches?1:380};redraw()}
  const HOME=new V3(1,-1.15,0.8);
  /* home: every plate; fit: the part in hand (or the plates when there is none) from where the camera is */
  const home=()=>goView(HOME,fitDist(allDiag/2),allC.clone());
  const fit=()=>goView(cam.getWorldDirection(new V3()).negate(),fitDist(focus?diag/2:allDiag/2),focus?MC.clone():allC.clone());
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
    const ink=css('--ink'),grid=css('--gridc'),bg=css('--bg'),mute=css('--mute'),acc=css('--acc');
    MU.uBase.value.set(...bg.map((v,i)=>v*0.5+mute[i]*0.5));MU.uAcc.value.set(...acc);
    edgeMat.color=col(ink);edgeFree.color=col(ink);gFine.material.color=col(grid);gCoarse.material.color=col(mute);gCoarse.material.opacity=.55;rim.material.color=col(ink);rimNow.color=col(acc);vol.material.color=col(mute);vol.material.opacity=.5;
    ghost.material.color=col(mute);floorM.color=col(bg);travel.material.color=col(mute);dimL.material.color=col(acc);if(zoneL){zoneL.material.color=col(mute);zoneL.material.opacity=.8}
    buildCube();redraw()}
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',retheme);
  new MutationObserver(retheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

  /* ---------- size and the one render ---------- */
  function sizeAll(){const w=view.clientWidth,h=view.clientHeight;if(!w||!h)return;if(renderer.getPixelRatio()!==DPR())renderer.setPixelRatio(DPR());renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();redraw()}
  (function watchDpr(){const mq=matchMedia(`(resolution: ${window.devicePixelRatio||1}dppx)`);mq.addEventListener('change',()=>{sizeAll();watchDpr()},{once:true})})();
  new ResizeObserver(sizeAll).observe(view);
  function range(c){const R=span()*1.2,dc=allC.clone().sub(c.position).dot(c.getWorldDirection(new V3()));c.near=Math.max(span()*2e-4,dc-R);c.far=Math.max(dc+R,c.near+span());c.updateProjectionMatrix()}
  function frame(){raf=0;stepTween();
    const w=view.clientWidth,h=view.clientHeight;range(cam);
    renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);renderer.setClearColor(0x000000,0);renderer.clear(true,true,true);renderer.render(scene,cam);
    const f=cam.getWorldDirection(new V3());cubeCam.position.copy(f).multiplyScalar(-6);cubeCam.quaternion.copy(cam.quaternion);
    renderer.clearDepth();renderer.setScissorTest(true);renderer.setScissor(w-CUBE-CM,h-CUBE-CM,CUBE,CUBE);renderer.setViewport(w-CUBE-CM,h-CUBE-CM,CUBE,CUBE);
    renderer.render(cubeScene,cubeCam);renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);
    placeDims(w,h);if(tween)redraw()}

  /* A picture of the plate in use, for the printer's screen: RGBA, top row first, clear background. */
  function snapshot(size,colour){
    const rt=new THREE.WebGLRenderTarget(size,size,{samples:4}),c=cam.clone();c.aspect=1;
    const keep={plate:decor.visible,clip:clip.clone(),zmin:PU.uZmin.value,top:PU.uTop.value,count:paths?paths.geometry.instanceCount:0,travel:travel.visible,dims:dimL.visible,base:MU.uBase.value.clone(),seen:new Map()};
    let x0=Infinity,y0=Infinity,z1=0,x1=-Infinity,y1=-Infinity;
    for(const [k,p] of parts){keep.seen.set(k,[p.mesh.visible,p.edges.visible]);p.mesh.visible=p.on&&!plot;p.edges.visible=p.on&&p.edges.visible&&!colour;if(!p.on||plot)continue;
      x0=Math.min(x0,p.min[0]);y0=Math.min(y0,p.min[1]);x1=Math.max(x1,p.min[0]+p.size[0]);y1=Math.max(y1,p.min[1]+p.size[1]);z1=Math.max(z1,p.size[2])}
    if(plot)[x0,y0,x1,y1]=plot.paper;
    const mid=isFinite(x0)?new V3((x0+x1)/2,(y0+y1)/2,z1/2):MC.clone(),r=isFinite(x0)?Math.max(Math.hypot(x1-x0,y1-y0,z1),10):diag;
    decor.visible=false;travel.visible=false;dimL.visible=false;if(colour)MU.uBase.value.set(...hex(colour));clip.set(0,0,0,1e9);PU.uZmin.value=-1;PU.uTop.value=-1;if(paths&&pv)paths.geometry.instanceCount=pv.feat.length;
    const m=new THREE.Matrix4().lookAt(HOME.clone().normalize(),new V3(),UP);c.quaternion.setFromRotationMatrix(m);c.position.copy(mid).addScaledVector(HOME.clone().normalize(),r/2/Math.sin(THREE.MathUtils.degToRad(c.fov/2))*1.05);
    c.updateMatrixWorld();range(c);
    renderer.setRenderTarget(rt);renderer.setClearColor(0x000000,0);renderer.clear(true,true,true);renderer.render(scene,c);
    const px=new Uint8Array(4*size*size);renderer.readRenderTargetPixels(rt,0,0,size,size,px);renderer.setRenderTarget(null);rt.dispose();
    for(const [k,p] of parts){const s=keep.seen.get(k);p.mesh.visible=s[0];p.edges.visible=s[1]}
    decor.visible=keep.plate;travel.visible=keep.travel;dimL.visible=keep.dims;MU.uBase.value.copy(keep.base);clip.copy(keep.clip);PU.uZmin.value=keep.zmin;PU.uTop.value=keep.top;if(paths)paths.geometry.instanceCount=keep.count;
    const out=new Uint8Array(px.length),row=4*size;for(let y=0;y<size;y++)out.set(px.subarray((size-1-y)*row,(size-y)*row),y*row);
    redraw();return {rgba:out,w:size,h:size}}

  setPlates(1,0,false);retheme();sizeAll();jump(HOME,bedDiag/2,allC);redraw();
  return {canvas:cv,redraw,setDims,setPlates,addPart,removePart,placePart,setCurrent,setFace,setFaces,setPreview,setLayers,setFeature,setPlot,slidePlot,setTravel,setMode,setShow,setSection,
    setPicker:f=>{picker=f},setTool:t=>{tool=t||null;cv.style.cursor='default'},fit,home,goView,snapshot,retheme,get busy(){return !!tween}}}
