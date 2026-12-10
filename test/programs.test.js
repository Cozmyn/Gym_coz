import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/engine.js';
import * as F from '../public/focus-engine.js';
import * as P from '../public/programs.js';
import {details,exerciseIds} from '../public/catalog.js';
import {validateState,emptyState} from '../src/validate.js';
import {journalRows} from '../public/journal.js';
import {parseBackup,isRestorableEmpty} from '../public/backup.js';
const standard={work:40,rest:90,transition:30,prepare:0,step:2.5};
const p={id:'p-test',name:'Full Body',archived:false,items:[P.createSlot('ex15','slot-row',standard,{sets:2,min:10,max:12}),P.createSlot('ex16','slot-press',standard,{sets:1,min:8,max:10,inheritTimers:false,work:50,rest:75,transition:20,prepare:5,step:1})]};
test('catalog has 50 unique exercises with metadata, bilingual names and valid alternatives',()=>{assert.equal(E.library.length,50);assert.equal(new Set(exerciseIds).size,50);for(const e of E.library){assert.ok(e.ro&&details[e.id]?.instructions);assert.ok(details[e.id].alternatives.every(id=>P.exerciseById(id)))}assert.equal(E.plans.A.reduce((n,e)=>n+e.sets,0),13);assert.equal(E.plans.B.reduce((n,e)=>n+e.sets,0),12)});
test('custom template validates, estimates, inherits timer standards, freezes each session',()=>{const clean=P.normalizeProgram(p),items=P.materialize(clean,{...standard,work:60});assert.equal(items[0].work,60);assert.equal(items[1].work,50);assert.equal(items[1].prepare,5);assert.deepEqual(P.estimate(items),{exercises:2,sets:3,seconds:295,untimed:false});const session=F.create(p.id,1000,'test-session',{...standard,work:60},{},clean);assert.equal(session.title,'Full Body');clean.items[0].sets=9;clean.name='Renamed';assert.equal(session.items[0].sets,2);assert.equal(session.title,'Full Body');const state=emptyState();state.programs=[p];state.session=session;assert.equal(validateState(state),state)});
test('custom workout automatically transitions and saves true values',()=>{const template={...p,items:[P.createSlot('ex15','slot-row',standard,{sets:1,inheritTimers:false,work:2,transition:3,prepare:0}),P.createSlot('ex16','slot-press',standard,{sets:1,inheritTimers:false,work:4,prepare:0})]};const s=F.create(template.id,1000,'custom',standard,{},template);F.start(s,1000);F.tick(s,3000);assert.equal(s.phase,'transition');F.tick(s,6000);assert.equal(s.phase,'wait');F.confirmSet(s,{kg:30,reps:12,pain:0},6500,'row1');assert.equal(s.index,1);assert.equal(s.phase,'work');assert.equal(s.clock.total,4000);F.tick(s,10500);F.confirmSet(s,{kg:20,reps:10,pain:''},11000,'row2');assert.equal(s.phase,'complete');assert.equal(E.sessionMetrics(s).volume,560);const state=emptyState();state.history=[s];state.programs=[{...template,archived:true}];assert.equal(validateState(state),state);assert.equal(journalRows([s],{all:true,year:2026,month:11,program:template.id}).length,1)});
test('duplicate templates preserve originals; reject invalid keys/targets and archived start',()=>{let n=0;const copy=P.templateFromBuiltin('A','p-copy',()=>String(++n),standard,{});assert.equal(copy.items.length,6);copy.items[0].sets=5;assert.equal(E.plans.A[0].sets,2);const duplicate=P.duplicateProgram(copy,'p-copy2',()=>String(++n));assert.notEqual(duplicate.items[0].key,copy.items[0].key);assert.throws(()=>P.normalizeProgram({...p,items:[p.items[0],p.items[0]]}));assert.throws(()=>P.normalizeProgram({...p,items:[{...p.items[0],exerciseId:'bad'}]}));assert.throws(()=>P.normalizeProgram({...p,items:[{...p.items[0],min:15,max:12}]}));assert.throws(()=>F.create(p.id,0,'x',standard,{}, {...p,archived:true}));const state=emptyState();state.programs=[p,p];assert.throws(()=>validateState(state))});

test('library and built-in series overrides are independent, validated and copied without freezing timers',()=>{
 const state=emptyState();state.exerciseSets=P.withSetCount(state.exerciseSets,'ex0',4);state.exerciseSets=P.withSetCount(state.exerciseSets,'A:ex0',5);
 assert.equal(P.librarySets('ex0',state.exerciseSets),4);assert.equal(P.librarySets('ex0',{}),E.library.find(e=>e.id==='ex0').sets);
 const item=P.createSlot('ex0','new-slot',standard,{sets:P.librarySets('ex0',state.exerciseSets)});assert.equal(item.sets,4);
 const old=F.create('A',1000,'before',standard),next=F.create('A',2000,'after',{...standard,rest:75},{},null,state.exerciseSets);
 assert.equal(old.items[0].sets,2);assert.equal(next.items[0].sets,5);assert.equal(next.items[0].rest,75);assert.equal(E.plans.A[0].sets,2);
 const cfg={...standard,sets:3,min:8,max:10};const configured=F.create('A',2000,'configured',standard,{'A:ex0':cfg},null,state.exerciseSets);assert.equal(configured.items[0].sets,5);assert.equal(configured.items[0].min,8);
 let n=0;const copy=P.templateFromBuiltin('A','p-new',()=>String(++n),standard,{},state.exerciseSets);assert.equal(copy.items[0].sets,5);assert.equal(copy.items[0].inheritTimers,true);assert.equal(P.materialize(copy,{...standard,rest:66})[0].rest,66);
 assert.equal(validateState(state),state);assert.throws(()=>P.withSetCount({},'ex0',0));assert.throws(()=>P.withSetCount({},'ex0',31));assert.throws(()=>P.withSetCount({},'ex0',2.5));assert.throws(()=>P.withSetCount({},'A:ex49',2));assert.throws(()=>validateState({...state,exerciseSets:{ex0:31}}));assert.throws(()=>validateState({...state,exerciseSets:null}));const legacy={...state};delete legacy.exerciseSets;assert.equal(validateState(legacy),legacy);
});

test('series preferences survive backup and are not an empty profile',()=>{
 const s=emptyState();s.exerciseSets={ex0:4,'A:ex0':3};assert.equal(isRestorableEmpty(s),false);assert.deepEqual(parseBackup(JSON.stringify({schemaVersion:2,state:s})),s);const old=emptyState();delete old.exerciseSets;assert.deepEqual(parseBackup(JSON.stringify({schemaVersion:2,state:old})),old);
});
