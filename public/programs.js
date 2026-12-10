import * as E from './engine.js';
export const timerDefaults={work:40,rest:90,transition:30,prepare:0,step:2.5};
export const timerKeys=['work','rest','transition','prepare','step'];
export const targetKeys=['sets','min','max'];
export const programId=v=>typeof v==='string'&&/^p-[A-Za-z0-9_-]{1,90}$/.test(v);
export const validProgramId=v=>v==='A'||v==='B'||programId(v);
export const exerciseById=id=>E.library.find(e=>e.id===id);
// Library defaults affect new slots only. Built-in overrides are program-specific.
export const validSetCount=n=>Number.isInteger(n)&&n>=1&&n<=30;
export function validSetKey(key){
 if(typeof key!=='string')return false;
 if(/^ex(?:[0-9]|[1-4][0-9])$/.test(key))return !!exerciseById(key);
 const m=/^([AB]):(ex(?:[0-9]|[1-4][0-9]))$/.exec(key);
 return !!m&&E.plans[m[1]].some(e=>e.id===m[2]);
}
export function librarySets(id,overrides={}){const e=exerciseById(id);if(!e)throw Error('Exercițiu necunoscut.');return validSetCount(overrides[id])?overrides[id]:e.sets}
export function withSetCount(overrides,key,count){
 if(!validSetKey(key)||!validSetCount(count))throw Error('Numărul de serii trebuie să fie între 1 și 30.');
 return {...overrides,[key]:count};
}
export function builtinExercise(e,id,standard={},configs={},overrides={}){
 const key=id+':'+e.id,out={...e,...timerDefaults,...standard,...configs[key]};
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
export function materialize(p,standard={}){
 const valid=normalizeProgram(p);if(valid.archived)throw Error('Program arhivat.');
 return valid.items.map(item=>{const e=exerciseById(item.exerciseId),out={...e,key:item.key,skipped:false};for(const k of targetKeys)out[k]=item[k];for(const k of timerKeys)out[k]=item.inheritTimers?(standard[k]??timerDefaults[k]):item[k];return out});
}
export function templateFromBuiltin(id,newId,uid,standard={},configs={},overrides={}){
 if(!Object.hasOwn(E.plans,id))throw Error('Program necunoscut.');
 return {id:newId,name:'Workout '+id+' – copie',archived:false,items:E.plans[id].map(e=>{const cfg=configs[id+':'+e.id];return createSlot(e.id,uid(),standard,{...builtinExercise(e,id,standard,configs,overrides),inheritTimers:!cfg})})};
}
export function duplicateProgram(p,id,uid){return {...structuredClone(p),id,name:p.name.slice(0,70)+' – copie',archived:false,items:p.items.map(e=>({...e,key:uid()}))}}
export function estimate(items){let seconds=0,sets=0;items.forEach((e,i)=>{sets+=e.sets;seconds+=e.prepare+e.work*e.sets+e.rest*(e.sets-1)+(i<items.length-1?e.transition:0)});return {exercises:items.length,sets,seconds,untimed:items.some(e=>e.work===0)}}
