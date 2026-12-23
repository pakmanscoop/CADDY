/* A small static server for working on the slicer without the CDN: it serves this folder and, when a local
   copy of three is found, points the page's import map at it.
     npm i three@0.160.0        (once, in slicer/ or anywhere THREE_DIR points to)
     node test/serve.mjs [port] */
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {extname,join,normalize,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const three=[process.env.THREE_DIR,join(root,'node_modules/three'),join(root,'../node_modules/three')].filter(Boolean).find(d=>existsSync(join(d,'build/three.module.js')));
const TYPES={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css','.py':'text/plain; charset=utf-8','.txt':'text/plain; charset=utf-8','.stl':'model/stl','.svg':'image/svg+xml','.png':'image/png'};
export function serve(port=0){
  const server=createServer(async (req,res)=>{
    try{
      let path=decodeURIComponent(new URL(req.url,'http://x').pathname);
      if(path==='/__three.js'&&three){res.writeHead(200,{'content-type':'text/javascript'});res.end(await readFile(join(three,'build/three.module.js')));return}
      if(path.endsWith('/'))path+='index.html';
      const file=normalize(join(root,path));
      if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403).end();return}
      if(!(await stat(file)).isFile())throw new Error('not a file');
      let body=await readFile(file);
      if(file.endsWith('index.html')&&three)body=Buffer.from(body.toString().replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/three@[^"]+/,'/__three.js'));
      res.writeHead(200,{'content-type':TYPES[extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(body)}
    catch{res.writeHead(404,{'content-type':'text/plain'}).end('not found')}});
  return new Promise(r=>server.listen(port,'127.0.0.1',()=>r({server,port:server.address().port,three:!!three})))}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const s=await serve(+process.argv[2]||8080);console.log(`http://127.0.0.1:${s.port}/  ${s.three?'(local three)':'(three from the CDN)'}`)}
