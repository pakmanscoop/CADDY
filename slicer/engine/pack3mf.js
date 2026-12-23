/* G-code to a Bambu .gcode.3mf print file: a zip with the G-code, its MD5, the settings table and the
   metadata Bambu Connect and the printer read. Works in a browser, a worker and Node (CompressionStream). */
import {MACHINE,FILAMENTS} from '../settings.js';
import {tableFaults} from './studio.js';

const enc=new TextEncoder();
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c}return t})();
export function crc32(b,c=0){c=~c;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return ~c>>>0}

export function md5(b){
  const K=new Int32Array(64),R=[7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21];
  for(let i=0;i<64;i++)K[i]=Math.floor(Math.abs(Math.sin(i+1))*4294967296)|0;
  const n=b.length,len=((n+8>>>6)+1)<<6,m=new Uint8Array(len);m.set(b);m[n]=0x80;
  const dv=new DataView(m.buffer);dv.setUint32(len-8,(n<<3)>>>0,true);dv.setUint32(len-4,Math.floor(n/0x20000000),true);
  let a0=0x67452301,b0=0xefcdab89|0,c0=0x98badcfe|0,d0=0x10325476;const M=new Int32Array(16);
  for(let o=0;o<len;o+=64){
    for(let i=0;i<16;i++)M[i]=dv.getInt32(o+4*i,true);
    let A=a0,B=b0,C=c0,D=d0;
    for(let i=0;i<64;i++){let f,g;
      if(i<16){f=(B&C)|(~B&D);g=i}else if(i<32){f=(D&B)|(~D&C);g=(5*i+1)&15}else if(i<48){f=B^C^D;g=(3*i+5)&15}else{f=C^(B|~D);g=(7*i)&15}
      f=(f+A+K[i]+M[g])|0;A=D;D=C;C=B;B=(B+((f<<R[i])|(f>>>(32-R[i]))))|0}
    a0=(a0+A)|0;b0=(b0+B)|0;c0=(c0+C)|0;d0=(d0+D)|0}
  const out=new Uint8Array(16),ov=new DataView(out.buffer);ov.setInt32(0,a0,true);ov.setInt32(4,b0,true);ov.setInt32(8,c0,true);ov.setInt32(12,d0,true);
  return Array.from(out,x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()}

async function pump(data,format){
  const cs=new CompressionStream(format),w=cs.writable.getWriter();w.write(data);w.close();
  const parts=[];let n=0;const r=cs.readable.getReader();
  for(;;){const {done,value}=await r.read();if(done)break;parts.push(value);n+=value.length}
  const out=new Uint8Array(n);let o=0;for(const p of parts){out.set(p,o);o+=p.length}return out}

/* files: [[name, Uint8Array|string], ...] -> zip bytes */
export async function zip(files){
  const d=new Date(),time=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1),date=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
  const parts=[],central=[];let off=0;
  for(const [name,raw] of files){
    const data=typeof raw==='string'?enc.encode(raw):raw,nm=enc.encode(name),crc=crc32(data);
    let body=data.length?await pump(data,'deflate-raw'):data,method=8;
    if(body.length>=data.length){body=data;method=0}
    const h=new Uint8Array(30+nm.length),v=new DataView(h.buffer);
    v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x0800,true);v.setUint16(8,method,true);v.setUint16(10,time,true);v.setUint16(12,date,true);
    v.setUint32(14,crc,true);v.setUint32(18,body.length,true);v.setUint32(22,data.length,true);v.setUint16(26,nm.length,true);h.set(nm,30);
    const c=new Uint8Array(46+nm.length),cv=new DataView(c.buffer);
    cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);cv.setUint16(10,method,true);cv.setUint16(12,time,true);cv.setUint16(14,date,true);
    cv.setUint32(16,crc,true);cv.setUint32(20,body.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,nm.length,true);cv.setUint32(42,off,true);c.set(nm,46);
    parts.push(h,body);central.push(c);off+=h.length+body.length}
  const cs=central.reduce((a,c)=>a+c.length,0),e=new Uint8Array(22),ev=new DataView(e.buffer);
  ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);ev.setUint32(12,cs,true);ev.setUint32(16,off,true);
  const out=new Uint8Array(off+cs+22);let o=0;for(const p of [...parts,...central,e]){out.set(p,o);o+=p.length}
  return out}

/* RGBA pixels to PNG. */
export async function png(rgba,w,h){
  const raw=new Uint8Array((w*4+1)*h);for(let y=0;y<h;y++)raw.set(rgba.subarray(y*w*4,(y+1)*w*4),y*(w*4+1)+1);
  const idat=await pump(raw,'deflate'),chunk=(type,data)=>{const c=new Uint8Array(12+data.length),v=new DataView(c.buffer);
    v.setUint32(0,data.length);c.set(enc.encode(type),4);c.set(data,8);v.setUint32(8+data.length,crc32(c.subarray(4,8+data.length)));return c};
  const ih=new Uint8Array(13),iv=new DataView(ih.buffer);iv.setUint32(0,w);iv.setUint32(4,h);ih[8]=8;ih[9]=6;
  const parts=[new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',idat),chunk('IEND',new Uint8Array(0))];
  const out=new Uint8Array(parts.reduce((a,p)=>a+p.length,0));let o=0;for(const p of parts){out.set(p,o);o+=p.length}return out}

/* A plain top view of the toolpaths, for when no rendered picture is given (tests, no WebGL). */
export async function sketch(preview,size,ink=[178,64,31],paper=[242,239,231]){
  const px=new Uint8Array(size*size*4);for(let i=0;i<size*size;i++){px[4*i]=paper[0];px[4*i+1]=paper[1];px[4*i+2]=paper[2];px[4*i+3]=255}
  const s=preview.seg,n=s.length/7;let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(let i=0;i<n;i++){const b=7*i;x0=Math.min(x0,s[b],s[b+2]);x1=Math.max(x1,s[b],s[b+2]);y0=Math.min(y0,s[b+1],s[b+3]);y1=Math.max(y1,s[b+1],s[b+3])}
  const k=0.8*size/Math.max(x1-x0,y1-y0,1),ox=size/2-k*(x0+x1)/2,oy=size/2+k*(y0+y1)/2,first=preview.start[Math.max(0,preview.start.length-2)];
  for(let i=first;i<n;i++){const b=7*i,ax=ox+k*s[b],ay=oy-k*s[b+1],bx=ox+k*s[b+2],by=oy-k*s[b+3],m=Math.max(1,Math.ceil(Math.hypot(bx-ax,by-ay)));
    for(let j=0;j<=m;j++){const x=Math.round(ax+(bx-ax)*j/m),y=Math.round(ay+(by-ay)*j/m);if(x<0||y<0||x>=size||y>=size)continue;const q=4*(y*size+x);px[q]=ink[0];px[q+1]=ink[1];px[q+2]=ink[2]}}
  return png(px,size,size)}

const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const STUDIO='02.05.00.66';
const PLATE={'Textured PEI Plate':'textured_plate','Cool Plate':'cool_plate','Engineering Plate':'eng_plate','High Temp Plate':'hot_plate'};

/* gcode: string. settings: the table from projectSettings. thumbs: {plate, small, top?, pick?, noLight?} PNG bytes. */
export async function pack3mf({gcode,settings,stats,P,colour='#B2401F',thumbs}){
  /* a table Bambu Studio would refuse makes a file it opens as empty: stop here and say why */
  const faults=tableFaults(settings);
  if(faults.length)throw new Error('The printer profile is out of date (run tools/make-profile.mjs): '+faults[0]);
  const g=enc.encode(gcode),fil=FILAMENTS[P.filament],id=(settings.filament_ids||[fil.id])[0],studio=settings.version||STUDIO;
  const slots=settings.filament_colour.length,ones=Array(slots).fill('1').join(' '),zeros=Array(slots).fill('0').join(' ');
  const model=`<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06" requiredextensions="p">
 <metadata name="Application">BambuStudio-${studio}</metadata>
 <metadata name="BambuStudio:3mfVersion">1</metadata>
${['Copyright','CreationDate','Description','Designer','DesignerCover','DesignerUserId','License','ModificationDate','Origin','ProfileCover','ProfileDescription','ProfileTitle','Title'].map(n=>` <metadata name="${n}"></metadata>`).join('\n')}
 <resources>
 </resources>
 <build/>
</model>
`;
  const modelSettings=`<?xml version="1.0" encoding="UTF-8"?>
<config>
  <plate>
    <metadata key="plater_id" value="1"/>
    <metadata key="plater_name" value=""/>
    <metadata key="locked" value="false"/>
    <metadata key="filament_map_mode" value="Auto For Flush"/>
    <metadata key="filament_maps" value="${ones}"/>
    <metadata key="filament_volume_maps" value="${zeros}"/>
    <metadata key="gcode_file" value="Metadata/plate_1.gcode"/>
    <metadata key="thumbnail_file" value="Metadata/plate_1.png"/>
    <metadata key="thumbnail_no_light_file" value="Metadata/plate_no_light_1.png"/>
    <metadata key="top_file" value="Metadata/top_1.png"/>
    <metadata key="pick_file" value="Metadata/pick_1.png"/>
    <metadata key="pattern_bbox_file" value="Metadata/plate_1.json"/>
  </plate>
</config>
`;
  const sliceInfo=`<?xml version="1.0" encoding="UTF-8"?>
<config>
  <header>
    <header_item key="X-BBL-Client-Type" value="slicer"/>
    <header_item key="X-BBL-Client-Version" value="${studio}"/>
  </header>
  <plate>
    <metadata key="index" value="1"/>
    <metadata key="extruder_type" value="0"/>
    <metadata key="nozzle_volume_type" value="0"/>
    <metadata key="printer_model_id" value="${MACHINE.modelId}"/>
    <metadata key="nozzle_diameters" value="${MACHINE.nozzle}"/>
    <metadata key="timelapse_type" value="0"/>
    <metadata key="prediction" value="${Math.round(stats.total)}"/>
    <metadata key="weight" value="${stats.grams.toFixed(2)}"/>
    <metadata key="first_layer_time" value="${stats.firstLayerTime.toFixed(2)}"/>
    <metadata key="outside" value="${stats.outside?'true':'false'}"/>
    <metadata key="support_used" value="false"/>
    <metadata key="label_object_enabled" value="false"/>
    <metadata key="filament_maps" value="${ones}"/>
    <metadata key="limit_filament_maps" value="${zeros}"/>
    <filament id="1" tray_info_idx="${esc(id)}" type="${esc(fil.type)}" color="${esc(colour)}" used_m="${(stats.mm/1000).toFixed(2)}" used_g="${stats.grams.toFixed(2)}" used_for_object="true" used_for_support="false" group_id="0" nozzle_diameter="${MACHINE.nozzle.toFixed(2)}" volume_type="Standard"/>
  </plate>
</config>
`;
  const b=stats.bounds,box=b.map(v=>+v.toFixed(3)),plate=JSON.stringify({bbox_all:box,
    bbox_objects:(stats.parts||[{name:'part',bounds:b}]).map((o,i)=>({area:+((o.bounds[2]-o.bounds[0])*(o.bounds[3]-o.bounds[1])).toFixed(3),bbox:o.bounds.map(v=>+v.toFixed(3)),id:i+1,layer_height:P.layerHeight,name:o.name})),bed_type:PLATE[P.bedType]||'textured_plate',filament_colors:[colour],filament_ids:[0],first_extruder:0,
    first_layer_time:+stats.firstLayerTime.toFixed(2),is_seq_print:false,nozzle_diameter:MACHINE.nozzle,version:2});
  const rels=(pairs)=>'<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'+pairs.map(([t,i,y])=>` <Relationship Target="${t}" Id="${i}" Type="${y}"/>`).join('\n')+'\n</Relationships>';
  return zip([
    ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n <Default Extension="png" ContentType="image/png"/>\n <Default Extension="gcode" ContentType="text/x.gcode"/>\n</Types>'],
    ['Metadata/plate_1.json',plate],
    ['3D/3dmodel.model',model],
    ['Metadata/project_settings.config',JSON.stringify(settings,null,4)+'\n'],
    ['Metadata/plate_1.gcode.md5',md5(g)],
    ['Metadata/plate_1.gcode',g],
    ['Metadata/_rels/model_settings.config.rels',rels([['/Metadata/plate_1.gcode','rel-1','http://schemas.bambulab.com/package/2021/gcode']])],
    ['Metadata/model_settings.config',modelSettings],
    ['Metadata/slice_info.config',sliceInfo],
    ['_rels/.rels',rels([['/3D/3dmodel.model','rel-1','http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel'],['/Metadata/plate_1.png','rel-2','http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail'],
      ['/Metadata/plate_1.png','rel-4','http://schemas.bambulab.com/package/2021/cover-thumbnail-middle'],['/Metadata/plate_1_small.png','rel-5','http://schemas.bambulab.com/package/2021/cover-thumbnail-small']])],
    ['Metadata/plate_1.png',thumbs.plate],['Metadata/plate_no_light_1.png',thumbs.noLight||thumbs.plate],['Metadata/plate_1_small.png',thumbs.small],
    ['Metadata/top_1.png',thumbs.top||thumbs.plate],['Metadata/pick_1.png',thumbs.pick||thumbs.plate]])}
