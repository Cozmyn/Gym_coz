import {ACTIVITY_MAP} from '../public/activity-met.js';
import {estimateGym,estimateSport,weightAt,bodyTrend} from '../public/energy.js';
import {interval} from './integrity.js';
export const SCORE_VERSION='competition-v1';
export const DAY=86400000,DAILY_SECONDS=3600,MIN_DAY_SECONDS=600,MAX_MEMBERS=100,MAX_APPROVED=2000;
export const dateOk=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>='1970-01-01'&&d<='2100-12-31'&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
export const utcDate=n=>new Date(n).toISOString().slice(0,10);
export const addDays=(d,n)=>utcDate(Date.parse(d+'T00:00:00Z')+n*DAY);
export const daysBetween=(a,b)=>Math.max(0,Math.round((Date.parse(b)-Date.parse(a))/DAY)+1);
const cap=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const round=n=>Math.round(n*100)/100;
const clean=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[\u0000-\u001f]/.test(v);
export function validateCompetition(input,now=Date.now()){
 if(!input||!clean(input.title,100)||!dateOk(input.from)||!dateOk(input.to)||input.from<utcDate(now)||input.to<input.from||daysBetween(input.from,input.to)>90)throw Error('Perioada trebuie să înceapă astăzi sau în viitor și să aibă 1–90 zile.');
 const teams=input.teams??[];if(!Array.isArray(teams)||teams.length>10||teams.length===1||teams.some(t=>!clean(t,60))||new Set(teams.map(t=>t.trim().toLowerCase())).size!==teams.length)throw Error('Alege zero sau 2–10 echipe cu nume distincte.');
 return {title:input.title.trim(),from:input.from,to:input.to,teams:teams.map(t=>t.trim())}
}
export function validateMembership(input,teams){
 if(!input||!clean(input.alias,80)||!Number.isInteger(input.goalMinutes)||input.goalMinutes<60||input.goalMinutes>150||input.goalMinutes%15!==0||typeof input.shareBody!=='boolean'||input.accept!==true)throw Error('Alias, obiectiv sau acord invalid.');
 const team=input.team??null;if(teams.length?!teams.includes(team):team!==null)throw Error('Alege o echipă validă.');
 return {alias:input.alias.trim(),team,goalMinutes:input.goalMinutes,shareBody:input.shareBody}
}
export function windowFor(from,to,now,window='all'){
 if(!['all','7','30'].includes(window))throw Error('Perioadă invalidă.');
 const end=to<utcDate(now)?to:utcDate(now);
 if(end<from)return {from,to:end,days:0};
 const start=window==='all'?from:[from,addDays(end,1-Number(window))].sort().at(-1);
 return {from:start,to:end,days:daysBetween(start,end)}
}
export function activityDate(kind,r){const span=interval(kind,r);return span?utcDate(span.start):kind==='sport'?r.date:null}
function gymSeconds(r){
 const span=interval('gym',r);if(!span)return 0;
 // Gym credit includes actual execution and at most 3 min of recorded inter-set
 // rest, plus confirmed warmup, never journal duration or timer defaults.
 const sets=(r.logs||[]).filter(l=>Number.isFinite(l.workStartedAt)&&Number.isFinite(l.workEndedAt)&&l.workStartedAt>=span.start&&l.workEndedAt<=span.end&&l.workEndedAt>l.workStartedAt).sort((a,b)=>a.workStartedAt-b.workStartedAt);
 let end=span.start,seconds=0;
 const w=r.warmup;if(w?.confirmedAt!=null&&Number.isFinite(w.startedAt)&&Number.isFinite(w.endedAt)&&w.startedAt>=span.start&&w.endedAt<=span.end&&w.endedAt>w.startedAt&&Number.isFinite(w.elapsedSeconds)&&w.elapsedSeconds>0&&w.endedAt<=(sets[0]?.workStartedAt??span.end)){seconds+=Math.min(w.elapsedSeconds,(w.endedAt-w.startedAt)/1000);end=w.endedAt}
 let previous=null;
 for(const l of sets){if(previous&&l.workStartedAt>=end&&Number.isFinite(previous.restActual))seconds+=cap(previous.restActual,0,Math.min(180,(l.workStartedAt-end)/1000));seconds+=Math.max(0,(l.workEndedAt-Math.max(end,l.workStartedAt))/1000);end=Math.max(end,l.workEndedAt);previous=l}
 return Math.floor(cap(seconds,0,(span.end-span.start)/1000))
}
export function approvedActivity(kind,r,weights){
 const date=activityDate(kind,r);if(!dateOk(date))return null;
 const sport=kind==='sport',discipline=sport?r.activity:'gym',seconds=sport?Math.min(r.activeSeconds,r.recordedTiming?.activeSeconds??Infinity):gymSeconds(r),span=interval(kind,r),w=weightAt(weights,date);
 if(!Number.isFinite(seconds)||seconds<=0)return null;
 const e=sport?estimateSport({...r,activeSeconds:seconds},w):estimateGym(r,w);
 const distance=sport&&Number.isFinite(r.distanceKm)&&r.distanceKm>=0&&ACTIVITY_MAP[r.activity]?.maxKmh&&r.distanceKm*3600/seconds<=ACTIVITY_MAP[r.activity].maxKmh?r.distanceKm:null;
 return {kind,id:r.id,date,discipline,seconds:Math.floor(seconds),span,manual:sport&&r.source==='manual',distance,kcal:e.active};
}
export function uniqueActivities(rows){
 // One deterministic selection across both gym and sport, even after human
 // approval. Manual entries have no interval; exact same-day duplicates count once.
 const ordered=[...rows].sort((a,b)=>a.date.localeCompare(b.date)||(a.span?.start??Infinity)-(b.span?.start??Infinity)||a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id));
 const accepted=[],ids=new Set(),manual=new Set();let duplicates=0;
 for(const r of ordered){const key=r.kind+':'+r.id,manualKey=JSON.stringify([r.date,r.discipline,r.seconds,r.distance]);if(ids.has(key)||r.manual&&manual.has(manualKey)||r.span&&accepted.some(a=>a.span&&Math.min(a.span.end,r.span.end)-Math.max(a.span.start,r.span.start)>1000)){duplicates++;continue}ids.add(key);if(r.manual)manual.add(manualKey);accepted.push(r)}
 return {rows:accepted,duplicates}
}
export function scoreMember(activities,member,range){
 const eligible=activities.filter(r=>r.date>=range.from&&r.date<=range.to&&r.date>=member.joinDate);
 const {rows,duplicates}=uniqueActivities(eligible),daily=new Map(),disciplines=new Map();let sessions=0,seconds=0,kcal=0,kcalCount=0;
 for(const r of rows){const used=daily.get(r.date)||0,credit=Math.min(r.seconds,Math.max(0,DAILY_SECONDS-used));daily.set(r.date,used+credit);sessions++;seconds+=credit;
  const d=disciplines.get(r.discipline)||{sessions:0,seconds:0,distanceKm:0,distanceCount:0};d.sessions++;d.seconds+=credit;if(r.distance!=null&&credit>0){d.distanceKm+=r.distance*credit/r.seconds;d.distanceCount++}disciplines.set(r.discipline,d);
  if(r.kcal!=null&&credit>0){kcal+=r.kcal*credit/r.seconds;kcalCount++}
 }
 const activeDays=[...daily.values()].filter(s=>s>=MIN_DAY_SECONDS).length,days=range.days,ratio=(v,target)=>target>0?cap(v/target,0,1):0;
 const consistency=40*ratio(activeDays,Math.max(1,Math.ceil(days*4/7))),activity=25*ratio(seconds,days*150*60/7),goal=15*ratio(seconds,days*member.goalMinutes*60/7);
 let progress=0,progressAvailable=false;
 if(days>0){progress=10;if(days>=14){const firstEnd=addDays(range.from,6),lastStart=addDays(range.to,-6),count=(from,to)=>[...daily.entries()].filter(([d,s])=>d>=from&&d<=to&&s>=MIN_DAY_SECONDS).length;const a=count(range.from,firstEnd),b=count(lastStart,range.to);progressAvailable=true;progress=b>=4?20:cap(10+(b-a)*2.5,0,20)}}
 // Empty participation must not earn the neutral progress component.
 if(!activeDays)progress=0;
 const parts={consistency:round(consistency),activity:round(activity),progress:round(progress),goal:round(goal)};
 return {points:round(Object.values(parts).reduce((a,b)=>a+b,0)),parts,progressAvailable,sessions,activeDays,minutes:round(seconds/60),estimatedActiveKcal:kcalCount?Math.round(kcal):null,kcalCount,duplicates,disciplines:Object.fromEntries([...disciplines].map(([key,d])=>[key,{sessions:d.sessions,minutes:round(d.seconds/60),distanceKm:d.distanceCount?round(d.distanceKm):null}]))}
}
export function bodyComparison(weights,composition,range){
 const t=bodyTrend(weights,range.from,range.to),groups=new Map();
 for(const r of composition){if(r.date<range.from||r.date>range.to)continue;const list=groups.get(r.method)||[];list.push(r);groups.set(r.method,list)}
 const values=[];for(const [method,list] of groups){const sorted=[...list].sort((a,b)=>a.date.localeCompare(b.date));const m=sorted.filter(x=>Number.isFinite(x.muscleKg)),f=sorted.filter(x=>Number.isFinite(x.fatPercent));if(m.length>1||f.length>1)values.push({method,muscleChangeKg:m.length>1?round(m.at(-1).muscleKg-m[0].muscleKg):null,fatChangePoints:f.length>1?round(f.at(-1).fatPercent-f[0].fatPercent):null})}
 return {weightChangeKg:t&&!t.overlap?round(t.change):null,weightChangePercent:t&&!t.overlap?round(t.percent):null,composition:values}
}
export function rankRows(rows,metric='points',discipline=null){
 const value=r=>discipline?(r.score.disciplines[discipline]?.[metric]??null):r.score[metric]??null;
 const sorted=rows.filter(r=>value(r)!=null).sort((a,b)=>value(b)-value(a)||a.alias.localeCompare(b.alias)||a.memberId.localeCompare(b.memberId));
 let previous=null,rank=0;return sorted.map((r,i)=>{const v=value(r);if(i===0||v!==previous)rank=i+1;previous=v;return {...r,rank}})
}
export function teamRanks(rows,teams){
 return teams.map(team=>{const members=rows.filter(r=>r.team===team);return {team,members:members.length,points:members.length?round(members.reduce((s,r)=>s+r.score.points,0)/members.length):null}}).filter(t=>t.members>0).sort((a,b)=>b.points-a.points||a.team.localeCompare(b.team)).map((r,i,a)=>({...r,rank:i&&a[i-1].points===r.points?a.findIndex(x=>x.points===r.points)+1:i+1}))
}
