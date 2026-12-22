/* What Bambu Studio checks before it accepts a print file as its own. Each rule names the place in Bambu
   Studio's source that enforces it, so a failure here is a file Bambu Studio would turn away with
   "The file does not contain any geometry data." (it drops the settings, then finds no model and no print). */

const isStr=v=>typeof v==='string';

/* The settings table (Metadata/project_settings.config). Returns a list of faults, empty when it would load. */
export function tableFaults(S){
  const out=[],len=k=>Array.isArray(S[k])?S[k].length:-1;
  /* ConfigBase::load_from_json: a value is a string or a list of strings; anything else stops the load */
  for(const [k,v] of Object.entries(S))if(!(isStr(v)||(Array.isArray(v)&&v.every(isStr))))out.push(k+' is not text or a list of text');
  /* PresetBundle::load_config_file_config: the filament count is the length of filament_colour, and none is an error */
  const n=len('filament_colour');
  if(n<1)out.push('filament_colour is empty');
  /* filament_variant_lengths_valid (PrintConfig.cpp), called by check_project_config: one variant row per
     filament_self_index entry, and at least one row per filament */
  if('extruder_variant_list' in S){
    const rows=len('filament_extruder_variant'),idx='filament_self_index' in S?len('filament_self_index'):n;
    if(rows!==idx)out.push('filament_extruder_variant has '+rows+' entries, filament_self_index has '+idx);
    if(rows<n)out.push('filament_extruder_variant has '+rows+' entries for '+n+' filaments')}
  /* check_project_config: with more than one nozzle, one extruder_type per nozzle */
  if(len('nozzle_diameter')>1&&len('extruder_type')!==len('nozzle_diameter'))out.push('extruder_type has '+len('extruder_type')+' entries for '+len('nozzle_diameter')+' nozzles');
  /* the variant tables pair up row by row */
  for(const [a,b] of [['printer_extruder_variant','printer_extruder_id'],['print_extruder_variant','print_extruder_id']])
    if(a in S&&b in S&&len(a)!==len(b))out.push(a+' has '+len(a)+' entries, '+b+' has '+len(b));
  /* one value per filament where Bambu Studio splits the table back into filament presets */
  for(const k of ['filament_settings_id','filament_ids','filament_type','nozzle_temperature','filament_map'])
    if(k in S&&n>0&&len(k)!==n)out.push(k+' has '+len(k)+' entries for '+n+' filaments');
  return out}

/* One settings value as Bambu Studio writes it into the G-code's settings block: numbers joined with commas,
   text joined with semicolons, and a text entry quoted when it is empty or holds a character the reader
   would trip on (escape_strings_cstyle and unescape_strings_cstyle in its utils.cpp). */
const plain=/^(nil|-?\d+(\.\d+)?%?|-?\d+(\.\d+)?x-?\d+(\.\d+)?)$/;
const esc=s=>s.replace(/\\/g,'\\\\').replace(/\r/g,'').replace(/\n/g,'\\n');
const quote=x=>x===''||/["\\;\n\r]/.test(x)?'"'+esc(x).replace(/"/g,'\\"')+'"':x;
export function configLine(v){
  if(!Array.isArray(v))return esc(String(v));
  return v.every(x=>plain.test(x))?v.join(','):v.map(quote).join(';')}

/* The whole file. files: Map or object of entry name -> bytes. Returns a list of faults. */
export function fileFaults(files){
  const get=n=>files instanceof Map?files.get(n):files[n],txt=n=>{const b=get(n);return b?new TextDecoder().decode(b):null},out=[];
  /* is_bbs_project_3mf: a project has model or project settings */
  if(!get('Metadata/model_settings.config')&&!get('Metadata/project_settings.config'))out.push('no model_settings.config or project_settings.config');
  /* _load_model_from_file: the package relationships name the model part */
  const rels=txt('_rels/.rels'),start=rels&&(/Target="\/?([^"]+)"[^>]*Type="[^"]*\/3dmodel"/.exec(rels)||/Type="[^"]*\/3dmodel"[^>]*Target="\/?([^"]+)"/.exec(rels));
  if(!start)out.push('_rels/.rels names no 3D model part');else if(!get(start[1]))out.push('model part '+start[1]+' is missing');
  /* _handle_end_metadata: the settings load only when Application starts with "BambuStudio-" and a version follows */
  const model=start&&txt(start[1]);
  if(model&&!/<metadata name="Application">BambuStudio-\d+\.\d+\.\d+(\.\d+)?<\/metadata>/.test(model))out.push('3D model has no BambuStudio Application version');
  /* model_settings.config: plates numbered from 1, each naming a G-code entry that exists under Metadata/ */
  const ms=txt('Metadata/model_settings.config')||'',plates=[...ms.matchAll(/<plate>([\s\S]*?)<\/plate>/g)].map(m=>Object.fromEntries([...m[1].matchAll(/<metadata key="([^"]+)" value="([^"]*)"\/>/g)].map(q=>[q[1],q[2]])));
  if(!plates.length)out.push('model_settings.config has no plate');
  plates.forEach((p,i)=>{
    if(+p.plater_id!==i+1)out.push('plate '+(i+1)+' has plater_id '+p.plater_id);
    const g=p.gcode_file||'',b=get(g);
    if(!/^Metadata\/.+\.gcode$/.test(g))out.push('plate '+(i+1)+' gcode_file "'+g+'" is not under Metadata/ or does not end in .gcode');
    else if(!b||!b.length)out.push('plate '+(i+1)+' G-code '+g+' is missing or empty');
    else{
      /* ConfigBase::load_from_gcode_file: a "; BambuStudio" line, then the settings block with at least 80 values */
      const head=new TextDecoder().decode(b.subarray(0,Math.min(b.length,400000))),at=head.search(/^; BambuStudio/m),c0=head.indexOf('; CONFIG_BLOCK_START'),c1=head.indexOf('; CONFIG_BLOCK_END');
      if(at<0||c0<0||at>c0)out.push(g+' has no "; BambuStudio" line before its settings block');
      if(c0<0||c1<c0)out.push(g+' has no closed settings block');
      else if((head.slice(c0,c1).match(/^; [^=\n]+ = /gm)||[]).length<80)out.push(g+' has fewer than 80 settings in its block')}});
  const ps=txt('Metadata/project_settings.config');
  if(!ps)out.push('no project_settings.config');
  else{let S=null;try{S=JSON.parse(ps)}catch(e){out.push('project_settings.config is not JSON')}if(S)out.push(...tableFaults(S))}
  return out}
