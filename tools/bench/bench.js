const puppeteer=require('/tmp/t/node_modules/puppeteer-core');const fs=require('fs'),http=require('http'),path=require('path');
const V=process.argv[2]||'old',Q=process.argv[3]||'';
(async()=>{
 const srv=http.createServer((q,r)=>{const f=path.join('/tmp/t',decodeURIComponent(q.url.split('?')[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':'text/html'});r.end(fs.readFileSync(f))}).listen(0);
 const port=srv.address().port;
 const b=await puppeteer.launch({protocolTimeout:900000,executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await b.newPage();await p.setViewport({width:1100,height:800,deviceScaleFactor:1});
 const errs=[];p.on('pageerror',e=>errs.push('PAGEERR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200))});
 await p.goto(`http://localhost:${port}/heavy.html?v=${V}&${Q}`);await p.waitForFunction('window.READY',{timeout:120000});await new Promise(r=>setTimeout(r,1500));
 const res=await p.evaluate(async()=>{
  const c=__c,med=a=>a.slice().sort((x,y)=>x-y)[a.length>>1],T=(f,n=5)=>{const a=[];for(let i=0;i<n;i++){const t=performance.now();f(i);a.push(performance.now()-t)}return +med(a).toFixed(2)};
  const TA=async(f,n=3)=>{const a=[];for(let i=0;i<n;i++){const t=performance.now();await f(i);a.push(performance.now()-t)}return +med(a).toFixed(2)};
  const out={tris:TRIS,mount:+MOUNT.toFixed(0)};
  const r=c.renderer.domElement.getBoundingClientRect();
  // hover / pick
  const pts=[];for(let i=0;i<40;i++)pts.push([r.left+r.width*(0.15+0.7*((i*37)%40)/40),r.top+r.height*(0.2+0.6*((i*17)%40)/40)]);
  let hits=0;out.pick=T(i=>{for(const [x,y] of pts)if(c.hitAt(x,y))hits++},3);out.pick=+(out.pick/pts.length).toFixed(3);out.hitRate=hits/(3*pts.length);
  out.lasso225=+(out.pick*225).toFixed(1);
  // select
  out.select=T(i=>c.select(i%2?null:c.selOfComp(c.comps[1])),6);
  // hide/show one part
  out.hideShow=T(i=>{c.setShow(c.comps[2],i%2===1);c.afterShow()},4);
  c.setShow(c.comps[2],true);c.afterShow();
  // param slider move on the lathe base
  c.select(c.selOfComp(c.comps[0]));const inp=document.querySelector('#selbox input[type=range]');
  out.param=T(i=>{inp.value=200+i*3;inp.dispatchEvent(new Event('input',{bubbles:true}))},5);
  c.select(null);
  // section
  c.setSection(c.SECS.find(s=>s.id==='x'));
  out.secOn=T(i=>c.setSection(i%2?c.SECS.find(s=>s.id==='x'):null),4);c.setSection(c.SECS.find(s=>s.id==='x'));
  const so=document.getElementById('soff');
  out.secMove=T(i=>{so.value=i*2-6;so.dispatchEvent(new Event('input',{bubbles:true}));c.rebuildOutlines()},7);
  out.secSettle=T(i=>{c.renderSecCtl();c.renderPanelProps()},3);
  c.select(c.selOfComp(c.comps[1]));out.secSettleSel=T(i=>{c.renderSecCtl();c.renderPanelProps()},3);c.select(null);
  out.scan=T(()=>c.scan('y'),1);
  c.setSection(null);
  // render (software GL, JS side + draw calls)
  out.render=T(()=>c.renderNow(),5);out.calls=c.renderer.info.render.calls;
  c.setSection(c.SECS.find(s=>s.id==='x'));out.renderSec=T(()=>c.renderNow(),5);c.setSection(null);
  // snapshot for a note
  out.snapshot=await TA(()=>c.snapshot({point:c.MC.clone(),poly:null}),3);
  out.heapMB=performance.memory?+(performance.memory.usedJSHeapSize/1048576).toFixed(0):null;
  return out});
 console.log(V,Q,JSON.stringify(res));if(errs.length)console.log('ERR',JSON.stringify(errs));
 await b.close();srv.close()})();
