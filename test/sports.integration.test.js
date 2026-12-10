import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {createPool,initialize} from '../src/database.js';
import {createApi} from '../src/api.js';
test('sport API: private route, external kcal provenance, idempotency, weight and deletion',{skip:process.env.TEST_MYSQL!=='1',timeout:120000},async t=>{
 const pool=createPool();await initialize(pool);let api;const server=http.createServer((req,res)=>api(req,res,new URL(req.url,'http://localhost')));await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port,invite='sport-'+randomUUID(),password='sport-test-password-2026',ids=[];api=createApi(pool,{origin,signupToken:invite,secure:false});
 t.after(async()=>{for(const id of ids)await pool.execute('DELETE FROM users WHERE id=?',[id]);await new Promise(r=>server.close(r));await pool.end()});
 async function call(path,method='GET',body,cookie){const r=await fetch(origin+'/api/'+path,{method,headers:{'Content-Type':'application/json','X-Gym-Request':'1',origin,...(cookie?{cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,p:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0],cache:r.headers.get('cache-control')}}
 async function signup(){const x=await call('auth/signup','POST',{email:randomUUID()+'@test.invalid',password,invite});assert.equal(x.status,201);ids.push(x.p.user.id);return x}
 const a=await signup(),b=await signup(),aid=a.p.user.id,bid=b.p.user.id;
 a.p.state.measurements=[{id:'w1',date:'2026-11-30',weight:80,waist:null,chest:null,hips:null,arm:null,thigh:null,notes:''}];
 assert.equal((await call('state','PUT',{userId:aid,revision:0,state:a.p.state},a.cookie)).status,200);
 const at=Date.UTC(2026,11,1,10),record={id:'run-1',activity:'run',variant:'steady',date:'2026-12-01',source:'timer',startedAt:at,finishedAt:at+60000,totalSeconds:60,activeSeconds:60,distanceSource:'manual',distanceKm:.2,notes:'test',route:[{lat:50,lon:8,t:at,accuracy:5,break:true},{lat:50.00009,lon:8,t:at+5000,accuracy:5,break:false}],gpsStatus:'partial',externalKcal:15,externalKind:'active',externalSource:'Garmin'};
 assert.equal((await call('sports','POST',{userId:aid,record},b.cookie)).status,403);
 assert.equal((await call('sports','GET')).status,401);
 const saved=await call('sports','POST',{userId:aid,record},a.cookie);assert.equal(saved.status,200);assert.equal(saved.p.record.energy.active,11);assert.equal(saved.p.record.energy.externalKcal,15);assert.equal(saved.p.record.verification,'unverified');assert.equal(saved.p.record.route,undefined);
 assert.equal((await call('sports','POST',{userId:aid,record},a.cookie)).status,200);
 assert.equal((await call('sports','POST',{userId:aid,record:{...record,distanceKm:.4}},a.cookie)).status,409);
 const list=await call('sports','GET',undefined,a.cookie);assert.equal(list.p.rows.length,1);assert.equal(list.p.rows[0].route,undefined);assert.equal(list.cache,'no-store');
 assert.equal((await call('sports/run-1','GET',undefined,b.cookie)).status,404);
 assert.equal((await call('sports','GET',undefined,b.cookie)).p.rows.length,0);
 assert.equal((await call('sports/run-1','GET',undefined,a.cookie)).p.record.route.length,2);
 assert.equal((await call('sports?from=2026-12-02','GET',undefined,a.cookie)).p.rows.length,0);
 assert.equal((await call('sports','POST',{userId:aid,record:{...record,id:'invalid',activeSeconds:999}},a.cookie)).status,400);
 const comp={date:'2026-12-01',fatPercent:20,muscleKg:33,method:'bia'};
 assert.equal((await call('composition','PUT',{userId:aid,record:comp},a.cookie)).status,200);
 assert.equal((await call('composition','GET',undefined,a.cookie)).p.rows[0].muscleKg,33);
 assert.equal((await call('composition','GET',undefined,b.cookie)).p.rows.length,0);
 assert.equal((await call('composition','PUT',{userId:aid,record:comp},b.cookie)).status,403);
 assert.equal((await call('composition','DELETE',{userId:aid,date:comp.date},a.cookie)).status,200);
 assert.equal((await call('sports/run-1','DELETE',{userId:bid},b.cookie)).status,404);
 assert.equal((await call('sports/run-1','DELETE',{userId:aid},a.cookie)).status,200);
 assert.equal((await call('sports/run-1','GET',undefined,a.cookie)).status,404);
 assert.equal((await call('sports','POST',{userId:aid,record},a.cookie)).status,410);
 const [raw]=await pool.execute('SELECT route_json,payload FROM sport_activities WHERE user_id=? AND activity_id=?',[aid,record.id]);assert.equal(raw[0].route_json,'[]');assert.equal(raw[0].payload,'{}');
});
