/* Strokes to an order of work: placed on the plate, filled, cut to where the pen can reach, joined end to end,
   put in a short order, one pen at a time. */

/* Place a drawing: its middle at (x, y), turned by rot degrees, scaled by k. */
export function placeStrokes(d,{x,y,rot=0,k=1}){
  const a=rot*Math.PI/180,c=Math.cos(a)*k,s=Math.sin(a)*k,cx=d.w/2,cy=d.h/2;
  return d.strokes.map(q=>{const o=new Float64Array(q.pts.length);for(let i=0;i<o.length;i+=2){const u=q.pts[i]-cx,v=q.pts[i+1]-cy;o[i]=x+c*u-s*v;o[i+1]=y+s*u+c*v}return {...q,pts:o}})}

/* Even-odd hatching of closed outlines, in lines `gap` apart at `angle` degrees. */
export function hatch(rings,gap,angle){
  const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a),E=[];let lo=Infinity,hi=-Infinity;
  for(const r of rings)for(let i=0,n=r.length;i<n;i+=2){const j=(i+2)%n,x0=c*r[i]+s*r[i+1],y0=-s*r[i]+c*r[i+1],x1=c*r[j]+s*r[j+1],y1=-s*r[j]+c*r[j+1];lo=Math.min(lo,y0);hi=Math.max(hi,y0);if(y0!==y1)E.push(y0<y1?[y0,y1,x0,(x1-x0)/(y1-y0)]:[y1,y0,x1,(x0-x1)/(y0-y1)])}
  E.sort((p,q)=>p[0]-q[0]);const out=[];let k=0,live=[];
  for(let y=(Math.floor(lo/gap)+0.5)*gap;y<hi;y+=gap){while(k<E.length&&E[k][0]<=y)live.push(E[k++]);live=live.filter(e=>e[1]>y);
    const X=live.map(e=>e[2]+(y-e[0])*e[3]).sort((p,q)=>p-q);
    for(let i=0;i+1<X.length;i+=2){const p=X[i]+gap*0.3,q=X[i+1]-gap*0.3;if(q-p>gap*0.3)out.push([c*p-s*y,s*p+c*y,c*q-s*y,s*q+c*y])}}
  return out}

/* The pieces of an open line inside a rectangle. */
export function clipLine(p,[x0,y0,x1,y1]){
  const out=[];let cur=null;
  for(let i=2;i<p.length;i+=2){const ax=p[i-2],ay=p[i-1],dx=p[i]-ax,dy=p[i+1]-ay;let t0=0,t1=1,ok=true;
    for(const [q,r] of [[-dx,ax-x0],[dx,x1-ax],[-dy,ay-y0],[dy,y1-ay]]){if(q===0){if(r<0){ok=false;break}}else{const t=r/q;if(q<0){if(t>t1){ok=false;break}if(t>t0)t0=t}else{if(t<t0){ok=false;break}if(t<t1)t1=t}}}
    if(!ok){cur=null;continue}
    if(!cur||t0>0){cur=[ax+t0*dx,ay+t0*dy];out.push(cur)}cur.push(ax+t1*dx,ay+t1*dy);if(t1<1)cur=null}
  return out}

const dist=(a,b,c,d)=>Math.hypot(a-c,b-d);
/* A short order for the lines of one pen: always the nearest free end next (found through a grid), then lines
   that meet within `join` are drawn without lifting. A closed line may be entered at any of its corners. */
export function order(lines,from=[0,0],join=0.1){
  const n=lines.length;if(!n)return [];
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;const ends=[];
  const loop=lines.map(l=>l.length>=8&&dist(l[0],l[1],l[l.length-2],l[l.length-1])<1e-6);
  lines.forEach((l,i)=>{const m=l.length,add=(j)=>{const x=l[j],y=l[j+1];ends.push([x,y,i,j]);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)};
    if(loop[i]){const step=Math.max(1,Math.floor((m/2-1)/16));for(let j=0;j<m/2-1;j+=step)add(2*j)}else{add(0);add(m-2)}});
  const cell=Math.max(0.5,Math.sqrt(Math.max(1,(x1-x0)*(y1-y0))/ends.length)*1.5),W=Math.floor((x1-x0)/cell)+1,H=Math.floor((y1-y0)/cell)+1,G=new Map();
  for(const e of ends){const q=Math.floor((e[1]-y0)/cell)*W+Math.floor((e[0]-x0)/cell);let b=G.get(q);if(!b)G.set(q,b=[]);b.push(e)}
  const done=new Uint8Array(n),out=[];let x=from[0],y=from[1];
  for(let c=0;c<n;c++){
    const cx=Math.min(W-1,Math.max(0,Math.floor((x-x0)/cell))),cy=Math.min(H-1,Math.max(0,Math.floor((y-y0)/cell)));let best=null,bd=Infinity;
    for(let r=0;r<=Math.max(W,H);r++){
      if(best&&(r-1)*cell>bd)break;
      for(let j=cy-r;j<=cy+r;j++){if(j<0||j>=H)continue;const edge=Math.abs(j-cy)===r;
        for(let i=cx-r;i<=cx+r;i+=edge||r===0?1:2*r){if(i<0||i>=W)continue;const b=G.get(j*W+i);if(!b)continue;
          let w=0;for(const e of b){if(done[e[2]])continue;b[w++]=e;const d=dist(e[0],e[1],x,y);if(d<bd){bd=d;best=e}}b.length=w}}}
    if(!best)break;done[best[2]]=1;let l=lines[best[2]];const j=best[3];
    if(loop[best[2]]){if(j){const q=new Float64Array(l.length),m=l.length-2;for(let i=0;i<=m;i++)q[i]=l[(j+i)%m];q[m]=q[0];q[m+1]=q[1];l=q}}
    else if(j)l=flip(l);
    const p=out[out.length-1];
    if(p&&bd<=join){const q=new Float64Array(p.length+l.length-(bd<1e-6?2:0));q.set(p);q.set(bd<1e-6?l.subarray?l.subarray(2):l.slice(2):l,p.length);out[out.length-1]=q}else out.push(l);
    x=l[l.length-2];y=l[l.length-1]}
  return out}
const flip=l=>{const o=new Float64Array(l.length);for(let i=0;i<l.length;i+=2){o[i]=l[l.length-2-i];o[i+1]=l[l.length-1-i]}return o};

const light=h=>{const v=parseInt(h.slice(1),16);return 0.3*(v>>16)+0.59*(v>>8&255)+0.11*(v&255)};
/* Which pens a drawing asks for, light ink first so a dark tip never drags through wet dark ink onto a light one.
   by: 'colour' | 'layer' | 'one'. Returns [{key, name, colour}], eight at most (the rest share the last). */
export function pensOf(d,by='colour',ink='#000000'){
  if(by==='one')return [{key:'*',name:'Pen',colour:ink}];const m=new Map();
  for(const s of d.strokes)for(const c of [s.colour,s.fill]){if(!c)continue;const key=by==='layer'?s.layer||'Drawing':c;if(!m.has(key))m.set(key,{key,name:by==='layer'?key:c,colour:c})}
  const l=[...m.values()];if(by==='colour')l.sort((a,b)=>light(b.colour)-light(a.colour));return l.slice(0,8)}

/* The whole job. K: plot settings; area: [x0,y0,x1,y1] the pen may touch. Returns [{pen, lines}], and what was cut. */
export function planPlot(d,place,K,area,pens,hidden=new Set()){
  const S=placeStrokes(d,place),bins=pens.map(()=>[]),find=new Map(pens.map((p,i)=>[p.key,i]));let cut=0,total=0;
  const bin=(s,c)=>K.penBy==='one'?0:find.get(K.penBy==='layer'?s.layer||'Drawing':c)??pens.length-1;
  const put=(k,l)=>{if(hidden.has(pens[k].key))return;let L=0,m=0;for(let i=2;i<l.length;i+=2)L+=dist(l[i],l[i+1],l[i-2],l[i-1]);total+=L;
    for(const q of clipLine(l,area)){let z=0;for(let i=2;i<q.length;i+=2)z+=dist(q[i],q[i+1],q[i-2],q[i-1]);if(z>1e-3){m+=z;bins[k].push(Float64Array.from(q))}}cut+=L-m};
  const shut=s=>{const o=new Float64Array(s.pts.length+2);o.set(s.pts);o[s.pts.length]=s.pts[0];o[s.pts.length+1]=s.pts[1];return o},groups=new Map();
  for(const s of S){
    if(s.colour)put(bin(s,s.colour),s.closed?shut(s):s.pts);
    if(s.fill){const key=s.shape||s;let g=groups.get(key);if(!g)groups.set(key,g={s,rings:[]});if(s.pts.length>=6)g.rings.push(s.pts);
      /* a shape with a fill and no outline is drawn round its edge; white is paper */
      if(!s.colour&&s.fill!=='#ffffff')put(bin(s,s.fill),shut(s))}}
  if(K.fill!=='none')for(const {s,rings} of groups.values()){if(s.fill==='#ffffff')continue;const k=bin(s,s.fill);for(const l of hatch(rings,K.fillGap,K.fillAngle))put(k,l);if(K.fill==='cross')for(const l of hatch(rings,K.fillGap,K.fillAngle+90))put(k,l)}
  let at=[area[0],area[1]];const out=[];
  pens.forEach((pen,k)=>{if(!bins[k].length)return;const lines=order(bins[k],at,K.join),l=lines[lines.length-1];at=[l[l.length-2],l[l.length-1]];out.push({pen,index:k,lines})});
  return {groups:out,cut:total>0?cut/total:0}}
