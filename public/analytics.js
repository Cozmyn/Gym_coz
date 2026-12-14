import * as E from './engine.js';
import {details,bodyweightIds,holdIds} from './catalog.js';
import {workoutDate,workoutTitle,duration,localDate} from './journal.js';
export const measurementFields=[['weight','Greutate','kg',1,500],['waist','Talie','cm',10,300],['chest','Piept','cm',10,300],['hips','Șolduri','cm',10,300],['arm','Braț','cm',5,200],['thigh','Coapsă','cm',5,250]];
const dateOk=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>='1970-01-01'&&v<='2100-12-31'&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export function normalizeMeasurement(row){
 if(!row||typeof row.id!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(row.id)||!dateOk(row.date)||typeof row.notes!=='string'||row.notes.length>1000)throw Error('Măsurătoare invalidă.');
 const out={id:row.id,date:row.date,notes:row.notes};
 for(const [k,label,,min,max] of measurementFields){const value=row[k];if(value==null||value===''){out[k]=null;continue}const n=typeof value==='number'?value:Number(value);if(!Number.isFinite(n)||n<min||n>max)throw Error('Verifică valoarea: '+label);out[k]=Math.round(n*100)/100}
 if(measurementFields.every(([k])=>out[k]===null))throw Error('Introdu cel puțin o măsurătoare.');
 return out;
}
export function saveMeasurement(rows,row){const clean=normalizeMeasurement(row);if(rows.some(x=>x.date===clean.date&&x.id!==clean.id))throw Error('Există deja o măsurătoare pentru această dată. Editeaz-o.');const i=rows.findIndex(x=>x.id===clean.id);if(i<0){if(rows.length>=5000)throw Error('Limita de 5000 măsurători a fost atinsă.');rows.push(clean)}else rows[i]=clean;return clean}
export function rangeFor(days,now=Date.now()){if(days==='all')return {from:null,to:null};const d=new Date(now),to=localDate(d);d.setDate(d.getDate()-Math.max(1,Number(days))+1);return {from:localDate(d),to}}
export const within=(date,range={})=>(!range.from||date>=range.from)&&(!range.to||date<=range.to);
export function trainingRows(history,range={}){return history.filter(w=>!w.archived&&w.logs.length>0&&within(workoutDate(w),range)).sort((a,b)=>workoutDate(a).localeCompare(workoutDate(b))||a.start-b.start)}
export function summary(rows){return rows.reduce((a,w)=>{const m=E.sessionMetrics(w);a.workouts++;a.sets+=m.sets;a.reps+=m.reps;a.volume+=m.volume;a.seconds+=duration(w);return a},{workouts:0,sets:0,reps:0,volume:0,seconds:0})}
export function bucket(date,group){if(group==='month')return date.slice(0,7);if(group==='week'){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return d.toISOString().slice(0,10)}return date}
export function volumeSeries(rows,group='day'){const m=new Map();for(const w of rows){const key=bucket(workoutDate(w),group),a=m.get(key)||{label:key,volume:0,sets:0,workouts:0,reps:0};const stats=E.sessionMetrics(w);a.volume+=stats.volume;a.sets+=stats.sets;a.reps+=stats.reps;a.workouts++;m.set(key,a)}return [...m.values()].sort((a,b)=>a.label.localeCompare(b.label))}
export function groupSeries(rows){const m=new Map();for(const w of rows)for(const l of w.logs){const group=details[l.exercise]?.group||'Altele';const a=m.get(group)||{label:group,sets:0,volume:0};a.sets++;a.volume+=l.kg*l.reps;m.set(group,a)}return [...m.values()].sort((a,b)=>b.sets-a.sets||a.label.localeCompare(b.label))}
export function estimated1RM(l){if(bodyweightIds.includes(l.exercise)||holdIds.includes(l.exercise)||!(l.kg>0)||!Number.isInteger(l.reps)||l.reps<1||l.reps>10)return null;return l.reps===1?l.kg:l.kg*(1+l.reps/30)}
export function exerciseSeries(rows,id){const grouped=new Map();for(const w of rows){const logs=w.logs.filter(l=>l.exercise===id);if(!logs.length)continue;const key=workoutDate(w),a=grouped.get(key)||{label:key,kg:0,reps:0,volume:0,sets:0,e1rm:null};for(const l of logs){a.kg=Math.max(a.kg,l.kg);a.reps=Math.max(a.reps,l.reps);a.volume+=l.kg*l.reps;a.sets++;const rm=estimated1RM(l);if(rm!==null)a.e1rm=Math.max(a.e1rm??0,rm)}grouped.set(key,a)}return [...grouped.values()].sort((a,b)=>a.label.localeCompare(b.label))}
export function records(rows,id){let result=null;for(const w of rows)for(const l of w.logs.filter(x=>x.exercise===id)){const rec={kg:l.kg,reps:l.reps,volume:l.kg*l.reps,e1rm:estimated1RM(l),date:workoutDate(w)};if(!result)result={kg:rec,reps:rec,volume:rec,e1rm:rec.e1rm!==null?rec:null};else{for(const k of ['kg','reps','volume'])if(rec[k]>result[k][k])result[k]=rec;if(rec.e1rm!==null&&(!result.e1rm||rec.e1rm>result.e1rm.e1rm))result.e1rm=rec}}return result}
export function progression(history,id,step=2.5){
 const eligible=history.filter(w=>!w.archived&&w.logs.some(l=>l.exercise===id)).sort((a,b)=>b.start-a.start),w=eligible[0];
 if(!w)return {kind:'empty',kg:null,reason:'Nu există încă serii confirmate pentru acest exercițiu.'};
 const all=w.logs.filter(l=>l.exercise===id),last=all.at(-1),slot=w.items.find(e=>e.key===last.slot),rows=all.filter(l=>l.slot===last.slot),max=slot?.max;
 const info={last,kg:last.kg,kind:'maintain',date:workoutDate(w),reason:'Menține orientativ ultima încărcare; verifică tehnica, efortul și disconfortul.'};
 if(bodyweightIds.includes(id))return {...info,kg:null,kind:'bodyweight',reason:holdIds.includes(id)?'Urmărește menținerile și controlul poziției. Timerul nu măsoară automat durata efectivă a menținerii.':'Urmărește repetările și controlul mișcării; încărcarea externă nu este obligatorie.'};
 if(rows.some(l=>l.pain!=null&&l.pain>0))return {...info,kg:null,kind:'caution',reason:'Ai înregistrat durere. Nu crește încărcarea automat; adaptează mișcarea și solicită evaluare dacă durerea persistă.'};
 if(!slot||w.status!=='completed'||slot.skipped||rows.length<slot.sets||rows.some(l=>l.pain!==0||l.rir==null||l.rir<2||l.rpe!=null&&l.rpe>8||l.reps<max||l.kg!==last.kg||(l.notes||'').trim()))return {...info,reason:'Nu sunt îndeplinite toate condițiile de progresie: toate seriile la ținta maximă, aceeași încărcare, RIR ≥ 2, durere confirmată 0 și fără observații de verificat.'};
 const inc=Number(slot.step??step);if(!(last.kg>0)||!Number.isFinite(inc)||inc<=0||last.kg+inc>2000)return info;
 return {...info,kind:'increase',kg:Math.round((last.kg+inc)*10000)/10000,reason:'Ținta maximă a fost atinsă la toate seriile, cu RIR ≥ 2 și durere 0. Poți lua în considerare o creștere de un pas, dacă tehnica și starea ta permit.'};
}
export function bodySeries(rows,metric,range={}){return rows.filter(r=>within(r.date,range)&&r[metric]!=null).sort((a,b)=>a.date.localeCompare(b.date)).map(r=>({label:r.date,value:r[metric]}))}
export function exportTables(data,range={}){
 const rows=(data.history||[]).filter(w=>!w.archived&&(w.logs.length>0||w.warmup?.endedAt!=null)&&within(workoutDate(w),range)).sort((a,b)=>workoutDate(a).localeCompare(workoutDate(b))||a.start-b.start),ms=(data.measurements||[]).filter(r=>within(r.date,range)).sort((a,b)=>a.date.localeCompare(b.date));
 const sessions=[['ID sesiune','Data','Program','Stare','Durata (sec)','Serii','Repetări/mențineri','Volum extern (kg)','Observații','Aparat încălzire','Încălzire planificată (sec)','Încălzire efectivă (sec)','Distanță încălzire (km)','Încălzire confirmată']];
 const sets=[['ID sesiune','Data','Program','ID serie','ID exercițiu','Exercițiu','Poziție în program','Serie','Greutate externă (kg)','Repetări/mențineri','Volum extern (kg)','RIR','RPE','Durere (0–10)','Interval execuție (sec)','Pauză înregistrată (sec)','Observații']];
 const body=[['Data','Greutate (kg)','Talie (cm)','Piept (cm)','Șolduri (cm)','Braț (cm)','Coapsă (cm)','Observații']];
 for(const w of rows){const m=E.sessionMetrics(w);sessions.push([w.id,workoutDate(w),workoutTitle(w),w.status,duration(w),m.sets,m.reps,m.volume,w.notes||'',w.warmup?({bike:'Bicicletă',treadmill:'Bandă de alergare',elliptical:'Eliptică'}[w.warmup.machine]):null,w.warmup?.plannedSeconds??null,w.warmup?.elapsedSeconds??null,w.warmup?.distanceKm??null,w.warmup?(w.warmup.confirmedAt!=null?'Da':'Nu'):null]);for(const l of w.logs)sets.push([w.id,workoutDate(w),workoutTitle(w),l.id,l.exercise,l.name,w.items.findIndex(e=>e.key===l.slot)+1,l.number,l.kg,l.reps,l.kg*l.reps,l.rir??null,l.rpe??null,l.pain??null,l.workStartedAt!=null&&l.workEndedAt!=null?Math.max(0,Math.round((l.workEndedAt-l.workStartedAt)/1000)):null,l.restActual??null,l.notes||''])}
 for(const r of ms)body.push([r.date,...measurementFields.map(([k])=>r[k]??null),r.notes]);
 return [{name:'Antrenamente',rows:sessions},{name:'Serii',rows:sets},{name:'Măsurători',rows:body}];
}

const dayShift=(date,n)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const mean=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
export function overviewInsights(history,range={},now=Date.now()){
 const today=localDate(now),all=trainingRows(history),r=trainingRows(history,range),m=summary(r);
 const weekly=(days,offset=0)=>summary(trainingRows(history,{from:dayShift(today,-offset-days+1),to:dayShift(today,-offset)}));
 const logs=r.flatMap(w=>w.logs),valid=k=>logs.map(l=>l[k]).filter(x=>Number.isFinite(x)&&x>=0);
 const totalPlanned=r.reduce((n,w)=>n+w.items.reduce((a,e)=>a+e.sets,0),0);
 const days=new Map();for(const w of all){const date=workoutDate(w);days.set(date,(days.get(date)||0)+1)}
 const monday=bucket(today,'week'),first=dayShift(monday,-77);
 const heat=Array.from({length:84},(_,i)=>{const date=dayShift(first,i);return {date,count:date<=today?(days.get(date)||0):null}});
 const groups=groupSeries(trainingRows(history,{from:dayShift(today,-6),to:today}));
 const records=[],best=new Map();
 for(const w of all)for(const l of w.logs){
  if(!(l.kg>0))continue;
  const old=best.get(l.exercise)??0;
  if(l.kg>old){if(old>0&&within(workoutDate(w),range))records.push({exercise:l.exercise,name:l.name,kg:l.kg,previous:old,date:workoutDate(w)});best.set(l.exercise,l.kg)}
 }
 const stalls=[];
 for(const e of E.library){const points=exerciseSeries(all,e.id).slice(-3);
  if(points.length===3&&points[0].kg>0&&points.every(p=>p.kg===points[0].kg&&p.reps===points[0].reps)&&within(points[2].label,range))stalls.push(e.name)}
 return {current:m,week:weekly(7),priorWeek:weekly(7,7),month:weekly(30),priorMonth:weekly(30,30),heat,groups,
  completion:totalPlanned?Math.min(100,Math.round(100*m.sets/totalPlanned)):null,
  rest:mean(valid('restActual')),rir:mean(valid('rir')),rpe:mean(valid('rpe')),
  setsPerHour:m.seconds>0?m.sets*3600/m.seconds:null,records:records.slice(-12).reverse(),recordCount:records.length,stalls};
}
