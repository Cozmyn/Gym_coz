import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {assess,normalizeEvent,normalizeLocation,fingerprint,measurementSignals,LOCATION_TTL} from '../src/integrity.js';
const now=Date.now(),start=now-60000;
const record={id:'run1',activity:'run',variant:'jog',date:'2026-12-10',source:'timer',startedAt:start,finishedAt:now,activeSeconds:60,totalSeconds:60,distanceKm:.15,distanceSource:'manual',gpsStatus:'off',externalKcal:null};
const event=(type,at,data={})=>({type,at,receivedAt:at+10,sessionTag:'a',data});
test('online evidence is recorded, never automatically approved',()=>{
 const r=assess({kind:'sport',record,events:[event('start',start),event('finish',now)],now});assert.equal(r.status,'recorded');assert.equal(r.evidence.liveStart,true);assert.equal(r.flags.length,0);
 const m=assess({kind:'sport',record:{...record,source:'manual',startedAt:null,finishedAt:null},now});assert.equal(m.status,'unverified');assert.ok(m.flags.some(x=>x.code==='manual'));
 const delayed=assess({kind:'sport',record,events:[{...event('start',start),receivedAt:now+200000},event('finish',now)],now});assert.equal(delayed.status,'unverified');
});
test('discipline speed, overlap, manual duplicates and pause inconsistency',()=>{
 const r=assess({kind:'sport',record:{...record,distanceKm:10,externalKcal:2000,activeSeconds:30,gpsStatus:'partial'},events:[event('start',start),event('finish',now)],others:[{kind:'gym',record:{id:'g',start,finished:now}}],now});
 for(const code of ['speed','kcal_rate','overlap','timer_mismatch','gps_partial'])assert.ok(r.flags.some(x=>x.code===code),code);assert.equal(r.status,'needs_review');
 const manual={...record,source:'manual',startedAt:null,finishedAt:null};assert.ok(assess({kind:'sport',record:manual,others:[{kind:'sport',record:{...manual,id:'another'}}],now}).flags.some(x=>x.code==='similar_manual'));
});
test('sets, rests, editing and opt-in rounded location',()=>{
 const gym={id:'g',start,finished:now,status:'completed',logs:[{id:'a',exercise:'ex0',kg:40,reps:20,workStartedAt:start,workEndedAt:start+2000,confirmedAt:start+2000,restActual:1},{id:'b',exercise:'ex0',kg:40,reps:10,workStartedAt:start+500,workEndedAt:start+3000,confirmedAt:start+2100,restActual:1}]};
 const r=assess({kind:'gym',record:gym,revision:{changes_count:1},now});for(const code of ['fast_reps','set_overlap','short_rest','rapid_confirm','confirm_before_end','edited'])assert.ok(r.flags.some(x=>x.code===code),code);
 const smallOverlap={...gym,logs:[gym.logs[0],{...gym.logs[1],workStartedAt:start+1500}]};assert.ok(!assess({kind:'gym',record:smallOverlap,now}).flags.some(x=>x.code==='set_overlap'));
 assert.equal(fingerprint('gym',gym),fingerprint('gym',{...gym,notes:'updated notes'}));assert.notEqual(fingerprint('gym',gym),fingerprint('gym',{...gym,logs:gym.logs.map(l=>({...l,kg:45}))}));
 const loc={kind:'gym',activityId:'g',endpoint:'start',lat:50.123456,lon:8.123456,accuracy:5,at:now,consent:true};
 assert.equal(normalizeLocation(loc,now).lat,50.123);assert.equal(normalizeLocation(loc,now).accuracy,100);assert.throws(()=>normalizeLocation({...loc,consent:false},now));
 assert.equal(assess({kind:'gym',record:gym,locations:[{...loc,receivedAt:now-LOCATION_TTL}],now}).evidence.locationCount,0);
 assert.throws(()=>normalizeEvent({eventId:randomUUID(),kind:'gym',activityId:'g',type:'phase',phase:'bad',at:now}));
 assert.deepEqual(normalizeEvent({eventId:randomUUID(),kind:'gym',activityId:'g',type:'set',setId:'a',at:now,lat:50}).data,{setId:'a'});
});
test('body consistency is a private caution, not a medical verdict',()=>{
 assert.equal(measurementSignals([{date:'2026-12-01',weight:80},{date:'2026-12-03',weight:72}],[])[0].code,'weight_change');
 assert.equal(measurementSignals([],[{date:'2026-12-01',method:'bia',muscleKg:30},{date:'2026-12-03',method:'dxa',muscleKg:40}]).length,0);
});
