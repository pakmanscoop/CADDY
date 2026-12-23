/* Every print setting in one list: the panel is drawn from it, the engine reads it, saved jobs store it.
   a = the axis a setting acts on (x, y, z), shown as the axis colour beside the label. */
/* What a line of plastic is for, in the order the preview and the G-code number them. */
export const FEATURES=['Outer wall','Inner wall','Sparse infill','Internal solid infill','Top surface','Bottom surface','Bridge','Brim'];
export const GROUPS=['Layers','Walls','Infill','Open faces','Tolerance','Speed','Filament','Travel','Plate'];
export const SETTINGS=[
  {k:'layerHeight',g:'Layers',l:'Layer height',u:'mm',a:'z',min:0.06,max:0.32,step:0.01,d:0.2},
  {k:'firstLayerHeight',g:'Layers',l:'First layer',u:'mm',a:'z',min:0.1,max:0.36,step:0.01,d:0.2},
  {k:'topLayers',g:'Layers',l:'Top layers',a:'z',min:0,max:20,step:1,d:5},
  {k:'bottomLayers',g:'Layers',l:'Bottom layers',a:'z',min:0,max:20,step:1,d:3},
  {k:'zOffset',g:'Layers',l:'Z offset',u:'mm',a:'z',min:-0.3,max:0.3,step:0.01,d:0,mid:0},

  {k:'wallLoops',g:'Walls',l:'Wall loops',a:'xy',min:0,max:10,step:1,d:2},
  {k:'wOuter',g:'Walls',l:'Outer wall width',u:'mm',a:'xy',min:0.3,max:0.8,step:0.01,d:0.42},
  {k:'wInner',g:'Walls',l:'Inner wall width',u:'mm',a:'xy',min:0.3,max:0.8,step:0.01,d:0.45},
  {k:'wTop',g:'Walls',l:'Top surface width',u:'mm',a:'xy',min:0.3,max:0.8,step:0.01,d:0.42},
  {k:'wSolid',g:'Walls',l:'Solid infill width',u:'mm',a:'xy',min:0.3,max:0.8,step:0.01,d:0.42},
  {k:'wFirst',g:'Walls',l:'First layer width',u:'mm',a:'xy',min:0.3,max:0.8,step:0.01,d:0.5},
  {k:'seam',g:'Walls',l:'Seam',opts:[['aligned','Aligned'],['nearest','Nearest'],['rear','Back'],['random','Random']],d:'aligned'},
  {k:'seamGap',g:'Walls',l:'Seam gap',u:'mm',min:0,max:0.5,step:0.01,d:0.1,more:1},
  {k:'solidAngle',g:'Walls',l:'Solid line angle',u:'°',a:'xy',min:0,max:90,step:1,d:45,more:1},

  {k:'pattern',g:'Infill',l:'Pattern',opts:[['gyroid','Gyroid'],['grid','Grid'],['lines','Lines'],['triangles','Triangles'],['cubic','Cubic'],['honeycomb','Honeycomb'],['diamond','Diamond'],['solid','Solid'],['none','None']],d:'gyroid'},
  {k:'cellX',g:'Infill',l:'Cell X',u:'mm',a:'x',min:1,max:60,step:0.1,d:8},
  {k:'cellY',g:'Infill',l:'Cell Y',u:'mm',a:'y',min:1,max:60,step:0.1,d:8},
  {k:'cellZ',g:'Infill',l:'Cell Z',u:'mm',a:'z',min:1,max:60,step:0.1,d:8},
  {k:'infillAngle',g:'Infill',l:'Angle',u:'°',a:'xy',min:0,max:90,step:1,d:0,mid:45},
  {k:'wSparse',g:'Infill',l:'Line width',u:'mm',a:'xy',min:0.3,max:0.8,step:0.01,d:0.45},
  {k:'infillOverlap',g:'Infill',l:'Wall overlap',u:'%',min:0,max:50,step:1,d:15,more:1},

  {k:'faceDefault',g:'Open faces',l:'Unmarked faces',opts:[['covered','Covered'],['open','Open']],d:'covered'},
  {k:'openFrame',g:'Open faces',l:'Extra frame',u:'mm',a:'xy',min:0,max:10,step:0.1,d:0},
  {k:'openEnds',g:'Open faces',l:'Infill ends',opts:[['cut','Cut clean'],['loop','Looped']],d:'cut'},

  {k:'xyComp',g:'Tolerance',l:'Outline',u:'mm',a:'xy',min:-0.5,max:0.5,step:0.005,d:0,mid:0},
  {k:'holeComp',g:'Tolerance',l:'Holes',u:'mm',a:'xy',min:-0.5,max:0.5,step:0.005,d:0,mid:0},
  {k:'elephantFoot',g:'Tolerance',l:'First layer inset',u:'mm',a:'xy',min:0,max:0.5,step:0.005,d:0.075},
  {k:'resolution',g:'Tolerance',l:'Resolution',u:'mm',min:0.005,max:0.1,step:0.001,d:0.012,more:1},

  {k:'speedScale',g:'Speed',l:'All speeds',u:'%',min:10,max:150,step:1,d:100,mid:100},
  {k:'sOuter',g:'Speed',l:'Outer wall',u:'mm/s',min:10,max:500,step:5,d:200},
  {k:'sInner',g:'Speed',l:'Inner wall',u:'mm/s',min:10,max:500,step:5,d:300},
  {k:'sSparse',g:'Speed',l:'Sparse infill',u:'mm/s',min:10,max:500,step:5,d:270},
  {k:'sSolid',g:'Speed',l:'Solid infill',u:'mm/s',min:10,max:500,step:5,d:250},
  {k:'sTop',g:'Speed',l:'Top surface',u:'mm/s',min:10,max:500,step:5,d:200},
  {k:'sBridge',g:'Speed',l:'Bridge',u:'mm/s',min:5,max:200,step:5,d:50},
  {k:'sFirst',g:'Speed',l:'First layer',u:'mm/s',min:5,max:200,step:5,d:50},
  {k:'sFirstInfill',g:'Speed',l:'First layer infill',u:'mm/s',min:5,max:300,step:5,d:105},
  {k:'sTravel',g:'Speed',l:'Travel',u:'mm/s',min:50,max:700,step:10,d:500},
  {k:'aDefault',g:'Speed',l:'Acceleration',u:'mm/s²',min:500,max:12000,step:100,d:6000,more:1},
  {k:'aOuter',g:'Speed',l:'Outer wall accel.',u:'mm/s²',min:500,max:12000,step:100,d:5000,more:1},
  {k:'aTop',g:'Speed',l:'Top surface accel.',u:'mm/s²',min:500,max:12000,step:100,d:2000,more:1},
  {k:'aFirst',g:'Speed',l:'First layer accel.',u:'mm/s²',min:100,max:6000,step:100,d:500,more:1},
  {k:'aTravel',g:'Speed',l:'Travel accel.',u:'mm/s²',min:500,max:12000,step:100,d:10000,more:1},

  {k:'filament',g:'Filament',l:'Filament',opts:[['bambu-pla-basic','Bambu PLA Basic'],['generic-pla','Generic PLA'],['generic-petg','Generic PETG']],d:'bambu-pla-basic'},
  {k:'nozzleTemp',g:'Filament',l:'Nozzle',u:'°C',min:170,max:300,step:1,d:220},
  {k:'nozzleTempFirst',g:'Filament',l:'Nozzle, first layer',u:'°C',min:170,max:300,step:1,d:220},
  {k:'bedTemp',g:'Filament',l:'Bed',u:'°C',min:0,max:100,step:1,d:65},
  {k:'bedTempFirst',g:'Filament',l:'Bed, first layer',u:'°C',min:0,max:100,step:1,d:65},
  {k:'flow',g:'Filament',l:'Flow',u:'×',min:0.8,max:1.2,step:0.005,d:0.98,mid:1},
  {k:'maxVol',g:'Filament',l:'Max flow',u:'mm³/s',min:2,max:40,step:0.5,d:21},
  {k:'fanMin',g:'Filament',l:'Fan min',u:'%',min:0,max:100,step:5,d:60,more:1},
  {k:'fanMax',g:'Filament',l:'Fan max',u:'%',min:0,max:100,step:5,d:80,more:1},
  {k:'fanOffLayers',g:'Filament',l:'Fan off for layers',min:0,max:10,step:1,d:1,more:1},
  {k:'fanLayerTime',g:'Filament',l:'Full fan below',u:'s',min:0,max:200,step:1,d:80,more:1},
  {k:'slowLayerTime',g:'Filament',l:'Slow down below',u:'s',min:0,max:60,step:1,d:6,more:1},
  {k:'minSpeed',g:'Filament',l:'Slowest speed',u:'mm/s',min:5,max:100,step:1,d:20,more:1},
  {k:'density',g:'Filament',l:'Density',u:'g/cm³',min:0.8,max:2,step:0.01,d:1.26,more:1},

  {k:'retract',g:'Travel',l:'Retraction',u:'mm',min:0,max:3,step:0.05,d:0.8},
  {k:'retractSpeed',g:'Travel',l:'Retraction speed',u:'mm/s',min:10,max:60,step:1,d:30},
  {k:'zHop',g:'Travel',l:'Z hop',u:'mm',a:'z',min:0,max:2,step:0.05,d:0.4},
  {k:'retractMin',g:'Travel',l:'No retraction under',u:'mm',min:0,max:10,step:0.1,d:1},

  {k:'bedType',g:'Plate',l:'Plate',opts:[['Textured PEI Plate','Textured PEI'],['Cool Plate','Cool plate'],['Engineering Plate','Engineering'],['High Temp Plate','Smooth PEI']],d:'Textured PEI Plate'},
  {k:'brim',g:'Plate',l:'Brim width',u:'mm',a:'xy',min:0,max:20,step:0.5,d:0},
  {k:'partGap',g:'Plate',l:'Part spacing',u:'mm',a:'xy',min:1,max:40,step:0.5,d:6},
  {k:'brimGap',g:'Plate',l:'Brim gap',u:'mm',min:0,max:0.5,step:0.01,d:0.1,more:1},
];
/* Settings that change the toolpaths. The rest (speeds, temperatures, fan, retraction) only change the G-code. */
export const PLAN_KEYS=['layerHeight','firstLayerHeight','topLayers','bottomLayers','wallLoops','wOuter','wInner','wTop','wSolid','wFirst','seam','seamGap','solidAngle',
  'pattern','cellX','cellY','cellZ','infillAngle','wSparse','infillOverlap','openFrame','openEnds','xyComp','holeComp','elephantFoot','resolution','brim','brimGap'];
export const DEFAULTS=Object.fromEntries(SETTINGS.map(s=>[s.k,s.d]));

/* Filament presets: the values they set, and the ids the printer and Bambu Connect want. */
export const FILAMENTS={
  'bambu-pla-basic':{name:'Bambu PLA Basic',type:'PLA',id:'GFA00',setting:'GFSA00_04',vendor:'Bambu Lab',profile:'Bambu PLA Basic @BBL A1',
    set:{nozzleTemp:220,nozzleTempFirst:220,bedTemp:65,bedTempFirst:65,flow:0.98,maxVol:21,fanMin:60,fanMax:80,fanOffLayers:1,fanLayerTime:80,slowLayerTime:6,minSpeed:20,density:1.26}},
  'generic-pla':{name:'Generic PLA',type:'PLA',id:'GFL99',setting:'GFSL99_02',vendor:'Generic',profile:'Generic PLA @BBL A1',
    set:{nozzleTemp:220,nozzleTempFirst:220,bedTemp:65,bedTempFirst:65,flow:0.98,maxVol:12,fanMin:100,fanMax:100,fanOffLayers:1,fanLayerTime:100,slowLayerTime:8,minSpeed:20,density:1.24}},
  'generic-petg':{name:'Generic PETG',type:'PETG',id:'GFG99',setting:'GFSG99_01',vendor:'Generic',profile:'Generic PETG @BBL A1',
    set:{nozzleTemp:255,nozzleTempFirst:255,bedTemp:70,bedTempFirst:70,flow:0.95,maxVol:10,fanMin:20,fanMax:40,fanOffLayers:3,fanLayerTime:30,slowLayerTime:12,minSpeed:10,density:1.27}},
};
/* The A1 itself. */
export const MACHINE={name:'Bambu Lab A1',preset:'Bambu Lab A1 0.4 nozzle',modelId:'N2S',nozzle:0.4,bed:[256,256,256],filamentDia:1.75,
  wrapZone:{x0:226,y0:224,x1:256,y1:256},prepareTime:400};

/* Keep every value inside its range, and a few pairs sensible (first layer no thinner than half a layer, cells no finer than two lines). */
export function clampSettings(P){
  const o={...DEFAULTS,...P};
  for(const s of SETTINGS){if(s.opts){if(!s.opts.some(x=>x[0]===o[s.k]))o[s.k]=s.d;continue}
    let v=+o[s.k];if(!isFinite(v))v=s.d;v=Math.min(s.max,Math.max(s.min,v));o[s.k]=+(Math.round(v/s.step)*s.step).toFixed((String(s.step).split('.')[1]||'').length)}
  for(const k of ['cellX','cellY','cellZ'])o[k]=Math.max(o[k],Math.ceil(22*o.wSparse)/10);
  return o}
