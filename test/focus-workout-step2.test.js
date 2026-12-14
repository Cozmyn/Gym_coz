import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../public/focus-engine.js';
import * as P from '../public/programs.js';
import {emptyState,validateState} from '../public/state-validation.js';
const options={optimized:true,smartTimers:true,manualFinish:true,targetMinutes:50};
const create=(id='A',standard={},overrides={})=>F.create(id,1000,'step2',standard,{},null,overrides,options);
test('new A/B each have 15 sets and seven exercises; shoulders and calves twice',()=>{
 for(const id of ['A','B']){
  const s=create(id),m=P.estimateWithWarmup(s.items);
  assert.equal(m.sets,15);assert.equal(m.exercises,7);
  assert.ok(m.seconds>=2400&&m.seconds<=2800,JSON.stringify(m));
  assert.equal(s.items.find(e=>e.id==='ex9').sets,2);
  assert.equal(s.items.find(e=>e.id==='ex19').sets,2);
  assert.equal(s.targetMinutes,50);
  assert.ok(P.validSetKey(id+':ex19'));assert.ok(P.validSetKey(id+':ex9'));
 }
 assert.equal(create().items[0].id,'ex2');assert.equal(create('B').items[0].id,'ex6');
 assert.equal(create('B').items.find(e=>e.id==='ex4').sets,2);
 assert.ok(P.validSetKey('B:ex8'));assert.ok(P.validSetKey('A:ex4'));
});
test('account overrides and copies preserve user settings and optimized exercise order',()=>{
 const s=create('A',{work:15,rest:75,transition:30},{'A:ex0':4});
 assert.equal(s.items.find(e=>e.id==='ex0').sets,4);
 assert.equal(s.items.find(e=>e.id==='ex9').work,15);
 assert.equal(s.items.find(e=>e.id==='ex2').rest,75);
 const copy=P.templateFromBuiltin('A','p-copy',(()=>{let n=0;return()=>String(++n)})(),{}, {},{},true);
 assert.deepEqual(copy.items.map(e=>e.exerciseId),P.recommendedPlans.A.map(e=>e.id));
 assert.equal(copy.items.find(e=>e.exerciseId==='ex9').max,20);
 assert.equal(P.recommendedTimers(P.exerciseById('ex43'),{}).work,40);
});
test('live estimate includes cardio, first setup and exact timer without changing state',()=>{
 const s=create();F.selectWarmup(s,'bike',1000);
 const estimate=P.estimateWithWarmup(s.items);
 assert.equal(F.timeBudget(s,1000).total,estimate.seconds);
 F.startFreeWarmup(s,1000);
 assert.equal(F.timeBudget(s,301000).total,estimate.seconds);
 F.finishWarmup(s,601000);F.confirmWarmup(s,'',601000);
 assert.equal(F.timeBudget(s,601000).total,estimate.seconds);
 F.startNextNow(s,751000);
 assert.equal(F.timeBudget(s,751000).total,estimate.seconds);
 F.finishWork(s,791000);
 assert.equal(F.timeBudget(s,791000).total,estimate.seconds);
 F.confirmSet(s,{kg:10,reps:10},792000,'set-one');
 assert.equal(F.timeBudget(s,792000).total,estimate.seconds);
 const original=JSON.stringify(s);
 assert.ok(F.timeBudget(s,10000000).over);assert.equal(JSON.stringify(s),original);
 const state=emptyState();state.session=s;state.prefs.workoutMinutes=50;
 assert.equal(validateState(state),state);assert.throws(()=>validateState({...state,prefs:{...state.prefs,workoutMinutes:5}}));
});
test('untimed sets are estimated; adding exercises changes the forecast',()=>{
 const s=create('A',{work:0});F.selectWarmup(s,'bike',1000);
 const original=F.timeBudget(s,1000).total;
 assert.ok(original>P.estimate(s.items,true).seconds+600);
 F.appendExercise(s,'ex21',2,'extra',1000);
 assert.ok(F.timeBudget(s,1000).total>original);
});
