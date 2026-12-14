import {createMuscleInsights} from './muscle-ui.js';
import {muscleReport,muscleExport,exerciseMuscles,rolesText} from './muscle-model.js';
import * as E from './engine.js';
import * as A from './analytics.js';
import {csv,xlsx,downloadFile} from './export.js';
import {bodyweightIds,holdIds} from './catalog.js';
import {localDate,workoutDate} from './journal.js';
import {estimateGymSession,weightForEstimate} from './energy.js';
import {activityName} from './activity-met.js';
import {sportSummary} from './sport-model.js';
import {sportCsv} from './sport-ui.js';
import {$,fmt,classElement as el,button,svgElement as svg} from './ui.js';
const shortDate=s=>s.length===7?s.slice(5)+'/'+s.slice(0,4):s.slice(8,10)+'.'+s.slice(5,7);
function chart(node,points,key,unit,{bars=false,zero=false}={}){
 node.replaceChildren();const data=points.filter(p=>p[key]!=null&&Number.isFinite(p[key]));
 if(!data.length){node.append(el('div','analytics-empty','Nu există date pentru această selecție.'));return}
 // Limit rendered point count, not the underlying statistics or export.
 const shown=data.slice(-120),W=340,H=166,left=48,right=12,top=12,bottom=29,w=W-left-right,h=H-top-bottom;
 const values=shown.map(p=>p[key]),lo=zero||bars?0:Math.min(...values),hi=Math.max(...values),span=hi-lo;
 const low=zero||bars?0:Math.max(0,lo-(span?span*.12:Math.max(1,hi*.05))),high=hi+(span?span*.15:Math.max(1,hi*.05)),y=v=>top+h-(v-low)/(high-low)*h;
 const x=i=>bars?left+w*(i+.5)/shown.length:shown.length===1?left+w/2:left+i*w/(shown.length-1);
 const root=svg('svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':shown.length+' valori; ultima '+fmt(values.at(-1))+' '+unit});
 for(let i=0;i<4;i++){const val=low+(high-low)*i/3,yy=y(val);root.append(svg('line',{x1:left,y1:yy,x2:W-right,y2:yy,stroke:'var(--border)','stroke-dasharray':'3 4'}),svg('text',{x:left-5,y:yy+3,fill:'var(--muted)','font-size':9,'text-anchor':'end'},fmt(val)))}
 if(bars){for(let i=0;i<shown.length;i++){const bw=Math.max(1,Math.min(34,w/shown.length*.65)),v=shown[i][key],r=svg('rect',{x:x(i)-bw/2,y:y(v),width:bw,height:Math.max(0,y(0)-y(v)),rx:2,fill:'var(--accent)'});r.append(svg('title',{},shown[i].label+': '+fmt(v)+' '+unit));root.append(r)}}
 else{if(shown.length>1)root.append(svg('polyline',{points:shown.map((p,i)=>x(i)+','+y(p[key])).join(' '),fill:'none',stroke:'var(--accent)','stroke-width':2.5,'stroke-linejoin':'round','stroke-linecap':'round'}));for(let i=0;i<shown.length;i++){const c=svg('circle',{cx:x(i),cy:y(shown[i][key]),r:shown.length>30?1.8:3.5,fill:'var(--accent)'});c.append(svg('title',{},shown[i].label+': '+fmt(shown[i][key])+' '+unit));root.append(c)}}
 const indexes=[...new Set([0,Math.floor((shown.length-1)/2),shown.length-1])];for(const i of indexes)root.append(svg('text',{x:x(i),y:H-8,fill:'var(--muted)','font-size':9,'text-anchor':i===0&&shown.length>1?'start':i===shown.length-1&&shown.length>1?'end':'middle'},shortDate(shown[i].label)));
 node.append(root);if(data.length>shown.length)node.append(el('small','muted','Graficul afișează ultimele 120 de perioade cu date.'));
}
function dataTable(node,rows,keys,headers){node.replaceChildren();if(!rows.length)return;const t=el('table','journal-table analytics-table'),head=el('thead'),hr=el('tr');for(const h of headers)hr.append(el('th','',h));head.append(hr);const body=el('tbody');for(const row of rows.slice(-8).reverse()){const tr=el('tr');keys.forEach(k=>tr.append(el('td','',k==='label'?row[k]:fmt(row[k]))));body.append(tr)}t.append(head,body);node.append(t)}
function kpis(node,items){node.replaceChildren();for(const [label,value] of items){const d=el('div','journal-kpi');d.append(el('small','',label),el('strong','',String(value)));node.append(d)}}
export function createAnalyticsUI({onRoute=()=>{},getData,getSports=()=>[],getComposition=()=>[],sportsTruncated=()=>false,renderBodyExtension=()=>{},onChange,openDialog,uid,exportBackup,notify}){
 let tab='overview';
 const muscleUI=createMuscleInsights();
 const data=()=>getData(),range=()=>A.rangeFor($('analyticsRange').value),rows=()=>A.trainingRows(data().history,range());
 function setTab(v){tab=v;onRoute(v);document.querySelectorAll('[data-analytics-tab]').forEach(b=>{b.classList.toggle('selected',b.dataset.analyticsTab===v);b.setAttribute('aria-pressed',String(b.dataset.analyticsTab===v))});for(const id of ['overview','exercise','body','export'])$('analytics_'+id).hidden=id!==v;render()}
 for(const b of document.querySelectorAll('[data-analytics-tab]'))b.onclick=()=>setTab(b.dataset.analyticsTab);
 for(const id of ['analyticsRange','analyticsGroup','analyticsExercise','analyticsMetric','bodyMetric'])$(id).onchange=render;
 function selectedSports(){return getSports().filter(r=>A.within(r.date,range()))}
 function gymEnergy(r){return r.map(w=>({w,e:estimateGymSession(w,weightForEstimate(data().measurements,workoutDate(w),data().prefs?.energyWeightKg))}))}
 function energyRows(r){return [['Data','ID antrenament','ID serie','ID exercițiu','Cod MET','Execuție înregistrată (sec)','kcal active estimate','kcal totale estimate','kcal active / repetare (estimare)','Greutate (kg)','Versiune'],...gymEnergy(r).flatMap(({w,e})=>[...e.sets.map(l=>[workoutDate(w),w.id,l.id,l.exercise,l.code,l.seconds,l.active,l.gross,l.perRep,e.weightKg,e.version]),...(e.cardio?[[workoutDate(w),w.id,null,'warmup',e.cardio.code,e.cardio.seconds,e.cardio.active,e.cardio.gross,null,e.weightKg,e.version]]:[])])]}
 function combined(r){const sr=selectedSports(),ss=sportSummary(sr),ge=gymEnergy(r),gk=ge.filter(x=>x.e.active!=null),gymActive=gk.reduce((a,x)=>a+x.e.active,0),days=new Set([...r.map(workoutDate),...sr.map(x=>x.date)]),time=ss.activeSeconds+ge.reduce((a,x)=>a+x.e.sets.reduce((n,l)=>n+(l.seconds||0),0)+(x.e.cardio?.seconds||0),0);kpis($('combinedActivityKpis'),[['Activități (sală + sport)',r.length+sr.length],['Zile active',days.size],['Sporturi',sr.length],['Timp activ înregistrat',Math.round(time/60)+' min'],['kcal active estimate',gk.length+ss.estimatedCount?fmt(gymActive+ss.estimatedActive):'—'],['kcal active declarate separat',ss.declaredCount?fmt(ss.declaredActive):'—']]);$('combinedActivityNote').textContent='Sală: estimare MET pe sesiune (3,5 MET forță + încălzire); sport: MET pe durata activă. Nu însumăm caloriile declarate cu cele estimate. '+(sportsTruncated()?'Istoric sporturi limitat la 2.000 de intrări încărcate.':'Adaugă greutatea în Corp sau Setări standard dacă lipsește. Caloriile sunt estimări.');const host=$('sportBreakdown');host.replaceChildren();const groups=new Map();for(const x of sr){const key=x.activity==='other'?x.customName:activityName(x),g=groups.get(key)||{count:0,sec:0,km:0,hasDistance:false};g.count++;g.sec+=x.activeSeconds;if(x.distanceKm!=null){g.km+=x.distanceKm;g.hasDistance=true}groups.set(key,g)}for(const [name,g] of groups)host.append(el('p','muted',name+' · '+g.count+' activități · '+Math.round(g.sec/60)+' min'+(g.hasDistance?' · '+fmt(g.km)+' km':'')))}
 function insights(){
  const x=A.overviewInsights(data().history,range());
  const compare=(a,b)=>b===0?(a>0?'nou':'—'):(a>=b?'+':'')+Math.round(100*(a-b)/b)+'%';
  kpis($('insightKpis'),[
   ['7 zile · serii',x.week.sets+' ('+compare(x.week.sets,x.priorWeek.sets)+')'],
   ['30 zile · volum',fmt(x.month.volume)+' kg ('+compare(x.month.volume,x.priorMonth.volume)+')'],
   ['Finalizare serii',x.completion==null?'—':x.completion+'%'],
   ['Pauză medie',x.rest==null?'—':Math.round(x.rest)+' s'],
   ['Serii/oră',x.setsPerHour==null?'—':fmt(x.setsPerHour)],
   ['Recorduri de greutate',x.recordCount],
   ['RIR mediu',x.rir==null?'—':fmt(x.rir)],['RPE mediu',x.rpe==null?'—':fmt(x.rpe)]
  ]);
  muscleUI.render(data().history,getSports(),range());
  const weekly=$('weeklyMuscle');weekly.replaceChildren();
  for(const g of x.groups){const row=el('div','group-row'),label=el('div','row'),bar=el('div','group-track'),fill=el('div','group-fill');
   label.append(el('span','',g.label),el('strong','',g.sets+' serii'));fill.style.width=Math.min(100,g.sets*10)+'%';
   bar.append(fill);row.append(label,bar);weekly.append(row)}
  if(!x.groups.length)weekly.append(el('p','muted','Nicio serie în ultimele 7 zile.'));
  const recordHost=$('recentRecords');recordHost.replaceChildren();
  for(const r of x.records)recordHost.append(el('p','',r.name+' · '+fmt(r.previous)+' → '+fmt(r.kg)+' kg · '+r.date));
  if(!x.records.length)recordHost.append(el('p','muted','Niciun record nou de greutate în perioada aleasă.'));
  $('plateauHint').textContent=x.stalls.length?'Stabil la ultimele 3 zile comparabile: '+x.stalls.join(', ')+'. Nu înseamnă automat stagnare.':'Nu sunt suficiente date sau nu există trei zile cu aceleași maxime.';
  const es=gymEnergy(rows());const missing=es.filter(v=>v.e.quality==='missing-weight').length;
  $('energyHelp').textContent=missing?missing+' sesiuni fără greutate corporală pentru estimare. Adaugă greutatea în Corp.':'Caloriile de sesiune sunt aproximative; estimarea seriilor folosește doar execuții înregistrate.';
  $('energyWeightShortcut').onclick=()=>editMeasurement();
 }
 function overview(r){combined(r);insights();const m=A.summary(r);kpis($('analyticsKpis'),[['Antrenamente',m.workouts],['Serii',m.sets],['Repetări / mențineri',m.reps],['Volum extern',fmt(m.volume)+' kg']]);$('analyticsDuration').textContent='Durată totală: '+Math.floor(m.seconds/3600)+' h '+Math.floor(m.seconds%3600/60)+' min';const points=A.volumeSeries(r,$('analyticsGroup').value);chart($('volumeChart'),points,'volume','kg',{bars:true,zero:true});dataTable($('volumeTable'),points,['label','sets','volume'],['Perioadă','Serii','kg']);const groups=A.groupSeries(r),host=$('groupChart');host.replaceChildren();const max=Math.max(1,...groups.map(g=>g.sets));for(const g of groups){const div=el('div','group-row'),label=el('div','row');label.append(el('span','',g.label),el('strong','',g.sets+' serii'));const bar=el('div','group-track'),fill=el('div','group-fill');fill.style.width=100*g.sets/max+'%';bar.append(fill);div.append(label,bar);host.append(div)}if(!groups.length)host.append(el('p','muted','Nicio serie confirmată în interval.'))}
 function exercise(r){const select=$('analyticsExercise'),selected=select.value||'ex0';select.replaceChildren();for(const e of E.library){const option=el('option','',e.name);option.value=e.id;select.append(option)}select.value=E.library.some(e=>e.id===selected)?selected:'ex0';const id=select.value,metric=$('analyticsMetric').value,points=A.exerciseSeries(r,id),all=A.trainingRows(data().history),pr=A.records(all,id),units={kg:'kg',reps:'rep.',volume:'kg',e1rm:'kg',sets:'serii'},latest=points.at(-1);$('exerciseLatest').textContent=latest?'Ultima zi în interval: '+latest.label+' · '+fmt(latest[metric])+' '+units[metric]:'Nicio serie pentru exercițiul selectat în interval.';
 chart($('exerciseChart'),points,metric,units[metric],{zero:metric==='reps'||metric==='sets'});dataTable($('exerciseData'),points,['label','kg','reps','volume','e1rm'],['Data','Max kg','Max rep.','Volum','1RM est.']);
 $('exerciseMuscleRoles').textContent=rolesText(exerciseMuscles[id]);
 const records=$('recordKpis');kpis(records,[['Max. încărcare',pr?fmt(pr.kg.kg)+' kg':'—'],['Max. '+(holdIds.includes(id)?'mențineri':'repetări'),pr?fmt(pr.reps.reps):'—'],['Volum max. / serie',pr?fmt(pr.volume.volume)+' kg':'—'],['1RM estimat',pr?.e1rm?fmt(pr.e1rm.e1rm)+' kg':'—']]);
 $('recordNote').textContent=bodyweightIds.includes(id)?'1RM nu se estimează pentru acest exercițiu cu greutatea corpului.':'1RM estimat: formula Epley pentru serii de 1–10 repetări cu încărcare pozitivă. Nu este un test real și nu recomandă încercarea greutății maxime.';
 const es=gymEnergy(r).flatMap(x=>x.e.sets).filter(l=>l.exercise===id&&l.active!=null);const perRep=es.filter(l=>l.perRep!=null&&l.reps>0),repCount=perRep.reduce((n,l)=>n+l.reps,0);$('exerciseEnergy').textContent=es.length?fmt(es.reduce((n,l)=>n+l.active,0))+' kcal active estimate · '+es.length+' serii cu date':'Estimare indisponibilă pentru perioada selectată.';
 const p=A.progression(data().history,id,data().standard.step);$('progressionTitle').textContent=p.kind==='increase'?'Progresie posibilă':p.kind==='caution'?'Atenție la disconfort':p.kind==='empty'?'Încă nu există istoric':p.kind==='bodyweight'?'Progres fără încărcare obligatorie':'Menține și evaluează';$('progressionKg').textContent=p.kg==null?'':fmt(p.kg)+' kg';$('progressionReason').textContent=p.reason;$('progressionLast').textContent=p.last?'Ultima serie: '+fmt(p.last.kg)+' kg × '+p.last.reps+' · '+p.date:'';$('progressionCard').classList.toggle('caution',p.kind==='caution');
 }
 function body(){const measurements=data().measurements||[],metric=$('bodyMetric').value,meta=A.measurementFields.find(x=>x[0]===metric),points=A.bodySeries(measurements,metric,range()),last=points.at(-1),first=points[0],change=last&&first?last.value-first.value:null;kpis($('bodyKpis'),[['Ultima în interval',last?fmt(last.value)+' '+meta[2]:'—'],['Diferență în interval',points.length>1?(change>0?'+':'')+fmt(change)+' '+meta[2]:'—']]);chart($('bodyChart'),points,'value',meta[2]);const host=$('bodyList');host.replaceChildren();const list=measurements.filter(m=>A.within(m.date,range())).sort((a,b)=>b.date.localeCompare(a.date));for(const m of list.slice(0,100)){const card=el('div','panel measure-card'),top=el('div','row');top.append(el('strong','',m.date),button('Editează',()=>editMeasurement(m),'link-button accent'));card.append(top,el('p','muted',A.measurementFields.filter(([k])=>m[k]!=null).map(([k,label,unit])=>label+': '+fmt(m[k])+' '+unit).join(' · ')));if(m.notes)card.append(el('p','measure-note',m.notes));host.append(card)}if(!list.length)host.append(el('p','muted','Nu ai măsurători în interval. Adaugă una pentru a începe istoricul.'));if(list.length>100)host.append(el('p','muted','Sunt afișate ultimele 100 de măsurători. Exportul include toate datele selectate.'))}
 function editMeasurement(existing){const row=existing||{id:uid(),date:localDate(Date.now()),notes:''};openDialog(existing?'Editează măsurătoarea':'Măsurătoare nouă','<label>Data<input id="measureDate" type="date" min="1970-01-01" max="2100-12-31" required></label><div class="fields">'+A.measurementFields.map(([k,label,unit,min,max])=>'<label>'+label+' ('+unit+')<input id="measure_'+k+'" type="number" step="0.01" min="'+min+'" max="'+max+'" inputmode="decimal"></label>').join('')+'</div><label>Observații<textarea id="measureNotes" maxlength="1000"></textarea></label><p class="menu-caption">Completează doar măsurătorile pe care le-ai efectuat. Folosește aceleași condiții și metodă la fiecare înregistrare.</p>'+(existing?'<button id="measureDelete" class="danger full" type="button">Șterge măsurătoarea</button>':''),async()=>{const next={id:row.id,date:$('measureDate').value,notes:$('measureNotes').value,...Object.fromEntries(A.measurementFields.map(([k])=>[k,$('measure_'+k).value]))};A.saveMeasurement(data().measurements,next);if(!await onChange())throw Error('Serverul nu a confirmat măsurătoarea.');render();notify('Măsurătoare salvată pe server.')});$('measureDate').value=row.date;for(const [k] of A.measurementFields)$('measure_'+k).value=row[k]??'';$('measureNotes').value=row.notes||'';if(existing)$('measureDelete').onclick=async()=>{if(!confirm('Ștergi această măsurătoare?'))return;data().measurements=data().measurements.filter(x=>x.id!==existing.id);if(!await onChange()){notify('Serverul nu a confirmat ștergerea.');return}$('dialog').close();render();notify('Măsurătoare ștearsă de pe server.')}}
 $('bodyAdd').onclick=()=>editMeasurement(null);
 function exportView(r){$('exportSummary').textContent=r.length+' antrenamente · '+A.summary(r).sets+' serii · '+(data().measurements||[]).filter(m=>A.within(m.date,range())).length+' măsurători în perioada selectată.'}
 function fileBase(){return 'gym-'+localDate(Date.now())}
 $('exportExcel').onclick=()=>{try{downloadFile(fileBase()+'.xlsx',xlsx([...A.exportTables(data(),range()),{name:'Grupe musculare',rows:muscleExport(muscleReport(data().history,getSports(),range()))}]),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');notify('Export Excel generat.')}catch(e){notify('Export nereușit: '+e.message)}};
 $('exportCsvSets').onclick=()=>downloadFile(fileBase()+'-serii.csv',csv(A.exportTables(data(),range())[1].rows),'text/csv;charset=utf-8');
 $('exportCsvSessions').onclick=()=>downloadFile(fileBase()+'-antrenamente.csv',csv(A.exportTables(data(),range())[0].rows),'text/csv;charset=utf-8');
 $('exportCsvBody').onclick=()=>downloadFile(fileBase()+'-masuratori.csv',csv(A.exportTables(data(),range())[2].rows),'text/csv;charset=utf-8');
 $('exportJson').onclick=exportBackup;
 $('exportCsvSports').onclick=()=>downloadFile(fileBase()+'-sporturi.csv',csv(sportCsv(selectedSports())),'text/csv;charset=utf-8');
 $('exportCsvEnergy').onclick=()=>downloadFile(fileBase()+'-calorii-sala.csv',csv(energyRows(rows())),'text/csv;charset=utf-8');
 $('exportExtendedExcel').onclick=()=>{try{const comp=[['Data','Grăsime (%)','Masă musculară (kg)','Metodă'],...getComposition().filter(r=>A.within(r.date,range())).map(r=>[r.date,r.fatPercent,r.muscleKg,r.method])];downloadFile(fileBase()+'-extins.xlsx',xlsx([...A.exportTables(data(),range()),{name:'Sporturi',rows:sportCsv(selectedSports())},{name:'Calorii sală',rows:energyRows(rows())},{name:'Calorii sesiuni',rows:[['Data','ID','kcal active','kcal totale','Greutate kg','Metodă'],...gymEnergy(rows()).map(({w,e})=>[workoutDate(w),w.id,e.active,e.gross,e.weightKg,e.quality])]},{name:'Grupe musculare',rows:muscleExport(muscleReport(data().history,getSports(),range()))},{name:'Compoziție',rows:comp}]),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');notify('Export extins generat.')}catch(e){notify('Export nereușit: '+e.message)}};
 function render(){const r=rows();if(tab==='overview')overview(r);else if(tab==='exercise')exercise(r);else if(tab==='body'){body();renderBodyExtension()}else exportView(r)}
 return {render,open:(tab='overview')=>setTab(['overview','exercise','body','export'].includes(tab)?tab:'overview')};
}
