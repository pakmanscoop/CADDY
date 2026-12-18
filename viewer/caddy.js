/* CADDY viewer: Hash Inc. 3D sheet. One file, loaded by every model page.
   Model pages: import {mount,lathe,meshB64,THREE} from 'caddy'; mount(MODEL);
   Edit this file (or the repo's sources) once and every model updates. */
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {HorizontalBlurShader} from 'three/addons/shaders/HorizontalBlurShader.js';
import {VerticalBlurShader} from 'three/addons/shaders/VerticalBlurShader.js';
export {THREE};
export const VERSION='1.0.0';
const V3=THREE.Vector3;
export function lathe(pts){return new THREE.LatheGeometry(pts.map(([r,y])=>new THREE.Vector2(Math.max(r,0),y)),96)}
export function meshB64(v,i){const d=(s,T)=>{const b=atob(s),u=new Uint8Array(b.length);for(let k=0;k<b.length;k++)u[k]=b.charCodeAt(k);return new T(u.buffer)};const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(d(v,Float32Array),3));g.setIndex(new THREE.BufferAttribute(d(i,Uint32Array),1));g.computeVertexNormals();return g}
const HEAD="<link rel=\"icon\" href=\"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzNi4zMjMgMzIiIHdpZHRoPSIzNi4zMjMiIGhlaWdodD0iMzIiPjxnIGZpbGw9IiMwMDAiPjxjaXJjbGUgY3g9IjguNzA0IiBjeT0iNC43MjkiIHI9IjQuNzI5Ii8+PGNpcmNsZSBjeD0iMjAuMTQ5IiBjeT0iNC43MjkiIHI9IjQuNzI5Ii8+PGNpcmNsZSBjeD0iMzEuNTk0IiBjeT0iNC43MjkiIHI9IjQuNzI5Ii8+PGNpcmNsZSBjeD0iNi43MTYiIGN5PSIxNiIgcj0iNC43MjkiLz48Y2lyY2xlIGN4PSIxOC4xNjEiIGN5PSIxNiIgcj0iNC43MjkiLz48Y2lyY2xlIGN4PSIyOS42MDciIGN5PSIxNiIgcj0iNC43MjkiLz48Y2lyY2xlIGN4PSI0LjcyOSIgY3k9IjI3LjI3MSIgcj0iNC43MjkiLz48Y2lyY2xlIGN4PSIxNi4xNzQiIGN5PSIyNy4yNzEiIHI9IjQuNzI5Ii8+PGNpcmNsZSBjeD0iMjcuNjE5IiBjeT0iMjcuMjcxIiByPSI0LjcyOSIvPjwvZz48L3N2Zz4=\"><link rel=\"preconnect\" href=\"https://fonts.googleapis.com\"><link href=\"https://fonts.googleapis.com/css2?family=Source+Code+Pro:wght@400;500;600&display=swap\" rel=\"stylesheet\"><style>\n/* HASH 3D SHEET. Style tokens live here and nowhere else. */\n:root{color-scheme:light dark;--bg:light-dark(#f2efe7,#100e0a);--view:light-dark(#e9e5da,#17140f);--ink:light-dark(#1a1814,#f2efe7);--mute:light-dark(#8a8375,#9a9384);--rule:light-dark(rgba(26,24,20,.45),rgba(242,239,231,.3));--gridc:light-dark(#d3cdbf,#2c2820);--hair:.5px solid var(--rule);--acc:#b2401f;--f:\"Source Code Pro\",ui-monospace,\"SF Mono\",Menlo,monospace}\n:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}\n*{box-sizing:border-box;min-width:0}\nbody{margin:0;background:var(--bg);color:var(--ink);font:13px/1.5 var(--f);overflow-x:clip}\nh1,h2,h3{margin:0;font-weight:500;text-transform:uppercase}\nbutton,input{font:inherit;color:inherit}\n@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}\n</style>";
const BODY="\n<style>\n.app{display:grid;grid-template-columns:minmax(0,1fr) var(--sw,380px)}\n.app.closed{grid-template-columns:minmax(0,1fr) 0}\n.app.closed .side{display:none}\n.app.drag,.app.drag *{cursor:col-resize!important;user-select:none}\n.ptg{right:10px;bottom:10px;width:28px;height:26px;display:grid;place-items:center}\n.ptg:hover{color:var(--acc)}\n.app:not(.closed) .ptg svg{transform:scaleX(-1)}\n.grip{position:sticky;top:0;float:left;margin-left:-5px;width:9px;height:100vh;cursor:col-resize;z-index:5;touch-action:none}\n.grip::after{content:'';position:absolute;left:4px;top:0;bottom:0;width:1px;background:transparent;transition:background .12s}\n.grip:hover::after,.app.drag .grip::after{background:var(--acc)}\n.view{position:sticky;top:0;height:100vh;background:var(--view);overflow:hidden;user-select:none}\n.view canvas{display:block;width:100%;height:100%;touch-action:none;outline:none}\n.ov{position:absolute;background:color-mix(in srgb,var(--bg) 92%,transparent);border:var(--hair)}\n.ov button{background:none;border:0;cursor:pointer;color:inherit}\n.tree{opacity:.5;transition:opacity .15s}.tree.near,.tree:focus-within{opacity:1}\n.tree{left:12px;top:12px;width:232px;max-height:calc(100% - 84px);overflow:auto;font-size:12px}\n.tr{display:flex;align-items:center;min-height:32px;border-bottom:var(--hair)}\n.tr:last-child{border-bottom:0}\n.tr .car{width:24px;height:32px;display:grid;place-items:center;color:var(--mute);flex:none}\n.tr .car svg{transition:transform .15s}.tr .car.open svg{transform:rotate(90deg)}\n.tr .nm{flex:1;display:flex;align-items:center;gap:8px;height:32px;padding:0 4px 0 0;text-align:left;text-transform:uppercase;letter-spacing:.06em;white-space:nowrap;overflow:hidden}\n.tr .nm em{font-style:normal;color:var(--mute);margin-left:auto}\n.tr .eye{width:32px;height:32px;display:grid;place-items:center;color:var(--mute);flex:none}\n.tr.sub .nm{font-size:11.5px;padding-left:10px}\n.tr.off .nm{opacity:.4}\n.tr.on{background:var(--ink);color:var(--bg)}.tr.on .eye,.tr.on .car,.tr.on em{color:inherit}\n.tr:not(.on) .nm:hover{color:var(--acc)}\n.sw{width:11px;height:11px;flex:none;border:1px solid rgba(0,0,0,.25)}\n.axb{left:10px;bottom:10px;display:flex;align-items:stretch}\n.axb button{width:28px;height:26px;display:grid;place-items:center;font-size:11px;font-weight:600}\n.axb button+button{border-left:var(--hair)}\n.axb i{width:5px;border-left:var(--hair);border-right:var(--hair);background:var(--view)}\n.axb button[data-ax]{box-shadow:inset 0 -2px 0 var(--c)}\n.axb button[data-ax].on{background:var(--ink);color:var(--bg)}\n.axb button[data-tg]{color:var(--ink)}.axb button[data-tg]:not(.on){color:var(--mute);opacity:.5}\n.axb button:hover{color:var(--acc)}\n.axb button#rmode{position:relative}.axb button#rmode[data-n]:not([data-n=\"\"])::after{content:attr(data-n);position:absolute;right:2px;top:1px;font-size:8px;line-height:1;font-weight:600}\n.axb button#rmode.on{background:var(--ink);color:var(--bg)}\n.axb button#secm.on{background:var(--ink);color:var(--bg)}\n.secpop{left:10px;bottom:44px;width:272px;max-height:calc(100% - 200px);overflow:auto;font-size:11.5px;display:none}\n.secpop.show{display:block}\n.secpop h4{margin:0;padding:8px 10px 6px;font-size:10px;font-weight:500;letter-spacing:.22em;text-transform:uppercase;color:var(--mute)}\n.secpop .sl button{display:flex;gap:8px;align-items:baseline;width:100%;min-height:28px;padding:5px 10px;text-align:left;border-top:var(--hair);text-transform:uppercase;letter-spacing:.05em}\n.secpop .sl button em{font-style:normal;color:var(--mute);margin-left:auto;text-align:right;text-transform:none;letter-spacing:0}\n.secpop .sl button.on{background:var(--ink);color:var(--bg)}.secpop .sl button.on em{color:inherit;opacity:.7}\n.secpop .sl button:not(.on):hover{color:var(--acc)}\n.secpop .scan{display:flex;align-items:center;gap:0;border-top:var(--hair);padding-left:10px}\n.secpop .scan span{color:var(--mute);margin-right:auto}\n.secpop .scan button{width:28px;height:28px;border-left:var(--hair);font-weight:600}\n.secpop .ar div{display:flex;align-items:center;gap:8px;padding:4px 10px;border-top:var(--hair);font-variant-numeric:tabular-nums}\n.secpop .ar div b{font-weight:400;margin-left:auto}\n.secstrip{left:10px;bottom:44px;display:none;align-items:center;height:28px;font-size:11px}\n.secstrip.show{display:flex}\n.secpop.show~.secstrip{bottom:auto;display:none}\n.secstrip #slab{display:flex;align-items:center;gap:6px;width:228px;height:28px;padding:0 8px;text-transform:uppercase;letter-spacing:.06em;white-space:nowrap;font-variant-numeric:tabular-nums;border:0;border-left:0;cursor:pointer;justify-content:flex-start}\n.secstrip #slab b{font-weight:400;overflow:hidden;text-overflow:ellipsis;flex:1;text-align:left}\n.secstrip #slab span{flex:none;width:9ch;text-align:right}\n.secstrip #slab:hover{color:var(--acc)}\n.secstrip input[type=range]{width:120px;height:26px;margin:0 6px;accent-color:var(--ink)}\n.secstrip input[type=number]{width:62px;height:26px;border:0;border-left:var(--hair);background:transparent;text-align:right;padding:0 4px;font-size:12px;font-variant-numeric:tabular-nums}\n.secstrip i{font-style:normal;color:var(--mute);padding:0 6px 0 2px}\n.secstrip button{width:28px;height:28px;display:grid;place-items:center;border-left:var(--hair)}\n.secstrip button.on{background:var(--ink);color:var(--bg)}\n.secstrip button:hover{color:var(--acc)}\n.cubeui{position:absolute;right:10px;top:10px;width:136px;height:136px;pointer-events:none}\n.cu{position:absolute;pointer-events:auto;width:22px;height:22px;display:grid;place-items:center;background:none;border:0;padding:0;color:var(--mute);cursor:pointer;opacity:0;visibility:hidden;transition:opacity .12s,visibility .12s}\n.cubeui.show .cu{opacity:1;visibility:visible}\n@media(hover:none){.cu{opacity:1;visibility:visible}}\n.cu:hover{color:var(--acc)}.cu:focus-visible{opacity:1;visibility:visible;outline:2px solid var(--acc)}\n.cu.home{left:0;top:0;color:var(--ink)}.cu.rl{right:22px;top:0}.cu.rr{right:0;top:22px}\n.cu.au{left:57px;top:2px}.cu.ad{left:57px;bottom:2px}.cu.al{left:2px;top:57px}.cu.ar{right:2px;top:57px}\n.pivot{position:absolute;width:12px;height:12px;margin:-6px 0 0 -6px;border:1.5px solid var(--acc);border-radius:50%;pointer-events:none;display:none}\n.load{position:absolute;inset:0;display:grid;place-items:center;color:var(--mute);text-transform:uppercase;letter-spacing:.1em}\n.ov button:focus-visible{outline:2px solid var(--acc);outline-offset:-2px}\n@media(max-width:860px){.app,.app.closed{grid-template-columns:minmax(0,1fr)}.view{height:60vh}.tree{width:200px}.grip{display:none}}\n</style>\n<div class=\"app closed\" id=\"app\">\n<div class=\"view\" id=\"view\">\n  <div class=\"load\" id=\"load\">Loading model</div>\n  <div class=\"ov tree\" id=\"tree\"></div>\n  <div class=\"cubeui\" id=\"cubeui\">\n    <button class=\"cu home\" id=\"home\" title=\"Home view (H)\" aria-label=\"Home view\"><svg width=\"15\" height=\"15\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\"><path d=\"M2 7.5 8 2.5l6 5M3.8 6.2V13.5h8.4V6.2M6.6 13.5V9.5h2.8v4\"/></svg></button>\n    <button class=\"cu rl\" data-step=\"ccw\" title=\"Roll left 90\u00b0\" aria-label=\"Roll view left\"><svg width=\"15\" height=\"15\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\"><path d=\"M3.2 7A5.2 5.2 0 1 1 4.8 12\"/><path d=\"M1.6 4.2 3.2 7l2.9-1.4\"/></svg></button>\n    <button class=\"cu rr\" data-step=\"cw\" title=\"Roll right 90\u00b0\" aria-label=\"Roll view right\"><svg width=\"15\" height=\"15\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\"><path d=\"M12.8 7A5.2 5.2 0 1 0 11.2 12\"/><path d=\"M14.4 4.2 12.8 7 9.9 5.6\"/></svg></button>\n    <button class=\"cu au\" data-step=\"up\" title=\"Face above\" aria-label=\"Rotate to face above\"><svg width=\"10\" height=\"10\" viewBox=\"0 0 10 10\" fill=\"currentColor\"><path d=\"M5 2 9 8H1z\"/></svg></button>\n    <button class=\"cu ad\" data-step=\"down\" title=\"Face below\" aria-label=\"Rotate to face below\"><svg width=\"10\" height=\"10\" viewBox=\"0 0 10 10\" fill=\"currentColor\"><path d=\"M5 8 1 2h8z\"/></svg></button>\n    <button class=\"cu al\" data-step=\"left\" title=\"Face left\" aria-label=\"Rotate to face on the left\"><svg width=\"10\" height=\"10\" viewBox=\"0 0 10 10\" fill=\"currentColor\"><path d=\"M2 5 8 1v8z\"/></svg></button>\n    <button class=\"cu ar\" data-step=\"right\" title=\"Face right\" aria-label=\"Rotate to face on the right\"><svg width=\"10\" height=\"10\" viewBox=\"0 0 10 10\" fill=\"currentColor\"><path d=\"M8 5 2 9V1z\"/></svg></button>\n  </div>\n  <div class=\"ov axb\" id=\"axb\">\n    <button data-ax=\"x\" style=\"--c:#d81e5b\" title=\"Section X\" aria-label=\"Section X centre\">X</button><button data-ax=\"y\" style=\"--c:#3da35d\" title=\"Section Y\" aria-label=\"Section Y centre\">Y</button><button data-ax=\"z\" style=\"--c:#2660a4\" title=\"Section Z\" aria-label=\"Section Z centre\">Z</button><button id=\"secm\" title=\"All sections\" aria-label=\"All sections\" aria-expanded=\"false\"><svg width=\"14\" height=\"14\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.3\"><path d=\"M2 4h12M2 8h12M2 12h12\"/><circle cx=\"5\" cy=\"4\" r=\"1.2\" fill=\"currentColor\"/><circle cx=\"10\" cy=\"8\" r=\"1.2\" fill=\"currentColor\"/><circle cx=\"7\" cy=\"12\" r=\"1.2\" fill=\"currentColor\"/></svg></button><i></i>\n    <button id=\"fit\" title=\"Fit all (F)\" aria-label=\"Fit all\"><svg width=\"14\" height=\"14\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.4\"><path d=\"M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5\"/><rect x=\"5.5\" y=\"5.5\" width=\"5\" height=\"5\"/></svg></button>\n    <button data-tg=\"edges\" class=\"on\" title=\"Edges\" aria-label=\"Edges\" aria-pressed=\"true\"><svg width=\"14\" height=\"14\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.3\"><path d=\"M2.5 5 8 2l5.5 3v6L8 14l-5.5-3zM2.5 5 8 8l5.5-3M8 8v6\"/></svg></button>\n    <button data-tg=\"grid\" class=\"on\" title=\"Grid\" aria-label=\"Grid\" aria-pressed=\"true\"><svg width=\"14\" height=\"14\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.2\"><path d=\"M2 2h12v12H2zM6 2v12M10 2v12M2 6h12M2 10h12\"/></svg></button>\n    <button data-tg=\"box\" class=\"on\" title=\"Selection box\" aria-label=\"Selection box\" aria-pressed=\"true\"><svg width=\"14\" height=\"14\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.3\" stroke-dasharray=\"2 1.6\"><rect x=\"2.5\" y=\"2.5\" width=\"11\" height=\"11\"/></svg></button><button data-tg=\"ccol\" title=\"Component colours (C)\" aria-label=\"Component colours\" aria-pressed=\"false\"><svg width=\"14\" height=\"14\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.2\"><path d=\"M8 2v12\" /><path d=\"M2 8h12\"/><rect x=\"2\" y=\"2\" width=\"12\" height=\"12\"/><path d=\"M2 2h6v6H2z\" fill=\"currentColor\" stroke=\"none\" opacity=\".85\"/><path d=\"M8 8h6v6H8z\" fill=\"currentColor\" stroke=\"none\" opacity=\".45\"/></svg></button><button id=\"rmode\" data-n=\"\" title=\"Render: CAD (R)\" aria-label=\"Render mode: CAD\"><svg width=\"14\" height=\"14\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.2\"><circle cx=\"8\" cy=\"8\" r=\"5.8\"/><path d=\"M5 5.6a3.6 3.6 0 0 1 3-1.6\" stroke-linecap=\"round\"/><path d=\"M2.4 9.2c1.6 1.1 3.5 1.6 5.6 1.6s4-.5 5.6-1.6\" opacity=\".5\"/></svg></button>\n  </div>\n  <button class=\"ov ptg\" id=\"ptg\" title=\"Details panel (P)\" aria-label=\"Show details panel\" aria-expanded=\"false\"><svg width=\"14\" height=\"14\" viewBox=\"0 0 16 16\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.3\"><rect x=\"2\" y=\"2.5\" width=\"12\" height=\"11\"/><path d=\"M10 2.5v11M6.8 6 4.8 8l2 2\"/></svg></button>\n  <div class=\"ov secpop\" id=\"secpop\" role=\"dialog\" aria-label=\"Sections\"></div>\n  <div class=\"ov secstrip\" id=\"secstrip\"></div>\n  <div class=\"pivot\" id=\"pivot\"></div>\n</div>\n\n<style>\n.side{border-left:var(--hair);min-height:100vh}\n.blk{padding:18px 20px;border-bottom:var(--hair)}\n.blk>h2{font-size:11px;letter-spacing:.22em;color:var(--mute);margin-bottom:12px}\n.tb{display:grid;grid-template-columns:1fr 1fr;gap:1px;background:var(--ink);border:1px solid var(--ink)}\n.tb div{padding:7px 9px;background:var(--bg)}\n.tb .w{grid-column:1/-1}\n.tb>div:first-child{position:relative}.tb>div:first-child::after{content:\"\";position:absolute;right:9px;top:50%;transform:translateY(-50%);width:20px;height:18px;background:var(--ink);-webkit-mask:url(\"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzNi4zMjMgMzIiIHdpZHRoPSIzNi4zMjMiIGhlaWdodD0iMzIiPjxnIGZpbGw9IiMwMDAiPjxjaXJjbGUgY3g9IjguNzA0IiBjeT0iNC43MjkiIHI9IjQuNzI5Ii8+PGNpcmNsZSBjeD0iMjAuMTQ5IiBjeT0iNC43MjkiIHI9IjQuNzI5Ii8+PGNpcmNsZSBjeD0iMzEuNTk0IiBjeT0iNC43MjkiIHI9IjQuNzI5Ii8+PGNpcmNsZSBjeD0iNi43MTYiIGN5PSIxNiIgcj0iNC43MjkiLz48Y2lyY2xlIGN4PSIxOC4xNjEiIGN5PSIxNiIgcj0iNC43MjkiLz48Y2lyY2xlIGN4PSIyOS42MDciIGN5PSIxNiIgcj0iNC43MjkiLz48Y2lyY2xlIGN4PSI0LjcyOSIgY3k9IjI3LjI3MSIgcj0iNC43MjkiLz48Y2lyY2xlIGN4PSIxNi4xNzQiIGN5PSIyNy4yNzEiIHI9IjQuNzI5Ii8+PGNpcmNsZSBjeD0iMjcuNjE5IiBjeT0iMjcuMjcxIiByPSI0LjcyOSIvPjwvZz48L3N2Zz4=\") center/contain no-repeat;mask:url(\"data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzNi4zMjMgMzIiIHdpZHRoPSIzNi4zMjMiIGhlaWdodD0iMzIiPjxnIGZpbGw9IiMwMDAiPjxjaXJjbGUgY3g9IjguNzA0IiBjeT0iNC43MjkiIHI9IjQuNzI5Ii8+PGNpcmNsZSBjeD0iMjAuMTQ5IiBjeT0iNC43MjkiIHI9IjQuNzI5Ii8+PGNpcmNsZSBjeD0iMzEuNTk0IiBjeT0iNC43MjkiIHI9IjQuNzI5Ii8+PGNpcmNsZSBjeD0iNi43MTYiIGN5PSIxNiIgcj0iNC43MjkiLz48Y2lyY2xlIGN4PSIxOC4xNjEiIGN5PSIxNiIgcj0iNC43MjkiLz48Y2lyY2xlIGN4PSIyOS42MDciIGN5PSIxNiIgcj0iNC43MjkiLz48Y2lyY2xlIGN4PSI0LjcyOSIgY3k9IjI3LjI3MSIgcj0iNC43MjkiLz48Y2lyY2xlIGN4PSIxNi4xNzQiIGN5PSIyNy4yNzEiIHI9IjQuNzI5Ii8+PGNpcmNsZSBjeD0iMjcuNjE5IiBjeT0iMjcuMjcxIiByPSI0LjcyOSIvPjwvZz48L3N2Zz4=\") center/contain no-repeat}\n.tb small{display:block;color:var(--mute);font-size:10.5px;letter-spacing:.12em;text-transform:uppercase}\n.tb strong{font-weight:600;text-transform:uppercase;letter-spacing:.03em}\n.who{display:flex;align-items:center;gap:10px;margin-bottom:12px}\n.who h3{font-size:15px;font-weight:600;letter-spacing:.04em}\n.who span:last-child{color:var(--mute);font-size:12px;text-transform:uppercase;letter-spacing:.08em;margin-left:auto;text-align:right}\ndl.p{display:grid;grid-template-columns:auto minmax(0,1fr);gap:5px 14px;margin:0}\ndl.p dt{color:var(--mute);font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;align-self:center}\ndl.p dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}\n.m{color:var(--mute);font-size:12px;margin:10px 0 0}\n.prms{margin-top:16px;border-top:var(--hair);padding-top:14px}\n.prm{display:grid;grid-template-columns:minmax(0,1fr) 92px;gap:2px 10px;align-items:center;margin-bottom:10px}\n.prm label{grid-column:1/-1;font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--mute)}\n.prm input[type=range]{width:100%;height:30px;margin:0;accent-color:var(--ink)}\n.num{display:flex;align-items:center;border:var(--hair);height:32px}\n.num input{width:100%;border:0;background:transparent;padding:0 0 0 7px;font-size:15px;text-align:right;font-variant-numeric:tabular-nums}\n.num i{font-style:normal;color:var(--mute);font-size:11px;padding:0 7px 0 4px}\n.num:focus-within{border-color:var(--ink)}\n.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px}\n.btn{min-height:34px;padding:0 12px;font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;background:none;border:1px solid var(--ink);cursor:pointer}\n.btn:hover,.btn.on{background:var(--ink);color:var(--bg)}\ndetails>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:8px}\ndetails>summary::-webkit-details-marker{display:none}\ndetails>summary::after{content:'';flex:none;width:6px;height:6px;border-right:1.2px solid var(--mute);border-bottom:1.2px solid var(--mute);transform:rotate(-45deg);margin:0 3px 0 auto;transition:transform .15s}\ndetails[open]>summary::after{transform:rotate(45deg)}\n.more{margin-top:12px}.more>summary{min-height:30px;font-size:11px;letter-spacing:.22em;text-transform:uppercase;color:var(--mute)}\n.more>dl{margin-top:6px}\n.vh summary>span{display:block}\n.vh summary i{font-style:normal;color:var(--mute);font-size:12px;margin-left:8px}\n.vh ol{list-style:none;margin:8px 0 2px;padding:0}\n.vh li{display:grid;grid-template-columns:2.6em 7.2em minmax(0,1fr);gap:8px;padding:5px 0;border-top:var(--hair);font-size:12px}\n.vh li span,.vh li em{color:var(--mute);font-style:normal}\n.pm{margin-top:16px;padding-top:8px;border-top:var(--hair)}\n.pm>summary b{margin-left:auto;font-weight:400;color:var(--ink);letter-spacing:0;text-transform:none;font-variant-numeric:tabular-nums;font-size:13px}\n.pm>summary::after{margin-left:10px}\n.side button:focus-visible,.side input:focus-visible{outline:2px solid var(--acc);outline-offset:2px}\n@media(max-width:860px){.side{border-left:0}}\n</style>\n<aside class=\"side\" id=\"side\"><div class=\"grip\" id=\"grip\" role=\"separator\" aria-orientation=\"vertical\" aria-label=\"Resize details panel\" tabindex=\"0\"></div>\n  <section class=\"blk\"><div class=\"tb\" id=\"tb\"></div><div id=\"tbmore\"></div></section>\n  <section class=\"blk\"><h2>Selection</h2><div id=\"selbox\"></div></section>\n</aside>\n</div>\n\n";
export function mount(MODEL){
document.head.insertAdjacentHTML('beforeend',HEAD);
if(!document.title)document.title=(MODEL.name||'Model')+' · 3D sheet';
document.body.insertAdjacentHTML('afterbegin',BODY);
const $=id=>document.getElementById(id);
/* Section cap colours: strong, distinct hues so neighbouring parts never blend. A part can set cap:'#hex'. */
const CAPS=['#e3b505','#17a2a2','#d81e5b','#3da35d','#2660a4','#7b4fbf','#b2401f','#8a8375'];/* Glitch palette, hashinc.xyz */
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const fmt=(n,d=1)=>Number.isFinite(n)?n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}):'–';
const probe=document.createElement('i');probe.style.display='none';document.body.append(probe);
const css=v=>{probe.style.color=`var(${v})`;return new THREE.Color(getComputedStyle(probe).color)};
const EYE='<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z"/><circle cx="8" cy="8" r="2"/></svg>';
const EYE_OFF='<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z" opacity=".45"/><path d="M2.5 13.5 13.5 2.5"/></svg>';
const CHEV='<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3.5 2 6.5 5 3.5 8"/></svg>';

/* ---------- parameters ---------- */
const P={};for(const c of MODEL.components){P[c.id]={};for(const p of c.params)P[c.id][p.key]=p.value}

/* ---------- renderer, scene, camera ---------- */
const view=$('view');
const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,stencil:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.localClippingEnabled=true;renderer.autoClear=false;
const cv=renderer.domElement;cv.tabIndex=0;view.prepend(cv);
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(30,1,0.1,20000);scene.add(cam);
const hemi=new THREE.HemisphereLight(0xffffff,0x80838a,1.5);scene.add(hemi);
const head=new THREE.DirectionalLight(0xffffff,1.9);head.position.set(0.6,1,1.4);cam.add(head);
const key=new THREE.DirectionalLight(0xffffff,0.7);key.position.set(-1,2,-1);scene.add(key);
const sun=new THREE.DirectionalLight(0xffffff,0);scene.add(sun,sun.target);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;
sun.shadow.mapSize.set(2048,2048);
const cut=new THREE.Plane(new V3(0,-1,0),0),CUT=[cut],NONE=[];
let secOn=null,secOff=0,secFlip=false,sel=null,hov=null,dirty=true,diag=100,propsOpen=false;
const TG={edges:true,grid:true,box:true,ccol:false};
const swc=c=>TG.ccol?c.capCol:c.spec.color;
const MB=new THREE.Box3(),MC=new V3();

/* ---------- components with stencil-capped sections ---------- */
/* Section caps: flat fill + thin hatch drawn in screen pixels, so line spacing and weight stay the same at any zoom
   (Fusion style). Pattern is anchored to the model's projected centre so it travels with the part when panning.
   Each component spec gets its own angle and spacing, so touching parts never hatch alike. */
const HATCH=[[45,7],[135,7],[45,11],[135,11],[0,8],[90,8],[60,9],[120,9]];
const srgb=hex=>{const c=new THREE.Color(hex),o={};c.getRGB(o,THREE.SRGBColorSpace);return new V3(o.r,o.g,o.b)};
const HU={org:{value:new THREE.Vector2()},dpr:{value:1}};
function hatchMat(hex,si){const [ang,gap]=HATCH[si%HATCH.length],base=new THREE.Color(hex),fill=new THREE.Color();
  fill.copy(base).lerp(new THREE.Color('#ffffff'),0.22);
  return new THREE.ShaderMaterial({
    uniforms:{org:HU.org,dpr:HU.dpr,fill:{value:srgb('#'+fill.getHexString())},line:{value:srgb('#1a1814')},hi:{value:srgb('#b2401f')},hk:{value:0},
      dir:{value:new THREE.Vector2(Math.cos(ang*Math.PI/180),Math.sin(ang*Math.PI/180))},gap:{value:gap}},
    vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`uniform vec2 org,dir;uniform float dpr,gap,hk;uniform vec3 fill,line,hi;
      void main(){float g=gap*dpr,w=max(1.0,0.9*dpr);float d=dot(gl_FragCoord.xy-org,dir);
        float f=abs(fract(d/g+0.5)-0.5)*g;float a=1.0-smoothstep(w*0.5-0.5,w*0.5+0.5,f);
        vec3 c=mix(fill,hi,hk);gl_FragColor=vec4(mix(c,line,a*0.78),1.0);}`,
    side:THREE.DoubleSide,stencilWrite:true,stencilRef:0,stencilFunc:THREE.NotEqualStencilFunc,
    stencilFail:THREE.ReplaceStencilOp,stencilZFail:THREE.ReplaceStencilOp,stencilZPass:THREE.ReplaceStencilOp})}
const comps=[];
MODEL.components.forEach((spec,si)=>{const n=spec.count||1;for(let k=0;k<n;k++){
  const i=comps.length,grp=new THREE.Group(),g0=new THREE.BufferGeometry();
  const mat=new THREE.MeshPhysicalMaterial({color:spec.color,roughness:0.62,metalness:0.05,emissive:new THREE.Color(0xb2401f),emissiveIntensity:0,clipShadows:true});mat.userData.pre=preset(spec);texify(mat);
  const mesh=new THREE.Mesh(g0,mat);mesh.renderOrder=10000+i;
  const edges=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({transparent:true,opacity:0.5,toneMapped:false}));edges.renderOrder=20000+i;
  const sb={depthWrite:false,depthTest:false,colorWrite:false,stencilWrite:true,stencilFunc:THREE.AlwaysStencilFunc,clippingPlanes:CUT};
  const back=new THREE.Mesh(g0,new THREE.MeshBasicMaterial({...sb,side:THREE.BackSide,stencilFail:THREE.IncrementWrapStencilOp,stencilZFail:THREE.IncrementWrapStencilOp,stencilZPass:THREE.IncrementWrapStencilOp}));
  const front=new THREE.Mesh(g0,new THREE.MeshBasicMaterial({...sb,side:THREE.FrontSide,stencilFail:THREE.DecrementWrapStencilOp,stencilZFail:THREE.DecrementWrapStencilOp,stencilZPass:THREE.DecrementWrapStencilOp}));
  const capCol=spec.cap||CAPS[si%CAPS.length];
  const cap=new THREE.Mesh(new THREE.PlaneGeometry(1,1),hatchMat(capCol,si));
  const outl=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x1a1814,toneMapped:false}));outl.renderOrder=30000+i;outl.visible=false;
  back.renderOrder=i*3+1;front.renderOrder=i*3+2;cap.renderOrder=i*3+3;
  for(const o of [back,front,cap])o.visible=false;
  grp.add(mesh,edges,back,front,cap,outl);scene.add(grp);
  comps.push({spec,k,i,name:spec.count>1?`${spec.item||spec.name} ${k+1}`:spec.name,grp,mesh,edges,back,front,cap,outl,capCol,geo:g0,props:null,show:true});
}});
/* tree nodes: single parts, and groups (count specs or shared group name) */
const nodes=[];
for(const c of comps){const g=c.spec.group||(c.spec.count>1?c.spec.name:null);
  if(!g){nodes.push({key:'c'+c.i,name:c.name,comps:[c],spec:c.spec});continue}
  let nd=nodes.find(n=>n.group&&n.name===g);
  if(!nd){nd={key:'g'+nodes.length,name:g,group:true,open:false,comps:[],spec:c.spec};nodes.push(nd)}else if(nd.spec!==c.spec)nd.spec=null;
  nd.comps.push(c)}
const box=new THREE.Box3Helper(new THREE.Box3(),0xb2401f);box.material.transparent=true;box.material.toneMapped=false;box.material.opacity=0.6;box.visible=false;scene.add(box);
let grid=null;

/* ---------- render modes ----------
   0 CAD: flat studio light, no tone mapping (fastest, default).
   1 Studio: room environment reflections, ACES tone mapping, per-material metal/roughness presets, soft contact shadow.
   2 Studio + texture: adds procedural wood grain and turned/brushed metal (solid 3D noise, no UVs needed).
   3 Studio + shadows: adds a real soft shadow from a fixed sun; the shadow map only re-renders when the model or cut changes.
   Mode changes recompile shaders once; nothing here runs per frame except normal drawing. */
function preset(spec){const m=(spec.material||'').toLowerCase();let p;
  if(/brass|bronze|copper|gold/.test(m))p={metalness:1,roughness:.3,kind:2,clearcoat:0};
  else if(/steel|stainless|alumin|iron|titan|chrome|zinc|nickel|metal/.test(m))p={metalness:1,roughness:.36,kind:2,clearcoat:0};
  else if(/glass|borosil|quartz|acrylic|perspex/.test(m))p={metalness:0,roughness:.05,kind:0,clearcoat:1,glass:true};
  else if(/oak|walnut|ash|maple|wood|ply|birch|beech|cherry|teak|bamboo|timber/.test(m))p={metalness:0,roughness:.68,kind:1,clearcoat:.12};
  else if(/ceramic|porcelain|stoneware|clay|glaze/.test(m))p={metalness:0,roughness:.32,kind:0,clearcoat:.6};
  else if(/rubber|silicone|foam|felt|cork/.test(m))p={metalness:0,roughness:.92,kind:0,clearcoat:0};
  else p={metalness:0,roughness:.5,kind:0,clearcoat:0};
  return Object.assign(p,spec.finish||{})}   /* spec.finish:{metalness,roughness,clearcoat,kind:0|1|2} overrides; spec.grain:'x'|'y'|'z' sets the wood/turning axis */
const TU={org:{value:new V3()},on:{value:0}};
function texify(mat){mat.userData.tu={kind:{value:0},ax:{value:new V3(0,1,0)},sc:{value:1}};
  mat.onBeforeCompile=sh=>{Object.assign(sh.uniforms,{tOrg:TU.org,tOn:TU.on,tKind:mat.userData.tu.kind,tAx:mat.userData.tu.ax,tSc:mat.userData.tu.sc});
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvWp=(modelMatrix*vec4(transformed,1.0)).xyz;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vWp;uniform vec3 tOrg,tAx;uniform float tOn,tKind,tSc;
float th3(vec3 p){p=fract(p*vec3(443.897,441.423,437.195));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}
float tn3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
  return mix(mix(mix(th3(i),th3(i+vec3(1,0,0)),f.x),mix(th3(i+vec3(0,1,0)),th3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(th3(i+vec3(0,0,1)),th3(i+vec3(1,0,1)),f.x),mix(th3(i+vec3(0,1,1)),th3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float tSeam=0.0;`).replace('#include <color_fragment>',`#include <color_fragment>
if(tOn>0.5&&tKind>0.5){vec3 q=(vWp-tOrg)/tSc;float al=dot(q,tAx);vec3 rp=q-tAx*al;float rad=length(rp);
  if(tKind<1.5){float r=rad/2.6+1.3*tn3(q*0.07)+0.35*tn3(q*0.4);float t=fract(r);float band=smoothstep(0.0,0.18,t)*(1.0-smoothstep(0.45,1.0,t));
    float fib=tn3(vec3(al*0.05)+rp*3.0);diffuseColor.rgb*=mix(1.1,0.74,band)*(0.93+0.14*fib);tSeam=band;}
  else{float st=tn3(vec3(al*2.2+rad*2.2,0.0,0.0))*0.55+tn3(vec3(al*6.0+rad*6.0,3.0,1.0))*0.45;diffuseColor.rgb*=0.975+0.05*st;tSeam=st;}}`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
if(tOn>0.5&&tKind>1.5)roughnessFactor=clamp(roughnessFactor+(tSeam-0.5)*0.14,0.04,1.0);
else if(tOn>0.5&&tKind>0.5)roughnessFactor=clamp(roughnessFactor+tSeam*0.12,0.04,1.0);`)}}
const pmrem=new THREE.PMREMGenerator(renderer);let envTex=null;
/* soft contact shadow (three.js contact-shadow technique): depth from below, blurred, drawn on a ground plane; re-baked only when the model changes */
const CSZ=512,csRT=new THREE.WebGLRenderTarget(CSZ,CSZ),csRTb=new THREE.WebGLRenderTarget(CSZ,CSZ);csRT.texture.generateMipmaps=csRTb.texture.generateMipmaps=false;
const csGrp=new THREE.Group(),csPlane=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(Math.PI/2),new THREE.MeshBasicMaterial({map:csRT.texture,transparent:true,depthWrite:false,toneMapped:false,opacity:0.85}));
csPlane.scale.y=-1;csPlane.renderOrder=1;const csCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);csCam.rotation.x=Math.PI/2;csCam.layers.set(1);
csGrp.add(csPlane,csCam);csGrp.visible=false;scene.add(csGrp);
const csDepth=new THREE.MeshDepthMaterial();csDepth.depthTest=csDepth.depthWrite=false;
csDepth.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );','gl_FragColor = vec4( vec3( 0.0 ), pow( 1.0 - fragCoordZ, 1.6 ) * 0.9 );')};
const hBlur=new THREE.ShaderMaterial(HorizontalBlurShader),vBlur=new THREE.ShaderMaterial(VerticalBlurShader);hBlur.depthTest=vBlur.depthTest=false;
const blurQ=new THREE.Mesh(new THREE.PlaneGeometry(2,2),hBlur),blurCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const shPlane=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),new THREE.ShadowMaterial({opacity:0.22,toneMapped:false,depthWrite:false}));shPlane.receiveShadow=true;shPlane.visible=false;shPlane.renderOrder=1;scene.add(shPlane);
let RM=0,csDirty=true,shDirty=true;try{RM=Math.min(3,Math.max(0,+localStorage.getItem('hash3d.rm')||0))}catch(_){}
function blurPass(src,dst,mat,amt){mat.uniforms.tDiffuse.value=src.texture;mat.uniforms[mat===hBlur?'h':'v'].value=amt/256;blurQ.material=mat;renderer.setRenderTarget(dst);renderer.render(blurQ,blurCam)}
function bakeContact(){csDirty=false;if(RM<1)return;
  const w=diag*1.4,H=Math.max(1,MB.max.y-MB.min.y)*0.6;csGrp.position.set(MC.x,MB.min.y+0.02,MC.z);csPlane.scale.set(w,-1,w);
  Object.assign(csCam,{left:-w/2,right:w/2,top:w/2,bottom:-w/2,near:0,far:H});csCam.updateProjectionMatrix();
  for(const c of comps){c.mesh.layers.enable(1);c.mesh.visible=c.show}
  const bg=scene.background,cc=renderer.getClearColor(new THREE.Color()),ca=renderer.getClearAlpha(),tm=renderer.toneMapping;
  scene.overrideMaterial=csDepth;renderer.setClearColor(0x000000,0);renderer.toneMapping=THREE.NoToneMapping;
  renderer.setRenderTarget(csRT);renderer.clear();renderer.render(scene,csCam);scene.overrideMaterial=null;
  blurPass(csRT,csRTb,hBlur,5);blurPass(csRTb,csRT,vBlur,5);blurPass(csRT,csRTb,hBlur,2.2);blurPass(csRTb,csRT,vBlur,2.2);
  renderer.setRenderTarget(null);renderer.setClearColor(cc,ca);renderer.toneMapping=tm;dirty=true}
function fitSun(){const R=diag*0.75;sun.position.copy(MC).add(new V3(0.35,1.7,0.55).normalize().multiplyScalar(diag*1.6));sun.target.position.copy(MC);
  Object.assign(sun.shadow.camera,{left:-R,right:R,top:R,bottom:-R,near:diag*0.2,far:diag*3.2});sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-0.0004;sun.shadow.normalBias=diag*0.0012;sun.shadow.radius=4;
  shPlane.position.set(MC.x,MB.min.y+0.01,MC.z);shPlane.scale.set(diag*2,1,diag*2);shDirty=true}
function setRender(m){RM=(m+4)%4;try{localStorage.setItem('hash3d.rm',RM)}catch(_){}
  const real=RM>0,names=['CAD','Studio','Studio + texture','Studio + texture + shadows'];
  if(real&&!envTex)envTex=pmrem.fromScene(new RoomEnvironment(renderer),0.04).texture;
  scene.environment=real?envTex:null;renderer.toneMapping=real?THREE.ACESFilmicToneMapping:THREE.NoToneMapping;renderer.toneMappingExposure=real?0.88:1;
  hemi.intensity=real?0.25:1.5;head.intensity=real?0.7:1.9;key.intensity=real?0.3:0.7;sun.intensity=real?1.5:0;
  sun.castShadow=RM===3;shPlane.visible=RM===3;csGrp.visible=RM>0;TU.on.value=RM>=2?1:0;
  for(const c of comps){const m=c.mesh.material,pr=m.userData.pre,g=c.spec.grain||(/x|z/.test(c.spec.grain||'')?c.spec.grain:'y');
    m.userData.tu.kind.value=pr.kind||0;m.userData.tu.ax.value.copy(AXV[g]||AXV.y);
    m.metalness=real?pr.metalness:0.05;m.roughness=real?pr.roughness:0.62;m.clearcoat=real?pr.clearcoat||0:0;m.clearcoatRoughness=0.25;
    m.transparent=real&&!!pr.glass;m.opacity=real&&pr.glass?0.45:1;m.depthWrite=!(real&&pr.glass);m.envMapIntensity=pr.metalness>0.5?1:0.6;
    c.mesh.castShadow=c.mesh.receiveShadow=RM===3;m.needsUpdate=true}
  const b=$('rmode');b.dataset.n=RM?String(RM):'';b.classList.toggle('on',RM>0);b.title=`Render: ${names[RM]} (R)`;b.setAttribute('aria-label','Render mode: '+names[RM]);
  csDirty=true;shDirty=true;dirty=true}
const AXV={x:new V3(1,0,0),y:new V3(0,1,0),z:new V3(0,0,1)};
$('rmode').addEventListener('click',()=>setRender(RM+1));

/* ---------- measurement ---------- */
function measure(g,density){
  const pos=g.attributes.position,ix=g.index,n=ix?ix.count:pos.count,a=new V3(),b=new V3(),c=new V3(),t=new V3(),u=new V3(),com=new V3();
  let V=0,A=0;
  for(let k=0;k+2<n;k+=3){a.fromBufferAttribute(pos,ix?ix.getX(k):k);b.fromBufferAttribute(pos,ix?ix.getX(k+1):k+1);c.fromBufferAttribute(pos,ix?ix.getX(k+2):k+2);
    const v=a.dot(t.crossVectors(b,c))/6;V+=v;com.x+=v*(a.x+b.x+c.x)/4;com.y+=v*(a.y+b.y+c.y)/4;com.z+=v*(a.z+b.z+c.z)/4;
    A+=t.subVectors(b,a).cross(u.subVectors(c,a)).length()/2}
  com.divideScalar(V||1);g.computeBoundingBox();const bb=g.boundingBox.clone(),size=bb.getSize(new V3());V=Math.abs(V);
  return {vol:V,area:A,com,bb,size,mass:density?V/1000*density:null}
}
function combine(cs){
  const bb=new THREE.Box3(),com=new V3();let vol=0,area=0,mass=0,hasM=true;
  for(const c of cs){const p=c.props;bb.union(p.bb);vol+=p.vol;area+=p.area;com.addScaledVector(p.com,p.vol);if(p.mass==null)hasM=false;else mass+=p.mass}
  com.divideScalar(vol||1);return {vol,area,mass:hasM?mass:null,bb,size:bb.getSize(new V3()),com}
}
function sectionArea(g,pl){
  const pos=g.attributes.position,ix=g.index,n=ix?ix.count:pos.count,v=[new V3(),new V3(),new V3()],d=[0,0,0],o=pl.coplanarPoint(new V3()),nt=new V3(),e1=new V3(),e2=new V3(),dir=new V3(),q=[];
  let S=0;
  for(let k=0;k+2<n;k+=3){
    for(let j=0;j<3;j++){v[j].fromBufferAttribute(pos,ix?ix.getX(k+j):k+j);d[j]=pl.distanceToPoint(v[j])+1e-7}
    if((d[0]>0)===(d[1]>0)&&(d[1]>0)===(d[2]>0))continue;
    q.length=0;
    for(let j=0;j<3;j++){const a=j,b=(j+1)%3;if((d[a]>0)!==(d[b]>0))q.push(v[a].clone().lerp(v[b],d[a]/(d[a]-d[b])))}
    if(q.length!==2)continue;
    nt.crossVectors(e1.subVectors(v[1],v[0]),e2.subVectors(v[2],v[0]));dir.crossVectors(pl.normal,nt);
    let p0=q[0],p1=q[1];if(e1.subVectors(p1,p0).dot(dir)<0)[p0,p1]=[p1,p0];
    S+=e1.subVectors(p0,o).cross(e2.subVectors(p1,o)).dot(pl.normal)/2}
  return Math.abs(S)
}
function sectionSegs(g,pl,shift){
  /* plain-number version (no Vector3 allocations): fast enough to run every frame while the slider moves */
  const P=g.attributes.position.array,ix=g.index?g.index.array:null,n=ix?ix.length:P.length/3,nx=pl.normal.x,ny=pl.normal.y,nz=pl.normal.z,c0=pl.constant,sx=shift.x,sy=shift.y,sz=shift.z;
  let out=new Float32Array(1024),m=0;const I=[0,0,0],D=[0,0,0];
  for(let k=0;k+2<n;k+=3){
    let pos=0,neg=0;
    for(let j=0;j<3;j++){const v=ix?ix[k+j]:k+j;I[j]=v*3;const d=nx*P[v*3]+ny*P[v*3+1]+nz*P[v*3+2]+c0+1e-7;D[j]=d;if(d>0)pos++;else neg++}
    if(!pos||!neg)continue;
    if(m+6>out.length){const o=new Float32Array(out.length*2);o.set(out);out=o}
    let w=0;
    for(let j=0;j<3&&w<2;j++){const a=j,b=(j+1)%3;if((D[a]>0)!==(D[b]>0)){const t=D[a]/(D[a]-D[b]),A=I[a],B=I[b];
      out[m++]=P[A]+(P[B]-P[A])*t+sx;out[m++]=P[A+1]+(P[B+1]-P[A+1])*t+sy;out[m++]=P[A+2]+(P[B+2]-P[A+2])*t+sz;w++}}
    if(w<2)m-=3*w}
  return out.slice(0,m)}
const selBB=()=>{const b=new THREE.Box3();if(sel)for(const c of sel.comps)b.union(c.props.bb);return b};

/* ---------- build / rebuild ---------- */
function rebuild(){
  for(const c of comps){
    const g=c.spec.build(P,c.k);if(!g.attributes.normal)g.computeVertexNormals();
    if(c.geo)c.geo.dispose();c.geo=g;c.mesh.geometry=c.back.geometry=c.front.geometry=g;
    c.edges.geometry.dispose();c.edges.geometry=new THREE.EdgesGeometry(g,28);
    c.props=measure(g,c.spec.density)}
  MB.makeEmpty();for(const c of comps)if(c.show)MB.union(c.props.bb);
  if(MB.isEmpty())MB.set(new V3(-1,-1,-1),new V3(1,1,1));
  MB.getCenter(MC);diag=MB.getSize(new V3()).length();
  if(!grid||grid.userData.d!==Math.round(diag)){if(grid){scene.remove(grid);grid.geometry.dispose()}
    const s=Math.ceil(diag*1.6/10)*10;grid=new THREE.GridHelper(s,s/5);grid.userData.d=Math.round(diag);grid.material.transparent=true;grid.material.toneMapped=false;grid.material.opacity=0.35;grid.visible=TG.grid;scene.add(grid);tint()}
  grid.position.set(MC.x,MB.min.y-0.01,MC.z);
  if(sel)box.box.copy(selBB());
  TU.org.value.copy(MC);fitSun();csDirty=true;
  applySection();dirty=true
}

/* ---------- sections ---------- */
const AX={x:new V3(1,0,0),y:new V3(0,1,0),z:new V3(0,0,1)};
const SECS=[{id:'off',name:'Off'},
  {id:'x',name:'X · centre',axis:'x',centre:true,note:'YZ plane'},
  {id:'y',name:'Y · centre',axis:'y',centre:true,note:'XZ plane'},
  {id:'z',name:'Z · centre',axis:'z',centre:true,note:'XY plane'},
  ...MODEL.sections.map((s,i)=>({id:'c'+i,name:s.name,axis:s.axis,at:s.at,note:s.note}))];
const secPos=s=>(s.centre?MC[s.axis]:s.fixed!=null?s.fixed:s.at(P))+secOff;
/* Live slicing: moving the plane only updates a uniform and the cap transforms (GPU, instant).
   Clipping materials are touched only when a section turns on or off (touching them forces three.js to re-resolve shaders).
   The cut outline is rebuilt at most once per frame, and areas and readouts wait until the slider rests for 120 ms. */
let clipOn=null,outlQ=0,slowT=0;
function rebuildOutlines(){outlQ=0;const on=!!secOn,sh=cut.normal.clone().multiplyScalar(-diag*1.5e-4);
  for(const c of comps){c.outl.visible=on&&c.show;if(on&&c.show){c.outl.geometry.dispose();const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(sectionSegs(c.geo,cut,sh),3));c.outl.geometry=g}}dirty=true}
function applySection(live){
  const on=!!secOn;
  /* nudge the plane a hair off the exact value so it never lies on a mesh face or a lathe seam (that is what made caps speckle) */
  if(on){const n=AX[secOn.axis].clone().multiplyScalar(secFlip?1:-1),p=MC.clone();p[secOn.axis]=secPos(secOn)+diag*3.7e-6;cut.setFromNormalAndCoplanarPoint(n,p)}
  const cp=cut.projectPoint(MC,new V3()),q=new THREE.Quaternion().setFromUnitVectors(new V3(0,0,1),cut.normal),S=diag*4;
  const flip=clipOn!==on;clipOn=on;
  for(const c of comps){
    if(flip){c.mesh.material.clippingPlanes=on?CUT:NONE;c.edges.material.clippingPlanes=on?CUT:NONE;c.mesh.material.needsUpdate=c.edges.material.needsUpdate=true}
    for(const o of [c.back,c.front,c.cap])o.visible=on&&c.show;
    c.cap.position.copy(cp);c.cap.quaternion.copy(q);c.cap.scale.set(S,S,1)}
  if(live){if(!outlQ)outlQ=requestAnimationFrame(rebuildOutlines);secLabel();clearTimeout(slowT);slowT=setTimeout(()=>{renderSecCtl();renderPanelProps();shDirty=true;dirty=true},120)}
  else{if(outlQ)cancelAnimationFrame(outlQ);rebuildOutlines();renderSecCtl();shDirty=true}
  dirty=true
}
function secLabel(){const l=$('slab');if(!l||!secOn)return;l.firstChild.textContent=`${secOn.name} · ${secOn.axis.toUpperCase()}`;l.lastChild.textContent=fmt(secPos(secOn),2)}
function setSection(s){secOn=s&&s.id!=='off'?s:null;secOff=0;secFlip=false;renderSecs();applySection();renderPanelProps()}
let popOpen=false;
function showPop(on){popOpen=on;$('secpop').classList.toggle('show',on);$('secm').classList.toggle('on',on);$('secm').setAttribute('aria-expanded',on);if(on)renderPop()}
function renderSecs(){
  const id=secOn?secOn.id:'off';
  for(const b of $('axb').querySelectorAll('[data-ax]')){const on=id===b.dataset.ax;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)}
  if(popOpen)renderPop()}
function secRows(){const rows=[];if(!secOn)return rows;for(const nd of nodes){const cs=nd.comps.filter(c=>c.show);if(!cs.length)continue;let a=0;for(const c of cs)a+=sectionArea(c.geo,cut);if(a>1e-3)rows.push([cs[0].capCol,nd.name,a])}return rows}
function renderPop(){
  const id=secOn?secOn.id:'off',list=SECS.filter(s=>s.id!=='off');
  const rows=secRows();
  $('secpop').innerHTML=`<h4>Sections</h4><div class="sl">${list.map(s=>`<button data-sec="${s.id}" class="${id===s.id?'on':''}">${esc(s.name)}${s.note?`<em>${esc(s.note)}</em>`:''}</button>`).join('')}</div>
  <div class="scan"><span>Least material${sel?' · '+esc(sel.name):''}</span><button data-scan="x" title="Scan along X">X</button><button data-scan="y" title="Scan along Y">Y</button><button data-scan="z" title="Scan along Z">Z</button></div>
  ${secOn?`<h4 style="border-top:var(--hair)">Section area</h4><div class="ar">${rows.length?rows.map(([col,n,a])=>`<div><span class="sw" style="background:${col}"></span>${esc(n)}<b>${fmt(a,1)} mm²</b></div>`).join(''):'<div>Plane misses every part.</div>'}</div>`:''}`}
function renderSecCtl(){
  const el=$('secstrip');el.classList.toggle('show',!!secOn);if(!secOn){el.innerHTML='';if(popOpen)renderPop();return}
  const span=MB.getSize(new V3())[secOn.axis]/2,at=secPos(secOn);
  if(!el.dataset.k||el.dataset.k!==secOn.id+'|'+span.toFixed(3)){el.dataset.k=secOn.id+'|'+span.toFixed(3);
    el.innerHTML=`<button id="slab" title="Back to the plane's start position" aria-label="Reset offset"><b></b><span></span></button><input type="range" id="soff" aria-label="Offset" min="${-span}" max="${span}" step="0.1"><input id="soffn" type="number" step="0.1" aria-label="Offset in mm"><i>mm</i><button id="sflip" title="Flip side" aria-label="Flip side"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M8 1.5v13M2 5l3.5 3L2 11zM14 5l-3.5 3 3.5 3z"/></svg></button><button id="sface" title="Look at cut" aria-label="Look at cut"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M1.5 8s2.4-4.5 6.5-4.5S14.5 8 14.5 8 12.1 12.5 8 12.5 1.5 8 1.5 8Z"/><circle cx="8" cy="8" r="2"/></svg></button><button id="sclose" title="Section off" aria-label="Section off"><svg width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" stroke-width="1.3"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/></svg></button>`;
    const set=(v,live)=>{secOff=+v||0;applySection(live);if(live){if(document.activeElement!==$('soffn'))$('soffn').value=secOff}else renderPanelProps()};
    $('soff').oninput=e=>set(e.target.value,true);$('soff').onchange=e=>set(e.target.value,false);$('soffn').onchange=e=>set(e.target.value,false);
    $('sflip').onclick=()=>{secFlip=!secFlip;applySection();renderPanelProps()};
    $('sface').onclick=()=>goView(cut.normal.clone().negate());
    $('sclose').onclick=()=>setSection(null);$('slab').onclick=()=>{secOff=0;applySection();renderPanelProps()}}
  secLabel();
  if(document.activeElement!==$('soff'))$('soff').value=secOff;if(document.activeElement!==$('soffn'))$('soffn').value=secOff;
  $('sflip').classList.toggle('on',secFlip);
  if(popOpen)renderPop()
}
$('secpop').addEventListener('click',e=>{const b=e.target.closest('[data-sec]');if(b){setSection(SECS.find(s=>s.id===b.dataset.sec));showPop(false);return}const k=e.target.closest('[data-scan]');if(k){scan(k.dataset.scan);showPop(false)}});
$('axb').addEventListener('click',e=>{if(e.target.closest('#secm')){showPop(!popOpen);return}const t=e.target.closest('[data-tg]');if(t){toggle(t.dataset.tg);return}const b=e.target.closest('[data-ax]');if(!b)return;setSection(secOn&&secOn.id===b.dataset.ax?null:SECS.find(s=>s.id===b.dataset.ax))});
document.addEventListener('pointerdown',e=>{if(popOpen&&!e.target.closest('#secpop,#secm'))showPop(false)});
function scan(axis){
  const T=sel?sel.comps:comps.filter(c=>c.show),bb=new THREE.Box3();for(const c of T)bb.union(c.props.bb);
  const lo=bb.min[axis],hi=bb.max[axis],m=(hi-lo)*0.06,pl=new THREE.Plane();let best=null;
  for(let k=0;k<=96;k++){const t=lo+m+(hi-lo-2*m)*k/96;pl.set(AX[axis].clone().negate(),t);let a=0;for(const c of T)a+=sectionArea(c.geo,pl);if(a>1e-3&&(!best||a<best.a))best={t,a}}
  if(!best)return;
  const i=SECS.findIndex(s=>s.id==='scan'),s={id:'scan',name:`Least · ${sel?sel.name:'assembly'} ${axis.toUpperCase()}`,axis,fixed:best.t,note:`${fmt(best.a,1)} mm² by scan`};
  if(i>=0)SECS[i]=s;else SECS.push(s);setSection(s)
}

/* ---------- component tree (top left) ---------- */
function renderTree(){
  const isOn=k=>sel&&sel.key===k;
  $('tree').innerHTML=nodes.map(nd=>{
    const vis=nd.comps.some(c=>c.show);
    let h=`<div class="tr${isOn(nd.key)?' on':''}${vis?'':' off'}"><button class="car${nd.open?' open':''}" ${nd.group?`data-tog="${nd.key}" aria-label="Expand ${esc(nd.name)}" aria-expanded="${nd.open}"`:'tabindex="-1" aria-hidden="true"'}>${nd.group?CHEV:''}</button><button class="nm" data-node="${nd.key}"><span class="sw" style="background:${swc(nd.comps[0])}"></span>${esc(nd.name)}${nd.group?`<em>${nd.comps.length}</em>`:''}</button><button class="eye" data-eye="${nd.key}" aria-label="${vis?'Hide':'Show'} ${esc(nd.name)}">${vis?EYE:EYE_OFF}</button></div>`;
    if(nd.group&&nd.open)h+=nd.comps.map(c=>`<div class="tr sub${isOn('c'+c.i)?' on':''}${c.show?'':' off'}"><span class="car"></span><button class="nm" data-comp="${c.i}"><span class="sw" style="background:${swc(c)}"></span>${esc(c.name)}</button><button class="eye" data-ceye="${c.i}" aria-label="${c.show?'Hide':'Show'} ${esc(c.name)}">${c.show?EYE:EYE_OFF}</button></div>`).join('');
    return h}).join('')}
$('tree').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.tog){const nd=nodes.find(n=>n.key===d.tog);nd.open=!nd.open;renderTree()}
  else if(d.node){const nd=nodes.find(n=>n.key===d.node);select(sel&&sel.key===nd.key?null:selOfNode(nd))}
  else if(d.comp){const c=comps[+d.comp];select(sel&&sel.key==='c'+c.i?null:selOfComp(c))}
  else if(d.eye){const nd=nodes.find(n=>n.key===d.eye),v=!nd.comps.some(c=>c.show);for(const c of nd.comps)setShow(c,v);afterShow()}
  else if(d.ceye){const c=comps[+d.ceye];setShow(c,!c.show);afterShow()}
});
$('tree').addEventListener('pointerdown',e=>e.stopPropagation());
function setShow(c,v){c.show=v;c.grp.visible=v}
function afterShow(){if(sel){sel.comps=sel.comps.filter(c=>c.show);if(!sel.comps.length)sel=null}rebuild();select(sel)}

/* ---------- panel ---------- */
const VERS=MODEL.versions||[],LAST=VERS[VERS.length-1];
const dstr=t=>{const [y,m,d]=String(t).split('-').map(Number);const dt=y?new Date(y,m-1,d||1):new Date();return dt.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})};
$('tb').innerHTML=`<div class="w"><small>Part</small><strong>${esc(MODEL.name)}</strong></div><div><small>Material</small><strong>${esc(MODEL.material)}</strong></div><div><small>Date</small><strong>${dstr(LAST?LAST.date:'')}</strong></div>`+
  (LAST?`<div class="w"><details class="vh"><summary><span><small>Version history</small><strong>${esc(LAST.v)}</strong><i>${esc(LAST.note||'')}</i></span></summary><ol>${VERS.slice().reverse().map(v=>`<li><b>${esc(v.v)}</b><span>${dstr(v.date)}</span><em>${esc(v.note||'')}</em></li>`).join('')}</ol></details></div>`:'');
$('tbmore').innerHTML=`<details class="more"><summary>Details</summary><dl class="p"><dt>Ref</dt><dd>${esc(MODEL.ref||'–')}</dd><dt>Units</dt><dd>mm · Y up</dd>${MODEL.note?`<dt>Note</dt><dd>${esc(MODEL.note)}</dd>`:''}</dl></details>`;
function propsHTML(pr,extra){
  const s=pr.size;
  const vm=`${fmt(pr.vol/1000,2)} cm³${pr.mass!=null?` · ${fmt(pr.mass,1)} g`:''}`;
  return `<dl class="p"><dt>Size X</dt><dd>${fmt(s.x,2)} mm</dd><dt>Size Y</dt><dd>${fmt(s.y,2)} mm</dd><dt>Size Z</dt><dd>${fmt(s.z,2)} mm</dd>${extra||''}</dl>
  <details class="more pm"${propsOpen?' open':''}><summary>Volume · mass<b>${vm}</b></summary><dl class="p"><dt>Volume</dt><dd>${fmt(pr.vol/1000,2)} cm³</dd>${pr.mass!=null?`<dt>Mass</dt><dd>${fmt(pr.mass,1)} g</dd>`:''}<dt>Surface</dt><dd>${fmt(pr.area/100,1)} cm²</dd><dt>Centre of mass</dt><dd>${fmt(pr.com.x,1)}, ${fmt(pr.com.y,1)}, ${fmt(pr.com.z,1)}</dd></dl></details>`}
document.addEventListener('toggle',e=>{if(e.target.classList&&e.target.classList.contains('pm'))propsOpen=e.target.open},true);
function renderPanel(){
  const el=$('selbox');
  if(!sel){el.innerHTML=`<div class="who"><h3>Assembly</h3><span>${comps.filter(c=>c.show).length} parts</span></div><div id="pp"></div><p class="m">Click a part, or a name at the top left.</p>`}
  else{const c=sel.spec,n=sel.comps.length;
    const sub=c?(c.material||'')+(n>1?` · ${n} parts`:''):`${n} parts`;
    el.innerHTML=`<div class="who"><span class="sw" style="background:${swc(sel.comps[0])}"></span><h3>${esc(sel.name)}</h3><span>${esc(sub)}</span></div><div id="pp"></div>`+
    (c&&c.params.length?`<div class="prms">${sel.shared?`<p class="m" style="margin:0 0 12px">Shared by all ${c.count} ${esc((c.item||c.name).toLowerCase())}s.</p>`:''}${c.params.map(p=>`<div class="prm"><label for="p_${p.key}">${esc(p.label)}</label><input type="range" id="p_${p.key}" data-k="${p.key}" min="${p.min}" max="${p.max}" step="${p.step}" value="${P[c.id][p.key]}"><span class="num"><input type="number" data-k="${p.key}" min="${p.min}" max="${p.max}" step="${p.step}" value="${P[c.id][p.key]}" aria-label="${esc(p.label)}"><i>${esc(p.unit||'')}</i></span></div>`).join('')}</div>`:c?'<p class="m">No adjustable parameters for this part.</p>':'<p class="m">Mixed parts. Select one to adjust it.</p>');
    el.querySelectorAll('[data-k]').forEach(inp=>inp.addEventListener(inp.type==='range'?'input':'change',e=>{
      const p=c.params.find(p=>p.key===e.target.dataset.k),v=Math.min(p.max,Math.max(p.min,+e.target.value||p.min));P[c.id][p.key]=v;
      el.querySelectorAll(`[data-k="${p.key}"]`).forEach(o=>{if(o!==e.target||o.type==='number')o.value=v});rebuild();renderPanelProps()}))}
  renderPanelProps()
}
function renderPanelProps(){
  const pp=$('pp');if(!pp)return;
  if(sel){let a=0;if(secOn)for(const c of sel.comps)a+=sectionArea(c.geo,cut);pp.innerHTML=propsHTML(combine(sel.comps),secOn?`<dt>Section area</dt><dd>${fmt(a,1)} mm²</dd>`:'')}
  else pp.innerHTML=propsHTML(combine(comps.filter(c=>c.show)))
}
function toggle(k){TG[k]=!TG[k];const b=$('axb').querySelector(`[data-tg="${k}"]`);b.classList.toggle('on',TG[k]);b.setAttribute('aria-pressed',TG[k]);
  if(k==='edges')for(const c of comps)c.edges.visible=TG.edges;if(k==='ccol'){for(const c of comps)c.mesh.material.color.set(swc(c));renderTree();renderPanel()}if(k==='grid'&&grid)grid.visible=TG.grid;if(k==='box')box.visible=!!sel&&TG.box;dirty=true}

/* ---------- selection & hover ---------- */
const selOfComp=c=>({key:'c'+c.i,name:c.name,comps:[c],spec:c.spec,shared:(c.spec.count||1)>1});
const selOfNode=nd=>nd.group?{key:nd.key,name:nd.name,comps:nd.comps.filter(c=>c.show),spec:nd.spec,shared:false}:selOfComp(nd.comps[0]);
function paint(){const acc=new THREE.Color(0xb2401f),ink=css('--ink');
  for(const c of comps){const s=!!sel&&sel.comps.includes(c);c.mesh.material.emissiveIntensity=s?0.45:c===hov?0.18:0;c.edges.material.color.copy(s?acc:ink);c.edges.material.opacity=s?0.95:0.5;c.cap.material.uniforms.hk.value=s?0.38:c===hov?0.15:0}dirty=true}
function select(s){
  if(s&&!s.comps.length)s=null;sel=s;
  if(sel&&sel.comps.length===1){const nd=nodes.find(n=>n.group&&n.comps.includes(sel.comps[0]));if(nd)nd.open=true}
  box.visible=!!sel&&TG.box;if(sel)box.box.copy(selBB());paint();renderPanel();renderTree();if(popOpen)renderPop()}

/* ---------- picking ---------- */
const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
function setRay(x,y){const r=cv.getBoundingClientRect();ndc.set((x-r.left)/r.width*2-1,-(y-r.top)/r.height*2+1);ray.setFromCamera(ndc,cam)}
function hitAt(x,y){
  setRay(x,y);const ms=comps.filter(c=>c.show).map(c=>c.mesh);for(const m of ms)m.material.side=THREE.DoubleSide;
  const hs=ray.intersectObjects(ms,false);for(const m of ms)m.material.side=THREE.FrontSide;
  for(const h of hs){if(secOn&&cut.distanceToPoint(h.point)<-1e-6)continue;
    const c=comps.find(c=>c.mesh===h.object);
    if(secOn&&h.face&&h.face.normal.dot(ray.ray.direction)>0){const p=ray.ray.intersectPlane(cut,new V3());return {c,point:p||h.point}}
    return {c,point:h.point}}
  return null}
function pointAt(x,y){const h=hitAt(x,y);if(h)return h.point;const n=cam.getWorldDirection(new V3()),pl=new THREE.Plane().setFromNormalAndCoplanarPoint(n,MC);return ray.ray.intersectPlane(pl,new V3())||MC.clone()}

/* ---------- navigation ---------- */
const Y=new V3(0,1,0);let pivot=MC.clone(),drag=null,tween=null;
function orbit(dx,dy){
  const f=cam.getWorldDirection(new V3()),el=Math.asin(THREE.MathUtils.clamp(f.y,-1,1));
  let a=-dy*0.006;a=THREE.MathUtils.clamp(el+a,-Math.PI/2,Math.PI/2)-el;
  const right=new V3(1,0,0).applyQuaternion(cam.quaternion),q=new THREE.Quaternion().setFromAxisAngle(Y,-dx*0.006).multiply(new THREE.Quaternion().setFromAxisAngle(right,a));
  cam.position.sub(pivot).applyQuaternion(q).add(pivot);cam.quaternion.premultiply(q);dirty=true}
function pan(dx,dy,depth){const r=cv.getBoundingClientRect(),w=2*depth*Math.tan(THREE.MathUtils.degToRad(cam.fov/2))/r.height;
  cam.position.addScaledVector(new V3(1,0,0).applyQuaternion(cam.quaternion),-dx*w).addScaledVector(new V3(0,1,0).applyQuaternion(cam.quaternion),dy*w);dirty=true}
function zoomAt(x,y,k){const p=pointAt(x,y),off=cam.position.clone().sub(p),d=off.length();let s=Math.exp(k);
  s=THREE.MathUtils.clamp(s,Math.max(diag*0.002,0.2)/d,diag*25/d);cam.position.copy(p).addScaledVector(off,s);dirty=true}
function depthOf(p){return Math.max(p.clone().sub(cam.position).dot(cam.getWorldDirection(new V3())),diag*0.01)}
function showPivot(on){const el=$('pivot');if(!on){el.style.display='none';return}const v=pivot.clone().project(cam),r=cv.getBoundingClientRect();el.style.display='block';el.style.left=(v.x+1)/2*r.width+'px';el.style.top=(1-v.y)/2*r.height+'px'}

const CUBE=136,CM=10;
function inCube(x,y){const r=cv.getBoundingClientRect(),lx=x-r.left,ly=y-r.top;return lx>r.width-CUBE-CM&&lx<r.width-CM&&ly>CM&&ly<CM+CUBE}
cv.addEventListener('contextmenu',e=>e.preventDefault());
const touches=new Map();let pinch=null;
cv.addEventListener('pointerdown',e=>{
  cv.focus({preventScroll:true});
  if(e.button===0&&e.pointerType==='mouse'&&inCube(e.clientX,e.clientY)){cubeClick(e.clientX,e.clientY);return}
  cv.setPointerCapture(e.pointerId);tween=null;
  if(e.pointerType==='touch'){touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(touches.size===2){const [a,b]=[...touches.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),mx:(a.x+b.x)/2,my:(a.y+b.y)/2,depth:depthOf(pointAt((a.x+b.x)/2,(a.y+b.y)/2))};drag=null;return}
    if(inCube(e.clientX,e.clientY)){cubeClick(e.clientX,e.clientY);return}}
  const h=hitAt(e.clientX,e.clientY);
  const mode=e.button===2||(e.pointerType==='touch')?'orbit':'pan';
  if(mode==='orbit'){pivot=h?h.point.clone():pointAt(e.clientX,e.clientY);showPivot(true)}
  drag={mode,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,btn:e.button,depth:depthOf(h?h.point:MC),touch:e.pointerType==='touch'}
});
cv.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'&&touches.has(e.pointerId)){touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pinch&&touches.size===2){const [a,b]=[...touches.values()],d=Math.hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
      zoomAt(mx,my,-Math.log(d/pinch.d));pan(mx-pinch.mx,my-pinch.my,pinch.depth);pinch.d=d;pinch.mx=mx;pinch.my=my;return}}
  if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
    if(drag.mode==='orbit'){orbit(dx,dy);showPivot(true)}else pan(dx,dy,drag.depth);return}
  if(e.pointerType==='mouse')hoverAt(e.clientX,e.clientY)
});
function endPtr(e){
  if(e.pointerType==='touch'){touches.delete(e.pointerId);if(touches.size<2)pinch=null}
  if(!drag)return;const moved=Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy);
  if(moved<5&&(drag.btn===0||drag.touch)&&e.type==='pointerup'){const h=hitAt(e.clientX,e.clientY);select(h?selOfComp(h.c):null)}
  drag=null;showPivot(false)}
cv.addEventListener('pointerup',endPtr);cv.addEventListener('pointercancel',endPtr);
cv.addEventListener('pointerleave',()=>{if(hov&&!drag){hov=null;paint()}});
cv.addEventListener('wheel',e=>{e.preventDefault();tween=null;const k=e.deltaMode===1?16:e.deltaMode===2?400:1;zoomAt(e.clientX,e.clientY,e.deltaY*k*(e.ctrlKey?0.01:0.0015))},{passive:false});
let hq=null;function hoverAt(x,y){if(hq)return;hq=requestAnimationFrame(()=>{hq=null;if(inCube(x,y)){cv.style.cursor='pointer';if(hov){hov=null;paint()}return}const h=hitAt(x,y),c=h?h.c:null;cv.style.cursor=c?'pointer':'default';if(c!==hov){hov=c;paint()}})}
let lastHid=[];
function vKey(){if(sel&&sel.comps.length){lastHid=sel.comps.slice();for(const c of lastHid)setShow(c,false);afterShow()}else if(lastHid.length){for(const c of lastHid)setShow(c,true);const back=lastHid;lastHid=[];afterShow();select(back.length===1?selOfComp(back[0]):{key:'v',name:'Selection',comps:back,spec:null,shared:false})}}
document.addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey||e.target.closest('input,textarea,select'))return;if(e.key==='v'||e.key==='V')vKey();else if(e.key==='f'||e.key==='F')fit();else if(e.key==='h'||e.key==='H')home();else if(e.key==='Escape')select(null);else if(e.key==='c'||e.key==='C')toggle('ccol');else if(e.key==='p'||e.key==='P')setPanel(!panelOn);else if(e.key==='r'||e.key==='R')setRender(RM+(e.shiftKey?-1:1))});
$('fit').onclick=()=>fit();$('home').onclick=()=>home();

/* ---------- views ---------- */
function fitDist(){const r=diag/2,v=THREE.MathUtils.degToRad(cam.fov/2),h=Math.atan(Math.tan(v)*cam.aspect);return r/Math.sin(Math.min(v,h))*1.08}
function goView(dir,dist,target,upIn){
  const piv=target||(sel?selBB().getCenter(new V3()):MC.clone()),d=dist||cam.position.distanceTo(piv);dir=dir.clone().normalize();
  const up=upIn||(Math.abs(dir.y)>0.999?new V3(0,0,dir.y>0?-1:1):Y),m=new THREE.Matrix4().lookAt(dir,new V3(),up),q1=new THREE.Quaternion().setFromRotationMatrix(m);
  tween={q0:cam.quaternion.clone(),q1,p0:cam.position.clone(),piv,d0:cam.position.distanceTo(piv),d,t0:performance.now(),dur:matchMedia('(prefers-reduced-motion:reduce)').matches?1:380};dirty=true}
const snapAx=v=>{const a=[Math.abs(v.x),Math.abs(v.y),Math.abs(v.z)],i=a.indexOf(Math.max(...a)),o=new V3();o.setComponent(i,Math.sign(v.getComponent(i))||1);return o};
function stepView(k){
  let dir=snapAx(cam.getWorldDirection(new V3()).negate()),u=new V3(0,1,0).applyQuaternion(cam.quaternion);
  u.addScaledVector(dir,-u.dot(dir));u=u.lengthSq()<1e-6?(Math.abs(dir.y)>0.5?new V3(0,0,-dir.y):Y.clone()):snapAx(u);
  const r=u.clone().cross(dir);
  if(k==='up')[dir,u]=[u.clone(),dir.clone().negate()];
  else if(k==='down')[dir,u]=[u.clone().negate(),dir.clone()];
  else if(k==='left')dir=r.clone().negate();
  else if(k==='right')dir=r.clone();
  else if(k==='cw')u=r.clone().negate();
  else if(k==='ccw')u=r.clone();
  goView(dir,null,null,u)}
$('cubeui').addEventListener('click',e=>{const b=e.target.closest('[data-step]');if(b)stepView(b.dataset.step)});
view.addEventListener('pointermove',e=>{const r=view.getBoundingClientRect(),lx=e.clientX-r.left,ly=e.clientY-r.top;$('cubeui').classList.toggle('show',lx>r.width-CUBE-CM-12&&ly<CM+CUBE+12)});
view.addEventListener('pointerleave',()=>{$('cubeui').classList.remove('show');$('tree').classList.remove('near')});
view.addEventListener('pointermove',e=>{const t=$('tree').getBoundingClientRect(),m=40;$('tree').classList.toggle('near',e.clientX<t.right+m&&e.clientY<t.bottom+m)});
function home(){goView(new V3(1,0.8,1.15),fitDist(),MC.clone())}
function fit(){goView(cam.getWorldDirection(new V3()).negate(),fitDist(),MC.clone())}
function stepTween(){if(!tween)return;const k=Math.min(1,(performance.now()-tween.t0)/tween.dur),s=k<.5?2*k*k:1-((-2*k+2)**2)/2,q=new THREE.Quaternion().slerpQuaternions(tween.q0,tween.q1,s);
  const goal=new V3(0,0,tween.d0+(tween.d-tween.d0)*s).applyQuaternion(q).add(tween.piv);cam.quaternion.copy(q);cam.position.lerpVectors(tween.p0,goal,s);dirty=true;if(k>=1)tween=null}

/* ---------- view cube (Y up, +Z front, +X right) ---------- */
const cubeScene=new THREE.Scene(),cubeCam=new THREE.OrthographicCamera(-1.32,1.32,1.32,-1.32,0.1,20);
const FACES=['Right','Left','Top','Bottom','Front','Back'],cubeMats=FACES.map(()=>new THREE.MeshBasicMaterial());
const cube=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),cubeMats);cubeScene.add(cube);
const cubeEdge=new THREE.LineSegments(new THREE.EdgesGeometry(cube.geometry),new THREE.LineBasicMaterial());cubeScene.add(cubeEdge);
const axes=new THREE.Group();cubeScene.add(axes);
function faceTex(t,bg,ink,rule){const c=document.createElement('canvas');c.width=c.height=192;const x=c.getContext('2d');x.fillStyle=bg;x.fillRect(0,0,192,192);x.strokeStyle=rule;x.lineWidth=6;x.strokeRect(3,3,186,186);
  x.fillStyle=ink;x.font='600 36px "Source Code Pro",ui-monospace,monospace';x.textAlign='center';x.textBaseline='middle';x.fillText(t.toUpperCase(),96,98);const tx=new THREE.CanvasTexture(c);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=4;return tx}
function label(t,col){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d');x.fillStyle=col;x.font='600 40px "Source Code Pro",ui-monospace,monospace';x.textAlign='center';x.textBaseline='middle';x.fillText(t,32,34);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),depthTest:false}));s.scale.set(0.32,0.32,1);s.renderOrder=11;return s}
function buildCube(){
  const bg='#'+css('--bg').getHexString(),ink='#'+css('--ink').getHexString(),rule='#'+css('--gridc').getHexString();
  FACES.forEach((f,i)=>{cubeMats[i].map?.dispose();cubeMats[i].map=faceTex(f,bg,ink,rule);cubeMats[i].needsUpdate=true});
  cubeEdge.material.color.set(ink);
  axes.clear();const o=new V3(-0.5,-0.5,-0.5),L=1.3;
  [['X','#d81e5b',new V3(1,0,0)],['Y','#3da35d',new V3(0,1,0)],['Z','#2660a4',new V3(0,0,1)]].forEach(([t,col,d])=>{
    const g=new THREE.BufferGeometry().setFromPoints([o,o.clone().addScaledVector(d,L)]),ln=new THREE.Line(g,new THREE.LineBasicMaterial({color:col,depthTest:false}));ln.renderOrder=10;axes.add(ln);
    const s=label(t,col);s.position.copy(o).addScaledVector(d,L+0.16);axes.add(s)});
  dirty=true}
function cubeClick(x,y){const r=cv.getBoundingClientRect(),lx=x-r.left-(r.width-CUBE-CM),ly=y-r.top-CM;
  ray.setFromCamera(new THREE.Vector2(lx/CUBE*2-1,-ly/CUBE*2+1),cubeCam);const h=ray.intersectObject(cube,false)[0];if(!h)return;
  const s=v=>Math.abs(v)>0.32?Math.sign(v):0,d=new V3(s(h.point.x),s(h.point.y),s(h.point.z));if(d.lengthSq()===0)return;goView(d)}

/* ---------- theme ---------- */
function tint(){const ink=css('--ink'),rule=css('--gridc');if(grid){grid.geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(grid.geometry.attributes.position.count*3).map((_,i)=>[rule.r,rule.g,rule.b][i%3]),3));grid.material.vertexColors=true;grid.material.needsUpdate=true}
  for(const c of comps)if(!sel||!sel.comps.includes(c))c.edges.material.color.copy(ink);dirty=true}
function retheme(){tint();buildCube();paint()}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',retheme);
new MutationObserver(retheme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

/* ---------- size & loop ---------- */
const ro=new ResizeObserver(()=>{const w=view.clientWidth,h=view.clientHeight;renderer.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();dirty=true});ro.observe(view);
function frame(){
  stepTween();
  if(dirty){dirty=false;const w=view.clientWidth,h=view.clientHeight;
    const R=diag*0.9,dc=MC.clone().sub(cam.position).dot(cam.getWorldDirection(new V3()));
    cam.near=Math.max(diag*2e-4,dc-R);cam.far=Math.max(dc+R,cam.near+diag);cam.updateProjectionMatrix();
    if(secOn){const pr=renderer.getPixelRatio(),v=MC.clone().project(cam);HU.dpr.value=pr;HU.org.value.set((v.x+1)/2*w*pr,(v.y+1)/2*h*pr)}
    if(csDirty)bakeContact();if(shDirty&&RM===3){renderer.shadowMap.needsUpdate=true;shDirty=false}
    renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);renderer.clear(true,true,true);renderer.render(scene,cam);
    const f=cam.getWorldDirection(new V3());cubeCam.position.copy(f).multiplyScalar(-6);cubeCam.quaternion.copy(cam.quaternion);
    renderer.clearDepth();renderer.setScissorTest(true);renderer.setScissor(w-CUBE-CM,h-CUBE-CM,CUBE,CUBE);renderer.setViewport(w-CUBE-CM,h-CUBE-CM,CUBE,CUBE);
    const tm=renderer.toneMapping;renderer.toneMapping=THREE.NoToneMapping;renderer.render(cubeScene,cubeCam);renderer.toneMapping=tm;renderer.setScissorTest(false);renderer.setViewport(0,0,w,h)}
  requestAnimationFrame(frame)}

/* ---------- details panel: hidden by default, toggle, drag to resize ---------- */
const app=$('app');let panelOn=false;
const SW_MIN=300,SW_MAX=()=>Math.max(SW_MIN,Math.min(900,innerWidth*0.6));
function setW(w){w=Math.round(Math.min(SW_MAX(),Math.max(SW_MIN,w)));app.style.setProperty('--sw',w+'px');try{localStorage.setItem('hash3d.sw',w)}catch(_){};return w}
try{const w=+localStorage.getItem('hash3d.sw');if(w)setW(w)}catch(_){}
function setPanel(on){panelOn=on;app.classList.toggle('closed',!on);const b=$('ptg');b.setAttribute('aria-expanded',on);b.setAttribute('aria-label',on?'Hide details panel':'Show details panel');dirty=true}
$('ptg').addEventListener('click',()=>setPanel(!panelOn));
$('ptg').addEventListener('pointerdown',e=>e.stopPropagation());
const grip=$('grip');
grip.addEventListener('pointerdown',e=>{e.preventDefault();grip.setPointerCapture(e.pointerId);app.classList.add('drag')});
grip.addEventListener('pointermove',e=>{if(app.classList.contains('drag'))setW(app.getBoundingClientRect().right-e.clientX)});
const endGrip=()=>app.classList.remove('drag');grip.addEventListener('pointerup',endGrip);grip.addEventListener('pointercancel',endGrip);
grip.addEventListener('keydown',e=>{const cur=$('side').getBoundingClientRect().width;if(e.key==='ArrowLeft'){setW(cur+20);e.preventDefault()}else if(e.key==='ArrowRight'){setW(cur-20);e.preventDefault()}});

/* ---------- start ---------- */
rebuild();renderSecs();select(null);retheme();setRender(RM);
cam.position.copy(MC).add(new V3(1,0.8,1.15).normalize().multiplyScalar(fitDist()));cam.lookAt(MC);
$('load').remove();requestAnimationFrame(frame);
document.fonts.load('600 30px "Source Code Pro"').then(buildCube).catch(()=>{});

}
