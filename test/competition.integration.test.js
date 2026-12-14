import {createHostingInvitation} from '../src/profiles.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {createPool,initialize} from '../src/database.js';
import {createApi} from '../src/api.js';
import {grantAdmin,saveProfile} from '../src/profiles.js';
import {register,writeState,readState} from '../src/repository.js';
import {insertSport,deleteSport} from '../src/sport-repository.js';
import {ownReport,reviewActivity} from '../src/integrity-repository.js';
import {createCompetition,rotateCompetitionCode,previewCompetition,joinCompetition,finalizeCompetition} from '../src/competition-repository.js';
import {utcDate,addDays} from '../src/competition-score.js';
import * as F from '../public/focus-engine.js';
test('ten participants: private competition, automatic eligibility, caps, consent, team results and final snapshot',{skip:process.env.TEST_MYSQL!=='1',timeout:120000},async t=>{
 const pool=createPool();await initialize(pool);let api;const server=http.createServer((req,res)=>api(req,res,new URL(req.url,'http://localhost')));await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port,invite='competition-'+randomUUID(),password='competition-test-password-2026',ids=[],comps=[];api=createApi(pool,{origin,signupToken:invite,secure:false});
 t.after(async()=>{for(const id of invitations){await pool.execute('DELETE FROM admin_audit_log WHERE subject_id=?',[id]);await pool.execute('DELETE FROM account_invitations WHERE id=?',[id])}for(const id of comps)await pool.execute('DELETE FROM competitions WHERE id=?',[id]);for(const id of ids){await pool.execute('DELETE FROM admin_audit_log WHERE actor_id=?',[id]);await pool.execute('DELETE FROM users WHERE id=?',[id])}await new Promise(r=>server.close(r));await pool.end()});
 async function call(path,method='GET',body,cookie){const r=await fetch(origin+'/api/'+path,{method,headers:{'content-type':'application/json','x-gym-request':'1',origin,...(cookie?{cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,p:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],cache:r.headers.get('cache-control')}}
 const invitations=[];async function signup(){const email=randomUUID()+'@test.invalid',inv=await createHostingInvitation(pool,email);invitations.push(inv.id);const x=await call('auth/signup','POST',{email,password,invite:inv.code});assert.equal(x.status,201);ids.push(x.p.user.id);return x}
 const admin=await signup(),a=await signup(),b=await signup(),aid=a.p.user.id,bid=b.p.user.id,actor=admin.p.user.id;
 await grantAdmin(pool,admin.p.user.email);const ac=(await call('auth/login','POST',{email:admin.p.user.email,password})).cookie;
 const now=Date.now(),date=utcDate(now),spec={title:'Synthetic 10',from:date,to:date,teams:['A','B']};
 assert.equal((await call('admin/competitions','POST',{userId:aid,competition:spec},a.cookie)).status,403);
 // The old private records remain readable, but new enrollments and
 // competition codes are no longer reachable through HTTP.
 assert.equal((await call('admin/competitions','POST',{userId:actor,competition:spec},ac)).status,404);
 const created=await createCompetition(pool,actor,spec,now),id=created.competition.id;comps.push(id);const old=created.code;
 const rotate=await rotateCompetitionCode(pool,actor,id,now),code=rotate.code;assert.notEqual(code,old);
 assert.equal((await call('admin/competitions/'+id+'/rotate','POST',{userId:actor},ac)).status,404);
 assert.equal((await call('competitions/preview','POST',{userId:aid,code},a.cookie)).status,404);
 await assert.rejects(()=>previewCompetition(pool,aid,old,now),e=>e.status===404);
 assert.equal((await previewCompetition(pool,aid,code,now)).competition.id,id);
 const board='competitions/'+id+'/board',membership={code,alias:'P1',goalMinutes:120,team:'A',shareBody:true,accept:true};
 assert.equal((await call(board)).status,401);assert.equal((await call(board,'GET',undefined,a.cookie)).status,403);
 assert.equal((await call('competitions/join','POST',{userId:aid,membership},a.cookie)).status,404);
 await assert.rejects(()=>joinCompetition(pool,aid,membership,now),e=>e.status===403);
 const common='competitions/board?window=30';
 assert.equal((await call(common)).status,401);
 let initial=await call(common,'GET',undefined,a.cookie);assert.equal(initial.status,200);
 assert.ok(initial.p.rows.some(r=>r.isMe));assert.ok(initial.p.rows.some(r=>!r.isMe));
 assert.equal(initial.p.own.score.recorded.sessions,0);
 assert.ok(!JSON.stringify(initial.p).includes(a.p.user.email));
 await saveProfile(pool,aid,{displayName:'Private name A',heightCm:180,shareStats:true,shareBody:true});
 await saveProfile(pool,bid,{displayName:'Private name B',shareStats:true,shareBody:true});
 await joinCompetition(pool,aid,membership,now);
 await assert.rejects(()=>joinCompetition(pool,bid,membership,now),e=>e.status===409);
 await joinCompetition(pool,bid,{...membership,alias:'P2',team:'B'},now);
 let gymUser=null;
 for(let n=3;n<=10;n++){const user={id:randomUUID(),email:randomUUID()+'@test.invalid',hash:'not-a-login-test'};await register(pool,user);ids.push(user.id);if(n===3)gymUser=user.id;await saveProfile(pool,user.id,{displayName:'Private '+n,shareStats:true});await joinCompetition(pool,user.id,{...membership,alias:'P'+n,team:n%2?'A':'B',shareBody:false},now)}
 const w=await readState(pool,aid);w.state.measurements=[{id:'w1',date,weight:80,waist:null,chest:null,hips:null,arm:null,thigh:null,notes:''}];assert.ok(!(await writeState(pool,aid,w.revision,w.state)).conflict);
 const run=(rid,seconds,distance,external=999)=>({id:rid,activity:'run',variant:'steady',date,source:'manual',startedAt:null,finishedAt:null,totalSeconds:seconds,activeSeconds:seconds,distanceSource:'manual',distanceKm:distance,externalKcal:external,externalKind:'active',externalSource:'test',route:[],gpsStatus:'off'});
 await insertSport(pool,aid,run('a1',1800,5));await insertSport(pool,aid,run('a2',2700,6));await insertSport(pool,aid,run('a3',1800,5));await insertSport(pool,bid,run('b1',300,.5));await insertSport(pool,bid,run('b2',3600,8));
 async function approve(user,rid,decision='approved'){const report=await ownReport(pool,user,'sport',rid);return reviewActivity(pool,actor,{userId:user,kind:'sport',id:rid,decision,note:'Synthetic review',evidenceHash:report.evidenceHash})}
 // No administrator approval: all eligible activities count immediately.
 // Real Focus history: reuse the existing engine and account state repository,
 // not a fabricated sports representation of a gym session.
 const start=Math.max(Date.parse(date+'T00:00:00Z'),Date.now()-60000),gym=F.create('A',start,'gym-competition-test',{work:1,rest:0,transition:0,prepare:0});
 gym.items=gym.items.slice(0,1);gym.items[0].sets=1;F.start(gym,start);F.tick(gym,start+1000);F.confirmSet(gym,{kg:40,reps:12},start+1000,'gym-set');gym.journalDate=date;
 const gs=await readState(pool,gymUser);gs.state.history=[gym];assert.ok(!(await writeState(pool,gymUser,gs.revision,gs.state)).conflict);
 const shared=await call(common+'&body=1','GET',undefined,a.cookie);assert.equal(shared.status,200,JSON.stringify(shared.p));
 assert.ok(shared.p.participantCount>=11);assert.equal(shared.p.own.score.recorded.sessions,3);assert.equal(shared.p.own.score.recorded.minutes,105);assert.equal(shared.p.own.score.recorded.estimatedCount,3);assert.ok(shared.p.own.score.recorded.estimatedGrossKcal>shared.p.own.score.recorded.estimatedActiveKcal);assert.equal(shared.p.own.score.minutes,60);assert.equal(shared.p.own.score.sessions,2);
 const other=shared.p.rows.find(r=>r.alias==='Private name B');assert.equal(other.score.recorded.sessions,2);assert.equal(other.score.sessions,2);assert.ok(!JSON.stringify(shared.p).includes(a.p.user.email));assert.ok(!JSON.stringify(shared.p).includes('weightKg'));
 const filtered=await call(common+'&discipline=run&metric=minutes','GET',undefined,a.cookie);
 // Other parallel SQL tests may create/delete accounts between requests.
 assert.ok(filtered.p.rows.some(r=>r.isMe));assert.ok(filtered.p.rows.some(r=>r.alias==='Private name B'));assert.ok(filtered.p.rows.some(r=>r.alias==='Private 3'));
 let live=await call(board+'?body=1','GET',undefined,a.cookie);assert.equal(live.status,200,JSON.stringify(live.p));assert.equal(live.cache,'no-store');assert.equal(live.p.participantCount,10);assert.equal(live.p.rows[0].alias,'P1');assert.equal(live.p.own.score.minutes,60);assert.equal(live.p.own.score.sessions,2);assert.equal(live.p.own.score.duplicates,1);assert.ok(live.p.own.score.estimatedActiveKcal<999);assert.equal(live.p.teams.length,2);assert.equal(live.p.bodyRows.length,2);
 assert.ok(!JSON.stringify(live.p).includes(a.p.user.email));assert.ok(!JSON.stringify(live.p).includes('Private name'));assert.ok(!JSON.stringify(live.p).includes('externalKcal'));assert.ok(!JSON.stringify(live.p).includes('weightKg'));
 const distance=await call(board+'?discipline=run&metric=distanceKm&window=7','GET',undefined,a.cookie);assert.equal(distance.status,200);assert.equal(distance.p.rows[0].alias,'P1');assert.equal(distance.p.rows[0].score.disciplines.run.distanceKm,9);
 const running=await call(board+'?discipline=run&metric=minutes','GET',undefined,a.cookie);assert.equal(running.status,200);assert.equal(running.p.rows.length,2);assert.equal(running.p.rows[0].score.disciplines.run.minutes,60);
 const gymRank=await call(board+'?discipline=gym&metric=sessions','GET',undefined,a.cookie);assert.equal(gymRank.status,200);assert.equal(gymRank.p.rows.length,1);assert.equal(gymRank.p.rows[0].alias,'P3');assert.equal(gymRank.p.rows[0].score.disciplines.gym.sessions,1);
 assert.equal((await call(board+'?discipline=football&metric=distanceKm','GET',undefined,a.cookie)).status,400);
 assert.equal((await call('admin/competitions/'+id+'/board','GET',undefined,a.cookie)).status,403);
 assert.equal((await call('admin/competitions/'+id+'/board?body=1','GET',undefined,ac)).p.bodyRows.length,0);
 assert.equal((await call('competitions/'+id+'/body','POST',{userId:aid,shareBody:false},a.cookie)).status,200);
 assert.equal((await call(board+'?body=1','GET',undefined,a.cookie)).p.bodyRows.length,0);
 await saveProfile(pool,bid,{displayName:'Private name B',shareStats:false});assert.equal((await call(board,'GET',undefined,a.cookie)).p.participantCount,9);assert.equal((await call(board,'GET',undefined,b.cookie)).status,403);
 await saveProfile(pool,bid,{shareStats:true,shareBody:true});assert.equal((await call(board,'GET',undefined,a.cookie)).p.participantCount,10);
 // A matching manual entry is deduplicated without blocking valid activities.
 await insertSport(pool,aid,run('a4',1800,5));live=await call(board,'GET',undefined,a.cookie);assert.equal(live.status,200);assert.equal(live.p.own.score.sessions,2);assert.equal(live.p.own.unapproved,0);assert.equal(live.p.own.score.duplicates,2);
 await approve(aid,'a2','excluded');live=await call(board,'GET',undefined,a.cookie);assert.equal(live.p.own.score.sessions,1);assert.equal(live.p.own.unapproved,1);
 await approve(aid,'a2','reset');live=await call(board,'GET',undefined,a.cookie);assert.equal(live.p.own.score.sessions,2);assert.equal(live.p.own.unapproved,0);
 gym.logs[0].kg=45;const revisedGym=await readState(pool,gymUser);revisedGym.state.history=[gym];await writeState(pool,gymUser,revisedGym.revision,revisedGym.state);const changedGym=await call(board+'?discipline=gym&metric=sessions','GET',undefined,a.cookie);assert.equal(changedGym.status,200);assert.equal(changedGym.p.rows.length,1);
 assert.equal((await call('admin/competitions/'+id+'/finalize','POST',{userId:actor},ac)).status,409);
 await finalizeCompetition(pool,actor,id,now+86400000);
 const frozen=await call(board,'GET',undefined,a.cookie);assert.equal(frozen.status,200);assert.equal(frozen.p.status,'finalized');assert.equal(frozen.p.own.score.minutes,60);
 await deleteSport(pool,aid,'a2');const unchanged=await call(board,'GET',undefined,a.cookie);assert.deepEqual(unchanged.p.own.score,frozen.p.own.score);
 assert.equal((await call('competitions/'+id+'/leave','POST',{userId:bid},b.cookie)).status,200);assert.equal((await call(board,'GET',undefined,a.cookie)).p.participantCount,9);assert.equal((await call(board,'GET',undefined,b.cookie)).status,403);
 await assert.rejects(()=>joinCompetition(pool,bid,membership,now),e=>e.status===409);
 const [stored]=await pool.execute('SELECT score_json FROM competition_scores WHERE competition_id=?',[id]);assert.equal(stored.length,9);assert.ok(stored.every(x=>!x.score_json.includes('weightKg')));
});
