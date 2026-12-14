import * as E from './engine.js';
import {programId,materialize,builtinExercise,recommendedTimers,recommendedPlans,workEstimate,warmupEstimateSeconds,validWorkoutMinutes,defaultWorkoutMinutes} from './programs.js';
import {bodyweightIds} from './catalog.js';
export const defaults={work:40,rest:90,transition:30,prepare:0,step:2.5};
export const labels={ready:'PREGĂTIT','warmup-ready':'PREGĂTIT',warmup:'ÎNCĂLZIRE', 'warmup-log':'FINAL ÎNCĂLZIRE','warmup-transition':'TRANZIȚIE',prepare:'PREGĂTIRE',work:'EXECUȚIE',untimed:'EXECUȚIE LIBERĂ',rest:'PAUZĂ',transition:'TRANZIȚIE',wait:'CONFIRMĂ SERIA',review:'FINALIZARE',complete:'FINALIZAT'};
export function create(program,now,id,standard={},configs={},template=null,exerciseSets={},options={}){
 const custom=programId(program);if(custom&&(!template||template.id!==program))throw Error('Program personalizat indisponibil.');
 const s=E.fresh(custom?'A':program,now,id);if(custom){s.program=program;s.programName=template.name;s.title=template.name;s.items=materialize(template,standard,!!options.smartTimers)}else s.items=(options.optimized?recommendedPlans[program].map((e,i)=>({...e,key:'slot'+i,skipped:false})):s.items).map(e=>builtinExercise(e,program,standard,configs,exerciseSets,!!options.smartTimers));if(validWorkoutMinutes(options.targetMinutes))s.targetMinutes=options.targetMinutes;if(options.smartTimers)s.smartTimers=true;if(options.manualFinish)s.manualFinish=true;s.flowVersion=2;s.pendingSet=null;s.draft=null;s.workStartedAt=null;return s;
}
export function migrate(s,now){
 if(!s||s.flowVersion===2)return s;
 s.flowVersion=2;s.pendingSet=null;s.draft=null;s.workStartedAt=null;s.pending=null;s.restLog=null;
 while(s.index<s.items.length&&(E.current(s).skipped||E.count(s)>=E.current(s).sets))s.index++;
 if(s.index>=s.items.length){s.finished=now;s.status=s.items.some(e=>e.skipped)?'partial':'completed';E.setPhase(s,'complete',null,now)}
 else E.setPhase(s,'ready',null,now);
 return s;
}
export function previousFor(s,e,history=[]){
 if(!e)return null;
 return s.logs.filter(l=>l.exercise===e.id).at(-1)??E.suggestion(history,e).last??null;
}
export function previous(s,history=[]){return previousFor(s,E.current(s),history)}
// Keep the pending set bound to its original slot; only the presentation follows the next exercise.
export function displayIndex(s){
 const p=s.pendingSet;
 return p?.lastOfExercise&&p.next<s.items.length?p.next:s.index;
}
export function previewExercise(s){
 if(!['ready','prepare','work','untimed'].includes(s.phase)||s.pendingSet)return null;
 return E.count(s)+1===E.current(s)?.sets?s.items[E.nextIndex(s)]??null:null;
}
export function canChangeExercise(s){
 if(!s||!['ready','prepare','work','untimed','rest','transition','wait','warmup-transition'].includes(s.phase)||needsConfirmation(s))return false;
 const i=displayIndex(s),e=s.items[i];return !!e&&!e.skipped&&E.count(s,i)<e.sets;
}
export function canDefer(s){
 if(!canChangeExercise(s))return false;
 return s.items.some((e,i)=>i>displayIndex(s)&&!e.skipped&&E.count(s,i)<e.sets);
}
function transitionDuration(s,next){
 return next>=s.items.length?0:(s.smartTimers?s.items[next].transition:E.current(s).transition);
}
export function newDraft(s,history=[]){
 const e=E.current(s),last=previous(s,history);
 return {kg:last?.kg??((bodyweightIds.includes(e.id)||e.id==='ex9')?0:''),reps:last?.reps??e.max,rir:'',rpe:'',pain:'',notes:''};
}
export const warmupMachines={bike:'Bicicletă',treadmill:'Bandă de alergare',elliptical:'Eliptică'};
export function canWarmup(s){return !!s&&s.phase==='ready'&&s.index===0&&!s.logs.length&&!s.warmup&&!s.items.some(e=>e.skipped)}
export function selectWarmup(s,machine,now){
 if(!(canWarmup(s)||s.phase==='warmup-ready')||!Object.hasOwn(warmupMachines,machine))throw Error('Alege aparatul înainte de pornire.');
 s.warmupMachine=machine;E.setPhase(s,'warmup-ready',null,now);return true;
}
export function skipWarmup(s,now){
 if(s.phase!=='warmup-ready')return false;
 delete s.warmupMachine;E.setPhase(s,'ready',null,now);return true;
}
export function startFreeWarmup(s,now){
 if(s.phase!=='warmup-ready'||!Object.hasOwn(warmupMachines,s.warmupMachine))throw Error('Alege aparatul.');
 s.warmup={machine:s.warmupMachine,plannedSeconds:null,startedAt:now,endedAt:null,elapsedSeconds:null,distanceKm:null,confirmedAt:null,pausedAt:null,pausedMillis:0};
 delete s.warmupMachine;E.setPhase(s,'warmup',null,now);return true;
}
export function warmupElapsedMs(s,now){
 const w=s.warmup;if(!w)return 0;
 if(w.elapsedSeconds!=null)return w.elapsedSeconds*1000;
 if(w.plannedSeconds!=null)return Math.max(0,Math.min(w.plannedSeconds*1000,w.plannedSeconds*1000-E.remaining(s.clock,now)));
 return Math.max(0,(w.pausedAt??now)-w.startedAt-(w.pausedMillis||0));
}
export function pauseFreeWarmup(s,now,onlyPause=false){
 if(s.phase!=='warmup'||s.warmup?.plannedSeconds!==null)return false;
 const w=s.warmup;if(w.pausedAt==null)w.pausedAt=Math.max(w.startedAt,now);else if(!onlyPause){w.pausedMillis+=Math.max(0,now-w.pausedAt);w.pausedAt=null}
 return true;
}
// Legacy timed sessions/backups from the previous release remain supported.
export function startWarmup(s,machine,minutes,now){
 if(!canWarmup(s))throw Error('Încălzirea este disponibilă înainte de prima serie.');
 const n=Number(minutes);if(!Object.hasOwn(warmupMachines,machine)||!Number.isInteger(n)||n<1||n>60)throw Error('Alege aparatul și o durată între 1 și 60 minute.');
 s.warmup={machine,plannedSeconds:n*60,startedAt:now,endedAt:null,elapsedSeconds:null,distanceKm:null,confirmedAt:null};
 E.setPhase(s,'warmup',n*60,now);return true;
}
export function finishWarmup(s,now){
 if(s.phase!=='warmup'||!s.warmup||s.warmup.plannedSeconds!=null&&!s.clock)return false;
 const w=s.warmup,elapsed=Math.min(31536000,Math.round(warmupElapsedMs(s,now)/1000));
 w.elapsedSeconds=elapsed;w.endedAt=Math.max(w.startedAt,w.plannedSeconds===null?now:Math.min(now,s.clock.end??now));if(w.plannedSeconds===null){delete w.pausedAt;delete w.pausedMillis}
 E.setPhase(s,'warmup-log',null,now);return true;
}
export function warmupDistance(value){
 if(value==null||typeof value==='string'&&!value.trim())return null;
 const n=Number(value);if(!Number.isFinite(n)||n<0||n>200)throw Error('Distanța trebuie să fie între 0 și 200 km.');
 return Number(n.toFixed(3));
}
export function confirmWarmup(s,distance,now,history=[]){
 if(s.phase!=='warmup-log'||!s.warmup||s.warmup.confirmedAt!=null)throw Error('Nu există încălzire de confirmat.');
 s.warmup.distanceKm=warmupDistance(distance);s.warmup.confirmedAt=now;
 const duration=E.current(s).transition;
 if(duration>0){E.setPhase(s,'warmup-transition',duration,now);return true}
 E.setPhase(s,'ready',null,now);return start(s,now,history);
}
export function finishWarmupTransition(s,now,history=[]){
 if(s.phase!=='warmup-transition'||s.warmup?.confirmedAt==null||s.pendingSet||s.index!==0||s.logs.length)return false;
 E.setPhase(s,'ready',null,now);return start(s,now,history);
}
export function startNextNow(s,now,history=[]){
 if(s.phase==='warmup-transition')return finishWarmupTransition(s,now,history);
 if(s.phase==='review'){
  if(s.pendingSet?.logId)return finishPending(s,now,history);
  s.finished=now;s.status=s.items.some(e=>e.skipped)?'partial':'completed';E.setPhase(s,'complete',null,now);return true;
 }
 if(!['rest','transition','wait'].includes(s.phase)||!s.pendingSet?.logId)throw Error('Confirmă mai întâi greutatea și repetările.');
 return finishPending(s,now,history);
}
export function applyTransition(s,seconds,now){
 if(!Number.isInteger(seconds)||seconds<0||seconds>1800)throw Error('Tranziție invalidă (0–1800 secunde).');
 for(let i=s.index;i<s.items.length;i++)s.items[i].transition=seconds;
 if(['transition','warmup-transition'].includes(s.phase)&&s.clock){const remaining=s.pendingSet?.next>=s.items.length?0:seconds;E.setPhase(s,s.phase,remaining,now,s.clock.end!==null)}
 return true;
}
export function start(s,now,history=[]){
 if(s.phase!=='ready')return false;
 if(E.current(s).prepare>0){E.setPhase(s,'prepare',E.current(s).prepare,now);return true}
 return startWork(s,now,history);
}
export function startWork(s,now,history=[]){
 if(!['ready','prepare'].includes(s.phase)||s.pendingSet)return false;
 const e=E.current(s);if(!e||E.count(s)>=e.sets)return false;
 s.workStartedAt=now;s.draft=newDraft(s,history);
 E.setPhase(s,e.work>0?'work':'untimed',e.work>0?e.work:null,now);
 return true;
}
export function finishWork(s,now){
 if(!['work','untimed'].includes(s.phase)||s.pendingSet)return false;
 const e=E.current(s),number=E.count(s)+1,lastOfExercise=number>=e.sets;
 const next=lastOfExercise?E.nextIndex(s):s.index;
 s.pendingSet={slot:e.key,number,exercise:e.id,startedAt:s.workStartedAt??now,endedAt:now,restStartedAt:now,logId:null,lastOfExercise,next};
 const duration=lastOfExercise?transitionDuration(s,next):e.rest;
 E.setPhase(s,lastOfExercise?'transition':'rest',duration,now);
 return true;
}
export function needsConfirmation(s){return !!s.pendingSet&&!s.pendingSet.logId;}
export function patchDraft(s,patch){
 if(!needsConfirmation(s))return false;
 s.draft={...s.draft,...patch};return true;
}
export function validateActual(input){
 const values=E.validateSetInput(input);
 values.kg=Number(values.kg.toFixed(4));for(const key of ['rir','rpe'])if(values[key]!=null)values[key]=Number(values[key].toFixed(2));
 if(input.pain===''||input.pain==null)values.pain=null;
 return values;
}
export function confirmSet(s,input,now,id,history=[]){
 if(!needsConfirmation(s)||!['rest','transition','wait'].includes(s.phase))throw Error('Nu există o serie de confirmat.');
 const p=s.pendingSet,e=E.current(s);if(p.slot!==e.key)throw Error('Seria nu corespunde exercițiului.');
 const values=validateActual(input);
 if(!id||s.logs.some(l=>l.id===id))throw Error('Identificator de serie duplicat.');
 const row={id,slot:p.slot,exercise:e.id,name:e.name,number:p.number,...values,timestamp:p.endedAt,confirmedAt:now,workStartedAt:p.startedAt,workEndedAt:p.endedAt,restActual:null};
 s.logs.push(row);p.logId=id;s.draft={...values};tick(s,now,history,true);return row;
}
export function finishPending(s,now,history=[]){
 const p=s.pendingSet;if(!p?.logId)return false;
 const l=s.logs.find(x=>x.id===p.logId);if(l&&s.phase!=='review')l.restActual=Math.max(0,Math.round((now-p.restStartedAt)/1000));
 const next=p.lastOfExercise?E.nextIndex(s):s.index;
 s.pendingSet=null;s.draft=null;s.workStartedAt=null;s.index=next;
 if(next>=s.items.length){s.finished=now;s.status=s.items.some(e=>e.skipped)?'partial':'completed';E.setPhase(s,'complete',null,now);return true}
 E.setPhase(s,'ready',null,now);
 if(E.current(s).prepare>0&&p.lastOfExercise)E.setPhase(s,'prepare',E.current(s).prepare,now);
 else startWork(s,now,history);
 return true;
}
export function tick(s,now,history=[],visible=true){
 let changed=false;
 for(let i=0;i<4;i++){
  if(s.phase==='review')return changed;
  if(s.manualFinish&&s.pendingSet?.logId&&s.pendingSet.lastOfExercise&&E.nextIndex(s)>=s.items.length){
   const l=s.logs.find(x=>x.id===s.pendingSet.logId);
   if(l)l.restActual=Math.max(0,Math.round((now-s.pendingSet.restStartedAt)/1000));
   E.setPhase(s,'review',null,now);return true;
  }
  if(s.phase==='wait'){if(!needsConfirmation(s)&&s.pendingSet&&visible){changed=finishPending(s,now,history)||changed;continue}return changed}
  if(!s.clock||s.clock.end===null||E.remaining(s.clock,now)>0)return changed;
  if(s.phase==='warmup'){finishWarmup(s,now);return true}
  if(s.phase==='warmup-transition'){if(!visible)return changed;return finishWarmupTransition(s,now,history)||changed}
  if(s.phase==='work'){const end=s.clock.end;finishWork(s,end);changed=true;continue}
  if(s.phase==='prepare'){if(!visible)return changed;startWork(s,now,history);return true}
  if(['rest','transition'].includes(s.phase)){
   if(needsConfirmation(s)){E.setPhase(s,'wait',null,now);return true}
   if(!visible)return changed;
   return finishPending(s,now,history)||changed;
  }
  return changed;
 }
 return changed;
}
export function pause(s,now,history=[],visible=true){
 if(s.phase==='warmup'&&s.warmup?.plannedSeconds===null)return pauseFreeWarmup(s,now);
 if(!s.clock)return false;const phase=s.phase;
 tick(s,now,history,visible);if(s.phase!==phase||!s.clock)return false;
 const t=s.clock;if(t.end===null)t.end=now+t.left;else{t.left=E.remaining(t,now);t.end=null}return true;
}
export function adjust(s,seconds,now,history=[]){
 if(!s.clock||s.phase==='warmup')return false;const t=s.clock,left=Math.max(0,E.remaining(t,now)+seconds*1000);t.total=Math.max(t.total,left);t.left=left;if(t.end!==null)t.end=now+left;tick(s,now,history,true);return true;
}
export function skipPhase(s,now,history=[]){
 if(s.phase==='warmup')return finishWarmup(s,now);
 if(['work','untimed'].includes(s.phase)){finishWork(s,now);tick(s,now,history,true);return true}
 if(s.phase==='prepare')return startWork(s,now,history);
 if(s.phase==='warmup-transition')return finishWarmupTransition(s,now,history);
 if(['rest','transition','wait'].includes(s.phase)){
  if(needsConfirmation(s)){E.setPhase(s,'wait',null,now);return true}
  return finishPending(s,now,history);
 }
 return false;
}
export function configure(s,values,index=s.index){
 const e=s.items[index];if(!e||s.phase==='complete')throw Error('Nu există exercițiu activ.');
 const minSets=Math.max(1,E.count(s,index)+(index===s.index?(needsConfirmation(s)?1:0)+(['work','untimed'].includes(s.phase)?1:0):1));
 for(const [k,min,max] of [['sets',minSets,30],['min',1,500],['max',1,500],['work',0,3600],['rest',0,1800],['transition',0,1800],['prepare',0,1800]]){
  const v=Number(values[k]);if(!Number.isInteger(v)||v<min||v>max)throw Error('Valoare invalidă: '+k);
 }
 if(Number(values.min)>Number(values.max))throw Error('Interval de repetări invalid.');
 const step=Number(values.step);if(!Number.isFinite(step)||step<0.25||step>100)throw Error('Pas de greutate invalid.');
 if(s.phase==='ready'&&E.count(s,index)>=Number(values.sets))throw Error('Păstrează cel puțin o serie rămasă.');
 for(const k of ['sets','min','max','work','rest','transition','prepare','step'])e[k]=Number(values[k]);
 if(s.pendingSet&&index===s.index){s.pendingSet.lastOfExercise=s.pendingSet.number>=e.sets;s.pendingSet.next=s.pendingSet.lastOfExercise?E.nextIndex(s):s.index;}
 return e;
}
function closePending(s,now){
 if(s.pendingSet?.logId){const l=s.logs.find(x=>x.id===s.pendingSet.logId);if(l)l.restActual=Math.max(0,Math.round((now-s.pendingSet.restStartedAt)/1000))}
 s.pendingSet=null;s.draft=null;s.workStartedAt=null;
}
function restartTransition(s,now){
 if(s.phase==='warmup-transition'){
  E.setPhase(s,'warmup-transition',E.current(s).transition,now);return;
 }
 const p=s.pendingSet;p.next=E.nextIndex(s);
 if(p.next>=s.items.length){
  if(!p.logId){E.setPhase(s,'wait',null,now);return}
  if(s.manualFinish){const l=s.logs.find(x=>x.id===p.logId);if(l)l.restActual=Math.max(0,Math.round((now-p.restStartedAt)/1000));E.setPhase(s,'review',null,now);return}
  finishPending(s,now);return;
 }
 E.setPhase(s,'transition',transitionDuration(s,p.next),now);
}
function nextAvailable(s,from){let i=from;while(i<s.items.length&&(s.items[i].skipped||E.count(s,i)>=s.items[i].sets))i++;return i}
function readyAfterChange(s,index,now){
 closePending(s,now);s.index=nextAvailable(s,index);
 if(s.index>=s.items.length){
  if(s.manualFinish){s.index=s.items.length-1;E.setPhase(s,'review',null,now)}
  else{s.finished=now;s.status=s.items.some(e=>e.skipped)?'partial':'completed';E.setPhase(s,'complete',null,now)}
 }else E.setPhase(s,'ready',null,now);
 return true;
}
export function deferExercise(s,now){
 if(!canDefer(s))throw Error('Nu există un alt exercițiu disponibil înaintea acestuia.');
 const i=displayIndex(s),upcoming=i!==s.index||s.phase==='warmup-transition';
 const [e]=s.items.splice(i,1);s.items.push(e);
 if(upcoming){restartTransition(s,now);return true}
 return readyAfterChange(s,i,now);
}
export function abandonExercise(s,now,history=[]){
 if(!canChangeExercise(s)||s.phase==='warmup-transition')throw Error('Confirmă seria înainte să sari exercițiul.');
 const i=displayIndex(s);s.items[i].skipped=true;
 if(i!==s.index){restartTransition(s,now);return true}
 return readyAfterChange(s,i+1,now);
}
function sessionExercise(s,exercise,standard){
 return {...exercise,...(s.smartTimers?recommendedTimers(exercise,standard):{...defaults,...standard}),skipped:false};
}
export function replace(s,replacement,now,standard={},history=[]){
 if(!canChangeExercise(s))throw Error('Confirmă seria înainte de înlocuire.');
 const known=E.library.find(e=>e.id===replacement?.id);
 if(!known)throw Error('Alege un exercițiu.');
 const i=displayIndex(s),old=s.items[i],done=E.count(s,i);
 if(known.id===old.id)throw Error('Alege un alt exercițiu.');
 if(done&&s.items.length>=60)throw Error('Maximum 60 exerciții în sesiune.');
 const e={...sessionExercise(s,known,standard),sets:old.sets-done,key:old.key};
 const upcoming=i!==s.index||s.phase==='warmup-transition';
 if(done){
  old.sets=done;
  e.key='swap'+now+'-'+s.items.length;
  if(s.items.some(x=>x.key===e.key))throw Error('Identificator de exercițiu duplicat.');
  s.items.splice(i+1,0,e);
 }else s.items[i]=e;
 if(upcoming){restartTransition(s,now);return true}
 return readyAfterChange(s,done?i+1:i,now);
}
export function appendExercise(s,exerciseId,sets,key,now,standard={}){
 if(!s||s.status!=='active'||s.phase==='complete')throw Error('Nu există antrenament activ.');
 const e=E.library.find(x=>x.id===exerciseId);
 if(!e||!Number.isInteger(sets)||sets<1||sets>30||!key||!/^[A-Za-z0-9_-]{1,100}$/.test(key)||s.items.some(x=>x.key===key)||s.items.length>=60)throw Error('Exercițiu sau număr de serii invalid (maximum 60 exerciții).');
 s.items.push({...sessionExercise(s,e,standard),sets,key});
 if(s.pendingSet?.lastOfExercise){
  const next=E.nextIndex(s);
  if(s.pendingSet.next!==next||s.phase==='review')restartTransition(s,now);
 }else if(s.phase==='review'){s.index=s.items.length-1;E.setPhase(s,'ready',null,now)}
 return true;
}
export function editSet(s,id,input){
 const l=s.logs.find(x=>x.id===id);if(!l)throw Error('Seria nu există.');
 Object.assign(l,validateActual(input));return l;
}

// Pure live forecast: no timer mutations, no automatic exercise removals.
export function remainingWorkoutSeconds(s,now){
 if(!s||['review','complete'].includes(s.phase))return 0;
 const p=s.pendingSet,clock=s.clock?Math.ceil(E.remaining(s.clock,now)/1000):0;
 const rows=s.items.map((e,i)=>({e,i,left:Math.max(0,e.sets-E.count(s,i)-(p?.slot===e.key&&!p.logId?1:0))}))
  .filter(x=>x.i>=s.index&&!x.e.skipped&&x.left>0);
 let seconds=0;
 const cardio=['warmup-ready','warmup','warmup-log'].includes(s.phase);
 if(cardio){
  if(s.phase==='warmup-ready')seconds+=warmupEstimateSeconds;
  if(s.phase==='warmup')seconds+=s.warmup?.plannedSeconds!=null?clock:Math.max(0,warmupEstimateSeconds-warmupElapsedMs(s,now)/1000);
  seconds+=rows[0]?.e.transition??0;
 }else if(s.phase==='warmup-transition'||p)seconds+=clock;
 for(let j=0;j<rows.length;j++){
  const {e,i,left}=rows[j],current=i===s.index;
  seconds+=left*workEstimate(e)+Math.max(0,left-1)*e.rest;
  if(j>0)seconds+=s.smartTimers?e.transition:rows[j-1].e.transition;
  if(current&&!cardio){
   if(s.phase==='prepare')seconds+=clock;
   else if(s.phase==='work')seconds+=clock-workEstimate(e);
   else if(s.phase==='untimed')seconds+=Math.max(0,workEstimate(e)-(now-(s.workStartedAt??now))/1000)-workEstimate(e);
   else if(!p)seconds+=e.prepare;
  }else seconds+=e.prepare;
 }
 return Math.max(0,Math.ceil(seconds));
}
export function timeBudget(s,now){
 const target=(validWorkoutMinutes(s.targetMinutes)?s.targetMinutes:defaultWorkoutMinutes)*60;
 const elapsed=Math.max(0,Math.floor((now-s.start)/1000));
 const remaining=remainingWorkoutSeconds(s,now);
 return {target,elapsed,remaining,total:elapsed+remaining,finishAt:now+remaining*1000,over:elapsed+remaining>target};
}

export function restoreFocus(session,minutes,now=Date.now()){
 const s=migrate(session,now);
 if(s?.status==='active'){s.manualFinish=true;if(!s.targetMinutes)s.targetMinutes=validWorkoutMinutes(minutes)?minutes:defaultWorkoutMinutes}
 return s;
}
