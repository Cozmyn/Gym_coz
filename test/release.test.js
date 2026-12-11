import test from 'node:test';
import assert from 'node:assert/strict';
import {scryptSync} from 'node:crypto';
import {hashPassword,verifyPassword,passwordNeedsUpgrade,cookieHeader,safeMutation} from '../src/security.js';
import {config} from '../src/config.js';
import {parseBackup,isRestorableEmpty,backupOwner,accountBackup} from '../public/backup.js';
import {emptyState} from '../src/validate.js';
import {saveMeasurement} from '../public/analytics.js';
test('legacy hashes verify, new password hashes use stronger scrypt parameters',async()=>{const password='legacy-test-password-2026',salt='1234567890abcdef1234567890abcdef',old='scrypt-v1:'+salt+':'+scryptSync(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024}).toString('hex');assert.ok(await verifyPassword(password,old));assert.ok(passwordNeedsUpgrade(old));const next=await hashPassword(password);assert.match(next,/^scrypt-v2:/);assert.ok(!passwordNeedsUpgrade(next));assert.ok(await verifyPassword(password,next));assert.ok(!await verifyPassword('wrong',next));assert.match(cookieHeader('abc',true,3600),/HttpOnly; SameSite=Strict; Max-Age=3600; Secure/);assert.equal(safeMutation({headers:{origin:'https://other.invalid','x-gym-request':'1','content-type':'application/json'}},'https://gym.invalid'),false)});
test('production requires HTTPS and valid port; shared signup token is ignored',()=>{assert.throws(()=>config({NODE_ENV:'production',APP_ORIGIN:'http://gym.invalid'}));assert.throws(()=>config({APP_ORIGIN:'https://gym.invalid/app'}));assert.equal(config({NODE_ENV:'production',APP_ORIGIN:'https://gym.invalid',SIGNUP_TOKEN:'short'}).signupToken,undefined);assert.throws(()=>config({PORT:'invalid'}));assert.equal(config({NODE_ENV:'production',APP_ORIGIN:'https://gym.invalid'}).host,'127.0.0.1')});
test('backup parsing validates original schema, does not overwrite existing profiles',()=>{const state=emptyState();assert.ok(isRestorableEmpty(state));saveMeasurement(state.measurements,{id:'m1',date:'2026-12-09',weight:82,notes:''});assert.ok(!isRestorableEmpty(state));const backup=JSON.stringify({schemaVersion:2,state});assert.deepEqual(parseBackup(backup),state);assert.throws(()=>parseBackup('invalid'));assert.throws(()=>parseBackup(JSON.stringify({schemaVersion:3,state})));assert.throws(()=>parseBackup(JSON.stringify({schemaVersion:2,state:{...state,session:{id:'active'}}})));assert.throws(()=>parseBackup(JSON.stringify({schemaVersion:2,state:{...state,measurements:[{id:'m',date:'2026-13-40',weight:82}]}})));const legacy=emptyState();delete legacy.programs;delete legacy.measurements;assert.deepEqual(parseBackup(JSON.stringify({schemaVersion:2,state:legacy})),emptyState())});

test('account backups are tagged and cannot be accidentally restored in another account',()=>{
 const state=emptyState();state.exerciseSets['A:ex0']=8;
 const raw=JSON.stringify(accountBackup(state,'owner-a'));
 assert.equal(backupOwner(raw),'owner-a');assert.deepEqual(parseBackup(raw,'owner-a'),state);
 assert.throws(()=>parseBackup(raw,'owner-b'),/altui cont/);
 const legacy=JSON.stringify({schemaVersion:2,state});assert.equal(backupOwner(legacy),null);
 assert.deepEqual(parseBackup(legacy,'owner-a'),state);
});
