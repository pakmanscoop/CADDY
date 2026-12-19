const puppeteer=require('/tmp/t/node_modules/puppeteer-core');const fs=require('fs'),http=require('http'),path=require('path');
const V=process.argv[2];
(async()=>{
 const srv=http.createServer((q,r)=>{const f=path.join('/tmp/t',decodeURIComponent(q.url.split('?')[0]));if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':f.endsWith('.js')?'text/javascript':'text/html'});r.end(fs.readFileSync(f))}).listen(0);
 const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const p=await b.newPage();await p.setViewport({width:1100,height:800,deviceScaleFactor:1});const errs=[];p.on('pageerror',e=>errs.push('PAGEERR '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,160))});
 await p.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 await p.goto(`http://localhost:${srv.address().port}/ex-${V}.html`);await p.waitForFunction('window.__c');const w=ms=>new Promise(r=>setTimeout(r,ms));await w(2500);
 let n=0;const shot=async name=>{await w(500);await p.screenshot({path:`/tmp/t/cmp/${String(++n).padStart(2,'0')}-${name}-${V}.png`})};
 const info=()=>p.evaluate(()=>({sel:document.querySelector('#selbox h3')?.textContent,pp:document.querySelector('#pp')?.textContent.replace(/\s+/g,' ').slice(0,150),tree:[...document.querySelectorAll('#tree .tr')].map(e=>e.className.replace('tr','').trim()+':'+e.textContent.trim()).join('|')}));
 const log=async l=>console.log(l,JSON.stringify(await info()));
 await shot('home');
 await p.keyboard.press('p');await p.mouse.click(430,640);await shot('select-base');await log('base');
 // slider: base height 14 -> 30 (stem, dish, tubes must follow), diameter 90 -> 120
 await p.evaluate(()=>{const set=(k,v)=>{const i=document.querySelector(`#selbox input[type=range][data-k="${k}"]`);i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))};set('h',30);set('d',120)});
 await shot('params');await log('params');
 await p.keyboard.press('Escape');await log('assembly');
 await p.click('[data-ax="x"]');await shot('secX');
 await p.evaluate(()=>{const s=document.getElementById('soff');s.value=12;s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}))});await shot('secX-12');
 await p.mouse.click(520,330);await log('pick-on-cut');await shot('secX-pick');
 await p.click('#secm');await w(200);await shot('secpop');console.log('pop',await p.$eval('#secpop',e=>e.textContent.replace(/\s+/g,' ').slice(0,260)));
 await p.click('[data-scan="y"]');await shot('scanY');console.log('strip',await p.$eval('#secstrip',e=>e.textContent.replace(/\s+/g,' ')));
 await p.click('#sclose');await p.keyboard.press('Escape');
 await p.mouse.click(430,560);await p.keyboard.press('v');await p.mouse.move(40,420);await shot('hidden');console.log('em',await p.evaluate(()=>__c.comps.map(c=>c.mesh.material.emissiveIntensity+'/'+c.mesh.material.color.getHexString()).join(',')));await log('hidden');await p.keyboard.press('v');await p.mouse.move(42,422);await shot('shown');await log('shown');await p.keyboard.press('Escape');
 await p.keyboard.press('r');await shot('studio');await p.keyboard.press('r');await p.keyboard.press('r');await shot('shadows');await p.keyboard.press('r');
 await p.keyboard.press('c');await shot('ccol');await p.keyboard.press('c');
 // orbit + zoom + fit
 await p.mouse.move(600,400);await p.mouse.down({button:'right'});await p.mouse.move(700,340,{steps:5});await p.mouse.up({button:'right'});await p.mouse.wheel({deltaY:-300});await shot('orbit-zoom');
 await p.keyboard.press('h');await shot('home2');
 console.log('errs',JSON.stringify(errs));await b.close();srv.close()})();
