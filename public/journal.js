import {estimateGymSession,energyDescription} from './energy.js';
import {ACTIVITY_MAP} from './activity-met.js';
const SPORT_NAMES=Object.fromEntries(Object.values(ACTIVITY_MAP).map(a=>[a.id,a.label]));
import * as E from './engine.js';
import * as F from './focus-engine.js';
export function localDate(ms){const d=new Date(ms);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
export const workoutDate=w=>w.journalDate||localDate(w.start);
export const workoutTitle=w=>w.title?.trim()||'Workout '+w.program;
export const duration=w=>w.durationSeconds??Math.max(0,Math.round(((w.finished??w.start)-w.start)/1000));
export function journalSummary(rows){return rows.reduce((a,w)=>{const m=E.sessionMetrics(w);return {workouts:a.workouts+1,sets:a.sets+m.sets,reps:a.reps+m.reps,volume:a.volume+m.volume,seconds:a.seconds+duration(w)}},{workouts:0,sets:0,reps:0,volume:0,seconds:0})}
export function calendarCells(year,month){const first=new Date(year,month,1),offset=(first.getDay()+6)%7,days=new Date(year,month+1,0).getDate(),out=Array(offset).fill(null);for(let i=1;i<=days;i++)out.push({day:i,date:year+'-'+String(month+1).padStart(2,'0')+'-'+String(i).padStart(2,'0')});while(out.length%7)out.push(null);return out}
export function journalRows(history,{year,month,date=null,archived=false,all=false,program='all'}={}){const prefix=year+'-'+String(month+1).padStart(2,'0');return history.filter(w=>!!w.archived===archived&&(all||workoutDate(w).startsWith(prefix))&&(!date||workoutDate(w)===date)&&(program==='all'||w.program===program)).sort((a,b)=>workoutDate(b).localeCompare(workoutDate(a))||b.start-a.start)}
export function updateWorkout(w,values){
 const title=String(values.title||'').trim(),notes=String(values.notes||'').trim(),date=String(values.date||''),mins=Number(values.minutes);
 if(title.length>120||notes.length>3000||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<'1970-01-01'||date>'2100-12-31'||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||!Number.isFinite(mins)||mins<0||mins>525600)throw Error('Verifică data, durata și textul.');
 Object.assign(w,{title,notes,journalDate:date,durationSeconds:Math.round(mins*60)});return w;
}
export function editJournalSet(w,id,input){return F.editSet(w,id,input)}
const minText=s=>Math.floor(s/60)+' min';
import {$,fmt,classElement as el,button as btn} from './ui.js';
function dateLabel(date){return new Date(date+'T12:00:00').toLocaleDateString('ro-RO',{weekday:'long',day:'numeric',month:'long'})}
function groupSets(w){const m=new Map();for(const l of w.logs){if(!m.has(l.slot))m.set(l.slot,{name:l.name,logs:[]});m.get(l.slot).logs.push(l)}return [...m.values()]}
export function createJournal({getHistory,getEnergyWeight=()=>null,getSports=()=>[],openSport=()=>{},openIntegrity=()=>{},onRoute=()=>{},onChange,openDialog,closeDialog,notify}){
 const today=new Date();let year=today.getFullYear(),month=today.getMonth(),date=null,archived=false,all=false,program='all',detail=null;
 const nodes={month:$('journalMonth'),days:$('journalDays'),summary:$('journalSummary'),list:$('journalList'),filter:$('journalFilter'),archive:$('journalArchive'),all:$('journalAll'),detail:$('journalDetail'),listView:$('journalListView')};
 function currentMonth(){const d=new Date();year=d.getFullYear();month=d.getMonth();date=null;all=false}
 $('journalToday').onclick=()=>{currentMonth();onRoute(null);render()};
 nodes.filter.onchange=()=>{program=nodes.filter.value;date=null;render()};
 nodes.archive.onclick=()=>{archived=!archived;date=null;all=archived;render()};
 nodes.all.onclick=()=>{all=!all;date=null;render()};
 $('journalBack').onclick=()=>{detail=null;onRoute(date?'day-'+date:null);render()};
 function render(){
  const history=getHistory();if(detail){const w=history.find(x=>x.id===detail);if(w){renderDetail(w);return}detail=null}
  nodes.listView.hidden=false;nodes.detail.hidden=true;nodes.month.textContent=new Date(year,month,1).toLocaleDateString('ro-RO',{month:'long',year:'numeric'});nodes.archive.textContent=archived?'← Jurnal':'Arhivate';nodes.all.textContent=all?'Doar luna':'Toate sesiunile';const choices=new Map([['all','Toate programele'],['A','Workout A'],['B','Workout B']]);for(const w of history)if(!choices.has(w.program))choices.set(w.program,w.programName||workoutTitle(w));nodes.filter.replaceChildren();for(const [id,name] of choices){const option=el('option','',name);option.value=id;nodes.filter.append(option)}if(!choices.has(program))program='all';nodes.filter.value=program;
  const monthly=journalRows(history,{year,month,archived,program}),dayMap=new Map();
  const addDay=(key,seconds)=>{const d=dayMap.get(key)||{count:0,seconds:0};d.count++;d.seconds+=Math.max(0,Number(seconds)||0);dayMap.set(key,d)};
  for(const w of monthly)addDay(workoutDate(w),duration(w));
  const sportRows=archived||program!=='all'?[]:getSports(),prefix=year+'-'+String(month+1).padStart(2,'0');for(const r of sportRows.filter(r=>r.date.startsWith(prefix)))addDay(r.date,r.activeSeconds);
  $('journalToday').hidden=prefix===localDate(Date.now()).slice(0,7)&&!date&&!all;
  $('journalMonthTotal').textContent=dayMap.size+' zile active · '+Math.floor([...dayMap.values()].reduce((sum,d)=>sum+d.seconds,0)/60)+' min';
  nodes.days.replaceChildren();
  for(const cell of calendarCells(year,month)){
   if(!cell){nodes.days.append(el('div','heat-empty'));continue}
   const d=dayMap.get(cell.date),future=cell.date>localDate(Date.now());
   const level=!d||future?0:d.seconds<1200?1:d.seconds<2400?2:d.seconds<3600?3:4;
   const b=btn(String(cell.day),()=>{
    if(!archived&&program==='all'&&d){openDay(cell.date);onRoute(detail||'day-'+cell.date);return}
    date=date===cell.date?null:cell.date;all=false;render();
   },'calendar-day heat-cell');
   b.dataset.date=cell.date;b.dataset.level=String(level);b.disabled=future;
   b.classList.toggle('selected',cell.date===date);b.classList.toggle('heat-today',cell.date===localDate(Date.now()));
   b.classList.toggle('heat-future',future);
   b.setAttribute('aria-label',dateLabel(cell.date)+' · '+(d?d.count+' activități · '+minText(d.seconds):'Fără activitate'));
   b.setAttribute('aria-pressed',String(cell.date===date));
   nodes.days.append(b);
  }
  const rows=journalRows(history,{year,month,date,archived,all,program}),m=journalSummary(rows);
  nodes.summary.replaceChildren();for(const [label,value] of [['Sesiuni',m.workouts],['Serii',m.sets],['Volum',fmt(m.volume)+' kg']]){const d=el('div','journal-kpi');d.append(el('small','',label),el('strong','',String(value)));nodes.summary.append(d)}
  $('journalListTitle').textContent=archived?'Sesiuni arhivate':date?dateLabel(date):all?'Toate antrenamentele':'Antrenamentele lunii';
  const sr=sportRows.filter(r=>(all||r.date.startsWith(prefix))&&(!date||r.date===date));const sh=$('journalSports'),sl=$('journalSportsList');sh.hidden=archived||program!=='all'||!sr.length;sl.replaceChildren();for(const r of sr.slice(0,100)){const b=btn('',()=>openSport(r.id),'journal-card');b.append(el('strong','',r.activity==='other'?r.customName:SPORT_NAMES[r.activity]||r.activity),el('p','journal-meta',r.date+' · '+minText(r.activeSeconds)+(r.distanceKm==null?'':' · '+fmt(r.distanceKm)+' km')+(r.energy?.active==null?'':' · ≈'+r.energy.active+' kcal active')+(r.externalKcal==null?'':' · '+r.externalKcal+' kcal declarate')));sl.append(b)}
  nodes.list.replaceChildren();if(!rows.length){nodes.list.append(el('div','panel muted','Nicio sesiune în selecția curentă. Antrenamentele confirmate în GYM FOCUS apar aici.'));return}
  for(const w of rows){const m=E.sessionMetrics(w),b=btn('',()=>{detail=w.id;onRoute(detail);render()},'journal-card'),top=el('div','row'),title=el('div','');title.append(el('small','',dateLabel(workoutDate(w))),el('strong','',workoutTitle(w)));top.append(title,el('span',w.status==='partial'?'journal-partial':'journal-complete',w.status==='partial'?'Parțial':'✓ Finalizat'));b.append(top,el('div','journal-meta',m.sets+' serii · '+m.reps+' rep. · '+fmt(m.volume)+' kg · '+minText(duration(w))));if(w.notes)b.append(el('small','journal-note',w.notes));b.append(el('span','journal-open','Vezi antrenamentul →'));nodes.list.append(b)}
 }
 function renderDetail(w){
  nodes.listView.hidden=true;nodes.detail.hidden=false;$('journalDetailTitle').textContent=workoutTitle(w);$('journalDetailDate').textContent=dateLabel(workoutDate(w))+' · '+minText(duration(w))+' · '+(w.status==='partial'?'Parțial':'Finalizat');
  $('journalIntegrity').hidden=!!w.archived;$('journalIntegrity').onclick=()=>openIntegrity(w.id);
  const m=E.sessionMetrics(w);$('journalDetailTotals').textContent=m.sets+' serii · '+m.reps+' rep. · '+fmt(m.volume)+' kg volum · '+energyDescription(estimateGymSession(w,getEnergyWeight(w)));
  $('journalNotes').textContent=(w.closedReason?'Închis automat după 2 ore offline sau fără aplicația activă.\n':'')+(w.notes||'Fără observații.');const warm=w.warmup;$('journalWarmup').hidden=!warm;if(warm){$('journalWarmupSummary').textContent=(F.warmupMachines[warm.machine]||warm.machine)+' · '+Math.floor((warm.elapsedSeconds??0)/60)+' min '+((warm.elapsedSeconds??0)%60)+' s · '+(warm.distanceKm==null?'Distanță nespecificată':Number(warm.distanceKm.toFixed(3)).toLocaleString('ro-RO')+' km')+(warm.confirmedAt==null?' · neconfirmată':'')};$('journalEdit').onclick=()=>editWorkout(w);$('journalArchiveOne').textContent=w.archived?'Restaurează':'Arhivează sesiunea';$('journalArchiveOne').onclick=async()=>{if(!w.archived&&!confirm('Arhivezi sesiunea? Nu va fi inclusă în statistici sau progresie. O poți restaura oricând.'))return;w.archived=!w.archived;if(!await onChange()){notify('Serverul nu a confirmat modificarea.');return}detail=null;onRoute(null);render();notify(w.archived?'Sesiune arhivată.':'Sesiune restaurată.')};
  $('journalDelete').onclick=async()=>{
   if(!confirm('Ștergi definitiv acest antrenament și seriile lui? Nu va mai apărea în progres sau clasament.'))return;
   const history=getHistory(),i=history.findIndex(x=>x.id===w.id);if(i<0)return;
   $('journalDelete').disabled=true;
   try{
    history.splice(i,1);
    if(!await onChange()){notify('Serverul nu a confirmat ștergerea. Verifică jurnalul.');return}
    detail=null;onRoute(null);render();notify('Antrenament șters de pe server.');
   }finally{$('journalDelete').disabled=false}
  };
  const container=$('journalExerciseList');container.replaceChildren();for(const group of groupSets(w)){const card=el('div','panel journal-exercise');card.append(el('strong','',group.name),el('small','muted',fmt(group.logs.reduce((a,l)=>a+l.kg*l.reps,0))+' kg volum'));const table=el('table','journal-table'),head=el('thead'),hr=el('tr');for(const v of ['Serie','kg','Rep.','Volum',''])hr.append(el('th','',v));head.append(hr);const body=el('tbody');for(const l of group.logs){const tr=el('tr');for(const v of [l.number,fmt(l.kg),l.reps,fmt(l.kg*l.reps)])tr.append(el('td','',String(v)));const td=el('td');td.append(btn('Editează',()=>editSet(w,l),'link-button accent'));tr.append(td);body.append(tr);if(l.notes||l.rir!=null||l.rpe!=null||l.pain!=null){const extra=el('tr'),cell=el('td','set-note',[l.rir!=null?'RIR '+l.rir:'',l.rpe!=null?'RPE '+l.rpe:'',l.pain!=null?'Durere '+l.pain+'/10':'',l.notes].filter(Boolean).join(' · '));cell.colSpan=5;extra.append(cell);body.append(extra)}}table.append(head,body);card.append(table);container.append(card)}if(!w.logs.length)container.append(el('p','muted','Nicio serie confirmată.'));
 }
 function editWorkout(w){openDialog('Editează antrenamentul','<label>Nume<input id="jwTitle" maxlength="120"></label><div class="fields"><label>Dată<input id="jwDate" type="date" required></label><label>Durată (minute)<input id="jwMinutes" type="number" step="any" min="0" max="525600" required></label></div><label>Observații<textarea id="jwNotes" maxlength="3000"></textarea></label>',async()=>{updateWorkout(w,{title:$('jwTitle').value,date:$('jwDate').value,minutes:$('jwMinutes').value,notes:$('jwNotes').value});if(!await onChange())throw Error('Serverul nu a confirmat modificarea.');render();notify('Antrenament actualizat.')});$('jwTitle').value=workoutTitle(w);$('jwDate').value=workoutDate(w);$('jwMinutes').value=Number((duration(w)/60).toFixed(3));$('jwNotes').value=w.notes||''}
 function editSet(w,l){openDialog('Editează seria '+l.number,'<div class="fields"><label>Greutate (kg)<input id="jsKg" type="number" min="0" max="2000" step="any" required></label><label>Repetări<input id="jsReps" type="number" min="1" max="500" step="1" required></label><label>RIR<input id="jsRir" type="number" min="0" max="10" step="any"></label><label>RPE<input id="jsRpe" type="number" min="0" max="10" step="any"></label><label>Durere (0–10)<input id="jsPain" type="number" min="0" max="10" step="1"></label></div><label>Observații<textarea id="jsNotes" maxlength="1000"></textarea></label>',async()=>{editJournalSet(w,l.id,{kg:$('jsKg').value,reps:$('jsReps').value,rir:$('jsRir').value,rpe:$('jsRpe').value,pain:$('jsPain').value,notes:$('jsNotes').value});if(!await onChange())throw Error('Serverul nu a confirmat modificarea.');render();notify('Serie corectată. Volumul a fost recalculat.')});for(const [id,k] of [['jsKg','kg'],['jsReps','reps'],['jsRir','rir'],['jsRpe','rpe'],['jsPain','pain'],['jsNotes','notes']])$(id).value=l[k]??''}
 function openDay(day){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T00:00:00Z'))||new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day)return false;
  year=Number(day.slice(0,4));month=Number(day.slice(5,7))-1;date=day;archived=false;all=false;program='all';detail=null;
  const matching=getHistory().filter(w=>!w.archived&&workoutDate(w)===day);
  if(matching.length===1&&!getSports().some(s=>s.date===day))detail=matching[0].id;
  render();return true;
 }
 function open(id){
  if(typeof id==='string'&&id.startsWith('day-'))return openDay(id.slice(4));
  if(!getHistory().some(w=>w.id===id))return false;
  detail=id;render();return true;
 }
 return {render,reset:()=>{detail=null;archived=false;program='all';currentMonth();render()},open,openDay};
}
