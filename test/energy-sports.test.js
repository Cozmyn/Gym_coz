import test from 'node:test';
import assert from 'node:assert/strict';
import {ACTIVITIES,ACTIVITY_MAP,exerciseMet,variantFor,MET_VERSION} from '../public/activity-met.js';
import {metCalories,estimateSport,estimateGym,weightAt,bmi,bodyTrend} from '../public/energy.js';
import {metres,acceptPoint,routeMetrics,routePaths} from '../public/gps.js';
import {normalizeSport,sportSummary,pauseSession,resumeSession,elapsedSeconds} from '../public/sport-model.js';
const at=Date.UTC(2026,11,1,10),point=(lat,lon,t,broken=false,accuracy=5)=>({lat,lon,t,break:broken,accuracy});
const manual={id:'manual-1',activity:'run',variant:'steady',date:'2026-12-01',source:'manual',startedAt:null,finishedAt:null,activeSeconds:1800,totalSeconds:2100,distanceKm:4.2,distanceSource:'manual',notes:'',externalKcal:320,externalKind:'active',externalSource:'Garmin',gpsStatus:'off',route:[]};
test('catalog coverage, provenance and MET formula',()=>{
 assert.ok(ACTIVITIES.length>=24);
 assert.equal(variantFor('football','casual').code,'15610');assert.equal(variantFor('run','steady').met,8.5);assert.equal(variantFor('swim','freestyle').met,5.8);
 assert.equal(variantFor('padel','general').met,null);assert.equal(variantFor('futnet','general').met,null);
 for(let i=0;i<50;i++)assert.ok(exerciseMet('ex'+i)?.code);
 for(const a of ACTIVITIES)for(const v of a.variants){if(v.met!=null){assert.match(v.code,/^\d{5}$/);assert.match(v.source,/^https:\/\/pacompendium.com\//)}}
 assert.deepEqual(metCalories(4,80,3600),{gross:336,active:252});assert.equal(metCalories(4,null,3600),null);
 const e=estimateSport(normalizeSport(manual),{kg:80,date:'2026-11-30'});assert.equal(e.active,315);assert.equal(e.gross,357);assert.equal(e.externalKcal,320);assert.equal(e.version,MET_VERSION);
 assert.equal(estimateSport({...manual,activity:'padel',variant:'general'}, {kg:80,date:'2026-11-30'}).active,null);
 const s=sportSummary([{...manual,energy:e}]);assert.equal(s.estimatedActive,315);assert.equal(s.declaredActive,320);assert.equal(s.sessions,1);
});
test('historical weight, BMI and trends do not infer muscle',()=>{
 const rows=[{date:'2026-12-01',weight:80},{date:'2026-12-03',weight:79},{date:'2026-12-09',weight:78},{date:'2026-12-10',weight:77}];
 assert.deepEqual(weightAt(rows,'2026-12-02'),{kg:80,date:'2026-12-01'});assert.equal(weightAt(rows,'2026-11-01'),null);
 assert.ok(Math.abs(bmi(80,180)-24.69136)<.0001);
 const t=bodyTrend(rows);assert.equal(t.initial,79.5);assert.equal(t.latest,77.5);assert.equal(t.change,-2);assert.equal(t.overlap,false);assert.equal(bodyTrend(rows.slice(0,2)).overlap,true);
});
test('GPS geometry ignores gaps and rejects bad fixes, not fake distance',()=>{
 const a=point(50,8,at,true),b=point(50.00009,8,at+5000),c=point(50.001,8,at+60000,true),d=point(50.00109,8,at+65000);
 assert.ok(metres(a,b)>9&&metres(a,b)<11);
 assert.equal(acceptPoint([a],point(50,8,at+1000),45).reason,'interval');
 assert.equal(acceptPoint([a],point(50,8,at+5000,false,70),45).reason,'accuracy');
 assert.equal(acceptPoint([a],point(51,8,at+5000),45).reason,'speed');
 assert.ok(acceptPoint([a],b,45).accepted);
 const metrics=routeMetrics([a,b,c,d],45);assert.equal(metrics.segments,2);assert.equal(metrics.distanceKm,.02);assert.equal(metrics.coveredSeconds,10);assert.equal(routePaths([a,b,c,d]).length,2);
});
test('manual fallback, route recomputation and validation',()=>{
 const r=normalizeSport(manual);assert.equal(r.distanceKm,4.2);assert.equal(r.externalSource,'Garmin');assert.equal(r.totalSeconds-r.activeSeconds,300);
 for(const invalid of [{...manual,activity:'__proto__'},{...manual,activeSeconds:0},{...manual,externalSource:''},{...manual,externalKind:'invalid'},{...manual,route:[point(50,8,at,true)]},{...manual,distanceSource:'gps'},{...manual,date:'2026-02-31'}])assert.throws(()=>normalizeSport(invalid));
 const route=[point(50,8,at,true),point(50.00009,8,at+5000)];
 const timer={...manual,source:'timer',startedAt:at,finishedAt:at+5000,totalSeconds:5,activeSeconds:5,distanceSource:'gps',distanceKm:999,gpsStatus:'recorded',route};
 assert.equal(normalizeSport(timer).distanceKm,.01);assert.equal(normalizeSport(timer).gpsStatus,'recorded');
 assert.equal(normalizeSport({...timer,gpsStatus:'partial',distanceSource:'manual',distanceKm:4.2}).distanceKm,4.2);
});
test('elapsed timer preserves pauses and gym calculations avoid overlapping intervals',()=>{
 const s={runningSince:at,accumulated:0};pauseSession(s,at+10000);resumeSession(s,at+30000);assert.equal(elapsedSeconds(s,at+40000),20);
 const w={start:at,finished:at+120000,logs:[{id:'a',exercise:'ex0',reps:10,workStartedAt:at+1000,workEndedAt:at+61000},{id:'b',exercise:'ex0',reps:10,workStartedAt:at+31000,workEndedAt:at+91000},{id:'c',exercise:'ex35',reps:1},{id:'d',exercise:'ex0',reps:10,workStartedAt:at+120000,workEndedAt:at+200000}]};
 const e=estimateGym(w,{kg:80,date:'2026-12-01'});assert.equal(e.knownSets,2);assert.equal(e.sets.find(l=>l.id==='b').seconds,30);assert.equal(e.sets.find(l=>l.id==='c').active,null);assert.equal(e.active,5);
 assert.equal(estimateGym(w,null).active,null);
});
