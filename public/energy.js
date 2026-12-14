import {MET_VERSION,variantFor,exerciseMet} from './activity-met.js';
export function metCalories(met,kg,seconds){if(!Number.isFinite(met)||met<1||!Number.isFinite(kg)||kg<=0||!Number.isFinite(seconds)||seconds<=0)return null;const factor=3.5*kg/200*seconds/60;return {gross:met*factor,active:(met-1)*factor}}
export function weightAt(measurements,date){const m=(measurements||[]).filter(x=>x.date<=date&&Number.isFinite(x.weight)&&x.weight>0).sort((a,b)=>b.date.localeCompare(a.date))[0];return m?{kg:m.weight,date:m.date}:null}
export function estimateSport(r,weight){const v=variantFor(r.activity,r.variant),calc=metCalories(v?.met,weight?.kg,r.activeSeconds);return {version:MET_VERSION,code:v?.code??null,met:v?.met??null,source:v?.source??null,weightKg:weight?.kg??null,weightDate:weight?.date??null,gross:calc?Math.round(calc.gross):null,active:calc?Math.round(calc.active):null,quality:calc?'estimate':'unavailable',externalKcal:r.externalKcal??null,externalKind:r.externalKind??null,externalSource:r.externalSource??null}}
export function bmi(kg,cm){return Number.isFinite(kg)&&kg>0&&Number.isFinite(cm)&&cm>0?kg/(cm/100)**2:null}
export function bodyTrend(measurements,from=null,to=null){const rows=(measurements||[]).filter(m=>m.weight!=null&&(!from||m.date>=from)&&(!to||m.date<=to)).sort((a,b)=>a.date.localeCompare(b.date));const avg=xs=>xs.reduce((s,m)=>s+m.weight,0)/xs.length;const first=rows[0],last=rows.at(-1);if(!first)return null;const days=7*86400000,initial=rows.filter(m=>Date.parse(m.date)-Date.parse(first.date)<days),recent=rows.filter(m=>Date.parse(last.date)-Date.parse(m.date)<days);const a=avg(initial),b=avg(recent);return {initial:a,latest:b,change:b-a,percent:100*(b-a)/a,count:rows.length,initialCount:initial.length,recentCount:recent.length,overlap:initial.some(m=>recent.includes(m))}}
export function estimateGym(w,weight){
 // Category MET used only on recorded execution intervals, not a direct measure of repetitions.
 // Overlaps are removed, missing or implausibly long intervals are omitted, no timer defaults.
 const sets=[],intervals=[],sorted=[...(w.logs||[])].sort((a,b)=>(a.workStartedAt??0)-(b.workStartedAt??0));let until=w.start??0,active=0,gross=0,known=0;
 for(const l of sorted){const category=exerciseMet(l.exercise),start=l.workStartedAt,end=l.workEndedAt;let calc=null,seconds=null;if(category&&Number.isFinite(start)&&Number.isFinite(end)&&start>=(w.start??0)&&end<=(w.finished??Infinity)&&end>start&&end-start<=3600000){const from=Math.max(start,until);seconds=Math.max(0,(end-from)/1000);until=Math.max(until,end);if(seconds>0){calc=metCalories(category.met,weight?.kg,seconds);intervals.push([from,end]);if(calc){active+=calc.active;gross+=calc.gross;known++}}}
 sets.push({id:l.id,exercise:l.exercise,reps:l.reps,code:category?.code??null,seconds,active:calc?.active??null,gross:calc?.gross??null,perRep:calc&&l.reps>0&&!['ex35','ex36'].includes(l.exercise)?calc.active/l.reps:null})}
 const warm=w.warmup;let cardio=null;const variant=warm?.machine==='bike'?'stationary':warm?.machine==='treadmill'?'treadmill':warm?.machine==='elliptical'?'elliptical':null;
 // Warm-up treadmill could be walking or running: do not infer its intensity.
 const v=variant==='stationary'?variantFor(variant,'general'):variant==='elliptical'?variantFor(variant,'moderate'):null;
 if(v&&warm?.confirmedAt!=null&&warm.elapsedSeconds>0&&Number.isFinite(warm.startedAt)&&Number.isFinite(warm.endedAt)&&warm.endedAt<=Math.min(...intervals.map(i=>i[0]),w.finished??Infinity)){
 const e=metCalories(v.met,weight?.kg,Math.min(warm.elapsedSeconds,(warm.endedAt-warm.startedAt)/1000));if(e){cardio={code:v.code,seconds:Math.min(warm.elapsedSeconds,(warm.endedAt-warm.startedAt)/1000),active:e.active,gross:e.gross};active+=e.active;gross+=e.gross}}
 return {version:MET_VERSION,weightKg:weight?.kg??null,weightDate:weight?.date??null,active:known||cardio?Math.round(active):null,gross:known||cardio?Math.round(gross):null,knownSets:known,totalSets:sets.length,cardio,sets,quality:known||cardio?'partial-execution-estimate':'unavailable'};
}

// Personal estimates only. Competition scoring continues to use recorded intervals.
export function weightForEstimate(measurements,date,fallbackKg=null){
 const prior=weightAt(measurements,date);if(prior)return {...prior,basis:'measured'};
 const later=(measurements||[]).filter(m=>Number.isFinite(m.weight)&&m.weight>0).sort((a,b)=>a.date.localeCompare(b.date))[0];
 if(later)return {kg:later.weight,date:later.date,basis:'later-measurement'};
 return Number.isFinite(fallbackKg)&&fallbackKg>0?{kg:fallbackKg,date:null,basis:'user-estimate'}:null;
}
export function estimateGymSession(w,weight,now=Date.now()){
 const detailed=estimateGym(w,weight),end=w.finished??now;
 const elapsed=Number.isFinite(end)&&Number.isFinite(w.start)&&end>w.start?Math.min(21600,(end-w.start)/1000):0;
 const seconds=w.finished!=null&&Number.isFinite(w.durationSeconds)&&w.durationSeconds>0
  ?Math.min(21600,w.durationSeconds):elapsed;
 if(!weight?.kg)return {...detailed,quality:'missing-weight',sessionSeconds:seconds,weightBasis:null};
 if(!seconds||(!(w.logs||[]).length&&!w.warmup?.elapsedSeconds))return {...detailed,weightBasis:weight.basis??'measured',sessionSeconds:seconds};
 const warm=w.warmup;
 const cardioSeconds=warm?.confirmedAt!=null&&Number.isFinite(warm.elapsedSeconds)?Math.min(seconds,Math.max(0,warm.elapsedSeconds)):0;
 const cardioMet=warm?.machine==='treadmill'?3.8:warm?.machine==='bike'?(variantFor('stationary','general')?.met??3.5):warm?.machine==='elliptical'?(variantFor('elliptical','moderate')?.met??5):3.5;
 const strength=metCalories(3.5,weight.kg,seconds-cardioSeconds),cardio=metCalories(cardioMet,weight.kg,cardioSeconds);
 const total=key=>Math.round((strength?.[key]??0)+(cardio?.[key]??0));
 return {...detailed,active:total('active'),gross:total('gross'),quality:'session-met-estimate',
  sessionSeconds:seconds,weightBasis:weight.basis??'measured',assumedStrengthMet:3.5,assumedCardioMet:cardioSeconds?cardioMet:null,
  executionActive:detailed.active,executionGross:detailed.gross};
}
export function energyDescription(e){
 if(e.quality==='missing-weight')return 'Adaugă greutatea corporală în Progres → Corp sau Setări standard.';
 if(e.active==null)return 'Estimare indisponibilă: durata sau activitatea lipsesc.';
 const basis=e.weightBasis==='later-measurement'?' · greutate dintr-o măsurătoare ulterioară':e.weightBasis==='user-estimate'?' · greutate introdusă pentru estimări':'';
 return '≈'+e.active+' kcal active · '+e.gross+' kcal totale'+basis+' · estimare MET, nu măsurare';
}
