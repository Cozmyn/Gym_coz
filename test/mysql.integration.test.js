import {createHostingInvitation} from '../src/profiles.js';
import test from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';import {randomUUID,scryptSync} from 'node:crypto';
import {resetPassword} from '../src/reset-password.js';
import {consumeLimit} from '../src/rate-limit.js';import {createPool,initialize} from '../src/database.js';import {createApi} from '../src/api.js';import * as F from '../public/focus-engine.js';
test('real MySQL: auth, isolation, atomic sync, idempotency, conflicts and normalized sets',{skip:process.env.TEST_MYSQL!=='1',timeout:60000},async t=>{
 const pool=createPool();await initialize(pool);
 let api;const server=http.createServer((req,res)=>api(req,res,new URL(req.url,'http://localhost')));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port,invite='only-for-integration-test-12345';api=createApi(pool,{origin,signupToken:invite,secure:false});
 const userIds=[],invites=[];t.after(async()=>{for(const id of invites){await pool.execute('DELETE FROM admin_audit_log WHERE subject_id=?',[id]);await pool.execute('DELETE FROM account_invitations WHERE id=?',[id])}for(const id of userIds)await pool.execute('DELETE FROM users WHERE id=?',[id]);await new Promise(resolve=>server.close(resolve));await pool.end()});
 async function call(path,method='GET',body,cookie,overrideOrigin=origin){const r=await fetch(origin+'/api/'+path,{method,headers:{'content-type':'application/json','x-gym-request':'1',origin:overrideOrigin,...(cookie?{cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,payload:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],cache:r.headers.get('cache-control')}}
 const password='test-password-only-2026';
 assert.equal((await call('state')).status,401);
 const bad=await call('auth/signup','POST',{email:'test@example.com',password,invite:'wrong'});assert.equal(bad.status,403);
 async function signup(){const email=randomUUID()+'@test.invalid',inv=await createHostingInvitation(pool,email);invites.push(inv.id);return call('auth/signup','POST',{email,password,invite:inv.code})}
 const a=await signup();assert.equal(a.status,201);userIds.push(a.payload.user.id);
 const b=await signup();assert.equal(b.status,201);userIds.push(b.payload.user.id);
 assert.notEqual(a.payload.user.id,b.payload.user.id);assert.equal(a.payload.revision,0);
 const state=a.payload.state,s=F.create('A',Date.now(),'integration-workout',{work:1,rest:0,transition:0});s.items=s.items.slice(0,1);s.items[0].sets=2;F.start(s,s.start);F.tick(s,s.start+1000);F.confirmSet(s,{kg:40,reps:12,pain:'',notes:"Note ' SQL text"},s.start+1000,'set1');F.tick(s,s.start+2000);F.confirmSet(s,{kg:45,reps:10,pain:0},s.start+2000,'set2');state.history.push(s);
 const write={userId:a.payload.user.id,revision:0,state};
 assert.equal((await call('state','PUT',write,a.cookie,'https://evil.example')).status,403);
 assert.equal((await call('state','PUT',write,b.cookie)).status,403);
 const one=await call('state','PUT',write,a.cookie);assert.equal(one.status,200);assert.equal(one.payload.revision,1);
 const repeat=await call('state','PUT',write,a.cookie);assert.equal(repeat.status,200);assert.equal(repeat.payload.revision,1);
 const [sets]=await pool.execute('SELECT COUNT(*) AS n,SUM(weight_kg*reps) AS volume FROM workout_sets WHERE user_id=?',[a.payload.user.id]);assert.equal(Number(sets[0].n),2);assert.equal(Number(sets[0].volume),930);
 const remote=await call('state','GET',undefined,a.cookie);assert.equal(remote.cache,'no-store');assert.deepEqual(remote.payload.state,state);
 assert.equal((await call('state','GET',undefined,b.cookie)).payload.state.history.length,0);
 state.history[0].logs[1].kg=47.5;
 assert.equal((await call('state','PUT',write,a.cookie)).status,409);
 write.revision=1;assert.equal((await call('state','PUT',write,a.cookie)).status,200);
 const [edited]=await pool.execute('SELECT COUNT(*) AS n,SUM(weight_kg*reps) AS volume FROM workout_sets WHERE user_id=?',[a.payload.user.id]);assert.equal(Number(edited[0].n),2);assert.equal(Number(edited[0].volume),955);
 const invalid=structuredClone(write);invalid.revision=2;invalid.state.history[0].logs[0].reps=0;assert.equal((await call('state','PUT',invalid,a.cookie)).status,400);assert.equal((await call('state','GET',undefined,a.cookie)).payload.revision,2);
 const salt='1234567890abcdef1234567890abcdef',legacy='scrypt-v1:'+salt+':'+scryptSync(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024}).toString('hex');await pool.execute('UPDATE users SET password_hash=? WHERE id=?',[legacy,a.payload.user.id]);
 const login=await call('auth/login','POST',{email:a.payload.user.email,password});assert.equal(login.status,200);assert.equal(login.payload.state.history.length,1);const [hashes]=await pool.execute('SELECT password_hash FROM users WHERE id=?',[a.payload.user.id]);assert.match(hashes[0].password_hash,/^scrypt-v2:/);
 assert.equal((await call('auth/login','POST',{email:a.payload.user.email,password:'wrong'})).status,401);
 assert.equal((await call('auth/logout','POST',{},login.cookie)).status,200);assert.equal((await call('state','GET',undefined,login.cookie)).status,401);
 const recoveryPassword='recovery-test-password-2026';assert.ok(await resetPassword(pool,a.payload.user.email,recoveryPassword));assert.equal((await call('state','GET',undefined,a.cookie)).status,401);assert.equal((await call('auth/login','POST',{email:a.payload.user.email,password})).status,401);const recovered=await call('auth/login','POST',{email:a.payload.user.email,password:recoveryPassword});assert.equal(recovered.status,200);assert.equal(recovered.payload.state.history.length,1);
 const key='test-'+randomUUID(),now=Date.now();assert.equal(await consumeLimit(pool,key,2,1000,now),true);assert.equal(await consumeLimit(pool,key,2,1000,now+1),true);assert.equal(await consumeLimit(pool,key,2,1000,now+2),false);assert.equal(await consumeLimit(pool,key,2,1000,now+1001),true);
});
