/* The printer's own start, end and layer-change G-code is written with Slic3r placeholders:
   {expression}, [variable] and {if a}…{elsif b}…{else}…{endif}. This fills them in.
   An unknown name throws, so a half-filled start sequence can never reach the printer. */

function tokens(src){
  const out=[],re=/\s*(?:(\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+)|"([^"]*)"|([A-Za-z_][A-Za-z0-9_]*)|(==|!=|<=|>=|&&|\|\||[-+*\/%<>!()\[\],]))/y;
  let m;re.lastIndex=0;
  while(re.lastIndex<src.length){
    if(/^\s*$/.test(src.slice(re.lastIndex)))break;
    m=re.exec(src);if(!m)throw new Error('cannot read "'+src+'"');
    if(m[1]!==undefined)out.push({t:'n',v:parseFloat(m[1])});else if(m[2]!==undefined)out.push({t:'s',v:m[2]});
    else if(m[3]!==undefined)out.push({t:'i',v:m[3]});else out.push({t:'o',v:m[4]})}
  return out}

const scalar=v=>Array.isArray(v)?v[0]:v;
export function evaluate(src,vars){
  const tk=tokens(src);let p=0;
  const peek=v=>p<tk.length&&tk[p].t==='o'&&tk[p].v===v,word=v=>p<tk.length&&tk[p].t==='i'&&tk[p].v===v;
  const eat=v=>{if(!peek(v))throw new Error('expected '+v+' in "'+src+'"');p++};
  const prim=()=>{
    const t=tk[p++];if(!t)throw new Error('unfinished "'+src+'"');
    if(t.t==='n'||t.t==='s')return t.v;
    if(t.t==='o'&&t.v==='('){const v=or();eat(')');return v}
    if(t.t==='i'){
      if(t.v==='true')return true;if(t.v==='false')return false;
      if(peek('(')){p++;const a=[];if(!peek(')'))do a.push(scalar(or()));while(peek(',')&&++p);eat(')');
        const f={min:Math.min,max:Math.max,round:Math.round,int:Math.trunc,floor:Math.floor,ceil:Math.ceil,abs:Math.abs}[t.v];
        if(!f)throw new Error('unknown function '+t.v);return f(...a)}
      if(!(t.v in vars))throw new Error('unknown placeholder '+t.v);
      let v=vars[t.v];
      if(peek('[')){p++;const k=scalar(or());eat(']');if(Array.isArray(v))v=v[Math.min(k,v.length-1)]}
      return v}
    throw new Error('unexpected '+t.v+' in "'+src+'"')};
  const unary=()=>{if(peek('!')||word('not')){p++;return !truthy(unary())}if(peek('-')){p++;return -scalar(unary())}if(peek('+')){p++;return +scalar(unary())}return prim()};
  const mul=()=>{let a=unary();for(;;){if(peek('*')){p++;a=scalar(a)*scalar(unary())}else if(peek('/')){p++;a=scalar(a)/scalar(unary())}else if(peek('%')){p++;a=scalar(a)%scalar(unary())}else return a}};
  const add=()=>{let a=mul();for(;;){if(peek('+')){p++;a=scalar(a)+scalar(mul())}else if(peek('-')){p++;a=scalar(a)-scalar(mul())}else return a}};
  const cmp=()=>{let a=add();for(;;){const o=p<tk.length&&tk[p].t==='o'?tk[p].v:'';
    if(o==='=='){p++;a=same(scalar(a),scalar(add()))}else if(o==='!='){p++;a=!same(scalar(a),scalar(add()))}
    else if(o==='<'){p++;a=scalar(a)<scalar(add())}else if(o==='>'){p++;a=scalar(a)>scalar(add())}
    else if(o==='<='){p++;a=scalar(a)<=scalar(add())}else if(o==='>='){p++;a=scalar(a)>=scalar(add())}else return a}};
  const and=()=>{let a=cmp();while(peek('&&')||word('and')){p++;const b=cmp();a=truthy(a)&&truthy(b)}return a};
  const or=()=>{let a=and();while(peek('||')||word('or')){p++;const b=and();a=truthy(a)||truthy(b)}return a};
  const v=or();if(p<tk.length)throw new Error('cannot read "'+src+'"');return v}
const truthy=v=>{v=scalar(v);return typeof v==='string'?v!==''&&v!=='0'&&v!=='false':!!v};
const same=(a,b)=>typeof a==='number'||typeof b==='number'?Number(a)===Number(b):String(a)===String(b);
const show=v=>{v=scalar(v);if(typeof v==='boolean')return v?'1':'0';if(typeof v!=='number')return String(v);
  if(Number.isInteger(v))return String(v);return String(Math.round(v*1e5)/1e5)};

export function render(src,vars){
  let out='';const st=[];                 /* st: {live: this branch prints, done: an earlier branch already printed, outer: parent prints} */
  const live=()=>st.length?st[st.length-1].live:true;
  const text=s=>{if(live())out+=s.replace(/\[([A-Za-z_][A-Za-z0-9_]*)\]/g,(m,k)=>k in vars?show(vars[k]):m)};
  const re=/\{([^{}]*)\}/g;let last=0,m;
  while((m=re.exec(src))){
    text(src.slice(last,m.index));last=re.lastIndex;
    const body=m[1].trim(),c=/^(if|elsif|elif|else|endif)\b\s*([\s\S]*)$/.exec(body);
    if(!c){if(live())out+=show(evaluate(body,vars));continue}
    if(c[1]==='if'){const outer=live(),v=outer&&truthy(evaluate(c[2],vars));st.push({live:v,done:v,outer})}
    else if(!st.length)throw new Error('{'+c[1]+'} without {if}');
    else if(c[1]==='endif')st.pop();
    else{const s=st[st.length-1];
      if(c[1]==='else'){s.live=s.outer&&!s.done;s.done=true}
      else{const v=s.outer&&!s.done&&truthy(evaluate(c[2],vars));s.live=v;if(v)s.done=true}}}
  if(st.length)throw new Error('{if} without {endif}');
  text(src.slice(last));return out}
