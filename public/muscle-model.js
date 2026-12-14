import {duration,workoutDate,localDate} from './journal.js';
import {holdIds} from './catalog.js';
import {variantFor} from './activity-met.js';

// Explicit anatomical roles, not EMG percentages or measurements of muscle force.
// The fractional coefficients below are only a transparent reporting convention.
export const muscles=Object.freeze({
 chest:'Pectorali',frontDelt:'Deltoizi anteriori',sideDelt:'Deltoizi laterali',
 rearDelt:'Deltoizi posteriori',biceps:'Biceps / brahial',triceps:'Triceps',forearms:'Antebrațe',
 upperBack:'Trapez / romboizi',lats:'Marele dorsal',lowerBack:'Lombari / erectori',
 abs:'Abdominali',obliques:'Oblici / stabilizare trunchi',glutes:'Fesieri',
 quads:'Cvadricepși',hamstrings:'Femurali',calves:'Gambe',adductors:'Adductori',
 hipFlexors:'Flexori șold',tibialis:'Tibial anterior'
});
const role=(primary,secondary='')=>Object.freeze({primary:Object.freeze(primary.split(' ').filter(Boolean)),secondary:Object.freeze(secondary.split(' ').filter(Boolean))});
export const exerciseMuscles=Object.freeze({
 ex0:role('quads glutes','adductors'),                 // Leg Press
 ex1:role('upperBack lats','rearDelt biceps forearms'), // Chest Supported Row
 ex2:role('hamstrings glutes','lowerBack forearms adductors'), // RDL
 ex3:role('chest','frontDelt triceps'),
 ex4:role('hamstrings','calves'),
 ex5:role('obliques abs','glutes frontDelt'),          // Pallof: anti-rotation
 ex6:role('quads glutes','adductors abs lowerBack'),
 ex7:role('lats','upperBack biceps forearms rearDelt'),
 ex8:role('glutes','hamstrings abs'),
 ex9:role('calves'),
 ex10:role('abs obliques','hipFlexors'),
 ex11:role('quads'),
 ex12:role('hamstrings','calves'),
 ex13:role('glutes','hamstrings quads abs'),
 ex14:role('quads glutes','hamstrings adductors calves abs'),
 ex15:role('upperBack lats','rearDelt biceps forearms'),
 ex16:role('chest','frontDelt triceps'),
 ex17:role('chest frontDelt','triceps'),
 ex18:role('frontDelt sideDelt','triceps upperBack abs'),
 ex19:role('sideDelt','upperBack'),
 ex20:role('rearDelt upperBack','biceps'),
 ex21:role('biceps','forearms'),
 ex22:role('triceps','forearms'),
 ex23:role('abs','obliques'),
 ex24:role('chest','frontDelt triceps abs obliques'),
 ex25:role('chest','frontDelt triceps'),
 ex26:role('quads glutes','adductors lowerBack abs hamstrings'),
 ex27:role('glutes hamstrings lowerBack','quads upperBack forearms adductors abs'),
 ex28:role('upperBack lats','rearDelt biceps forearms lowerBack abs'),
 ex29:role('frontDelt sideDelt','triceps upperBack abs'),
 ex30:role('biceps','forearms'),
 ex31:role('lats','upperBack biceps forearms abs'),
 ex32:role('lats biceps','upperBack forearms abs'),
 ex33:role('chest triceps','frontDelt abs'),
 ex34:role('quads glutes','adductors abs calves'),
 ex35:role('abs obliques','glutes frontDelt quads'),
 ex36:role('obliques','abs glutes sideDelt'),
 ex37:role('abs','obliques'),
 ex38:role('abs hipFlexors','obliques forearms lats'),
 ex39:role('abs hipFlexors','obliques frontDelt quads calves'),
 ex40:role('quads glutes','hamstrings adductors calves abs'),
 ex41:role('chest','frontDelt'),
 ex42:role('biceps forearms'),
 ex43:role('lats upperBack','rearDelt biceps forearms obliques lowerBack'),
 ex44:role('quads glutes','hamstrings calves adductors abs'),
 ex45:role('chest','frontDelt'),
 ex46:role('triceps','forearms'),
 ex47:role('calves'),
 ex48:role('lowerBack glutes','hamstrings'),
 ex49:role('obliques abs','hipFlexors')
});
const walk=role('calves glutes quads tibialis','hamstrings hipFlexors abs');
const run=role('calves quads hamstrings glutes','hipFlexors tibialis abs obliques adductors');
const cycle=role('quads glutes','hamstrings calves hipFlexors abs');
const court=role('quads glutes calves','hamstrings adductors hipFlexors tibialis abs obliques frontDelt forearms rearDelt');
export const sportMuscles=Object.freeze({
 walk,run,hike:role('quads glutes calves','hamstrings tibialis hipFlexors abs lowerBack adductors'),
 nordic:role('calves glutes quads','hamstrings tibialis hipFlexors lats triceps abs forearms'),
 bike:cycle,treadmillwalk:walk,treadmill:run,stationary:cycle,
 elliptical:role('quads glutes calves','hamstrings hipFlexors abs chest lats triceps biceps'),
 swim:role('lats frontDelt upperBack','chest triceps abs obliques glutes quads calves'),
 football:role('quads hamstrings calves glutes','adductors hipFlexors tibialis abs obliques'),
 basketball:role('quads glutes calves','hamstrings adductors hipFlexors abs frontDelt triceps forearms tibialis'),
 tennis:court,padel:court,
 futnet:role('quads hipFlexors adductors calves','glutes hamstrings abs obliques tibialis'),
 pingpong:role('forearms frontDelt','obliques quads glutes calves triceps biceps'),
 badminton:court,
 volleyball:role('quads glutes calves frontDelt','hamstrings triceps upperBack abs obliques adductors forearms'),
 handball:role('quads glutes calves frontDelt triceps','hamstrings adductors abs obliques forearms upperBack'),
 squash:court,
 boxing:role('frontDelt triceps obliques calves','chest upperBack forearms abs quads glutes rearDelt'),
 dance:role('calves quads glutes','hamstrings hipFlexors adductors abs obliques'),
 yoga:role('abs obliques','glutes quads hamstrings frontDelt lowerBack upperBack calves'),
 rowing:role('quads glutes upperBack lats','hamstrings lowerBack biceps forearms abs calves'),
 other:null // no movement information: never invent muscle involvement
});
export function activityMuscles(activity,variant){
 if(activity==='swim'&&variant==='breast')return role('adductors quads chest lats','glutes hamstrings calves frontDelt triceps abs');
 if(activity==='swim'&&variant==='back')return role('lats rearDelt upperBack','frontDelt triceps abs glutes quads calves');
 return Object.hasOwn(sportMuscles,activity)?sportMuscles[activity]:null;
}
export function rolesText(roles){
 if(!roles)return 'Grupe necunoscute: mișcarea nu este specificată.';
 return 'Principal: '+roles.primary.map(id=>muscles[id]).join(', ')+(roles.secondary.length?' · Secundar: '+roles.secondary.map(id=>muscles[id]).join(', '):'');
}
const within=(date,range)=>(!range.from||date>=range.from)&&(!range.to||date<=range.to);
const emptyRow=(id,label)=>({id,label,direct:0,secondary:0,sets:0,volume:0,sportMinutes:0,sportEffort:0,sportPrimaryMinutes:0,sportSecondaryMinutes:0,sources:Object.create(null)});
function creditSource(row,label,key,amount){const src=row.sources[label]??(row.sources[label]={sets:0,volume:0,sportMinutes:0,sportEffort:0});src[key]+=amount}
export function muscleReport(history,sports,range={}){
 const byId=Object.fromEntries(Object.entries(muscles).map(([id,label])=>[id,emptyRow(id,label)]));
 const unknownExercises=new Set(),unknownSports=new Set();
 let totalExternalVolume=0,unallocatedVolume=0,sets=0,sportMinutes=0,unmappedSportMinutes=0,metMinutes=0,metCoveredMinutes=0;
 function addSport(activity,variant,minutes,label){
  if(!(minutes>0))return;
  sportMinutes+=minutes;const met=variantFor(activity,variant)?.met;
  if(Number.isFinite(met)){metMinutes+=minutes*met;metCoveredMinutes+=minutes}
  const roles=activityMuscles(activity,variant);
  if(!roles){unknownSports.add(label);unmappedSportMinutes+=minutes;return}
  for(const [ids,factor] of [[roles.primary,1],[roles.secondary,.5]])for(const id of ids){
   const row=byId[id];row.sportMinutes+=minutes*factor;
   row[factor===1?'sportPrimaryMinutes':'sportSecondaryMinutes']+=minutes;
   creditSource(row,label,'sportMinutes',minutes*factor);
   if(Number.isFinite(met)){const effort=minutes*met*factor;row.sportEffort+=effort;creditSource(row,label,'sportEffort',effort)}
  }
 }
 for(const w of history){
  if(w.archived||!within(workoutDate(w),range))continue;
  for(const l of w.logs||[]){
   sets++;const volume=holdIds.includes(l.exercise)?0:Math.max(0,(Number(l.kg)||0)*(Number(l.reps)||0));
   totalExternalVolume+=volume;
   const roles=Object.hasOwn(exerciseMuscles,l.exercise)?exerciseMuscles[l.exercise]:null;if(!roles){unknownExercises.add(l.exercise);unallocatedVolume+=volume;continue}
   const weight=roles.primary.length+.5*roles.secondary.length;
   for(const [ids,factor] of [[roles.primary,1],[roles.secondary,.5]])for(const id of ids){
    const row=byId[id],share=volume*factor/weight;row[factor===1?'direct':'secondary']++;row.sets+=factor;row.volume+=share;
    creditSource(row,l.name||l.exercise,'sets',factor);creditSource(row,l.name||l.exercise,'volume',share);
   }
  }
  const warm=w.warmup;if(warm?.confirmedAt!=null&&warm.elapsedSeconds>0){
   const activity={bike:'stationary',treadmill:'treadmillwalk',elliptical:'elliptical'}[warm.machine];
   if(activity)addSport(activity,activity==='stationary'?'general':activity==='elliptical'?'moderate':null,warm.elapsedSeconds/60,'Încălzire · '+({bike:'Bicicletă',treadmill:'Bandă (ritm necunoscut)',elliptical:'Eliptică'}[warm.machine]));
  }
 }
 for(const s of sports)if(within(s.date,range))addSport(s.activity,s.variant,s.activeSeconds/60,s.activity==='other'?(s.customName||'Alt sport'):sportLabels[s.activity]||s.activity);
 return {rows:Object.values(byId),sets,totalExternalVolume,unallocatedVolume,sportMinutes,unmappedSportMinutes,metMinutes,metCoveredMinutes,
  unknownExercises:[...unknownExercises],unknownSports:[...unknownSports]};
}
export const sportLabels=Object.freeze({walk:'Mers',run:'Alergare',hike:'Drumeție',nordic:'Nordic walking',bike:'Ciclism',treadmillwalk:'Bandă de mers',treadmill:'Bandă de alergare',stationary:'Bicicletă staționară',elliptical:'Eliptică',swim:'Înot',football:'Fotbal',basketball:'Baschet',tennis:'Tenis',padel:'Padel',futnet:'Tenis de picior',pingpong:'Ping-pong',badminton:'Badminton',volleyball:'Volei',handball:'Handbal',squash:'Squash',boxing:'Box',dance:'Dans aerobic',yoga:'Yoga',rowing:'Canotaj',other:'Alt sport'});
const shift=(date,n)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
// All date keys are local calendar dates; UTC is used only for date arithmetic.
function activityDays(history,sports){
 const days=new Map();
 function add(date,seconds){const d=days.get(date)||{count:0,seconds:0};d.count++;d.seconds+=Math.max(0,Number(seconds)||0);days.set(date,d)}
 for(const w of history)if(!w.archived)add(workoutDate(w),duration(w));
 for(const s of sports)add(s.date,s.activeSeconds);
 return days;
}
function calendarDay(date,days,today){
 const d=days.get(date)||{count:0,seconds:0},future=date>today;
 const level=future||!d.count?0:d.seconds<1200?1:d.seconds<2400?2:d.seconds<3600?3:4;
 return {date,...d,future,level};
}
// Retain the rolling-week helper for existing consumers.
export function activityCalendar(history,sports,now=Date.now(),offset=0){
 const today=localDate(now),endWeek=new Date(today+'T00:00:00Z');endWeek.setUTCDate(endWeek.getUTCDate()-(endWeek.getUTCDay()+6)%7);
 const first=shift(endWeek.toISOString().slice(0,10),-77-84*Math.max(0,offset)),days=activityDays(history,sports);
 return Array.from({length:84},(_,i)=>calendarDay(shift(first,i),days,today));
}
// Three complete months, newest first. Align day 1 to its weekday and never
// duplicate dates from adjacent months. A page is exactly three calendar months.
export function activityMonths(history,sports,now=Date.now(),offset=0){
 const today=localDate(now),[year,month]=today.split('-').map(Number),days=activityDays(history,sports);
 const page=Math.max(0,Math.floor(Number(offset)||0));
 return Array.from({length:3},(_,i)=>{
  const start=new Date(Date.UTC(year,month-1-page*3-i,1));
  const next=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,1));
  const key=start.toISOString().slice(0,7),count=Math.round((next-start)/86400000);
  const cells=Array((start.getUTCDay()+6)%7).fill(null);
  for(let n=1;n<=count;n++)cells.push(calendarDay(key+'-'+String(n).padStart(2,'0'),days,today));
  while(cells.length%7)cells.push(null);
  const active=cells.filter(d=>d&&d.count&&!d.future);
  return {key,cells,activeDays:active.length,count:active.reduce((a,d)=>a+d.count,0),seconds:active.reduce((a,d)=>a+d.seconds,0)};
 });
}
export function muscleLevel(value,max){return value<=0||max<=0?0:Math.min(4,Math.max(1,Math.ceil(value/max*4)))}
export function muscleExport(report){
 return [['Grupă','Serii principale','Serii secundare','Serii echivalente (index)','Volum extern atribuit (kg×rep, index)','Sport (minute ponderate, index)','Sport (MET×minute ponderate, index)'],
  ...report.rows.map(r=>[r.label,r.direct,r.secondary,r.sets,Math.round(r.volume*100)/100,Math.round(r.sportMinutes*100)/100,Math.round(r.sportEffort*100)/100])];
}
