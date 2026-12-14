import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../public/focus-engine.js';
import * as E from '../public/engine.js';
import {emptyState,validateState} from '../public/state-validation.js';
const opts={smartTimers:true,manualFinish:true};
const input={kg:40,reps:12};
const make=(standard={})=>F.create('A',1000,'focus-step1',standard,{},null,{},opts);
const set=(s,t,id)=>{F.finishWork(s,t);F.confirmSet(s,input,t+1,id);};
test('smart timings are present before saving settings and target the incoming exercise',()=>{
 const s=make(); assert.equal(s.items[0].rest,120);assert.equal(s.items[2].transition,150);
 s.items=s.items.slice(1,3);s.items[0].sets=1;
 F.start(s,1000);F.finishWork(s,2000);
 assert.equal(s.clock.total,150000);assert.equal(F.displayIndex(s),1);assert.equal(E.current(s).id,'ex1');
 F.confirmSet(s,input,3000,'a');assert.equal(s.logs[0].exercise,'ex1');
 assert.equal(E.remaining(s.clock,3000),149000);
 const explicit=make({rest:11,transition:22});assert.equal(explicit.items[0].rest,11);assert.equal(explicit.items[2].transition,22);
});
test('preview is visible only during the last series and never duplicates transition header',()=>{
 const s=make();assert.equal(F.previewExercise(s),null);
 F.start(s,1000);set(s,2000,'one');assert.equal(F.previewExercise(s),null);
 F.startNextNow(s,3000);assert.equal(F.previewExercise(s).id,'ex1');
 F.finishWork(s,4000);assert.equal(F.previewExercise(s),null);assert.equal(F.displayIndex(s),1);
});
test('defer preserves already logged series, identity, order and reload',()=>{
 let s=make();s.items=s.items.slice(0,3);F.start(s,1000);set(s,2000,'one');
 const key=s.items[0].key;F.deferExercise(s,3000);assert.deepEqual(s.items.map(x=>x.id),['ex1','ex2','ex0']);
 assert.equal(s.items[2].key,key);assert.equal(E.count(s,2),1);assert.equal(s.items[2].skipped,false);
 s=JSON.parse(JSON.stringify(s));const state=emptyState();state.session=s;assert.equal(validateState(state),state);
 assert.equal(s.index,0);assert.equal(s.phase,'ready');
});
test('deferring or replacing the destination during transition never changes confirmed source series',()=>{
 const s=make();s.items[0].sets=1;F.start(s,1000);set(s,2000,'source');
 F.deferExercise(s,3000);assert.equal(s.items[F.displayIndex(s)].id,'ex2');assert.equal(s.clock.total,150000);
 F.replace(s,E.library.find(e=>e.id==='ex12'),4000);assert.equal(s.items[F.displayIndex(s)].id,'ex12');
 assert.equal(s.logs[0].exercise,'ex0');assert.equal(s.pendingSet.slot,s.items[0].key);
 const state=emptyState();state.session=s;assert.equal(validateState(state),state);
});
test('replacement after some sets preserves logs and remaining set count',()=>{
 const s=make();s.items[0].sets=3;F.start(s,1000);set(s,2000,'one');
 F.replace(s,E.library.find(e=>e.id==='ex11'),3000);
 assert.equal(s.items[0].sets,1);assert.equal(s.items[0].skipped,false);assert.equal(s.items[1].sets,2);
 assert.equal(s.logs[0].exercise,'ex0');assert.equal(E.current(s).id,'ex11');
});
test('last set waits for manual finish; append resumes transition and survives validation',()=>{
 let s=make();s.items=s.items.slice(0,1);s.items[0].sets=1;F.start(s,1000);set(s,2000,'last');
 assert.equal(s.phase,'review');assert.equal(s.status,'active');assert.equal(F.tick(s,900000),false);
 const state=emptyState();state.session=s;assert.equal(validateState(state),state);
 F.appendExercise(s,'ex2',1,'added',3000);assert.equal(s.phase,'transition');assert.equal(s.clock.total,150000);
 F.startNextNow(s,4000);assert.equal(E.current(s).id,'ex2');set(s,5000,'added-set');assert.equal(s.phase,'review');
 s=JSON.parse(JSON.stringify(s));F.startNextNow(s,6000);assert.equal(s.status,'completed');assert.equal(s.logs.length,2);
 const saved=emptyState();saved.history=[s];assert.equal(validateState(saved),saved);
});
