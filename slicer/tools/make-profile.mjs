#!/usr/bin/env node
/* Builds profiles/bambu-a1.json: the A1's own start, end and layer-change G-code and the full settings
   table that Bambu Connect checks inside a print file.

   The data comes from Bambu Studio's public profiles (AGPL-3.0) and from the settings key list that the
   bambox project ships (derived from the same profiles). It is downloaded here and never committed:
   profiles/bambu-a1.json is in .gitignore, and this repo carries only the code that reads it.

     node tools/make-profile.mjs            download (cached in .cache/) and build
     node tools/make-profile.mjs --offline  build from .cache/ only */
import fs from 'node:fs';import path from 'node:path';import zlib from 'node:zlib';import {fileURLToPath} from 'node:url';
import {tableFaults} from '../engine/studio.js';

const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url))),CACHE=path.join(ROOT,'.cache'),OUT=path.join(ROOT,'profiles','bambu-a1.json');
const OFFLINE=process.argv.includes('--offline');
const BBL='https://raw.githubusercontent.com/bambulab/BambuStudio/master/resources/profiles/';
const BAMBOX='0.6.3';
const MACHINE='Bambu Lab A1 0.4 nozzle',PROCESS='0.20mm Standard @BBL A1';
const FILAMENTS={'bambu-pla-basic':'Bambu PLA Basic @BBL A1','generic-pla':'Generic PLA @BBL A1','generic-petg':'Generic PETG @BBL A1'};
const META=new Set(['type','name','inherits','from','setting_id','instantiation','include','description','filament_id','compatible_printers','compatible_prints','url','is_custom_defined']);

fs.mkdirSync(CACHE,{recursive:true});fs.mkdirSync(path.dirname(OUT),{recursive:true});
async function get(url,file,binary){
  const f=path.join(CACHE,file);
  if(fs.existsSync(f))return binary?fs.readFileSync(f):fs.readFileSync(f,'utf8');
  if(OFFLINE)throw new Error('not in cache: '+file);
  const r=await fetch(url);if(!r.ok)throw new Error(r.status+' '+url);
  const b=Buffer.from(await r.arrayBuffer());fs.writeFileSync(f,b);return binary?b:b.toString('utf8')}
const slug=s=>s.replace(/[^A-Za-z0-9.]+/g,'_');

/* ---- Bambu Studio profiles: follow "inherits" and "include" to one flat table ---- */
const index=JSON.parse(await get(BBL+'BBL.json','BBL.json'));
const where=new Map();
for(const list of ['machine_list','process_list','filament_list','machine_model_list'])for(const e of index[list]||[])where.set(e.name,e.sub_path);
async function load(name){
  const sub=where.get(name);if(!sub)throw new Error('profile not in the Bambu Studio index: '+name);
  return JSON.parse(await get(BBL+'BBL/'+sub.split('/').map(encodeURIComponent).join('/'),slug(sub)))}
async function flat(name){
  const d=await load(name);let o={};
  if(d.inherits)o=await flat(d.inherits);
  for(const inc of d.include||[])Object.assign(o,strip(await load(inc)));
  return Object.assign(o,strip(d),{_name:d.name,_setting:d.setting_id||o._setting,_fid:d.filament_id||o._fid,_compatible:d.compatible_printers||o._compatible})}
const strip=d=>Object.fromEntries(Object.entries(d).filter(([k])=>!META.has(k)));

/* ---- the full key list, from the bambox wheel on PyPI (a zip) ---- */
function unzip(buf){
  const out={};let e=buf.length-22;while(e>=0&&buf.readUInt32LE(e)!==0x06054b50)e--;
  let p=buf.readUInt32LE(e+16);const n=buf.readUInt16LE(e+10);
  for(let i=0;i<n;i++){const method=buf.readUInt16LE(p+10),csize=buf.readUInt32LE(p+20),nl=buf.readUInt16LE(p+28),xl=buf.readUInt16LE(p+30),cl=buf.readUInt16LE(p+32),off=buf.readUInt32LE(p+42);
    const name=buf.toString('utf8',p+46,p+46+nl),ds=off+30+buf.readUInt16LE(off+26)+buf.readUInt16LE(off+28),data=buf.subarray(ds,ds+csize);
    out[name]=()=>method===0?data:zlib.inflateRawSync(data);p+=46+nl+xl+cl}
  return out}
let wheel;
{const f='bambox-'+BAMBOX+'.whl';
  if(fs.existsSync(path.join(CACHE,f)))wheel=fs.readFileSync(path.join(CACHE,f));
  else{const meta=JSON.parse(await get('https://pypi.org/pypi/bambox/'+BAMBOX+'/json','bambox-'+BAMBOX+'.json'));
    wheel=await get(meta.urls.find(u=>u.filename.endsWith('.whl')).url,f,true)}}
const z=unzip(wheel),base=JSON.parse(z['bambox/profiles/base_p1s.json']().toString('utf8')),varying=JSON.parse(z['bambox/profiles/_varying_keys.json']().toString('utf8'));

/* ---- merge: bambox gives every key, the A1 profiles give the values and the shape ----
   The key list is a P1S project with five filaments and two nozzle variants (standard and high flow). An A1
   job here has one filament and the A1's one variant, so every list is brought to that shape: Bambu Studio
   refuses a file whose filament lists disagree in length (check_project_config in its PresetBundle.cpp). */
const SLOTS=1;
const NB=base.filament_colour.length,VB=base.printer_extruder_variant.length;
const rep=(a,n)=>Array.from({length:n},()=>a).flat(),strs=v=>(Array.isArray(v)?v:[v]).map(String);
const machine=await flat(MACHINE),process_=await flat(PROCESS),fil={};
for(const [k,n] of Object.entries(FILAMENTS))fil[k]=await flat(n);
const first=fil['bambu-pla-basic'],S={},extra={},notes=[],given=new Set();
for(const [k,v] of Object.entries(base))S[k]=varying.includes(k)&&!Array.isArray(v)?Array(SLOTS).fill(v):v;
const lay=(src,perFilament)=>{for(const [k,v] of Object.entries(src)){
  if(k[0]==='_')continue;
  const b=S[k];
  /* newer than the key list: kept aside for the G-code templates, left out of the settings table */
  if(b===undefined){extra[k]=v;notes.push('new key '+k);continue}
  given.add(k);
  /* a list keeps the length its own profile gives it; a filament's list is repeated for each filament */
  if(Array.isArray(b))S[k]=perFilament?rep(strs(v),SLOTS):strs(v);
  else S[k]=Array.isArray(v)?String(v[0]??''):String(v)}};
lay(process_,false);lay(first,true);lay(machine,false);
/* lists no A1 profile gives still have the reference project's shape */
for(const [k,b] of Object.entries(base)){
  if(!Array.isArray(b)||given.has(k))continue;
  if(k==='filament_self_index')S[k]=Array.from({length:SLOTS},(_,i)=>String(i+1));
  else if(k==='nozzle_type'&&b.length===VB)S[k]=b.slice(0,S.printer_extruder_variant.length);
  else if(b.length===NB*NB)S[k]=Array.from({length:SLOTS*SLOTS},(_,i)=>b[Math.floor(i/SLOTS)%NB*NB+i%SLOTS%NB]);
  else if(b.length===2*NB)S[k]=rep(b.slice(0,2),SLOTS);
  else if(b.length===NB)S[k]=Array.from({length:SLOTS},(_,i)=>b[i%NB])}
Object.assign(S,{name:'project_settings',from:'project',printer_settings_id:MACHINE,print_settings_id:PROCESS,
  filament_settings_id:Array(SLOTS).fill(first._name),filament_ids:Array(SLOTS).fill(first._fid),
  print_compatible_printers:process_._compatible||[MACHINE],curr_bed_type:'Textured PEI Plate'});
/* Keys Bambu Connect wants that a profile dump can lack. */
for(const [k,v] of Object.entries({bbl_use_printhost:'1',default_bed_type:'',filament_retract_lift_above:['0'],filament_retract_lift_below:['0'],filament_retract_lift_enforce:[''],
  host_type:'octoprint',pellet_flow_coefficient:'0',pellet_modded_printer:'0',printhost_authorization_type:'key',printhost_ssl_ignore_revoke:'0',thumbnails_format:'BTT_TFT'}))if(!(k in S))S[k]=v;
const faults=tableFaults(S);
if(faults.length){console.error('the settings table would be refused by Bambu Studio:\n  '+faults.join('\n  '));process.exit(1)}

const model=await load('Bambu Lab A1');
const out={
  note:"Generated by tools/make-profile.mjs from Bambu Studio's public profiles (AGPL-3.0). Do not commit.",
  built:new Date().toISOString().slice(0,10),machine:MACHINE,process:PROCESS,modelId:model.model_id,studio:S.version,
  gcode:{start:S.machine_start_gcode,end:S.machine_end_gcode,layerChange:S.layer_change_gcode,timelapse:S.time_lapse_gcode},
  filaments:Object.fromEntries(Object.entries(fil).map(([k,f])=>[k,{name:f._name,id:f._fid,setting:f._setting,
    values:Object.fromEntries(Object.entries(f).filter(([q])=>q[0]!=='_'))}])),
  settings:S,extra};
fs.writeFileSync(OUT,JSON.stringify(out));
console.log('wrote',path.relative(ROOT,OUT),(fs.statSync(OUT).size/1024).toFixed(0)+' KB,',Object.keys(S).length,'settings,',notes.length,'newer keys kept aside');
console.log('printer',S.printer_model,'| model id',out.modelId,'| start G-code',S.machine_start_gcode.split('\n').length,'lines,',(S.machine_start_gcode.match(/date: (\d+)/)||[])[1],'| filaments',Object.values(out.filaments).map(f=>f.name+' '+f.id).join(', '));
