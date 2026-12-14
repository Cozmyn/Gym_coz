import * as E from './engine.js';
export const timerDefaults={work:40,rest:90,transition:30,prepare:0,step:2.5};
export const timerKeys=['work','rest','transition','prepare','step'];
export const targetKeys=['sets','min','max'];
export const programId=v=>typeof v==='string'&&/^p-[A-Za-z0-9_-]{1,90}$/.test(v);
export const validProgramId=v=>v==='A'||v==='B'||programId(v);
export const exerciseById=id=>E.library.find(e=>e.id===id);
// New A/B defaults for new UI sessions; E.plans is retained for legacy engine
// consumers, stored settings and historical snapshots.
const planItem=(id,sets,min,max)=>({...exerciseById(id),sets,...(min==null?{}:{min,max})});
export const recommendedPlans={
 A:[planItem('ex2',2),planItem('ex1',3),planItem('ex0',2),planItem('ex3',2),planItem('ex19',2,12,15),planItem('ex9',2,15,20),planItem('ex5',2)],
 B:[planItem('ex6',3),planItem('ex7',2),planItem('ex4',2),planItem('ex3',2),planItem('ex19',2,12,15),planItem('ex9',2,15,20),planItem('ex10',2)]
};
export const defaultWorkoutMinutes=50;
export const warmupEstimateSeconds=600;
export const validWorkoutMinutes=n=>Number.isInteger(n)&&n>=30&&n<=120;
export const workEstimate=e=>e.work>0?e.work:e.perSide?60:e.id==='ex9'?50:45;
// Library defaults affect new slots only. Built-in overrides are program-specific.
export const validSetCount=n=>Number.isInteger(n)&&n>=1&&n<=30;
export function validSetKey(key){
 if(typeof key!=='string')return false;
 if(/^ex(?:[0-9]|[1-4][0-9])$/.test(key))return !!exerciseById(key);
 const m=/^([AB]):(ex(?:[0-9]|[1-4][0-9]))$/.exec(key);
 return !!m&&[...E.plans[m[1]],...recommendedPlans[m[1]]].some(e=>e.id===m[2]);
}
export function librarySets(id,overrides={}){const e=exerciseById(id);if(!e)throw Error('Exercițiu necunoscut.');return validSetCount(overrides[id])?overrides[id]:e.sets}
export function withSetCount(overrides,key,count){
 if(!validSetKey(key)||!validSetCount(count))throw Error('Numărul de serii trebuie să fie între 1 și 30.');
 return {...overrides,[key]:count};
}
// Smart defaults apply only to inherited, unchanged account defaults.
export function recommendedTimers(e,standard={}){
 const equipment=(e.equipment||'').toLowerCase(),name=e.name||'';
 const heavy=/deadlift|romanian deadlift|barbell squat/i.test(name);
 const isolation=/curl|extension|raise|fly|pushdown|face pull/i.test(name);
 const core=/pallof|dead bug|plank|crunch|bird dog/i.test(name);
 const barbell=/halter/.test(equipment),dumbbell=/ganter/.test(equipment);
 const body=/saltea|greutatea corpului/.test(equipment);
 const rest=heavy||barbell&&!isolation?180:core||body?90:isolation?90:120;
 const transition=heavy?150:barbell?120:dumbbell?75:core||body?45:60;
 const work=standard.work==null||standard.work===timerDefaults.work?(['ex5','ex10'].includes(e.id)?60:e.id==='ex9'?50:timerDefaults.work):standard.work;
 return {...timerDefaults,...standard,work,
  rest:standard.rest==null||standard.rest===timerDefaults.rest?rest:standard.rest,
  transition:standard.transition==null||standard.transition===timerDefaults.transition?transition:standard.transition};
}
export function builtinExercise(e,id,standard={},configs={},overrides={},smart=false){
 const key=id+':'+e.id,out={...e,...(smart?recommendedTimers(e,standard):{...timerDefaults,...standard}),...configs[key]};
 if(validSetCount(overrides[key]))out.sets=overrides[key];
 return out;
}
export function createSlot(exerciseId,key,standard={},source={}){
 const e=exerciseById(exerciseId);if(!e)throw Error('Exercițiu necunoscut.');
 const item={key,exerciseId,inheritTimers:source.inheritTimers??true};
 for(const k of targetKeys)item[k]=source[k]??e[k];
 for(const k of timerKeys)item[k]=source[k]??standard[k]??timerDefaults[k];
 return item;
}
export function normalizeProgram(p){
 if(!p||!programId(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.trim().length>80||!Array.isArray(p.items)||p.items.length<1||p.items.length>30||typeof p.archived!=='boolean')throw Error('Program invalid: nume (1–80 caractere) și 1–30 exerciții.');
 const keys=new Set(),items=p.items.map(item=>{
  if(!item||!exerciseById(item.exerciseId)||typeof item.key!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(item.key)||keys.has(item.key)||typeof item.inheritTimers!=='boolean')throw Error('Exercițiu sau identificator invalid.');
  keys.add(item.key);const clean={key:item.key,exerciseId:item.exerciseId,inheritTimers:item.inheritTimers};
  for(const [k,min,max] of [['sets',1,30],['min',1,500],['max',1,500],['work',0,3600],['rest',0,1800],['transition',0,1800],['prepare',0,1800],['step',.25,100]]){
   const n=item[k];if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max||k!=='step'&&!Number.isInteger(n))throw Error('Valoare invalidă: '+k);clean[k]=n;
  }
  if(clean.min>clean.max)throw Error('Repetările minime depășesc maximul.');return clean;
 });
 return {id:p.id,name:p.name.trim(),archived:p.archived,items};
}
export function materialize(p,standard={},smart=false){
 const valid=normalizeProgram(p);if(valid.archived)throw Error('Program arhivat.');
 return valid.items.map(item=>{const e=exerciseById(item.exerciseId),out={...e,key:item.key,skipped:false};for(const k of targetKeys)out[k]=item[k];for(const k of timerKeys)out[k]=item.inheritTimers?(smart?recommendedTimers(e,standard)[k]:(standard[k]??timerDefaults[k])):item[k];return out});
}
export function templateFromBuiltin(id,newId,uid,standard={},configs={},overrides={},optimized=false){
 if(!Object.hasOwn(E.plans,id))throw Error('Program necunoscut.');
 return {id:newId,name:'Workout '+id+' – copie',archived:false,items:(optimized?recommendedPlans:E.plans)[id].map(e=>{const cfg=configs[id+':'+e.id];return createSlot(e.id,uid(),standard,{...builtinExercise(e,id,standard,configs,overrides,optimized),inheritTimers:!cfg})})};
}
export function duplicateProgram(p,id,uid){return {...structuredClone(p),id,name:p.name.slice(0,70)+' – copie',archived:false,items:p.items.map(e=>({...e,key:uid()}))}}
export function estimate(items,incoming=false){let seconds=0,sets=0;items.forEach((e,i)=>{sets+=e.sets;seconds+=e.prepare+e.work*e.sets+e.rest*(e.sets-1)+(i<items.length-1?(incoming?items[i+1].transition:e.transition):0)});return {exercises:items.length,sets,seconds,untimed:items.some(e=>e.work===0)}}

// Inclusive estimate: cardio, first setup, working sets, rests and incoming transitions.
export function estimateWithWarmup(items){
 const m=estimate(items.map(e=>({...e,work:workEstimate(e)})),true);
 return {...m,untimed:items.some(e=>!e.work),seconds:m.seconds+warmupEstimateSeconds+(items[0]?.transition??0)};
}
