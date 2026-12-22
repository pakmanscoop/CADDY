/* 2D polygon maths for the slicer, on top of Clipper (integer coordinates, S units per mm).
   A "region" is a list of closed integer paths ({X,Y} points): outers counter-clockwise, holes clockwise.
   A "line" is a flat array of mm coordinates [x0,y0,x1,y1,...]; lines are what becomes G-code. */
import C from './clipper.js';

/* the library reports its own faults with alert(), which a worker lacks and an embedded page ignores: throw instead */
C.Error=m=>{throw new Error('clipper: '+m)};

export const S=1000;                       /* 1 unit = 1 µm; the A1 bed is 256 000 units, far inside Clipper's fast range */
const ARC=0.01*S, MITER=3;
const {ctUnion,ctDifference,ctIntersection}=C.ClipType, NZ=C.PolyFillType.pftNonZero, EO=C.PolyFillType.pftEvenOdd;
const SUBJ=C.PolyType.ptSubject, CLIP=C.PolyType.ptClip;
export const JOIN={miter:C.JoinType.jtMiter,round:C.JoinType.jtRound,square:C.JoinType.jtSquare};
export const END={butt:C.EndType.etOpenButt,round:C.EndType.etOpenRound,square:C.EndType.etOpenSquare,line:C.EndType.etClosedLine,poly:C.EndType.etClosedPolygon};

function run(type,a,b,fillA=NZ,fillB=NZ){
  const c=new C.Clipper(),out=new C.Paths();
  if(a&&a.length)c.AddPaths(a,SUBJ,true);
  if(b&&b.length)c.AddPaths(b,CLIP,true);
  c.Execute(type,out,fillA,fillB);return out}
export const union=(a,b)=>run(ctUnion,a,b);
export const unionEO=a=>run(ctUnion,a,null,EO,EO);
export const diff=(a,b)=>a.length?(b&&b.length?run(ctDifference,a,b):a):[];
export const inter=(a,b)=>a.length&&b.length?run(ctIntersection,a,b):[];

/* Grow (d > 0) or shrink (d < 0) a region by d mm. */
export function offset(region,d,join=JOIN.miter){
  if(!region.length)return [];
  if(!d)return region;
  const co=new C.ClipperOffset(MITER,ARC),out=new C.Paths();
  co.AddPaths(region,join,END.poly);co.Execute(out,d*S);return out}
/* Remove everything narrower than 2d: shrink then grow back. */
export const opening=(region,d)=>offset(offset(region,-d),d);
/* A band of half-width d mm around open polylines (or closed loops with end = END.line). */
export function buffer(paths,d,end=END.butt,join=JOIN.miter){
  if(!paths.length)return [];
  const co=new C.ClipperOffset(MITER,ARC),out=new C.Paths();
  co.AddPaths(paths,join,end);co.Execute(out,d*S);return out}

/* Outers with their holes, for working island by island. */
export function islands(region){
  if(!region.length)return [];
  const c=new C.Clipper(),tree=new C.PolyTree();
  c.AddPaths(region,SUBJ,true);c.Execute(ctUnion,tree,NZ,NZ);
  return C.JS.PolyTreeToExPolygons(tree).map(e=>[e.outer,...e.holes])}

/* Clip open integer polylines to a region (keep = inside) or cut the region out of them (keep = outside). */
export function clipOpen(lines,region,keepInside=true){
  if(!lines.length)return [];
  if(!region.length)return keepInside?[]:lines;
  /* Clipper never returns when an open path repeats a point, so repeats are dropped first (and lines left with one point) */
  const open=[];
  for(const l of lines){let q=null;
    for(let i=1;i<l.length;i++)if(l[i].X===l[i-1].X&&l[i].Y===l[i-1].Y){q=[l[0]];for(let j=1;j<l.length;j++)if(l[j].X!==q[q.length-1].X||l[j].Y!==q[q.length-1].Y)q.push(l[j]);break}
    if((q||l).length>1)open.push(q||l)}
  if(!open.length)return [];
  const c=new C.Clipper(),tree=new C.PolyTree();
  c.AddPaths(open,SUBJ,false);c.AddPaths(region,CLIP,true);
  c.Execute(keepInside?ctIntersection:ctDifference,tree,NZ,NZ);
  return C.Clipper.OpenPathsFromPolyTree(tree)}

export const isOuter=p=>C.Clipper.Area(p)>0;
export function area(region){let a=0;for(const p of region)a+=C.Clipper.Area(p);return a/(S*S)}
export function bounds(region){let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const p of region)for(const q of p){if(q.X<x0)x0=q.X;if(q.X>x1)x1=q.X;if(q.Y<y0)y0=q.Y;if(q.Y>y1)y1=q.Y}
  return x0>x1?null:{x0:x0/S,y0:y0/S,x1:x1/S,y1:y1/S}}
/* Drop points closer than tol mm to the line through their neighbours, and paths that collapse. */
export function clean(region,tol=0.0125){
  const out=C.Clipper.CleanPolygons(region,tol*S);return out.filter(p=>p.length>2)}
export function inside(pt,region){let n=0;for(const p of region){const r=C.Clipper.PointInPolygon(pt,p);if(r===-1)return true;if(r)n++}return (n&1)===1}

/* ---------- mm lines ---------- */
export const toInt=(x,y)=>({X:Math.round(x*S),Y:Math.round(y*S)});
export function toLine(path,close){const n=path.length,o=new Array(2*(n+(close?1:0)));
  for(let i=0;i<n;i++){o[2*i]=path[i].X/S;o[2*i+1]=path[i].Y/S}
  if(close){o[2*n]=o[0];o[2*n+1]=o[1]}return o}
export function fromLine(l){const n=l.length>>1,o=new Array(n);for(let i=0;i<n;i++)o[i]=toInt(l[2*i],l[2*i+1]);return o}
export function length(l){let s=0;for(let i=2;i<l.length;i+=2)s+=Math.hypot(l[i]-l[i-2],l[i+1]-l[i-1]);return s}
/* Douglas-Peucker on a mm line. */
export function simplify(l,tol=0.02){
  const n=l.length>>1;if(n<3)return l;
  const keep=new Uint8Array(n);keep[0]=keep[n-1]=1;const st=[0,n-1],t2=tol*tol;
  while(st.length){const b=st.pop(),a=st.pop();if(b-a<2)continue;
    const ax=l[2*a],ay=l[2*a+1],dx=l[2*b]-ax,dy=l[2*b+1]-ay,dd=dx*dx+dy*dy;let m=-1,md=t2;
    for(let i=a+1;i<b;i++){const px=l[2*i]-ax,py=l[2*i+1]-ay;let d;
      if(dd<1e-12)d=px*px+py*py;else{const u=Math.max(0,Math.min(1,(px*dx+py*dy)/dd)),ex=px-u*dx,ey=py-u*dy;d=ex*ex+ey*ey}
      if(d>md){md=d;m=i}}
    if(m>=0){keep[m]=1;st.push(a,m,m,b)}}
  const o=[];for(let i=0;i<n;i++)if(keep[i])o.push(l[2*i],l[2*i+1]);return o}
