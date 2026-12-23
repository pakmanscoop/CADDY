/* The plotter's settings, in the same form as the slicer's (settings.js one folder up). */
const YN=[['on','On'],['off','Off']];
export const PLOT_GROUPS=['Pen','Lines','Start','Extras','Holder'];
export const PLOT=[
  {k:'tip',g:'Pen',l:'Line width',u:'mm',min:0.1,max:5,step:0.05,d:0.5},
  {k:'dia',g:'Pen',l:'Pen diameter',u:'mm',min:6,max:16,step:0.1,d:10},
  {k:'press',g:'Pen',l:'Press',u:'mm',a:'z',min:0,max:2,step:0.1,d:0.8},
  {k:'lift',g:'Pen',l:'Lift',u:'mm',a:'z',min:0.5,max:10,step:0.1,d:2},
  {k:'draw',g:'Pen',l:'Drawing speed',u:'mm/s',a:'xy',min:5,max:200,step:1,d:60},
  {k:'move',g:'Pen',l:'Travel speed',u:'mm/s',a:'xy',min:20,max:400,step:5,d:200},
  {k:'acc',g:'Pen',l:'Acceleration',u:'mm/s²',a:'xy',min:200,max:8000,step:100,d:2000,more:1},
  {k:'dwell',g:'Pen',l:'Wait at pen down',u:'ms',min:0,max:500,step:10,d:30,more:1},

  {k:'penBy',g:'Lines',l:'A pen for each',opts:[['colour','Colour'],['layer','Layer'],['one','One pen for all']],d:'colour'},
  {k:'fill',g:'Lines',l:'Filled shapes',opts:[['none','Outline only'],['lines','Hatch'],['cross','Cross-hatch']],d:'none'},
  {k:'fillGap',g:'Lines',l:'Hatch spacing',u:'mm',a:'xy',min:0.2,max:10,step:0.1,d:1},
  {k:'fillAngle',g:'Lines',l:'Hatch angle',u:'°',a:'xy',min:0,max:180,step:1,d:45,mid:45},
  {k:'shades',g:'Lines',l:'Picture shades',min:1,max:4,step:1,d:4},
  {k:'passes',g:'Lines',l:'Passes',min:1,max:5,step:1,d:1},
  {k:'join',g:'Lines',l:'Join gaps up to',u:'mm',a:'xy',min:0,max:2,step:0.05,d:0.1,more:1},

  {k:'penSet',g:'Start',l:'Pen',opts:[['set','Fit it at the start'],['in','Already set']],d:'set'},
  {k:'hold',g:'Start',l:'Time to fit it',opts:[['ask','Until resumed on the printer'],['30','30 s'],['60','1 min'],['120','2 min']],d:'ask'},
  {k:'level',g:'Start',l:'Level the bed first',opts:YN,d:'off'},
  {k:'trace',g:'Start',l:'Show the paper corners',opts:YN,d:'off'},
  {k:'dry',g:'Start',l:'Pass in the air',opts:YN,d:'off'},
  {k:'paperT',g:'Start',l:'Paper thickness',u:'mm',a:'z',min:0,max:5,step:0.05,d:0.1},

  {k:'warm',g:'Extras',l:'Warm bed, dries ink',u:'°C',min:0,max:45,step:1,d:0},
  {k:'fan',g:'Extras',l:'Fan, dries ink',u:'%',min:0,max:100,step:5,d:0},
  {k:'film',g:'Extras',l:'Camera frames',opts:YN,d:'on'},

  {k:'coverY',g:'Holder',l:'Nozzle to cover face',u:'mm',a:'y',min:10,max:50,step:0.5,d:25},
  {k:'coverW',g:'Holder',l:'Cover width',u:'mm',a:'x',min:0,max:80,step:0.5,d:0},
  {k:'setZ',g:'Holder',l:'Nozzle above paper',u:'mm',a:'z',min:8,max:30,step:0.5,d:12},
  {k:'trimX',g:'Holder',l:'Correction',u:'mm',a:'x',min:-20,max:20,step:0.1,d:0,mid:0},
  {k:'trimY',g:'Holder',l:'Correction',u:'mm',a:'y',min:-20,max:20,step:0.1,d:0,mid:0},
];
export const PAPERS={a4:['A4',210,297],a5:['A5',148,210],a6:['A6',105,148],letter:['Letter',215.9,279.4],half:['Half letter',139.7,215.9],card:['Card 4 × 6 in',101.6,152.4],sq:['Square 200',200,200],plate:['Whole reach',0,0]};
export function clampPlot(P){const o={};
  for(const s of PLOT){let v=P&&P[s.k]!==undefined?P[s.k]:s.d;if(s.opts){o[s.k]=s.opts.some(x=>x[0]===v)?v:s.d;continue}
    v=+v;if(!isFinite(v))v=s.d;o[s.k]=+(Math.round(Math.min(s.max,Math.max(s.min,v))/s.step)*s.step).toFixed((String(s.step).split('.')[1]||'').length)}
  return o}
