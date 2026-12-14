import {digest} from './security.js';
import {ACTIVITY_MAP} from '../public/activity-met.js';
import {metres} from '../public/gps.js';
export const RULE_VERSION='integrity-v1';
export const LOCATION_TTL=30*86400000,EVENT_TTL=90*86400000;
export const KINDS=new Set(['gym','sport']);
export const EVENTS=new Set(['start','phase','set','pause','resume','finish','adjust','skip','cancel','handoff']);
const PHASES=new Set(['ready','warmup-ready','warmup','warmup-log','warmup-transition','prepare','work','untimed','rest','transition','wait','log','review','complete']);
export const validId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
export const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const finite=v=>typeof v==='number'&&Number.isFinite(v);
export function normalizeEvent(e){
 if(!e||!uuid(e.eventId)||!KINDS.has(e.kind)||!validId(e.activityId)||!EVENTS.has(e.type)||!Number.isSafeInteger(e.at)||e.at<0||e.at>8640000000000000)throw Error('Eveniment invalid.');
 const data={};if(e.type==='phase'){if(e.kind!=='gym'||!PHASES.has(e.phase))throw Error('Etapă invalidă.');data.phase=e.phase}
 if(e.type==='set'){if(e.kind!=='gym'||!validId(e.setId))throw Error('Serie invalidă.');data.setId=e.setId}
 if(e.type==='adjust'){if(e.kind!=='gym'||!Number.isInteger(e.seconds)||Math.abs(e.seconds)>120)throw Error('Ajustare invalidă.');data.seconds=e.seconds}
 return {eventId:e.eventId,kind:e.kind,activityId:e.activityId,type:e.type,at:e.at,data};
}
export function normalizeLocation(v,now=Date.now()){
 if(!v||v.consent!==true||!KINDS.has(v.kind)||!validId(v.activityId)||!['start','finish'].includes(v.endpoint)||!finite(v.lat)||Math.abs(v.lat)>90||!finite(v.lon)||Math.abs(v.lon)>180||!finite(v.accuracy)||v.accuracy<0||v.accuracy>1000||!Number.isSafeInteger(v.at)||Math.abs(now-v.at)>120000)throw Error('Localizare invalidă sau acord lipsă.');
 return {kind:v.kind,activityId:v.activityId,endpoint:v.endpoint,lat:Math.round(v.lat*1000)/1000,lon:Math.round(v.lon*1000)/1000,accuracy:Math.max(100,Math.ceil(v.accuracy/50)*50),at:v.at};
}
export function fingerprint(kind,r){
 const v=kind==='gym'?{start:r.start,end:r.finished??null,status:r.status,date:r.journalDate??null,program:r.program,durationSeconds:r.durationSeconds??null,sets:(r.logs||[]).map(l=>[l.id,l.exercise,l.slot,l.number,l.kg,l.reps,l.workStartedAt??null,l.workEndedAt??null,l.confirmedAt??null,l.restActual??null]),warmup:r.warmup?[r.warmup.machine,r.warmup.startedAt,r.warmup.endedAt,r.warmup.elapsedSeconds,r.warmup.distanceKm??null,r.warmup.confirmedAt??null]:null}: {activity:r.activity,variant:r.variant,date:r.date,source:r.source,start:r.startedAt,end:r.finishedAt,active:r.activeSeconds,total:r.totalSeconds,distance:r.distanceKm,distanceSource:r.distanceSource,external:r.externalKcal,externalKind:r.externalKind,externalSource:r.externalSource,gps:r.gpsStatus,gpsMetrics:r.gpsMetrics,power:r.powerW,elevation:r.elevationM,pool:r.poolLengthM,laps:r.laps,score:r.score,rpe:r.rpe};
 return digest(JSON.stringify({...v,...(r.closedReason?{closedReason:r.closedReason}:{}),...(r.recordedTiming?{recordedTiming:r.recordedTiming}:{})}));
}
export function interval(kind,r){const start=kind==='gym'?r.start:r.startedAt,end=kind==='gym'?r.finished:r.finishedAt;return finite(start)&&finite(end)&&end>start?{start,end}:null}
const overlapSeconds=(a,b)=>a&&b?Math.max(0,Math.min(a.end,b.end)-Math.max(a.start,b.start))/1000:0;
export function assess({kind,record:r,events=[],locations=[],others=[],revision=null,now=Date.now()}){
 const flags=new Map(),add=(code,severity,message,count=1)=>{const prev=flags.get(code);flags.set(code,{code,severity,message,count:count+(prev?.count||0)})};
 const span=interval(kind,r),elapsed=span?(span.end-span.start)/1000:null,active=kind==='sport'?r.activeSeconds:null;
 if(r.recordedTiming)add('corrected_sport_time','review','Durata sportivă a fost corectată în jurnal; intervalul GPS și marcajele originale rămân neschimbate.');
 if(r.closedReason)add('auto_closed','review','Sesiune închisă automat după două ore offline sau fără activitate a aplicației. Verifică durata.');
 if(kind==='gym'&&elapsed!=null&&finite(r.durationSeconds)&&Math.abs(r.durationSeconds-elapsed)>Math.max(60,elapsed*.2))add('journal_duration','review','Durata editată în jurnal diferă de intervalul cronologic.');
 if(!span&&!(kind==='sport'&&r.source==='manual'))add('missing_interval','info','Intervalul real de timp lipsește.');
 if(span&&span.end>now+5*60000)add('future_time','review','Activitatea se termină în viitor.');
 if(elapsed!=null&&elapsed>6*3600)add('long_duration','review','Sesiune mai lungă de 6 ore; poate fi validă, necesită context.');
 if(kind==='sport'&&r.source==='manual')add('manual','info','Activitate declarată manual, fără cronometrare confirmată.');
 if(revision?.changes_count>0)add('edited','review','Datele relevante au fost modificate după prima salvare finală.',Number(revision.changes_count));
 const timely=e=>Math.abs(e.receivedAt-e.at)<=120000;
 const starts=events.filter(e=>e.type==='start'),finishes=events.filter(e=>e.type==='finish'),matchingStart=span&&starts.find(e=>timely(e)&&Math.abs(e.at-span.start)<=15000),matchingFinish=span&&finishes.find(e=>timely(e)&&Math.abs(e.at-span.end)<=15000);
 if(!matchingStart||!matchingFinish)add('missing_live_evidence','info','Lipsesc marcajele start/final primite aproape în timp real; posibil offline sau istoric vechi.');
 if(events.some(e=>Math.abs(e.receivedAt-e.at)>120000))add('delayed_event','info','Evenimente întârziate sau ceas diferit; conexiunea slabă poate explica.');
 if(new Set(events.map(e=>e.sessionTag)).size>1)add('multiple_sessions','info','Mai multe sesiuni de autentificare; poate fi o reluare legitimă.');
 if(matchingStart&&matchingFinish&&Math.abs((matchingFinish.receivedAt-matchingStart.receivedAt)-(matchingFinish.at-matchingStart.at))>180000)add('receipt_time_mismatch','review','Intervalul între recepțiile serverului diferă de cronometru.');
 if(starts.length>1||finishes.length>1)add('repeated_endpoint','review','Mai multe marcaje distincte de început sau final.');
 if(events.some(e=>e.type==='cancel')&&finishes.length)add('cancel_finish','review','Există și anulare, și finalizare pentru același identificator.');
 const adjustments=events.filter(e=>e.type==='adjust'||e.type==='skip');if(adjustments.length)add('timer_changes','info','Cronometrul a fost ajustat sau etapa sărită.',adjustments.length);
 for(const other of others){if(other.kind===kind&&other.record.id===r.id)continue;const ov=overlapSeconds(span,interval(other.kind,other.record));if(ov>=60)add('overlap','review','Sesiuni ale aceluiași cont se suprapun cu cel puțin un minut.');if(span&&interval(other.kind,other.record)?.start===span.start&&interval(other.kind,other.record)?.end===span.end)add('duplicate_interval','review','Altă activitate are exact același interval.');if(kind==='sport'&&other.kind==='sport'&&r.source==='manual'&&other.record.source==='manual'&&r.date===other.record.date&&r.activity===other.record.activity&&r.activeSeconds===other.record.activeSeconds&&r.distanceKm===other.record.distanceKm)add('similar_manual','info','Altă activitate manuală are aceleași valori; poate fi repetată legitim.')}
 if(kind==='gym'){
  const logs=r.logs||[],ordered=logs.filter(l=>finite(l.workStartedAt)&&finite(l.workEndedAt)).sort((a,b)=>a.workStartedAt-b.workStartedAt);let lastEnd=0,lastConfirmed=null,work=0,previous=null;
  for(const l of ordered){
   const seconds=(l.workEndedAt-l.workStartedAt)/1000;
   if(seconds<0||span&&(l.workStartedAt<span.start||l.workEndedAt>span.end))add('set_time','review','Interval de execuție inversat sau în afara sesiunii.');
   if(l.workStartedAt<lastEnd-1000)add('set_overlap','review','Intervalele de execuție ale seriilor se suprapun.');
   lastEnd=Math.max(lastEnd,l.workEndedAt);work+=Math.max(0,seconds);
   if(l.reps>=5&&seconds>0&&seconds/l.reps<.25||l.reps>=5&&seconds===0)add('fast_reps','review','Ritm foarte rapid pentru o serie; poate fi execuție introdusă retrospectiv.');
   if(seconds>20*60)add('long_set','review','O serie are peste 20 minute de execuție.');
   if(finite(l.confirmedAt)&&l.confirmedAt<l.workEndedAt)add('confirm_before_end','review','Confirmare înainte de terminarea seriei.');
   if(finite(lastConfirmed)&&finite(l.confirmedAt)&&Math.abs(l.confirmedAt-lastConfirmed)<500)add('rapid_confirm','review','Confirmări succesive la mai puțin de 0,5 secunde.');
   if(finite(l.confirmedAt))lastConfirmed=l.confirmedAt;
   if(previous&&finite(previous.restActual)&&l.workStartedAt>=previous.workEndedAt&&previous.restActual>(l.workStartedAt-previous.workEndedAt)/1000+5)add('rest_mismatch','review','Pauza declarată depășește intervalul dintre serii.');
   previous=l;
   if(l.restActual!=null&&l.restActual<5&&l.reps>=5)add('short_rest','info','Pauză sub 5 secunde; poate fi circuit sau superset.');
   if(l.kg>500||l.reps>200)add('extreme_set','review','Greutate sau repetări foarte mari; verifică unitățile și exercițiul.');
  }
  if(ordered.length!==logs.length)add('missing_set_times','info','Unele serii nu au timpi de execuție.');
  if(elapsed!=null&&work>elapsed+2)add('work_exceeds_total','review','Timpul însumat al execuțiilor depășește durata sesiunii.');
  const observed=new Set(events.filter(e=>e.type==='set'&&timely(e)).map(e=>e.data?.setId));
  if(logs.length&&logs.some(l=>!observed.has(l.id)))add('missing_set_evidence','info','Nu toate seriile au confirmare transmisă aproape în timp real.');
  const w=r.warmup,limit={treadmill:45,bike:100,elliptical:60}[w?.machine];if(w&&limit&&w.elapsedSeconds>0&&w.distanceKm!=null&&w.distanceKm*3600/w.elapsedSeconds>limit)add('warmup_speed','review','Viteza raportată la încălzire este neobișnuită.');
  if(!logs.length&&!r.warmup)add('empty_workout','info','Sesiune fără serii și fără încălzire.');
 }else{
  if(r.externalKcal!=null)add('external_kcal','info','Caloriile provin dintr-o valoare declarată; nu sunt măsurate de GYM.');
  if(r.gpsStatus==='partial'||r.gpsStatus==='unavailable')add('gps_partial','info','GPS parțial sau indisponibil; distanța poate fi completată manual.');
  const limit=ACTIVITY_MAP[r.activity]?.maxKmh;
  if(r.distanceKm!=null&&active>0&&limit&&r.distanceKm*3600/active>limit)add('speed','review','Viteza medie este neobișnuită pentru disciplina aleasă.');
  if(r.gpsMetrics?.rejected>0)add('gps_jump','review','Există segmente GPS cu salturi neobișnuite.');
  if(r.distanceSource==='gps'&&r.gpsMetrics?.coveredSeconds<active*.8)add('gps_coverage','info','GPS acoperă sub 80% din durata activă.');
  if(r.externalKcal!=null&&active>0&&r.externalKcal/(active/3600)>2500)add('kcal_rate','review','Valoare calorică declarată neobișnuit de mare pe oră.');
  if(r.source==='timer'&&matchingStart&&matchingFinish){
   let last=matchingStart.at,running=true,total=0;
   for(const e of events.filter(e=>['pause','resume'].includes(e.type)&&e.at>=matchingStart.at&&e.at<=matchingFinish.at).sort((a,b)=>a.at-b.at)){
    if(e.type==='pause'&&running){total+=e.at-last;running=false}
    else if(e.type==='resume'&&!running){last=e.at;running=true}
    else add('pause_order','review','Secvență pauză/reluare inconsistentă.');
   }
   if(running)total+=matchingFinish.at-last;
   if(Math.abs(total/1000-active)>Math.max(15,active*.1))add('timer_mismatch','review','Durata activă nu corespunde evenimentelor de pauză/reluare disponibile.');
  }
 }
 const loc=locations.filter(l=>now-l.receivedAt<LOCATION_TTL),ls=loc.find(l=>l.endpoint==='start'),lf=loc.find(l=>l.endpoint==='finish');
 if(ls&&lf&&kind==='gym'&&metres(ls,lf)>Math.max(1000,ls.accuracy+lf.accuracy+400))add('gym_location_change','review','Pozițiile aproximative de la început și final diferă semnificativ.');
 if(ls&&lf&&kind==='sport'&&span&&ACTIVITY_MAP[r.activity]?.gps&&metres(ls,lf)/1000*3600/(elapsed||1)>ACTIVITY_MAP[r.activity].maxKmh*1.3)add('endpoint_speed','review','Deplasarea minimă dintre punctele de început/final este neobișnuită.');
 const reasons=[...flags.values()],live=!!(matchingStart&&matchingFinish),needsReview=reasons.some(f=>f.severity==='review'),coverage=kind==='gym'?(r.logs||[]).every(l=>events.some(e=>e.type==='set'&&e.data?.setId===l.id&&timely(e))):true;
 // Never call a browser event proof of physical effort. Human approval is separate.
 return {version:RULE_VERSION,status:needsReview?'needs_review':live&&coverage?'recorded':'unverified',flags:reasons,evidence:{eventCount:events.length,liveStart:!!matchingStart,liveFinish:!!matchingFinish,locationCount:loc.length,sessionCount:new Set(events.map(e=>e.sessionTag)).size},elapsedSeconds:elapsed};
}

export function measurementSignals(weights=[],composition=[]){
 const flags=[];
 const ordered=[...weights].filter(x=>finite(x.weight)&&x.weight>0).sort((a,b)=>a.date.localeCompare(b.date));
 for(let n=1;n<ordered.length;n++){const a=ordered[n-1],b=ordered[n],days=(Date.parse(b.date)-Date.parse(a.date))/86400000;if(days>0&&days<=7&&Math.abs(b.weight-a.weight)/a.weight>.05)flags.push({code:'weight_change',date:b.date,message:'Diferență de peste 5% în maximum 7 zile; verifică unitatea, hidratarea și condițiile de măsurare.'})}
 const groups=new Map();for(const r of composition){if(!groups.has(r.method))groups.set(r.method,[]);groups.get(r.method).push(r)}
 for(const rows of groups.values()){rows.sort((a,b)=>a.date.localeCompare(b.date));for(let n=1;n<rows.length;n++){const a=rows[n-1],b=rows[n],days=(Date.parse(b.date)-Date.parse(a.date))/86400000;if(days>0&&days<=7&&(finite(a.muscleKg)&&finite(b.muscleKg)&&Math.abs(b.muscleKg-a.muscleKg)>3||finite(a.fatPercent)&&finite(b.fatPercent)&&Math.abs(b.fatPercent-a.fatPercent)>5))flags.push({code:'composition_change',date:b.date,message:'Diferență mare între măsurători cu aceeași metodă; verifică aparatul și condițiile, nu presupune modificare reală a mușchilor.'})}}
 return flags.slice(-100);
}
