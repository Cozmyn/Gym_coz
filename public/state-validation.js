import * as E from './engine.js';
import * as F from './focus-engine.js';
import {validProgramId,normalizeProgram,validSetKey,validSetCount,validWorkoutMinutes} from './programs.js';
import {normalizeMeasurement,measurementFields} from './analytics.js';
export class BadInput extends Error{constructor(message,status=400){super(message);this.status=status}}
const fail=m=>{throw new BadInput(m)};
const object=(x)=>x&&typeof x==='object'&&!Array.isArray(x);
const string=(v,n)=>typeof v==='string'&&v.length<=n;
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const number=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const epoch=v=>int(v,0,4102444800000);
const optional=(v,fn)=>v==null||fn(v);
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>='1970-01-01'&&v<='2100-12-31'&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const library=new Map(E.library.map(e=>[e.id,e]));
function timerFields(v){return object(v)&&int(v.work,0,3600)&&int(v.rest,0,1800)&&int(v.transition,0,1800)&&int(v.prepare,0,1800)&&number(v.step,.25,100)}
function targets(v){return int(v.sets,1,30)&&int(v.min,1,500)&&int(v.max,v.min,500)}
function validActual(l){return number(l.kg,0,2000)&&int(l.reps,1,500)&&optional(l.rir,v=>number(v,0,10))&&optional(l.rpe,v=>number(v,0,10))&&optional(l.pain,v=>int(v,0,10))&&string(l.notes??'',1000)}
function validateWorkout(w,active){
 if(!object(w)||!id(w.id)||!validProgramId(w.program)||!optional(w.programName,v=>string(v,80))||!epoch(w.start)||!optional(w.finished,epoch)||!optional(w.title,v=>string(v,120))||!optional(w.notes,v=>string(v,3000))||!optional(w.journalDate,date)||!optional(w.durationSeconds,v=>int(v,0,31536000))||!optional(w.archived,v=>typeof v==='boolean')||!optional(w.closedReason,v=>!active&&w.status==='partial'&&['offline_timeout','inactive_timeout'].includes(v))||!Array.isArray(w.items)||!w.items.length||w.items.length>60||!Array.isArray(w.logs)||w.logs.length>1800)fail('Sesiune invalidă.');
 if(active?w.status!=='active'||w.finished!=null||w.archived===true:!['completed','partial'].includes(w.status)||w.finished==null||w.finished<w.start)fail('Starea sesiunii este invalidă.');
 const slots=new Map();
 for(const e of w.items){const known=library.get(e?.id);if(!object(e)||!known||e.name!==known.name||!id(e.key)||slots.has(e.key)||!timerFields(e)||!targets(e)||typeof e.skipped!=='boolean'||!string(e.muscles,120)||!string(e.equipment,120)||!string(e.ro,120)||!string(e.pose,40)||typeof e.perSide!=='boolean')fail('Exercițiu invalid.');slots.set(e.key,e)}
 const setIds=new Set(),numbers=new Set();
 for(const l of w.logs){
  const e=slots.get(l?.slot);
  if(!object(l)||!id(l.id)||setIds.has(l.id)||!e||l.exercise!==e.id||l.name!==e.name||!int(l.number,1,30)||numbers.has(l.slot+':'+l.number)||!validActual(l)||!epoch(l.timestamp)||!optional(l.confirmedAt,epoch)||!optional(l.workStartedAt,epoch)||!optional(l.workEndedAt,epoch)||!optional(l.restActual,v=>int(v,0,31536000)))fail('Serie invalidă.');
  setIds.add(l.id);numbers.add(l.slot+':'+l.number)
 }
 const warm=w.warmup,free=warm?.plannedSeconds===null;
 if(warm!=null){
  if(!object(warm)||!Object.hasOwn(F.warmupMachines,warm.machine)||(!free&&(!int(warm.plannedSeconds,60,3600)||warm.plannedSeconds%60!==0))||!epoch(warm.startedAt)||warm.startedAt<w.start||!optional(warm.endedAt,v=>epoch(v)&&v>=warm.startedAt)||!optional(warm.elapsedSeconds,v=>int(v,0,free?31536000:warm.plannedSeconds))||!optional(warm.distanceKm,v=>number(v,0,200))||!optional(warm.confirmedAt,v=>epoch(v)&&warm.endedAt!=null&&v>=warm.endedAt)||(warm.endedAt==null)!==(warm.elapsedSeconds==null)||(!active&&(warm.endedAt==null||w.status==='completed'&&warm.confirmedAt==null)))fail('Încălzire invalidă.');
  if(active&&w.phase==='warmup'){
   if(warm.endedAt!=null||warm.confirmedAt!=null||warm.distanceKm!=null)fail('Starea încălzirii este invalidă.');
   if(free){if(w.clock!=null||!int(warm.pausedMillis,0,31536000000)||!optional(warm.pausedAt,v=>epoch(v)&&v>=warm.startedAt))fail('Cronometru cardio invalid.')}
   else if(!w.clock||w.clock.total!==warm.plannedSeconds*1000||w.clock.left>w.clock.total)fail('Cronometru cardio invalid.');
  }
  if(active&&w.phase==='warmup-log'&&(warm.endedAt==null||warm.confirmedAt!=null||w.clock!=null)||active&&!['warmup','warmup-log'].includes(w.phase)&&warm.confirmedAt==null)fail('Starea încălzirii este invalidă.');
 }
 if(active&&w.phase==='warmup-ready'&&(warm!=null||!Object.hasOwn(F.warmupMachines,w.warmupMachine)||w.index!==0||w.logs.length||w.pendingSet||w.draft||w.clock!=null))fail('Selecție cardio invalidă.');
 if(active&&['warmup','warmup-log'].includes(w.phase)&&(!warm||w.index!==0||w.logs.length||w.pendingSet||w.draft))fail('Încălzire activă invalidă.');
 if(active&&w.phase==='warmup-transition'&&(!warm||warm.confirmedAt==null||w.index!==0||w.logs.length||w.pendingSet||w.draft||!w.clock))fail('Tranziție după încălzire invalidă.');
 if(active){
  if(!int(w.index,0,w.items.length-1)||!['ready','warmup-ready','warmup','warmup-log','warmup-transition','prepare','work','untimed','rest','transition','wait','review','log'].includes(w.phase)||!epoch(w.phaseAt)||!optional(w.workStartedAt,epoch))fail('Cronometru invalid.');
  if(!optional(w.targetMinutes,validWorkoutMinutes))fail('Durată țintă invalidă.');
  if(!optional(w.manualFinish,v=>typeof v==='boolean')||!optional(w.smartTimers,v=>typeof v==='boolean'))fail('Setări sesiune invalide.');
  if(w.phase==='review'&&(!w.manualFinish||w.clock!=null||w.pendingSet&&!w.pendingSet.logId))fail('Finalizare invalidă.');
  if(w.clock!=null&&(!object(w.clock)||!number(w.clock.total,0,86400000)||!number(w.clock.left,0,86400000)||!optional(w.clock.end,epoch)))fail('Cronometru invalid.');
  if(w.pendingSet!=null){const p=w.pendingSet;if(!object(p)||p.slot!==w.items[w.index].key||p.exercise!==w.items[w.index].id||!int(p.number,1,30)||!epoch(p.startedAt)||!epoch(p.endedAt)||!epoch(p.restStartedAt)||!optional(p.logId,v=>id(v)&&setIds.has(v))||typeof p.lastOfExercise!=='boolean'||!int(p.next,0,w.items.length))fail('Confirmare invalidă.')}
  if(w.draft!=null){const d=w.draft;if(!object(d)||!['kg','reps','rir','rpe','pain','notes'].every(k=>d[k]==null||typeof d[k]==='number'&&Number.isFinite(d[k])||string(d[k],1000)))fail('Valori provizorii invalide.')}
 }
}
export function emptyState(){return {session:null,history:[],prefs:{sound:true,voice:false,vibrate:true,wake:true,theme:'dark'},standard:{...F.defaults},configs:{},exerciseSets:{},programs:[],measurements:[]}}
export function validateState(s){
 if(!object(s)||!Array.isArray(s.history)||s.history.length>10000||!timerFields(s.standard)||!object(s.prefs)||!['sound','voice','vibrate','wake'].every(k=>typeof s.prefs[k]==='boolean')||!optional(s.prefs.energyWeightKg,v=>number(v,1,500))||!optional(s.prefs.workoutMinutes,validWorkoutMinutes)||!optional(s.prefs.theme,v=>v==='dark'||v==='light')||!object(s.configs)||Object.keys(s.configs).length>100)fail('Date de sincronizare invalide.');
 for(const [k,v] of Object.entries(s.configs))if(!/^[AB]:ex(?:[0-9]|[1-4][0-9])$/.test(k)||!timerFields(v)||!targets(v))fail('Setări exercițiu invalide.');
 if(s.exerciseSets!==undefined){if(!object(s.exerciseSets)||Object.keys(s.exerciseSets).length>100||Object.entries(s.exerciseSets).some(([k,n])=>!validSetKey(k)||!validSetCount(n)))fail('Număr de serii invalid.');}
 if(s.programs!==undefined){if(!Array.isArray(s.programs)||s.programs.length>100)fail('Programe invalide.');const programIds=new Set();for(const p of s.programs){let clean;try{clean=normalizeProgram(p)}catch(e){fail(e.message)}if(programIds.has(clean.id))fail('Program duplicat.');programIds.add(clean.id)}}
 if(s.measurements!==undefined){if(!Array.isArray(s.measurements)||s.measurements.length>5000)fail('Măsurători invalide.');const ids=new Set(),dates=new Set();for(const m of s.measurements){let clean;try{clean=normalizeMeasurement(m)}catch(e){fail(e.message)}if(ids.has(clean.id)||dates.has(clean.date)||measurementFields.some(([k])=>m[k]!==clean[k]))fail('Măsurătoare duplicată sau invalidă.');ids.add(clean.id);dates.add(clean.date)}}
 const ids=new Set();
 for(const w of s.history){validateWorkout(w,false);if(ids.has(w.id))fail('Sesiune duplicată.');ids.add(w.id)}
 if(s.session!=null){validateWorkout(s.session,true);if(ids.has(s.session.id))fail('Sesiune activă duplicată.')}
 return s;
}
export function validateAccount(body,signup=false){
 const email=typeof body?.email==='string'?body.email.trim().toLowerCase():'',password=body?.password;
 if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=='string'||password.length<1||password.length>128||signup&&password.length<12)fail(signup?'Adresă e-mail validă și parolă de minimum 12 caractere.':'Date de autentificare invalide.');
 return {email,password};
}
export function revision(v){if(!int(v,0,Number.MAX_SAFE_INTEGER-1))fail('Revizie invalidă.');return v}

export function loadState(old) {
  const fresh = emptyState();
  if (!old) return fresh;
  old = structuredClone(old);
  return {
    ...fresh,
    ...old,
    prefs: { ...fresh.prefs, ...old.prefs },
    standard: { ...F.defaults, ...old.standard },
    configs: Object.fromEntries(
      Object.entries(old.configs || {}).map(([k, v]) => [k, { ...F.defaults, ...v }]),
    ),
  };
}
