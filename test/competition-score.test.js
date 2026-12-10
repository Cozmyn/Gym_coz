import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCompetition,validateMembership,daysBetween,addDays,windowFor,approvedActivity,scoreMember,uniqueActivities,rankRows,teamRanks,bodyComparison} from '../src/competition-score.js';
const from='2026-12-01',now=Date.parse(from+'T12:00:00Z'),member={joinDate:from,goalMinutes:120},range={from,to:addDays(from,13),days:14};
const activity=(id,date,seconds=1800,extra={})=>({kind:'sport',id,date,discipline:'run',seconds,span:null,manual:true,distance:5,kcal:200,...extra});
test('competition validation and date windows including preset lengths',()=>{
 for(const n of [7,30,60,90])assert.equal(daysBetween(from,validateCompetition({title:'Challenge',from,to:addDays(from,n-1),teams:['A','B']},now).to),n);
 for(const input of [{title:'',from,to:from},{title:'x',from:'2026-02-31',to:from},{title:'x',from,to:addDays(from,90)},{title:'x',from,to:from,teams:['A','a']},{title:'x',from,to:from,teams:['A']}])assert.throws(()=>validateCompetition(input,now));
 assert.throws(()=>validateMembership({alias:'A',goalMinutes:15,shareBody:false,accept:true},[]));
 assert.throws(()=>validateMembership({alias:'A',goalMinutes:120,shareBody:false,accept:false},[]));
 assert.equal(validateMembership({alias:' A ',goalMinutes:120,shareBody:false,accept:true,team:'B'},['A','B']).alias,'A');
 assert.equal(windowFor(from,addDays(from,30),now-86400000).days,0);
 assert.deepEqual(windowFor(from,addDays(from,30),now+13*86400000,'7'),{from:addDays(from,7),to:addDays(from,13),days:7});
});
test('score is capped, deduplicated and never based on external calories or weight loss',()=>{
 const rows=[activity('a',from,1800),activity('b',from,1800),activity('c',from,3600,{distance:6,kcal:400}),activity('d',addDays(from,1),1800),activity('old',addDays(from,-1))];
 const score=scoreMember(rows,member,range);assert.equal(score.sessions,3);assert.equal(score.duplicates,1);assert.equal(score.minutes,90);assert.equal(score.estimatedActiveKcal,600);assert.equal(score.disciplines.run.distanceKm,13);assert.equal(score.activeDays,2);assert.ok(score.points>=0&&score.points<=100);
 assert.equal(scoreMember([],member,range).points,0);
 assert.equal(scoreMember(rows,{...member,joinDate:addDays(from,1)},range).sessions,1);
 const max=scoreMember(Array.from({length:14},(_,n)=>activity(String(n),addDays(from,n),3600)),member,range);assert.equal(max.points,100);
 const span={start:now,end:now+3600000};assert.equal(uniqueActivities([activity('x',from,1800,{span,manual:false}),activity('y',from,1800,{kind:'gym',span,manual:false})]).duplicates,1);
 const sport={id:'s',activity:'run',variant:'steady',date:from,source:'manual',activeSeconds:1800,distanceKm:5,externalKcal:20000,externalKind:'active'};
 const estimate=approvedActivity('sport',sport,[{date:from,weight:80}]);assert.equal(estimate.kcal,315);assert.equal(approvedActivity('sport',{...sport,distanceKm:200},[]).distance,null);assert.equal(approvedActivity('sport',sport,[]).kcal,null);
});
test('gym uses execution and bounded rest; no credit for journal duration alone',()=>{
 const r={id:'g',start:now,finished:now+600000,durationSeconds:99999,logs:[{id:'a',exercise:'ex0',reps:10,workStartedAt:now,workEndedAt:now+60000,restActual:400},{id:'b',exercise:'ex0',reps:10,workStartedAt:now+400000,workEndedAt:now+460000}]};
 assert.equal(approvedActivity('gym',r,[]).seconds,300);assert.equal(approvedActivity('gym',{...r,logs:[]},[]),null);
});
test('ties, team averages and voluntary body comparison without ranking by weight',()=>{
 const rows=[{memberId:'1',alias:'B',team:'A',score:{points:70,disciplines:{}}},{memberId:'2',alias:'A',team:'A',score:{points:70,disciplines:{}}},{memberId:'3',alias:'C',team:'B',score:{points:80,disciplines:{}}}];
 assert.deepEqual(rankRows(rows).map(r=>r.rank),[1,2,2]);assert.equal(teamRanks(rows,['A','B'])[0].team,'B');assert.equal(teamRanks(rows,['A','B'])[1].points,70);
 const t=bodyComparison([{date:from,weight:80},{date:addDays(from,13),weight:79}],[{date:from,method:'bia',muscleKg:30},{date:addDays(from,13),method:'bia',muscleKg:31},{date:addDays(from,13),method:'dxa',muscleKg:40}],range);
 assert.equal(t.weightChangeKg,-1);assert.equal(t.composition[0].muscleChangeKg,1);assert.equal(t.composition.length,1);assert.equal(t.latestWeight,undefined);
});
