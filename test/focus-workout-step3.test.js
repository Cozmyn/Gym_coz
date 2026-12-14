import test from 'node:test';
import assert from 'node:assert/strict';
import {estimateGymSession,estimateGym,weightForEstimate,energyDescription} from '../public/energy.js';
import {overviewInsights} from '../public/analytics.js';
import {privateSportCache,normalizeSportPrivate} from '../public/sport-model.js';
const at=Date.UTC(2026,11,7,12);
const workout={id:'w',start:at,finished:at+1800000,status:'completed',journalDate:'2026-12-07',items:[{id:'ex0',sets:2}],logs:[{id:'l',exercise:'ex0',name:'Leg Press',kg:40,reps:12,restActual:60,rir:2,rpe:8}]};
test('session estimates use duration even when execution timestamps are absent',()=>{
 const w=weightForEstimate([],workout.journalDate,80);
 assert.equal(estimateGym(workout,w).active,null);
 const e=estimateGymSession(workout,w);assert.equal(e.active,105);assert.equal(e.gross,147);assert.equal(e.weightBasis,'user-estimate');
 const warm={...workout,warmup:{machine:'treadmill',elapsedSeconds:600,confirmedAt:at+600000}};
 assert.equal(estimateGymSession(warm,w).active,109);assert.equal(estimateGymSession(warm,w).gross,151);
 const missing=estimateGymSession(workout,null);assert.equal(missing.active,null);assert.equal(missing.quality,'missing-weight');assert.match(energyDescription(missing),/greutatea corporală/);
 assert.equal(weightForEstimate([{date:'2026-12-08',weight:81}],workout.journalDate).basis,'later-measurement');
 assert.equal(weightForEstimate([{date:'2026-12-06',weight:79},{date:'2026-12-08',weight:81}],workout.journalDate,80).kg,79);
});
test('overview compares weeks, records, completion and recovery',()=>{
 const next={...workout,id:'w2',start:at+7*86400000,finished:at+7*86400000+1800000,journalDate:'2026-12-14',logs:[{...workout.logs[0],id:'l2',kg:45,restActual:90}]};
 const result=overviewInsights([workout,next],{},next.finished);
 assert.equal(result.heat.length,84);assert.equal(result.week.sets,1);assert.equal(result.priorWeek.sets,1);assert.equal(result.recordCount,1);
 assert.equal(result.records[0].kg,45);assert.equal(result.completion,50);assert.equal(result.rest,75);assert.equal(result.rir,2);assert.equal(result.rpe,8);
});
test('legacy sport coordinates disappear while numeric distance and timing survive',()=>{
 const points=[{lat:50,lon:8,t:at,accuracy:5,break:true},{lat:50.00009,lon:8,t:at+5000,accuracy:5,break:false}];
 const legacy={id:'run',activity:'run',variant:'steady',date:'2026-12-07',source:'timer',startedAt:at,finishedAt:at+60000,totalSeconds:60,activeSeconds:60,distanceKm:.2,distanceSource:'manual',gpsStatus:'partial',route:points};
 const clean=normalizeSportPrivate(legacy);assert.equal(clean.route,undefined);assert.equal(clean.gpsStatus,undefined);assert.equal(clean.distanceKm,.2);assert.equal(clean.activeSeconds,60);
 const cache=privateSportCache({rows:[legacy],active:null,pending:[{kind:'put',record:legacy,summary:legacy}],routes:{run:points}});
 assert.equal(cache.rows[0].route,undefined);assert.equal(cache.pending[0].record.route,undefined);assert.deepEqual(cache.routes,{});
});
