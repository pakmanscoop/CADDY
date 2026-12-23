/* Drawings to strokes. Every reader returns
     {strokes:[{pts, closed, colour, layer, fill}], w, h, unit, notes:[text]}
   with pts a flat [x,y,...] in millimetres, y up, the drawing's box starting at 0,0. colour is '#rrggbb'; fill is
   the fill colour of a closed shape or null. A stroke with colour null is only a fill. Text cannot be plotted as
   it stands (a file names a font, not its lines): it is counted in the notes. */

const TOL=0.04;                                             /* how far a flattened curve may stray, mm */
const hex2=v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0');
const NAMED={black:'#000000',white:'#ffffff',red:'#ff0000',green:'#008000',blue:'#0000ff',yellow:'#ffff00',cyan:'#00ffff',aqua:'#00ffff',magenta:'#ff00ff',fuchsia:'#ff00ff',gray:'#808080',grey:'#808080',orange:'#ffa500',purple:'#800080',brown:'#a52a2a',pink:'#ffc0cb',lime:'#00ff00',navy:'#000080',teal:'#008080',maroon:'#800000',silver:'#c0c0c0',olive:'#808000'};
export function colourOf(s){
  if(!s)return null;s=s.trim().toLowerCase();if(s==='none'||s==='transparent')return null;
  if(/^#[0-9a-f]{3}$/.test(s))return '#'+[...s.slice(1)].map(c=>c+c).join('');if(/^#[0-9a-f]{6}/.test(s))return s.slice(0,7);
  const m=/^rgba?\(([^)]+)\)/.exec(s);if(m){const v=m[1].split(/[\s,\/]+/).filter(Boolean).map(x=>x.endsWith('%')?parseFloat(x)*2.55:parseFloat(x));return '#'+v.slice(0,3).map(hex2).join('')}
  return NAMED[s]||'#000000'}

/* ---------- curves ---------- */
function cubic(o,x0,y0,x1,y1,x2,y2,x3,y3,tol){
  const d=Math.max(Math.hypot(x0-2*x1+x2,y0-2*y1+y2),Math.hypot(x1-2*x2+x3,y1-2*y2+y3)),n=Math.max(1,Math.min(400,Math.ceil(Math.sqrt(0.75*d/tol))));
  for(let i=1;i<=n;i++){const t=i/n,u=1-t,a=u*u*u,b=3*u*u*t,c=3*u*t*t,e=t*t*t;o.push(a*x0+b*x1+c*x2+e*x3,a*y0+b*y1+c*y2+e*y3)}}
const steps=(r,sweep,tol)=>Math.max(2,Math.min(720,Math.ceil(Math.abs(sweep)/(2*Math.acos(Math.max(0,1-tol/Math.max(r,tol)))))));
/* points of an ellipse arc, both ends included */
function arc(cx,cy,rx,ry,rot,a0,sweep,tol){const n=steps(Math.max(rx,ry),sweep,tol),o=[],c=Math.cos(rot),s=Math.sin(rot);
  for(let i=0;i<=n;i++){const a=a0+sweep*i/n,x=rx*Math.cos(a),y=ry*Math.sin(a);o.push(cx+c*x-s*y,cy+s*x+c*y)}return o}

/* ---------- XML, just enough of it ---------- */
const unesc=s=>s.replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16)||32)).replace(/&#(\d+);/g,(_,d)=>String.fromCodePoint(+d||32)).replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&');
export function xml(text){
  const root={tag:'',at:{},kids:[],text:''},stack=[root],re=/<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^>\[]|\[[\s\S]*?\])*>|<\/([^\s>]+)\s*>|<([^\s\/>]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g;let m;
  while((m=re.exec(text))){const top=stack[stack.length-1];
    if(m[1]!==undefined)top.text+=m[1];else if(m[6]!==undefined)top.text+=unesc(m[6]);
    else if(m[2]){for(let i=stack.length-1;i>0;i--)if(stack[i].tag===m[2]){stack.length=i;break}}
    else if(m[3]){const at={};for(const a of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))at[a[1]]=unesc(a[2]??a[3]);
      const n={tag:m[3],at,kids:[],text:''};top.kids.push(n);if(!m[5])stack.push(n)}}
  return root}

/* ---------- SVG ---------- */
const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
const nums=s=>(String(s||'').match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)||[]).map(Number);
function transform(s){let M=[1,0,0,1,0,0];
  for(const m of String(s||'').matchAll(/(\w+)\s*\(([^)]*)\)/g)){const v=nums(m[2]),r=(v[0]||0)*Math.PI/180;let t;
    if(m[1]==='matrix'&&v.length===6)t=v;else if(m[1]==='translate')t=[1,0,0,1,v[0]||0,v[1]||0];else if(m[1]==='scale')t=[v[0],0,0,v[1]??v[0],0,0];
    else if(m[1]==='rotate'){const c=Math.cos(r),q=Math.sin(r),x=v[1]||0,y=v[2]||0;t=[c,q,-q,c,x-c*x+q*y,y-q*x-c*y]}
    else if(m[1]==='skewX')t=[1,0,Math.tan(r),1,0,0];else if(m[1]==='skewY')t=[1,Math.tan(r),0,1,0,0];else continue;
    M=mul(M,t)}
  return M}
const UNIT={mm:1,cm:10,in:25.4,pt:25.4/72,pc:25.4/6,px:25.4/96,q:0.25};
const len=s=>{const m=/^\s*([-+.\deE]+?)\s*(mm|cm|in|pt|pc|px|q)?\s*$/i.exec(s||'');return m&&isFinite(+m[1])?+m[1]*UNIT[(m[2]||'px').toLowerCase()]:null};

/* path data to sub-paths in the path's own units */
export function pathData(d,tol){
  const out=[];let p=null,x=0,y=0,sx=0,sy=0,cx=0,cy=0,last='';
  const start=()=>{if(!p){p={pts:[x,y],closed:false};out.push(p)}return p.pts};
  const tok=String(d||'').match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g)||[];let i=0,cmd='';
  /* arc flags may be written without spaces ("a1 1 0 00 5 5"): they are read one character at a time */
  const num=()=>{const v=+tok[i++];return isFinite(v)?v:0},flag=()=>{const t=tok[i]||'0';if(t.length>1&&/^[01]/.test(t)){tok[i]=t.slice(1);return +t[0]}i++;return +t?1:0};
  while(i<tok.length){
    if(/[a-zA-Z]/.test(tok[i]))cmd=tok[i++];else if(!cmd||/z/i.test(cmd)){i++;continue}
    const c=cmd.toUpperCase(),rel=cmd!==c,ox=rel?x:0,oy=rel?y:0;
    if(c==='M'){x=ox+num();y=oy+num();sx=x;sy=y;p=null;cmd=rel?'l':'L'}
    else if(c==='L'){const o=start();x=ox+num();y=oy+num();o.push(x,y)}
    else if(c==='H'){const o=start();x=ox+num();o.push(x,y)}
    else if(c==='V'){const o=start();y=oy+num();o.push(x,y)}
    else if(c==='C'||c==='S'){const o=start();let x1,y1;if(c==='C'){x1=ox+num();y1=oy+num()}else{x1=/[CS]/.test(last)?2*x-cx:x;y1=/[CS]/.test(last)?2*y-cy:y}
      const x2=ox+num(),y2=oy+num(),x3=ox+num(),y3=oy+num();cubic(o,x,y,x1,y1,x2,y2,x3,y3,tol);cx=x2;cy=y2;x=x3;y=y3}
    else if(c==='Q'||c==='T'){const o=start();let x1,y1;if(c==='Q'){x1=ox+num();y1=oy+num()}else{x1=/[QT]/.test(last)?2*x-cx:x;y1=/[QT]/.test(last)?2*y-cy:y}
      const x3=ox+num(),y3=oy+num();cubic(o,x,y,x+2*(x1-x)/3,y+2*(y1-y)/3,x3+2*(x1-x3)/3,y3+2*(y1-y3)/3,x3,y3,tol);cx=x1;cy=y1;x=x3;y=y3}
    else if(c==='A'){const o=start();let rx=Math.abs(num()),ry=Math.abs(num());const rot=num()*Math.PI/180,big=flag(),sw=flag(),x2=ox+num(),y2=oy+num();
      if(!rx||!ry)o.push(x2,y2);else if(x2!==x||y2!==y){
        const C=Math.cos(rot),S=Math.sin(rot),dx=(x-x2)/2,dy=(y-y2)/2,a=C*dx+S*dy,b=-S*dx+C*dy,k=a*a/(rx*rx)+b*b/(ry*ry);if(k>1){rx*=Math.sqrt(k);ry*=Math.sqrt(k)}
        const q=Math.sqrt(Math.max(0,(rx*rx*ry*ry-rx*rx*b*b-ry*ry*a*a)/(rx*rx*b*b+ry*ry*a*a)))*(big===sw?-1:1),u=q*rx*b/ry,v=-q*ry*a/rx;
        const a0=Math.atan2((b-v)/ry,(a-u)/rx);let da=Math.atan2((-b-v)/ry,(-a-u)/rx)-a0;if(sw&&da<0)da+=2*Math.PI;if(!sw&&da>0)da-=2*Math.PI;
        const t=arc(C*u-S*v+(x+x2)/2,S*u+C*v+(y+y2)/2,rx,ry,rot,a0,da,tol);for(let j=2;j<t.length;j++)o.push(t[j])}
      x=x2;y=y2}
    else if(c==='Z'){if(p){const q=p.pts,n=q.length;if(Math.hypot(q[n-2]-sx,q[n-1]-sy)<1e-9&&n>4)q.length=n-2;p.closed=true}x=sx;y=sy;p=null}
    last=c}
  return out.filter(q=>q.pts.length>=4)}

const SKIP=new Set(['defs','symbol','clipPath','mask','marker','pattern','linearGradient','radialGradient','filter','metadata','style','title','desc','script','foreignObject']);
export function readSVG(text){
  const root=xml(text),find=n=>n.tag.replace(/^svg:/,'')==='svg'?n:n.kids.map(find).find(Boolean),svg=find(root);
  if(!svg)throw new Error('Not an SVG file');
  const ids=new Map(),css=[];(function walk(n){if(n.at.id)ids.set(n.at.id,n);
    if(/(^|:)style$/.test(n.tag))for(const m of n.text.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{([^}]*)\}/g))for(const s of m[1].split(','))css.push([s.trim(),decl(m[2])]);
    n.kids.forEach(walk)})(svg);
  function decl(s){const o={};for(const p of String(s||'').split(';')){const i=p.indexOf(':');if(i>0)o[p.slice(0,i).trim()]=p.slice(i+1).replace('!important','').trim()}return o}
  /* page: width and height in real units over the viewBox; plain pixels are 96 to the inch */
  const vb=nums(svg.at.viewBox),W=/%/.test(svg.at.width||'')?null:len(svg.at.width),H=/%/.test(svg.at.height||'')?null:len(svg.at.height),box=vb.length===4&&vb[2]>0&&vb[3]>0?vb:null;
  let k=UNIT.px;if(box)k=W&&H?Math.min(W/box[2],H/box[3]):W?W/box[2]:H?H/box[3]:UNIT.px;
  const strokes=[],notes=[];let texts=0,images=0,depth=0;
  const look=(n,up)=>{const cls=(n.at.class||'').split(/\s+/),o={};for(const [s,d] of css)if(s==='*'||s===n.tag||s==='#'+n.at.id||cls.some(c=>c&&(s==='.'+c||s===n.tag+'.'+c)))Object.assign(o,d);
    const st={...o};for(const a of ['stroke','fill','display','visibility','color'])if(n.at[a]!==undefined&&st[a]===undefined)st[a]=n.at[a];Object.assign(st,decl(n.at.style));
    const v={...up};for(const a of ['stroke','fill','color','visibility'])if(st[a]!==undefined&&st[a]!=='inherit')v[a]=st[a]==='currentColor'?(st.color||up.color):st[a];v.display=st.display;return v};
  function draw(n,M,up,layer){
    const tag=n.tag.replace(/^svg:/,'');if(SKIP.has(tag)||depth>40)return;
    const st=look(n,up);if(st.display==='none')return;
    if(n.at.transform)M=mul(M,transform(n.at.transform));
    if(n.at['inkscape:groupmode']==='layer'||(tag==='g'&&n.at.id&&!layer))layer=n.at['inkscape:label']||n.at.id;
    if(tag==='text'){texts++;return}if(tag==='image'){images++;return}
    if(tag==='use'){const t=ids.get((n.at.href||n.at['xlink:href']||'').replace(/^#/,''));if(t){depth++;const Q=mul(M,[1,0,0,1,+n.at.x||0,+n.at.y||0]);if(t.tag==='symbol'){const s=look(t,st);t.kids.forEach(c=>draw(c,Q,s,layer))}else draw(t,Q,st,layer);depth--}return}
    const sc=Math.sqrt(Math.abs(M[0]*M[3]-M[1]*M[2]))||1,tol=TOL/sc,v=a=>len2(n.at[a]);let subs=null;
    const lp=a=>nums(n.at[a]);
    if(tag==='path')subs=pathData(n.at.d,tol);
    else if(tag==='line')subs=[{pts:[v('x1'),v('y1'),v('x2'),v('y2')],closed:false}];
    else if(tag==='polyline'||tag==='polygon'){const q=lp('points');if(q.length%2)q.pop();subs=[{pts:q,closed:tag==='polygon'}]}
    else if(tag==='circle'||tag==='ellipse'){const rx=v(tag==='circle'?'r':'rx'),ry=v(tag==='circle'?'r':'ry');if(rx>0&&ry>0){const q=arc(v('cx'),v('cy'),rx,ry,0,0,2*Math.PI,tol);q.length-=2;subs=[{pts:q,closed:true}]}}
    else if(tag==='rect'){const x=v('x'),y=v('y'),w=v('width'),h=v('height');let rx=n.at.rx!==undefined?v('rx'):v('ry'),ry=n.at.ry!==undefined?v('ry'):rx;rx=Math.min(rx,w/2);ry=Math.min(ry,h/2);
      if(w>0&&h>0)subs=rx>0&&ry>0?pathData(`M${x+rx} ${y}H${x+w-rx}A${rx} ${ry} 0 0 1 ${x+w} ${y+ry}V${y+h-ry}A${rx} ${ry} 0 0 1 ${x+w-rx} ${y+h}H${x+rx}A${rx} ${ry} 0 0 1 ${x} ${y+h-ry}V${y+ry}A${rx} ${ry} 0 0 1 ${x+rx} ${y}Z`,tol):[{pts:[x,y,x+w,y,x+w,y+h,x,y+h],closed:true}]}
    if(subs&&st.visibility!=='hidden'){const s=colourOf(st.stroke),f=tag==='line'?null:colourOf(st.fill===undefined?'black':st.fill),id=f?{}:null;
      if(s||f)for(const q of subs){if(q.pts.length<4)continue;const o=new Array(q.pts.length);for(let i=0;i<o.length;i+=2){const x=q.pts[i],y=q.pts[i+1];o[i]=M[0]*x+M[2]*y+M[4];o[i+1]=-(M[1]*x+M[3]*y+M[5])}
        strokes.push({pts:o,closed:q.closed,colour:s,layer:layer||'',fill:f,shape:id})}}
    n.kids.forEach(c=>draw(c,M,st,layer))}
  function len2(s){if(s===undefined)return 0;const m=/^\s*([-+.\deE]+?)\s*([a-z]+)?\s*$/i.exec(s);return m?+m[1]*(m[2]&&UNIT[m[2].toLowerCase()]?UNIT[m[2].toLowerCase()]/UNIT.px:1)||0:0}
  const st0=look(svg,{fill:undefined,stroke:undefined});svg.kids.forEach(c=>draw(c,[k,0,0,k,0,0],st0,''));
  if(texts)notes.push(`${texts} text object${texts>1?'s':''} left out: convert text to paths`);if(images)notes.push(`${images} embedded picture${images>1?'s':''} left out`);
  return box&&strokes.length?finish(strokes,notes,[box[0]*k,-(box[1]+box[3])*k,(box[0]+box[2])*k,-box[1]*k]):finish(strokes,notes)}

/* ---------- DXF (text form) ---------- */
const ACI={1:'#ff0000',2:'#ffff00',3:'#00ff00',4:'#00ffff',5:'#0000ff',6:'#ff00ff',7:'#000000',8:'#808080',9:'#c0c0c0'};
const aci=n=>{if(ACI[n])return ACI[n];if(n>=250)return '#'+hex2(50+(n-250)*40).repeat(3);if(n<10)return '#000000';
  const h=((n-n%10)/10-1)*15,v=[1,.65,.5,.3,.15][(n%10)>>1],s=n%2?.5:1,f=q=>{const j=(q+h/60)%6;return 255*v*(1-s*Math.max(0,Math.min(1,j,4-j)))};return '#'+hex2(f(5))+hex2(f(3))+hex2(f(1))};
const INS={1:25.4,2:304.8,4:1,5:10,6:1000,8:25.4e-6,9:0.0254,10:914.4,13:0.001,14:100};
export function readDXF(text){
  if(/^AutoCAD Binary DXF/.test(text))throw new Error('Binary DXF: save it as text (ASCII) DXF');
  const L=text.split(/\r\n|\r|\n/),P=[];for(let i=0;i+1<L.length;i+=2){const c=parseInt(L[i],10);if(isNaN(c)){i--;continue}P.push([c,L[i+1].trim()])}
  let unit=0;const layers=new Map(),blocks=new Map(),model=[];let sec='',i=0,block=null,vars='';
  const V=(e,c,d=0)=>{const v=e.g.find(q=>q[0]===c);return v?+v[1]||0:d},T=(e,c)=>{const v=e.g.find(q=>q[0]===c);return v?v[1]:''};
  while(i<P.length){const [c,v]=P[i];
    if(c===0&&v==='SECTION'){sec=P[i+1]?P[i+1][1]:'';i+=2;continue}if(c===0&&v==='ENDSEC'){sec='';i++;continue}
    if(sec==='HEADER'){if(c===9)vars=v;else if(vars==='$INSUNITS'&&c===70)unit=+v;i++;continue}
    if(c!==0){i++;continue}
    const e={t:v,g:[]};i++;while(i<P.length&&P[i][0]!==0)e.g.push(P[i++]);
    if(sec==='TABLES'&&v==='LAYER')layers.set(T(e,2),{c:Math.abs(V(e,62,7)),off:V(e,62,7)<0||(V(e,70)&1)===1,rgb:e.g.find(q=>q[0]===420)});
    else if(sec==='BLOCKS'){if(v==='BLOCK')blocks.set(T(e,2),block={x:V(e,10),y:V(e,20),list:[]});else if(v==='ENDBLK')block=null;else if(block)add(block.list,e)}
    else if(sec==='ENTITIES')add(model,e)}
  function add(list,e){const p=list[list.length-1];if(e.t==='VERTEX'&&p&&p.t==='POLYLINE')(p.v||(p.v=[])).push(e);else if(e.t!=='SEQEND')list.push(e)}
  if(!model.length)throw new Error(sec===''&&!P.length?'Not a DXF file':'No drawing in this DXF');
  const k=INS[unit]||1,strokes=[],left={},notes=[];if(!INS[unit])notes.push('No unit in the DXF: read as mm');
  const bulge=(o,x0,y0,x1,y1,b)=>{if(!b){o.push(x1,y1);return}
    const a=4*Math.atan(b),c=Math.hypot(x1-x0,y1-y0);if(c<1e-12)return;const r=c/2/Math.sin(Math.abs(a)/2),h=r*Math.cos(a/2)*Math.sign(b),nx=-(y1-y0)/c,ny=(x1-x0)/c,cx=(x0+x1)/2+nx*h,cy=(y0+y1)/2+ny*h;
    const q=arc(cx,cy,r,r,0,Math.atan2(y0-cy,x0-cx),a,TOL/k);for(let j=2;j<q.length;j++)o.push(q[j])};
  function draw(list,M,up,depth){
    for(const e of list){
      const name=T(e,8)||'0',ly=layers.get(name==='0'&&up?up.name:name)||{c:7};if(ly.off||V(e,60)===1||V(e,67)===1)continue;
      const rgb=e.g.find(q=>q[0]===420)||(!e.g.some(q=>q[0]===62&&+q[1]!==256)&&ly.rgb),n=V(e,62,256),col=n===0&&up?up.col:rgb?'#'+(+rgb[1]&0xffffff).toString(16).padStart(6,'0'):aci(n===256||n<=0?ly.c:n);
      const layer=name==='0'&&up?up.name:name,flip=V(e,230,1)<0?-1:1;let pts=null,closed=false;const Q=flip<0&&!['LINE','SPLINE','ELLIPSE'].includes(e.t)?mul(M,[-1,0,0,1,0,0]):M,all=c=>e.g.filter(q=>q[0]===c).map(q=>+q[1]||0);
      if(e.t==='LINE')pts=[V(e,10),V(e,20),V(e,11),V(e,21)];
      else if(e.t==='CIRCLE'){pts=arc(V(e,10),V(e,20),V(e,40),V(e,40),0,0,2*Math.PI,TOL/k);pts.length-=2;closed=true}
      else if(e.t==='ARC'){const a=V(e,50)*Math.PI/180;let s=V(e,51)*Math.PI/180-a;while(s<=1e-9)s+=2*Math.PI;pts=arc(V(e,10),V(e,20),V(e,40),V(e,40),0,a,s,TOL/k)}
      else if(e.t==='ELLIPSE'){const mx=V(e,11),my=V(e,21),r=Math.hypot(mx,my),a=V(e,41);let s=V(e,42,2*Math.PI)-a;while(s<=1e-9)s+=2*Math.PI;pts=arc(V(e,10),V(e,20),r,r*V(e,40,1),Math.atan2(my,mx),flip*a,flip*s,TOL/k);if(s>2*Math.PI-1e-6){closed=true;pts.length-=2}}
      else if(e.t==='LWPOLYLINE'||e.t==='POLYLINE'){const v=[];
        if(e.t==='POLYLINE'){if(V(e,70)&(16|64)){left.MESH=1;continue}for(const q of e.v||[])if(!(V(q,70)&16))v.push([V(q,10),V(q,20),V(q,42)])}
        else for(const [c,x] of e.g){if(c===10)v.push([+x,0,0]);else if(c===20&&v.length)v[v.length-1][1]=+x;else if(c===42&&v.length)v[v.length-1][2]=+x}
        if(v.length<2)continue;closed=!!(V(e,70)&1);pts=[v[0][0],v[0][1]];for(let j=1;j<v.length+(closed?1:0);j++){const a=v[j-1],b=v[j%v.length];bulge(pts,a[0],a[1],b[0],b[1],a[2])}
        if(closed)pts.length-=2}
      else if(e.t==='SPLINE'){const d=V(e,71,3),K=all(40),x=all(10),y=all(20),w=all(41);
        if(x.length>d&&K.length>=x.length+d+1){const n=x.length,a=K[d],b=K[n];let rough=0;for(let j=1;j<n;j++)rough+=Math.hypot(x[j]-x[j-1],y[j]-y[j-1]);
          const N=Math.max(8,Math.min(2000,Math.ceil(rough*k/0.4)));pts=[];
          for(let j=0;j<=N;j++){const u=j===N?b:a+(b-a)*j/N;let s=d;while(s<n-1&&u>=K[s+1])s++;
            const q=[];for(let r=0;r<=d;r++){const z=s-d+r,W=w[z]||1;q.push([x[z]*W,y[z]*W,W])}
            for(let r=1;r<=d;r++)for(let z=d;z>=r;z--){const g=K[z+1+s-r]-K[z+s-d],t=g?(u-K[z+s-d])/g:0;for(let m=0;m<3;m++)q[z][m]=(1-t)*q[z-1][m]+t*q[z][m]}
            pts.push(q[d][0]/q[d][2],q[d][1]/q[d][2])}
          closed=!!(V(e,70)&1)}
        else{const fx=all(11),fy=all(21);if(fx.length<2)continue;pts=[];fx.forEach((v,j)=>pts.push(v,fy[j]))}}
      else if(e.t==='INSERT'){const b=blocks.get(T(e,2));if(!b||depth>12)continue;const r=V(e,50)*Math.PI/180,c=Math.cos(r),s=Math.sin(r),sx=V(e,41,1),sy=V(e,42,1);
        for(let a=0;a<Math.min(200,V(e,70,1)||1);a++)for(let q=0;q<Math.min(200,V(e,71,1)||1);q++){const ox=a*V(e,44),oy=q*V(e,45);
          draw(b.list,mul(mul(Q,[c,s,-s,c,V(e,10)+c*ox-s*oy,V(e,20)+s*ox+c*oy]),[sx,0,0,sy,-b.x*sx,-b.y*sy]),{name:layer,col},depth+1)}
        continue}
      else if(e.t!=='POINT'&&e.t!=='VIEWPORT'&&e.t!=='ATTRIB'&&e.t!=='ATTDEF'){left[e.t]=(left[e.t]||0)+1;continue}
      if(!pts||pts.length<4||pts.some(v=>!isFinite(v)))continue;
      const o=new Array(pts.length);for(let j=0;j<o.length;j+=2){o[j]=Q[0]*pts[j]+Q[2]*pts[j+1]+Q[4];o[j+1]=Q[1]*pts[j]+Q[3]*pts[j+1]+Q[5]}
      strokes.push({pts:o,closed,colour:col,layer,fill:null})}}
  draw(model,[k,0,0,k,0,0],null,0);
  const n=(left.TEXT||0)+(left.MTEXT||0);if(n)notes.push(`${n} text object${n>1?'s':''} left out: explode text to lines`);
  const other=Object.keys(left).filter(t=>t!=='TEXT'&&t!=='MTEXT');if(other.length)notes.push('Left out: '+other.slice(0,4).join(', ').toLowerCase());
  return finish(strokes,notes)}

/* ---------- HPGL / PLT ---------- */
const PENS=['#000000','#ff0000','#0000ff','#008000','#ff00ff','#ffa500','#00ffff','#808080'];
export function readHPGL(text){
  const out=[];let x=0,y=0,down=false,rel=false,pen=1,cur=null;const u=1/40;
  for(const m of text.replace(/\x1b[^A-Z]*[A-Z]?/g,'').matchAll(/(PU|PD|PA|PR|SP|AA|CI)([^A-Za-z;]*)/gi)){const c=m[1].toUpperCase(),v=nums(m[2]);
    if(c==='SP'){pen=v[0]||1;cur=null;continue}if(c==='PU'){down=false;cur=null}if(c==='PD')down=true;if(c==='PA')rel=false;if(c==='PR')rel=true;
    const col=PENS[(pen-1)%8],lay='Pen '+pen;
    if(c==='CI'){const q=arc(x*u,y*u,v[0]*u,v[0]*u,0,0,2*Math.PI,TOL);q.length-=2;out.push({pts:q,closed:true,colour:col,layer:lay,fill:null});continue}
    if(c==='AA'){const a=Math.atan2(y-v[1],x-v[0]),r=Math.hypot(x-v[0],y-v[1]),s=(v[2]||0)*Math.PI/180,q=arc(v[0]*u,v[1]*u,r*u,r*u,0,a,s,TOL);if(down)out.push({pts:q,closed:false,colour:col,layer:lay,fill:null});x=v[0]+r*Math.cos(a+s);y=v[1]+r*Math.sin(a+s);cur=null;continue}
    for(let i=0;i+1<v.length;i+=2){const nx=rel?x+v[i]:v[i],ny=rel?y+v[i+1]:v[i+1];
      if(down){if(!cur){cur={pts:[x*u,y*u],closed:false,colour:col,layer:lay,fill:null};out.push(cur)}cur.pts.push(nx*u,ny*u)}x=nx;y=ny}}
  if(!out.length)throw new Error('No pen lines in this HPGL file');return finish(out.filter(s=>s.pts.length>=4),[])}

/* ---------- pictures ---------- */
/* Grey levels (0 black to 1 white, row by row from the top) to hatching: one set of lines where it is a little
   dark, crossed by more as it gets darker. w: width on paper in mm; gap: line spacing in mm. */
export function hatchPicture({grey,w:gw,h:gh},{w=150,gap=1,levels=4,colour='#000000'}={}){
  const h=w*gh/gw,out=[],s=Math.max(0.2,gap/3),A=[45,135,0,90];
  const at=(x,y)=>{const u=Math.min(gw-1,Math.max(0,Math.floor(x/w*gw))),v=Math.min(gh-1,Math.max(0,Math.floor((1-y/h)*gh)));return grey[v*gw+u]};
  for(let k=0;k<levels;k++){const cut=1-(k+0.6)/(levels+0.4),a=A[k%4]*Math.PI/180,c=Math.cos(a),q=Math.sin(a),R=Math.hypot(w,h)/2;
    for(let d=-R;d<=R;d+=gap){let a0=null,b0=0;
      for(let t=-R;t<=R+s;t+=s){const x=w/2+c*t-q*d,y=h/2+q*t+c*d,on=t<=R&&x>=0&&x<=w&&y>=0&&y<=h&&at(x,y)<cut;
        if(on){if(a0===null)a0=t;b0=t}else if(a0!==null){if(b0-a0>s*0.9)out.push({pts:[w/2+c*a0-q*d,h/2+q*a0+c*d,w/2+c*b0-q*d,h/2+q*b0+c*d],closed:false,colour,layer:'Shade '+(k+1),fill:null});a0=null}}}}
  return {strokes:out,w,h,notes:[]}}

/* ---------- shared ---------- */
/* moves the drawing to 0,0; page: its own box in the file, kept when the strokes lie inside it */
function finish(strokes,notes,page){
  if(!strokes.length)throw new Error(notes[0]||'No lines in this file');
  let b=[Infinity,Infinity,-Infinity,-Infinity];for(const s of strokes)for(let i=0;i<s.pts.length;i+=2){const x=s.pts[i],y=s.pts[i+1];if(x<b[0])b[0]=x;if(x>b[2])b[2]=x;if(y<b[1])b[1]=y;if(y>b[3])b[3]=y}
  void page;for(const s of strokes)for(let i=0;i<s.pts.length;i+=2){s.pts[i]-=b[0];s.pts[i+1]-=b[1]}
  return {strokes,w:b[2]-b[0],h:b[3]-b[1],notes}}

export function readDrawing(name,text){
  if(/\.svg$/i.test(name)||/<svg[\s>]/i.test(text.slice(0,4000)))return readSVG(text);
  if(/\.dxf$/i.test(name))return readDXF(text);
  if(/\.(plt|hpgl|hpg)$/i.test(name))return readHPGL(text);
  throw new Error('Not a drawing this tool reads')}

/* The test sheet: a cross 20 mm in from the drawing's front left corner (its true place gives the pen offset),
   a 100 mm square (scale), and rows of short strokes and curves. */
export function testSheet(){
  const s=[],add=(pts,closed=false,layer='Test')=>s.push({pts,closed,colour:'#000000',layer,fill:null});
  add([0,0,120,0,120,120,0,120],true);add([10,20,30,20]);add([20,10,20,30]);add([10,10,110,10,110,110,10,110],true);
  for(let i=0;i<=10;i++)add([10+10*i,0,10+10*i,i%5?3:6]);
  for(let r=0;r<4;r++){const o=[];for(let i=0;i<=160;i++)o.push(35+i*0.4,40+r*8+2.5*Math.sin(i*(0.12+0.09*r)));add(o)}
  for(let i=0;i<20;i++)add([36+i*3.2,76,36+i*3.2,82]);for(const r of [2,5,9]){const q=arc(68,96,r,r,0,0,2*Math.PI,TOL);q.length-=2;add(q,true)}
  return {strokes:s,w:120,h:120,notes:[]}}
