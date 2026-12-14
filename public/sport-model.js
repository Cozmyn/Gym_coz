import {ACTIVITY_MAP,variantFor} from './activity-met.js';
import {MAX_POINTS,validPoint,routeMetrics} from './gps.js';
export const MAX_SECONDS=86400;
export const timeoutReason=v=>['offline_timeout','inactive_timeout'].includes(v);
const idOk=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(v);
const num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const dateOk=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>='1970-01-01'&&v<='2100-12-31'&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const text=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v);
function checkedText(v,max){if(!text(v,max))throw Error('Text invalid.');return v.trim()}
function optional(v,min,max){if(v==null)return null;if(!num(v,min,max))throw Error('Valoare numerică invalidă.');return Math.round(v*1000)/1000}
export function normalizeSport(r,{allowEdited=false}={}){
 if(!r||typeof r!=='object'||!idOk(r.id)||!Object.hasOwn(ACTIVITY_MAP,r.activity)||!variantFor(r.activity,r.variant)||!dateOk(r.date)||!['timer','manual'].includes(r.source)||!Number.isInteger(r.activeSeconds)||r.activeSeconds<(timeoutReason(r.closedReason)&&r.source==='timer'?0:1)||r.activeSeconds>MAX_SECONDS||!Number.isInteger(r.totalSeconds)||r.totalSeconds<r.activeSeconds||r.totalSeconds>MAX_SECONDS||!text(r.notes??'',1000)||!text(r.customName??'',80))throw Error('Activitate invalidă.');
 if(r.closedReason!==undefined&&(!timeoutReason(r.closedReason)||r.source!=='timer'))throw Error('Închidere automată invalidă.');
 const a=ACTIVITY_MAP[r.activity],startedAt=r.startedAt??null,finishedAt=r.finishedAt??null;
 const original=r.recordedTiming;
 if(original!==undefined&&(!allowEdited||r.source!=='timer'||!original||!Number.isInteger(original.activeSeconds)||!Number.isInteger(original.totalSeconds)||original.activeSeconds<0||original.totalSeconds<original.activeSeconds||original.totalSeconds>MAX_SECONDS))throw Error('Timpi originali invalizi.');
 if(r.source==='timer'&&(!Number.isSafeInteger(startedAt)||!Number.isSafeInteger(finishedAt)||startedAt<0||finishedAt<startedAt||Math.abs((finishedAt-startedAt)/1000-(original?.totalSeconds??r.totalSeconds))>2))throw Error('Timpi invalizi.');
 if(r.source==='manual'&&(startedAt!==null||finishedAt!==null))throw Error('Activitate manuală cu timpi invalizi.');
 const raw=r.route??[];if(!Array.isArray(raw)||raw.length>MAX_POINTS||raw.some(p=>!validPoint(p))||raw.length&&(!a.gps||r.source!=='timer'||raw.some(p=>p.t<startedAt-1000||p.t>finishedAt+1000)))throw Error('Traseu GPS invalid.');
 const route=raw.map(p=>({lat:p.lat,lon:p.lon,t:p.t,accuracy:p.accuracy,break:p.break}));
 const metrics=routeMetrics(route,a.maxKmh),declared=optional(r.distanceKm,0,1000),distanceSource=r.distanceSource??'none';
 if(!['none','manual','gps'].includes(distanceSource)||distanceSource==='gps'&&route.length<2||distanceSource==='manual'&&declared===null)throw Error('Sursa distanței invalidă.');
 const distanceKm=distanceSource==='gps'?metrics.distanceKm:distanceSource==='manual'?declared:null;
 const externalKcal=optional(r.externalKcal,0,30000),externalKind=externalKcal===null?null:r.externalKind,externalSource=externalKcal===null?null:r.externalSource;
 if(externalKcal!==null&&(!['active','total','unknown'].includes(externalKind)||!text(externalSource,80)||!externalSource.trim()))throw Error('Specifică sursa și tipul caloriilor declarate.');
 if(!['off','recorded','partial','unavailable'].includes(r.gpsStatus??'off'))throw Error('Stare GPS invalidă.');
 if(r.activity==='other'&&!(r.customName??'').trim())throw Error('Introdu numele sportului.');
 return {id:r.id,activity:r.activity,variant:r.variant,date:r.date,source:r.source,startedAt,finishedAt,activeSeconds:r.activeSeconds,totalSeconds:r.totalSeconds,distanceKm,distanceSource,externalKcal,externalKind,externalSource,notes:(r.notes??'').trim(),customName:(r.customName??'').trim(),rpe:optional(r.rpe,0,10),elevationM:optional(r.elevationM,0,20000),powerW:optional(r.powerW,0,3000),poolLengthM:optional(r.poolLengthM,1,100),laps:optional(r.laps,0,10000),score:checkedText(r.score??'',100),gpsStatus:route.length?(r.gpsStatus==='recorded'&&metrics.rejected===0&&metrics.coveredSeconds>=r.activeSeconds*.8?'recorded':'partial'):r.gpsStatus==='off'||r.gpsStatus===undefined?'off':'unavailable',gpsMetrics:metrics,route,...(r.closedReason?{closedReason:r.closedReason}:{}),...(original?{recordedTiming:{activeSeconds:original.activeSeconds,totalSeconds:original.totalSeconds}}:{})};
}
export function activeMillis(s,now){return Math.max(0,(s.runningSince==null?0:Math.max(0,now-s.runningSince))+(s.accumulated??0))}
export function elapsedSeconds(s,now){return Math.min(MAX_SECONDS,Math.floor(activeMillis(s,now)/1000))}
export function pauseSession(s,now){if(s.runningSince!=null){s.accumulated=activeMillis(s,now);s.runningSince=null}return s}
export function resumeSession(s,now){if(s.runningSince==null){s.runningSince=now;s.breakNext=true}return s}
export function sportSummary(rows){return rows.reduce((a,r)=>{a.sessions++;a.activeSeconds+=r.activeSeconds;a.totalSeconds+=r.totalSeconds;if(r.energy?.active!=null){a.estimatedActive+=r.energy.active;a.estimatedCount++}if(r.externalKind==='active'&&r.externalKcal!=null){a.declaredActive+=r.externalKcal;a.declaredCount++}return a},{sessions:0,activeSeconds:0,totalSeconds:0,estimatedActive:0,estimatedCount:0,declaredActive:0,declaredCount:0})}

// Only the server constructs original timing metadata for a correction.
// Do not permit changing GPS points, sport identity, original timestamps or ID.
export function correctSport(record,patch){
 if(!patch||typeof patch!=='object'||Array.isArray(patch)||Object.keys(patch).some(k=>!['activeSeconds','totalSeconds','distanceKm','notes','date','externalKcal','externalKind','externalSource'].includes(k)))throw Error('Corecție invalidă.');
 const r={...record,...patch};
 if(record.source==='timer'&&r.date!==record.date)throw Error('Data sesiunii cronometrate rămâne cea a înregistrării.');
 if(record.source==='timer'&&(r.activeSeconds!==record.activeSeconds||r.totalSeconds!==record.totalSeconds))
  r.recordedTiming=record.recordedTiming??{activeSeconds:record.activeSeconds,totalSeconds:record.totalSeconds};
 if(Object.hasOwn(patch,'distanceKm')&&patch.distanceKm!==record.distanceKm)r.distanceSource=patch.distanceKm==null?'none':'manual';
 return normalizeSport(r,{allowEdited:true});
}

// Legacy compatibility: normalize old submissions, then drop every coordinate.
export function withoutLocation(r){
 if(!r)return r;
 const {route,gpsStatus,gpsMetrics,gpsRequested,gpsPending,gpsDenied,gpsGap,breakNext,...clean}=r;
 if(clean.distanceSource==='gps')clean.distanceSource=clean.distanceKm==null?'none':'manual';
 return clean;
}
export function normalizeSportPrivate(r,options={}){return withoutLocation(normalizeSport(r,options))}
export function privateActive(s){
 if(!s)return s;
 const clean=withoutLocation(s);
 if(clean.distanceKm==null&&Array.isArray(s.route)&&s.route.length>=2&&ACTIVITY_MAP[s.activity]){
  const km=routeMetrics(s.route,ACTIVITY_MAP[s.activity].maxKmh).distanceKm;
  if(km>0)clean.distanceKm=km;
 }
 return clean;
}
export function privateSportCache(state){
 return {...state,active:privateActive(state.active),rows:(state.rows||[]).map(withoutLocation),
  pending:(state.pending||[]).map(p=>p.kind==='put'?{...p,record:withoutLocation(p.record),summary:withoutLocation(p.summary)}:p),routes:{}};
}
