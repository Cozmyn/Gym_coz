// Synthetic workload only. Never run against a production database.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {writeFile} from 'node:fs/promises';
import {createPool} from '../src/database.js';
import {register} from '../src/repository.js';
import {grantAdmin,saveProfile} from '../src/profiles.js';
import {createCompetition,joinCompetition,competitionBoard,finalizeCompetition} from '../src/competition-repository.js';
import {insertSport} from '../src/sport-repository.js';
import {ownReport,reviewActivity} from '../src/integrity-repository.js';
import {utcDate,addDays} from '../src/competition-score.js';
if(process.env.TEST_MYSQL!=='1'||process.env.NODE_ENV==='production'||process.env.DB_NAME!=='gym_test'||!['127.0.0.1','localhost'].includes(process.env.DB_HOST))throw Error('Isolated CI database required');
const pool=createPool(),ids=[],results=[],now=Date.now(),date=utcDate(now);
let competitionId=null;
async function user(){
 const u={id:randomUUID(),email:randomUUID()+'@test.invalid',hash:'synthetic-no-login'};
 await register(pool,u);ids.push(u.id);return u;
}
try{
 const admin=await user();await grantAdmin(pool,admin.email);
 const {competition,code}=await createCompetition(pool,admin.id,{title:'Synthetic load test',from:date,to:addDays(date,6),teams:[]},now);competitionId=competition.id;
 let first;
 for(let n=1;n<=100;n++){
  const u=await user();first??=u;
  await saveProfile(pool,u.id,{displayName:'Synthetic '+n,shareStats:true});
  await joinCompetition(pool,u.id,{code,alias:'P'+n,team:null,goalMinutes:120,shareBody:false,accept:true},now);
  // Three distinct approved activities plus one unapproved entry, all manual.
  for(let k=0;k<4;k++){
   const r={id:'synthetic-'+k,activity:['run','walk','football','basketball'][k],variant:['steady','moderate','casual','game'][k],date,source:'manual',startedAt:null,finishedAt:null,totalSeconds:1200,activeSeconds:1200,distanceSource:'none',distanceKm:null,route:[],gpsStatus:'off'};
   await insertSport(pool,u.id,r);
   if(k<3){const report=await ownReport(pool,u.id,'sport',r.id);await reviewActivity(pool,admin.id,{userId:u.id,kind:'sport',id:r.id,decision:'approved',note:'Synthetic workload',evidenceHash:report.evidenceHash})}
  }
  if([10,50,100].includes(n)){
   const memory=process.memoryUsage().heapUsed,t0=performance.now();
   const board=await competitionBoard(pool,first.id,competitionId,{now});
   const ms=Math.round(performance.now()-t0);
   assert.equal(board.participantCount,n);assert.ok(board.rows.every(r=>r.score.sessions===3&&r.score.minutes===60));
   assert.equal(board.own.unapproved,1);assert.equal(board.rows[0].rank,1);
   const report={participants:n,approvedActivities:n*3,elapsedMs:ms,heapDeltaBytes:process.memoryUsage().heapUsed-memory};
   results.push(report);console.log('Competition benchmark '+JSON.stringify(report));
   assert.ok(ms<30000,'Local CI board took over 30 seconds; investigate query cost');
  }
 }
 const t0=performance.now();await finalizeCompetition(pool,admin.id,competitionId,now+8*86400000);
 const finalized=await competitionBoard(pool,first.id,competitionId,{now:now+8*86400000});assert.equal(finalized.status,'finalized');assert.equal(finalized.participantCount,100);
 results.push({finalizeAndReadMs:Math.round(performance.now()-t0),participants:100});
 await writeFile('competition-benchmark.json',JSON.stringify({environment:'isolated CI, synthetic data; not a hosting SLA',results},null,2));
 console.log('Benchmark completed for 10, 50 and 100 participants, including finalization.');
}finally{
 if(competitionId)await pool.execute('DELETE FROM competitions WHERE id=?',[competitionId]);
 for(const id of ids){await pool.execute('DELETE FROM admin_audit_log WHERE actor_id=?',[id]);await pool.execute('DELETE FROM users WHERE id=?',[id])}
 await pool.end();
}
