import test from 'node:test';
import assert from 'node:assert/strict';
import {validateProfile,validateInvite,inviteStatus,parsePage} from '../src/profiles.js';
test('private defaults and strict profile validation',()=>{
 const p=validateProfile({});assert.equal(p.shareStats,false);assert.equal(p.shareBody,false);assert.equal(p.heightCm,null);
 assert.equal(validateProfile({displayName:' Ana ',heightCm:172.123}).heightCm,172.12);
 for(const v of [{role:'admin'},{heightCm:0},{heightCm:'172'},{heightCm:Infinity},{shareBody:true},{shareStats:'true'},{targetDate:'2026-02-30'},{goalType:'invalid'},{displayName:'x'.repeat(81)}])assert.throws(()=>validateProfile(v));
});
test('invitation validation, expiration and pagination',()=>{
 assert.deepEqual(validateInvite({email:' Ana@Example.COM ',hours:48}),{email:'ana@example.com',hours:48});
 for(const v of [{email:'invalid'},{email:'a@example.com',hours:0},{email:'a@example.com',hours:169}])assert.throws(()=>validateInvite(v));
 assert.equal(inviteStatus({expires_at:100},99),'active');assert.equal(inviteStatus({expires_at:100},100),'expired');assert.equal(inviteStatus({expires_at:100,used_at:50},99),'used');assert.equal(inviteStatus({expires_at:100,revoked_at:50},99),'revoked');
 assert.equal(parsePage(null),0);assert.equal(parsePage('2'),2);assert.throws(()=>parsePage('-1'));
});
