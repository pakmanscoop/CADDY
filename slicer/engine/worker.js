/* The slicer off the main thread: see job.js for the messages. */
import {createEngine} from './job.js';
const chan=new MessageChannel(),waiting=[];chan.port1.onmessage=()=>waiting.shift()();
const handle=createEngine((m,transfer)=>postMessage(m,transfer||[]),()=>new Promise(r=>{waiting.push(r);chan.port2.postMessage(0)}));
onmessage=e=>handle(e.data);
postMessage({t:'ready'});
