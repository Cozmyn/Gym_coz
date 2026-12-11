import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {createPool,initialize} from '../src/database.js';
import {createApi} from '../src/api.js';
import {grantAdmin,createHostingInvitation} from '../src/profiles.js';
test('competition accounts: three isolated users, invitations, admin authorization and suspension',{skip:process.env.TEST_MYSQL!=='1',timeout:120000},async t=>{
 const pool=createPool();await initialize(pool);
 let api;const server=http.createServer((req,res)=>api(req,res,new URL(req.url,'http://localhost')));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port,legacy='integration-legacy-'+randomUUID(),password='test-competition-password-2026',ids=[],invites=[];
 api=createApi(pool,{origin,signupToken:legacy,secure:false});
 t.after(async()=>{for(const id of invites){await pool.execute('DELETE FROM admin_audit_log WHERE subject_id=?',[id]);await pool.execute('DELETE FROM account_invitations WHERE id=?',[id])}for(const id of ids){await pool.execute('DELETE FROM admin_audit_log WHERE actor_id=? OR subject_id=?',[id,id]);await pool.execute('DELETE FROM users WHERE id=?',[id])}await new Promise(resolve=>server.close(resolve));await pool.end()});
 async function call(path,method='GET',body,cookie){const r=await fetch(origin+'/api/'+path,{method,headers:{'content-type':'application/json','x-gym-request':'1',origin,...(cookie?{cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,p:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}}
 const email=()=>randomUUID()+'@test.invalid';
 async function signup(address,invite){const r=await call('auth/signup','POST',{email:address,password,invite});if(r.status===201)ids.push(r.p.user.id);return r}
 // The old shared token is intentionally passed in createApi options: it
 // must no longer authorize signup, even if a deployment still sets it.
 assert.equal((await signup(email(),legacy)).status,403);
 assert.equal((await call('auth/session')).status,401);
 async function hostedSignup(){const address=email(),inv=await createHostingInvitation(pool,address);invites.push(inv.id);return signup(address,inv.code)}
 const admin=await hostedSignup();assert.equal(admin.status,201);const aid=admin.p.user.id;
 const b=await hostedSignup();assert.equal(b.status,201);const bid=b.p.user.id;
 assert.equal((await call('auth/session','GET',undefined,b.cookie)).p.user.id,bid);
 assert.equal((await call('admin/users','GET',undefined,b.cookie)).status,403);
 assert.equal((await call('profile','PUT',{userId:aid,profile:{displayName:'Other'}},b.cookie)).status,403);
 assert.equal((await call('profile','PUT',{userId:bid,profile:{role:'admin'}},b.cookie)).status,400);
 assert.equal((await call('profile','PUT',{userId:bid,profile:{displayName:'Participant B',heightCm:182,shareStats:true}},b.cookie)).status,200);
 assert.equal((await call('profile','GET',undefined,admin.cookie)).p.profile.heightCm,null);
 assert.equal(await grantAdmin(pool,admin.p.user.email),true);
 assert.equal((await call('state','GET',undefined,admin.cookie)).status,401);
 const login=await call('auth/login','POST',{email:admin.p.user.email,password});assert.equal(login.status,200);const ac=login.cookie;
 assert.equal((await call('profile','GET',undefined,ac)).p.role,'admin');
 const cEmail=email();
 const invite=await call('admin/invitations','POST',{userId:aid,email:cEmail,hours:48},ac);assert.equal(invite.status,201);invites.push(invite.p.id);
 assert.equal((await call('admin/invitations','POST',{userId:bid,email:email()},b.cookie)).status,403);
 // Shared bootstrap codes remain invalid; individual invitations are still usable.
 api=createApi(pool,{origin,secure:false});
 assert.equal((await signup(email(),legacy)).status,403);
 assert.equal((await signup(email(),invite.p.code)).status,403);
 const c=await signup(cEmail,invite.p.code);assert.equal(c.status,201);const cid=c.p.user.id;
 assert.equal((await signup(cEmail,invite.p.code)).status,403);
 assert.equal((await call('profile','PUT',{userId:cid,profile:{displayName:'Participant C',heightCm:165}},c.cookie)).status,200);
 const snapshot=b.p.state;snapshot.measurements=[{id:'m1',date:'2026-12-01',weight:82,waist:null,chest:null,hips:null,arm:null,thigh:null,notes:''}];
 assert.equal((await call('state','PUT',{userId:bid,revision:0,state:snapshot},b.cookie)).status,200);
 assert.equal((await call('profile','GET',undefined,b.cookie)).p.latestWeight.kg,82);
 assert.equal((await call('profile','GET',undefined,c.cookie)).p.latestWeight,null);
 assert.equal((await call('state','GET',undefined,c.cookie)).p.state.measurements.length,0);
 const listed=await call('admin/invitations','GET',undefined,ac);assert.equal(listed.status,200);assert.ok(listed.p.invitations.some(i=>i.id===invite.p.id&&i.status==='used'));assert.ok(!JSON.stringify(listed.p).includes(invite.p.code));
 const rev=await call('admin/invitations','POST',{userId:aid,email:email(),hours:1},ac);assert.equal(rev.status,201);invites.push(rev.p.id);
 assert.equal((await call('admin/invitations/'+rev.p.id+'/revoke','POST',{userId:aid},ac)).p.status,'revoked');assert.equal((await signup(rev.p.email,rev.p.code)).status,403);
 assert.equal((await call('admin/users/'+bid+'/status','PUT',{userId:aid,suspended:true},ac)).status,200);
 assert.equal((await call('state','GET',undefined,b.cookie)).status,401);
 assert.equal((await call('auth/session','GET',undefined,b.cookie)).status,401);
 assert.equal((await call('auth/login','POST',{email:b.p.user.email,password})).status,401);
 assert.equal((await call('admin/users/'+aid+'/status','PUT',{userId:aid,suspended:true},ac)).status,403);
 assert.equal((await call('admin/users/'+bid+'/status','PUT',{userId:aid,suspended:false},ac)).status,200);
 const resumed=await call('auth/login','POST',{email:b.p.user.email,password});assert.equal(resumed.status,200);assert.equal(resumed.p.state.measurements[0].weight,82);
 assert.equal((await call('profile','GET',undefined,resumed.cookie)).p.profile.heightCm,182);
 const expired=await createHostingInvitation(pool,email());invites.push(expired.id);await pool.execute('UPDATE account_invitations SET expires_at=? WHERE id=?',[Date.now()-1,expired.id]);assert.equal((await signup(expired.email,expired.code)).status,403);
 assert.equal((await call('auth/logout','POST',{userId:bid},resumed.cookie)).status,200);assert.equal((await call('auth/session','GET',undefined,resumed.cookie)).status,401);
});
