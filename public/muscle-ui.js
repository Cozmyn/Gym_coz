import {$,fmt,element as el,button,svgElement as svg} from './ui.js';
import {muscles,muscleReport,muscleLevel,activityMonths} from './muscle-model.js';
const outline='M80 5 C65 5 61 16 62 29 Q62 43 70 49 L70 59 Q60 60 49 65 Q38 69 34 82 L29 110 Q28 122 24 134 L19 155 Q16 167 15 181 L14 190 Q14 199 21 199 Q26 205 31 196 L33 179 34 168 41 142 47 119 51 98 Q53 120 56 140 Q51 151 48 169 L48 187 Q49 213 57 239 Q56 248 53 260 Q50 278 56 293 L53 305 Q49 315 58 315 L72 315 Q77 315 74 305 L70 291 Q74 275 74 259 L76 241 79 207 80 192 81 207 84 241 86 259 Q86 275 90 291 L86 305 Q83 315 88 315 L102 315 Q111 315 107 305 L104 293 Q110 278 107 260 Q104 248 103 239 Q111 213 112 187 L112 169 Q109 151 104 140 Q107 120 109 98 L113 119 119 142 126 168 127 179 129 196 Q134 205 139 199 Q146 199 146 190 L145 181 Q144 167 141 155 L136 134 Q132 122 131 110 L126 82 Q122 69 111 65 Q100 60 90 59 L90 49 Q98 43 98 29 C99 16 95 5 80 5Z';
const shoulder='M49 66 Q40 70 36 83 L34 92 Q39 97 46 94 L50 84 54 75Z';
const forearm='M30 121 Q35 119 42 122 L39 142 33 166 Q29 172 23 166 L25 147Z';
const calfSide='M57 247 Q54 259 54 273 Q54 285 58 293 L62 286 63 254Z';
const front={
 sideDelt:[shoulder],
 frontDelt:['M54 68 Q63 66 66 71 L62 84 51 92 50 83Z'],
 chest:['M67 69 Q73 67 78 71 L78 99 Q66 104 54 96 L57 83Z'],
 biceps:['M39 96 Q44 94 49 98 L45 115 Q42 122 32 118 L34 105Z'],
 forearms:[forearm],
 abs:['M67 104 L78 102 78 116 68 118Z','M68 120 L78 118 78 132 69 134Z','M69 136 L78 134 78 151 Q72 150 69 146Z'],
 obliques:['M55 100 L65 105 66 132 69 148 60 152 58 135Z'],
 hipFlexors:['M59 151 Q67 152 77 156 L77 177 66 171 55 163Z'],
 quads:['M53 170 Q64 172 69 181 L69 218 Q66 231 61 238 L54 222 Q49 204 50 187Z','M70 181 L76 184 75 216 72 234 64 236 Q71 220 70 207Z'],
 adductors:['M77 164 L79 190 77 207 73 222 72 188 66 175Z'],
 tibialis:['M64 246 Q70 244 73 248 L71 268 67 291 63 293 63 269Z'],
 calves:[calfSide]
};
const back={
 sideDelt:[shoulder],
 rearDelt:['M52 67 Q60 64 66 71 L61 86 51 92 49 83Z'],
 upperBack:['M73 60 L78 58 78 103 Q72 108 66 103 L61 88 66 73Z','M78 105 L78 122 72 126 68 113Z'],
 lats:['M53 94 Q63 100 68 109 L73 128 66 141 58 138 55 123Z'],
 lowerBack:['M76 124 L78 124 78 153 71 158 65 149 68 139Z'],
 triceps:['M35 96 Q42 94 48 96 L45 114 Q41 123 31 118 L33 104Z'],
 forearms:[forearm],
 glutes:['M58 148 Q67 145 78 155 L78 180 Q69 191 52 183 L51 171Z'],
 hamstrings:['M52 187 Q61 192 69 186 L69 218 63 237 57 233 53 217Z','M70 188 L77 185 76 213 72 238 65 238 70 221Z'],
 adductors:['M77 180 L79 194 76 223 73 229 73 207Z'],
 calves:['M58 247 Q63 242 67 249 L66 271 61 290 Q54 278 56 259Z','M69 247 Q74 247 73 259 L71 275 66 291 64 282Z']
};
export const atlasShapes={front,back};
const palette=['#8995a2','#a5e5c4','#2fc48a','#f7ca55','#f28b39'];
const metricOptions={sets:{label:'serii echivalente',unit:'serii'},volume:{label:'volum atribuit',unit:'kg×rep'},sportMinutes:{label:'minute ponderate',unit:'min'},sportEffort:{label:'efort ponderat',unit:'MET×min'}};
const valueText=(row,metric)=>fmt(row[metric])+' '+metricOptions[metric].unit;
function legend(parent,colors,labels){
 parent.replaceChildren();
 colors.forEach((color,i)=>{const item=el('span',null,'insight-key'),swatch=el('span',null,'insight-swatch');swatch.style.backgroundColor=color;item.append(swatch,el('small',labels[i]));parent.append(item)});
}
function drawAtlas(side,report,metric,onSelect){
 const root=svg('svg',{viewBox:'0 0 160 320',class:'muscle-atlas',role:'group','aria-label':side==='front'?'Hartă musculară față':'Hartă musculară spate'});
 root.append(svg('path',{d:outline,fill:'#c8d0d7',stroke:'#3d4d5c','stroke-width':1.7,'stroke-linejoin':'round'}));
 // Fine skeletal/skin landmarks, so the colored regions read as a body, not a grid.
 root.append(svg('path',{d:side==='front'?'M70 49 Q80 54 90 49 M80 65 L80 101 M80 156 L80 192 M55 241 Q64 245 75 240 M85 240 Q96 245 105 241':'M70 49 Q80 54 90 49 M80 60 L80 152 M80 156 L80 192 M55 241 Q64 245 75 240 M85 240 Q96 245 105 241',fill:'none',stroke:'#778490','stroke-width':1.05,'stroke-linecap':'round'}));
 const max=Math.max(0,...report.rows.map(r=>r[metric]));
 for(const [id,paths] of Object.entries(atlasShapes[side])){
  const row=report.rows.find(r=>r.id===id),level=muscleLevel(row[metric],max),label=row.label+' · '+valueText(row,metric);
  const g=svg('g',{class:'muscle-region','data-muscle':id,role:'button',tabindex:'0','aria-label':label,'aria-pressed':'false',fill:palette[level],stroke:'#354453','stroke-width':1,'stroke-linejoin':'round'});
  g.append(svg('title',{},label));
  for(const d of paths){g.append(svg('path',{d}),svg('path',{d,transform:'translate(160 0) scale(-1 1)'}))}
  g.onclick=()=>onSelect(id);
  g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(id)}};
  root.append(g);
 }
 return root;
}
const heatColors=['#87939d','#d5f4dd','#8fdaa3','#36ad65','#14723c'];
const dateLabel=date=>new Date(date+'T12:00:00').toLocaleDateString('ro-RO',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
export function createMuscleInsights({openDay}){
 let history=[],sports=[],range={},offset=0,report=null,selected=null;
 const metric=()=>$('muscleMetric').value;
 const calendar=$('consistencyHeat'),detail=$('muscleDetail');
 function drawCalendar(){
  const months=activityMonths(history,sports,Date.now(),offset);
  const monthLabel=key=>new Date(key+'-01T12:00:00').toLocaleDateString('ro-RO',{month:'long',year:'numeric'});
  const minutes=seconds=>seconds>0&&seconds<60?'sub 1 min':Math.floor(seconds/60)+' min';
  $('heatRange').textContent=monthLabel(months.at(-1).key)+' – '+monthLabel(months[0].key);
  $('heatNext').disabled=offset===0;
  $('heatToday').disabled=offset===0;
  calendar.replaceChildren();
  for(const m of months){
   const section=el('section',null,'heat-month');section.dataset.month=m.key;
   const head=el('div',null,'heat-month-head'),title=el('h3',monthLabel(m.key));
   head.append(title,el('span',m.activeDays+' zile active · '+minutes(m.seconds),'heat-month-total'));section.append(head);
   const grid=el('div',null,'heat-month-grid');
   for(const name of ['Lu','Ma','Mi','Jo','Vi','Sâ','Du'])grid.append(el('span',name,'heat-weekday'));
   for(const d of m.cells){
    if(!d){const empty=el('span',null,'heat-empty');empty.setAttribute('aria-hidden','true');grid.append(empty);continue}
    const day=String(Number(d.date.slice(8))),label=dateLabel(d.date)+' · '+d.count+' activități · '+minutes(d.seconds);
    const node=d.count&&!d.future?button(day,()=>openDay(d.date),'heat-cell'):el('span',day,'heat-cell');
    node.dataset.date=d.date;node.dataset.level=String(d.level);node.title=label;node.setAttribute('aria-label',label);
    if(d.future)node.classList.add('heat-future');
    if(d.date===new Date().toLocaleDateString('sv-SE')){node.classList.add('heat-today');node.setAttribute('aria-current','date')}
    grid.append(node);
   }
   section.append(grid);calendar.append(section);
  }
  legend($('heatLegend'),heatColors,['0 min · fără activitate','Sub 20 min · activitate','20–39 min','40–59 min','60+ min']);
  const active=months.flatMap(m=>m.cells.filter(d=>d&&d.count&&!d.future)),count=active.reduce((a,d)=>a+d.count,0);
  $('heatSummary').textContent=active.length+' zile active · '+count+' activități · '+minutes(active.reduce((a,d)=>a+d.seconds,0));
  const list=$('heatDayList');list.replaceChildren();
  for(const d of [...active].sort((a,b)=>b.date.localeCompare(a.date)))list.append(button(dateLabel(d.date)+' · '+d.count+' activități · '+minutes(d.seconds),()=>openDay(d.date),'heat-day-link'));
  if(!active.length)list.append(el('small','Nicio activitate în acest interval.'));
 }
 $('heatPrev').onclick=()=>{offset++;drawCalendar()};
 $('heatNext').onclick=()=>{offset=Math.max(0,offset-1);drawCalendar()};
 $('heatToday').onclick=()=>{offset=0;drawCalendar()};
 $('muscleMetric').onchange=drawMuscles;
 function select(id){
  selected=id;
  for(const g of document.querySelectorAll('#muscleBodies [data-muscle],#muscleRows [data-muscle]')){
   const active=g.dataset.muscle===id;g.setAttribute('aria-pressed',String(active));g.classList.toggle('muscle-selected',active);
  }
  const row=report.rows.find(r=>r.id===id),key=metric();detail.replaceChildren();
  detail.append(el('strong',row.label),el('p',row.direct+' serii principale · '+row.secondary+' secundare · '+fmt(row.volume)+' kg×rep atribuite · '+fmt(row.sportMinutes)+' min ponderate sport · '+fmt(row.sportEffort)+' MET×min (indice)'));
  const sources=Object.entries(row.sources).filter(([,v])=>v[key]>0).sort((a,b)=>b[1][key]-a[1][key]);
  for(const [name,v] of sources.slice(0,8))detail.append(el('p',name+' · '+fmt(v[key])+' '+metricOptions[key].unit,'muted muscle-source'));
  if(!sources.length)detail.append(el('p','Nicio solicitare înregistrată pentru indicatorul ales.','muted'));
  if(sources.length>8)detail.append(el('small','și alte '+(sources.length-8)+' activități'));
 }
 function drawMuscles(){
  if(!report)return;
  const key=metric(),max=Math.max(0,...report.rows.map(r=>r[key])),ordered=[...report.rows].sort((a,b)=>b[key]-a[key]||a.label.localeCompare(b.label));
  $('muscleBodies').replaceChildren();
  for(const side of ['front','back']){
   const box=el('div',null,'muscle-figure');
   box.append(el('strong',side==='front'?'FAȚĂ':'SPATE'),drawAtlas(side,report,key,select));$('muscleBodies').append(box);
  }
  legend($('muscleLegend'),palette,['0','≤25%','>25–50%','>50–75%','>75–100%']);
  $('muscleScale').textContent=max?'Scală relativă la maximul din interval: '+fmt(max)+' '+metricOptions[key].unit+'. Nu indică risc sau activare măsurată.':'Nu există valori pentru indicatorul ales.';
  $('muscleSummary').textContent=report.sets+' serii confirmate · '+fmt(report.totalExternalVolume)+' kg×rep externi · '+fmt(report.sportMinutes)+' min sport/încălzire';
  $('muscleUnknown').textContent=(report.unknownExercises.length?'Exerciții nemapate: '+report.unknownExercises.join(', ')+'. ':'')+(report.unknownSports.length?'Mișcare nespecificată: '+report.unknownSports.join(', ')+' ('+fmt(report.unmappedSportMinutes)+' min, fără atribuire musculară). ':'')+(report.metCoveredMinutes<report.sportMinutes?'MET disponibil pentru '+fmt(report.metCoveredMinutes)+' din '+fmt(report.sportMinutes)+' min.':'');
  const list=$('muscleRows');list.replaceChildren();
  for(const row of ordered){
   const b=button('',()=>select(row.id),'muscle-row');b.dataset.muscle=row.id;b.setAttribute('aria-pressed','false');
   const title=el('span',row.label,'muscle-row-label'),value=el('strong',valueText(row,key)),bar=el('span',null,'muscle-row-track'),fill=el('span',null,'muscle-row-fill');
   fill.style.width=(max?100*row[key]/max:0)+'%';fill.style.backgroundColor=palette[muscleLevel(row[key],max)];bar.append(fill);
   b.append(title,value,bar,el('small',row.direct+' princ. · '+row.secondary+' sec. · '+fmt(row.volume)+' kg×rep · '+fmt(row.sportMinutes)+' min sport · '+fmt(row.sportEffort)+' MET×min'));list.append(b);
  }
  select(selected&&report.rows.some(r=>r.id===selected)?selected:ordered[0].id);
 }
 function render(h,s,r){
  history=h;sports=s;range=r;report=muscleReport(history,sports,range);drawCalendar();drawMuscles();
 }
 return {render};
}
