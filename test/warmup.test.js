import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../public/focus-engine.js';
import * as E from '../public/engine.js';
import * as A from '../public/analytics.js';
import {emptyState,validateState} from '../src/validate.js';
import {parseBackup} from '../public/backup.js';
const input={kg:40,reps:12,pain:0,rir:2,rpe:8,notes:''};
function create(id='warm'){const s=F.create('A',1000,id,{work:10,rest:90,transition:30,prepare:0});s.items=s.items.slice(0,2);s.items[0].sets=2;s.items[1].sets=1;return s}
function active(s){const state=emptyState();state.session=s;assert.equal(validateState(state),state)}
test('warmup pauses, survives serialization, expires to distance entry, and starts first exercise only on confirmation',()=>{
 let s=create();assert.ok(F.canWarmup(s));assert.throws(()=>F.startWarmup(s,'invalid',5,1000));assert.throws(()=>F.startWarmup(s,'bike',0,1000));
 F.startWarmup(s,'bike',5,1000);assert.equal(s.phase,'warmup');assert.equal(E.remaining(s.clock,1000),300000);active(s);assert.equal(F.start(s,1000),false);
 F.pause(s,61000);assert.equal(E.remaining(s.clock,100000),240000);s=JSON.parse(JSON.stringify(s));active(s);F.pause(s,121000);assert.equal(E.remaining(s.clock,121000),240000);
 assert.ok(F.tick(s,361000,[],false));assert.equal(s.phase,'warmup-log');assert.equal(s.warmup.elapsedSeconds,300);assert.equal(s.logs.length,0);active(s);F.tick(s,400000,[],true);assert.equal(s.phase,'warmup-log');
 assert.throws(()=>F.confirmWarmup(s,-1,400000));assert.equal(s.phase,'warmup-log');F.confirmWarmup(s,'2.125',400000);assert.equal(s.phase,'warmup-transition');assert.equal(s.warmup.distanceKm,2.125);assert.equal(E.remaining(s.clock,400000),30000);active(s);assert.equal(F.tick(s,430000,[],false),false);assert.equal(s.phase,'warmup-transition');assert.ok(F.tick(s,431000,[],true));assert.equal(s.phase,'work');assert.equal(s.workStartedAt,431000);assert.equal(s.logs.length,0);active(s);assert.ok(!F.canWarmup(s));assert.throws(()=>F.confirmWarmup(s,5,432000));
});
test('early end records elapsed excluding pauses; unknown distance stays null',()=>{const s=create();F.startWarmup(s,'elliptical',10,1000);F.pause(s,31000);F.finishWarmup(s,91000);assert.equal(s.warmup.elapsedSeconds,30);F.confirmWarmup(s,'',92000);assert.equal(s.warmup.distanceKm,null);assert.equal(s.phase,'warmup-transition');active(s);F.startNextNow(s,93000);assert.equal(s.phase,'work');active(s)});
test('immediate next-set/next-exercise requires confirmation and saves actual rest, respects prepare and transition overrides',()=>{
 const s=create();F.start(s,1000);F.tick(s,11000);assert.equal(s.phase,'rest');assert.throws(()=>F.startNextNow(s,12000));assert.equal(s.logs.length,0);F.confirmSet(s,input,13000,'a');F.pause(s,14000);F.startNextNow(s,15000);assert.equal(s.phase,'work');assert.equal(s.logs[0].restActual,4);assert.equal(s.logs.length,1);assert.throws(()=>F.startNextNow(s,16000));
 F.tick(s,25000);assert.equal(s.phase,'transition');F.applyTransition(s,65,26000);assert.equal(s.items[1].transition,65);assert.equal(E.remaining(s.clock,26000),65000);assert.throws(()=>F.startNextNow(s,27000));F.confirmSet(s,input,28000,'b');s.items[1].prepare=5;F.startNextNow(s,29000);assert.equal(s.index,1);assert.equal(s.phase,'prepare');assert.equal(s.logs[1].restActual,4);F.tick(s,34000);F.tick(s,44000);F.confirmSet(s,{...input,kg:20,reps:10},45000,'c');assert.equal(s.status,'completed');assert.equal(E.sessionMetrics(s).volume,1160);
});
test('warmup survives history, JSON restore and XLSX table data without changing strength metrics or requiring fields on old workouts',()=>{
 const old=create('old');F.start(old,1000);F.tick(old,11000);F.confirmSet(old,input,12000,'oldset');old.status='partial';old.finished=13000;old.phase='complete';old.clock=null;
 const s=create();F.startWarmup(s,'treadmill',2,1000);F.finishWarmup(s,61000);F.confirmWarmup(s,1.234,62000);F.startNextNow(s,62000);F.tick(s,72000);F.confirmSet(s,input,73000,'a');s.status='partial';s.finished=74000;s.phase='complete';s.clock=null;
 const state=emptyState();state.history=[old,s];assert.equal(validateState(state),state);assert.deepEqual(parseBackup(JSON.stringify({schemaVersion:2,state})),state);const tables=A.exportTables(state);assert.equal(tables.length,3);assert.equal(tables[0].rows[1][9],null);assert.equal(tables[0].rows[2][9],'Bandă de alergare');assert.equal(tables[0].rows[2][11],60);assert.equal(tables[0].rows[2][12],1.234);assert.equal(A.summary(A.trainingRows(state.history)).volume,960);
 const invalid=structuredClone(state);invalid.history[1].warmup.distanceKm=-5;assert.throws(()=>validateState(invalid));const unfinished=create('unfinished');F.startWarmup(unfinished,'bike',5,1000);F.finishWarmup(unfinished,61000);unfinished.status='partial';unfinished.finished=61000;unfinished.phase='complete';unfinished.clock=null;state.history.push(unfinished);assert.equal(validateState(state),state);assert.equal(A.exportTables(state)[0].rows.length,4);assert.equal(A.summary(A.trainingRows(state.history)).sets,2);
});

test('free cardio selection, elapsed time beyond 60 min, paused reload, distance and old state compatibility',()=>{
 let s=create('free');F.selectWarmup(s,'bike',1000);assert.equal(s.phase,'warmup-ready');active(s);F.selectWarmup(s,'elliptical',2000);active(s);assert.equal(s.warmupMachine,'elliptical');assert.ok(F.skipWarmup(s,2500));assert.equal(s.phase,'ready');F.selectWarmup(s,'treadmill',3000);F.startFreeWarmup(s,4000);assert.equal(s.clock,null);assert.equal(s.warmup.plannedSeconds,null);active(s);assert.equal(F.warmupElapsedMs(s,14000),10000);assert.equal(F.tick(s,3704000),false);assert.equal(s.phase,'warmup');assert.throws(()=>F.selectWarmup(s,'bike',3704000));F.pause(s,3704000);active(s);s=JSON.parse(JSON.stringify(s));assert.equal(F.warmupElapsedMs(s,3804000),3700000);F.pause(s,3804000);assert.equal(F.warmupElapsedMs(s,3814000),3710000);F.finishWarmup(s,3814000);assert.equal(s.warmup.elapsedSeconds,3710);active(s);F.confirmWarmup(s,'2.345',3815000);assert.equal(s.phase,'warmup-transition');active(s);F.startNextNow(s,3815000);assert.equal(s.phase,'work');assert.equal(s.warmup.distanceKm,2.345);active(s);F.tick(s,3825000);F.confirmSet(s,input,3826000,'free-set');s.status='partial';s.finished=3826000;s.phase='complete';s.clock=null;const state=emptyState();state.history=[s];assert.equal(validateState(state),state);assert.deepEqual(parseBackup(JSON.stringify({schemaVersion:2,state})),state);const rows=A.exportTables(state)[0].rows;assert.equal(rows[1][10],null);assert.equal(rows[1][11],3710);assert.equal(rows[1][12],2.345);
});

test('post-cardio transition uses first exercise configuration and preserves pause, resume, reload, manual skip and preparation',()=>{
 let s=create();s.items[0].transition=65;s.items[0].prepare=5;
 F.selectWarmup(s,'bike',1000);F.startFreeWarmup(s,1000);F.finishWarmup(s,61000);F.confirmWarmup(s,1.5,62000);
 assert.equal(s.phase,'warmup-transition');assert.equal(E.remaining(s.clock,62000),65000);assert.equal(s.pendingSet,null);assert.equal(s.logs.length,0);active(s);
 F.pause(s,72000);assert.equal(E.remaining(s.clock,200000),55000);s=JSON.parse(JSON.stringify(s));active(s);
 F.applyTransition(s,30,200000);assert.equal(s.clock.end,null);assert.equal(E.remaining(s.clock,200000),30000);
 F.pause(s,210000);assert.equal(F.tick(s,239000),false);assert.equal(s.phase,'warmup-transition');
 F.startNextNow(s,239000);assert.equal(s.phase,'prepare');F.tick(s,244000);assert.equal(s.phase,'work');assert.equal(s.logs.length,0);assert.equal(s.warmup.distanceKm,1.5);active(s);
 const invalid=create();invalid.phase='warmup-transition';invalid.clock=E.timer(30,1000);assert.throws(()=>active(invalid));
 const zero=create();zero.items[0].transition=0;F.selectWarmup(zero,'elliptical',1000);F.startFreeWarmup(zero,1000);F.finishWarmup(zero,61000);F.confirmWarmup(zero,1,62000);assert.equal(zero.phase,'work');active(zero);
 const skip=create();F.selectWarmup(skip,'treadmill',1000);F.startFreeWarmup(skip,1000);F.finishWarmup(skip,61000);F.confirmWarmup(skip,1,62000);assert.ok(F.skipPhase(skip,63000));assert.equal(skip.phase,'work');active(skip);
});
