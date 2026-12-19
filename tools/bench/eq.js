const puppeteer=require('/tmp/t/node_modules/puppeteer-core');const fs=require('fs'),http=require('http'),path=require('path');
const PAGE=process.argv[2]||'ex-new.html';
(async()=>{
 const srv=http.createServer((q,r)=>{const f=path.join('/tmp/t',decodeURIComponent(q.url.split('?')[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':'text/html'});r.end(fs.readFileSync(f))}).listen(0);
 const b=await puppeteer.launch({protocolTimeout:900000,executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await b.newPage();await p.setViewport({width:1100,height:800});const errs=[];p.on('pageerror',e=>errs.push('PAGEERR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200))});
 await p.goto(`http://localhost:${srv.address().port}/${PAGE}`);await p.waitForFunction('window.__c',{timeout:120000});await new Promise(r=>setTimeout(r,1500));
 const res=await p.evaluate(()=>{const c=__c,T=c.THREE,V3=c.V3,out={};
  // reference implementations (the old code)
  function measureOld(g){const pos=g.attributes.position,ix=g.index,n=ix?ix.count:pos.count,a=new V3(),b=new V3(),cc=new V3(),t=new V3(),u=new V3(),com=new V3();let V=0,A=0;
   for(let k=0;k+2<n;k+=3){a.fromBufferAttribute(pos,ix?ix.getX(k):k);b.fromBufferAttribute(pos,ix?ix.getX(k+1):k+1);cc.fromBufferAttribute(pos,ix?ix.getX(k+2):k+2);const v=a.dot(t.crossVectors(b,cc))/6;V+=v;com.x+=v*(a.x+b.x+cc.x)/4;com.y+=v*(a.y+b.y+cc.y)/4;com.z+=v*(a.z+b.z+cc.z)/4;A+=t.subVectors(b,a).cross(u.subVectors(cc,a)).length()/2}
   com.divideScalar(V||1);return {vol:Math.abs(V),area:A,com}}
  function areaOld(g,pl){const pos=g.attributes.position,ix=g.index,n=ix?ix.count:pos.count,v=[new V3(),new V3(),new V3()],d=[0,0,0],o=pl.coplanarPoint(new V3()),nt=new V3(),e1=new V3(),e2=new V3(),dir=new V3(),q=[];let S=0;
   for(let k=0;k+2<n;k+=3){for(let j=0;j<3;j++){v[j].fromBufferAttribute(pos,ix?ix.getX(k+j):k+j);d[j]=pl.distanceToPoint(v[j])+1e-7}
    if((d[0]>0)===(d[1]>0)&&(d[1]>0)===(d[2]>0))continue;q.length=0;
    for(let j=0;j<3;j++){const a=j,b=(j+1)%3;if((d[a]>0)!==(d[b]>0))q.push(v[a].clone().lerp(v[b],d[a]/(d[a]-d[b])))}
    if(q.length!==2)continue;nt.crossVectors(e1.subVectors(v[1],v[0]),e2.subVectors(v[2],v[0]));dir.crossVectors(pl.normal,nt);
    let p0=q[0],p1=q[1];if(e1.subVectors(p1,p0).dot(dir)<0)[p0,p1]=[p1,p0];S+=e1.subVectors(p0,o).cross(e2.subVectors(p1,o)).dot(pl.normal)/2}
   return Math.abs(S)}
  const rc=new T.Raycaster(),nd=new T.Vector2();
  function hitOld(x,y){const r=c.cv.getBoundingClientRect();nd.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);rc.setFromCamera(nd,c.cam);
   const ms=c.comps.filter(k=>k.show).map(k=>k.mesh);for(const m of ms)m.material.side=T.DoubleSide;const hs=rc.intersectObjects(ms,false);for(const m of ms)m.material.side=T.FrontSide;
   for(const h of hs){if(c.secOn&&c.cut.distanceToPoint(h.point)<-1e-6)continue;const k=c.comps.find(k=>k.mesh===h.object);
    if(c.secOn&&h.face&&h.face.normal.dot(rc.ray.direction)>0){const p=rc.ray.intersectPlane(c.cut,new V3());return {c:k,point:p||h.point}}return {c:k,point:h.point}}return null}
  const rel=(a,b)=>Math.abs(a-b)/Math.max(1e-9,Math.abs(a),Math.abs(b));
  // measure
  let mm=0;for(const k of c.comps){const a=measureOld(k.geo),b=c.measure(k.geo,1);mm=Math.max(mm,rel(a.vol,b.vol),rel(a.area,b.area),a.com.distanceTo(b.com)/c.diag)}out.measureMaxRel=mm;
  // edges
  let ed=[];for(const k of c.comps.slice(0,6)){const a=new T.EdgesGeometry(k.geo,28).attributes.position.count,b=c.edgesOf(k.geo).length/3;ed.push(a+'/'+b)}out.edges=ed.join(' ');
  // area on many planes
  let am=0,na=0;for(const ax of ['x','y','z'])for(let i=1;i<24;i++){const k0=c.comps[0];const bb=new T.Box3();for(const k of c.comps)bb.union(k.props.bb);const t=bb.min[ax]+(bb.max[ax]-bb.min[ax])*i/24;const n=new V3();n[ax]=-1;const pl=new T.Plane(n,t);
    for(const k of c.comps){const a=areaOld(k.geo,pl),b=c.planeCut(c.treeFor(k),pl,null).area;if(a>1e-6||b>1e-6){am=Math.max(am,Math.abs(a-b)/Math.max(1,a));na++}}}out.areaMaxRel=am;out.areaCases=na;
  // picks, section off and on
  const r=c.cv.getBoundingClientRect();const cmp=()=>{let n=0,hit=0,bad=0,maxd=0;for(let i=0;i<30;i++)for(let j=0;j<30;j++){const x=r.left+r.width*(i+0.5)/30,y=r.top+r.height*(j+0.5)/30;const a=hitOld(x,y),b=c.hitAt(x,y);n++;
     if(!a&&!b)continue;if(!a||!b||a.c!==b.c){bad++;continue}hit++;maxd=Math.max(maxd,a.point.distanceTo(b.point))}return {n,hit,bad,maxd:+maxd.toExponential(2)}};
  out.pickOff=cmp();c.setSection(c.SECS.find(s=>s.id==='x'));out.pickX=cmp();c.setSection(c.SECS.find(s=>s.id==='y'));out.pickY=cmp();c.setSection(null);
  return out});
 console.log(PAGE,JSON.stringify(res,null,0));if(errs.length)console.log('ERR',JSON.stringify(errs));
 await b.close();srv.close()})();
