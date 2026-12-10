import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountRequest,isSelectedAccount} from '../public/account-request.js';
const account={member:true,selection:{id:'u1'}};
const response=(payload,status=200)=>new Response(JSON.stringify(payload),{status,headers:{'Content-Type':'application/json'}});
test('shared transport scopes writes to the authenticated selection and disables HTTP caching',async()=>{
 let called=0;
 const request=createAccountRequest(account,{selected:id=>id==='u1',fetcher:async(path,options)=>{called++;assert.equal(path,'./api/sports');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');assert.equal(options.headers['X-Gym-Request'],'1');assert.equal(options.method,'POST');assert.deepEqual(JSON.parse(options.body),{userId:'u1',record:1});return response({userId:'u1',ok:true})}});
 assert.equal((await request('sports','POST',{userId:'u2',record:1})).ok,true);assert.equal(called,1);
});
test('transport rejects mismatched identity and changed account during response; preserves HTTP status',async()=>{
 const make=(fetcher,selected=()=>true,identity)=>createAccountRequest(account,{fetcher,selected,...(identity?{identity}:{})});
 await assert.rejects(make(async()=>response({userId:'u2'}))('profile'),/Identitatea/);
 let active=true;await assert.rejects(make(async()=>{active=false;return response({userId:'u1'})},()=>active)('profile'),/Identitatea/);
 await assert.rejects(make(async()=>response({error:'Conflict'},409))('sports'),e=>e.status===409&&e.message==='Conflict');
 const admin=make(async()=>response({actorId:'u1',userId:'participant'}),()=>true,p=>p.actorId??p.userId);
 assert.equal((await admin('admin/integrity/report')).userId,'participant');
 assert.equal(isSelectedAccount('u1',{getItem:()=>JSON.stringify({kind:'account',id:'u1'})}),true);
 assert.equal(isSelectedAccount('u1',{getItem:()=>JSON.stringify({kind:'guest',id:'u1'})}),false);
});
