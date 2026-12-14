import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/engine.js';
import {ACTIVITIES} from '../public/activity-met.js';
import {muscles,exerciseMuscles,sportMuscles,activityMuscles,muscleReport,activityCalendar,activityMonths,muscleLevel} from '../public/muscle-model.js';
const at=Date.UTC(2026,11,14,12),date='2026-12-14';
const workout=(logs,extra={})=>({id:'m',start:at,finished:at+3000000,journalDate:date,logs,...extra});
const set=(exercise,kg,reps)=>({exercise,kg,reps,name:E.library.find(e=>e.id===exercise)?.name});
test('all catalog exercises and every named sport are mapped; generic sport is explicitly unknown',()=>{
 assert.deepEqual(Object.keys(exerciseMuscles).sort(),E.library.map(e=>e.id).sort());
 assert.deepEqual(Object.keys(sportMuscles).sort(),ACTIVITIES.map(a=>a.id).sort());
 for(const e of [...Object.values(exerciseMuscles),...Object.values(sportMuscles).filter(Boolean)]){
  assert.ok(e.primary.length>0);const ids=[...e.primary,...e.secondary];assert.equal(new Set(ids).size,ids.length);
  for(const id of ids)assert.ok(muscles[id],id);
 }
 assert.equal(activityMuscles('other','general'),null);
 assert.ok(activityMuscles('swim','breast').primary.includes('adductors'));
 assert.ok(exerciseMuscles.ex2.primary.includes('hamstrings'));assert.ok(exerciseMuscles.ex9.primary.includes('calves'));
});
test('sets, bodyweight and external volume are distinct; allocated volume is conserved',()=>{
 const w=workout([set('ex0',50,10),set('ex24',0,10),set('ex35',5,40),set('ex2',30,10)]);
 const r=muscleReport([w],[]),g=id=>r.rows.find(x=>x.id===id);
 assert.equal(r.sets,4);assert.equal(r.totalExternalVolume,800);
 assert.ok(Math.abs(r.rows.reduce((a,x)=>a+x.volume,0)-800)<1e-8);
 assert.equal(g('chest').direct,1);assert.equal(g('chest').volume,0);
 assert.equal(g('quads').direct,1);assert.ok(g('quads').volume>0);assert.equal(g('hamstrings').direct,1);
 assert.equal(g('abs').direct,1);assert.equal(muscleReport([workout(w.logs,{archived:true})],[]).sets,0);
});
test('sport minutes and warmup stay separate from resistance volume; unknown activities remain unassigned',()=>{
 const w=workout([],{warmup:{machine:'bike',confirmedAt:at+600000,elapsedSeconds:600}});
 const sport=[{activity:'walk',variant:'moderate',date,activeSeconds:1800},{activity:'other',customName:'Custom',date,activeSeconds:600}];
 const r=muscleReport([w],sport),g=id=>r.rows.find(x=>x.id===id);
 assert.equal(r.sets,0);assert.equal(r.totalExternalVolume,0);assert.equal(r.sportMinutes,50);assert.equal(r.unmappedSportMinutes,10);
 assert.equal(g('calves').sportMinutes,35);assert.ok(Math.abs(g('calves').sportEffort-148)<1e-8);assert.equal(g('quads').sportMinutes,40);assert.equal(g('quads').sets,0);
 assert.equal(muscleReport([w],sport,{from:'2026-12-15'}).sportMinutes,0);
});
test('calendar uses gym duration and active sport minutes, excludes archived and has four intensity bands',()=>{
 const h=[workout([],{}),workout([],{archived:true}),workout([],{journalDate:'2026-12-13',finished:at+600000})];
 const days=activityCalendar(h,[{date,activeSeconds:1200}],at);
 assert.equal(days.length,84);const d=days.find(x=>x.date===date);assert.equal(d.count,2);assert.equal(d.seconds,4200);assert.equal(d.level,4);
 assert.equal(days.find(x=>x.date==='2026-12-13').level,1);assert.ok(days.find(x=>x.date==='2026-12-15').future);
 assert.ok(activityCalendar(h,[],at,1).every(x=>x.date<days[0].date));assert.equal(muscleLevel(0,10),0);assert.equal(muscleLevel(1,10),1);assert.equal(muscleLevel(10,10),4);
});

test('running and walking at the same duration differ in the MET effort index, not assigned minutes',()=>{
 const walk=muscleReport([],[{activity:'walk',variant:'moderate',date,activeSeconds:1800}]).rows.find(r=>r.id==='calves');
 const run=muscleReport([],[{activity:'run',variant:'steady',date,activeSeconds:1800}]).rows.find(r=>r.id==='calves');
 const padel=muscleReport([],[{activity:'padel',variant:'general',date,activeSeconds:1800}]);
 assert.equal(walk.sportMinutes,run.sportMinutes);assert.ok(run.sportEffort>walk.sportEffort);
 assert.equal(padel.rows.find(r=>r.id==='quads').sportMinutes,30);assert.equal(padel.rows.find(r=>r.id==='quads').sportEffort,0);
 assert.equal(padel.metCoveredMinutes,0);
});

test('complete monthly calendars align weekdays, include leap days and navigate without overlap',()=>{
 const h=[workout([],{}),workout([],{archived:true})];
 const months=activityMonths(h,[{date,activeSeconds:1200}],at);
 assert.deepEqual(months.map(m=>m.key),['2026-12','2026-11','2026-10']);
 assert.equal(months[0].cells.filter(Boolean).length,31);
 assert.equal(months[0].cells[0],null);assert.equal(months[0].cells[1].date,'2026-12-01');
 assert.equal(months[0].activeDays,1);assert.equal(months[0].count,2);assert.equal(months[0].seconds,4200);
 assert.equal(months[0].cells.find(d=>d?.date===date).level,4);
 assert.ok(months[0].cells.find(d=>d?.date==='2026-12-31').future);
 assert.deepEqual(activityMonths(h,[],at,1).map(m=>m.key),['2026-09','2026-08','2026-07']);
 const leap=activityMonths([],[],Date.UTC(2024,1,15,12));assert.equal(leap[0].cells.filter(Boolean).length,29);
 const january=activityMonths([],[],Date.UTC(2026,0,15,12));assert.deepEqual(january.map(m=>m.key),['2026-01','2025-12','2025-11']);
 for(const m of months){assert.equal(m.cells.length%7,0);assert.ok(m.cells.filter(Boolean).every(d=>d.date.startsWith(m.key)))}
});
