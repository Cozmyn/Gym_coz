import test from 'node:test';
import assert from 'node:assert/strict';
import {transaction} from '../src/database.js';
const deadlock=()=>Object.assign(Error('deadlock'),{code:'ER_LOCK_DEADLOCK'});
function fixture(){const calls=[];return {calls,pool:{async getConnection(){calls.push('get');return {async beginTransaction(){calls.push('begin')},async commit(){calls.push('commit')},async rollback(){calls.push('rollback')},release(){calls.push('release')}}}}}}
test('transaction retries only explicit deadlocks on a fresh released connection',async()=>{
 const {calls,pool}=fixture();let n=0;
 const value=await transaction(pool,async()=>{if(++n===1)throw deadlock();return 42});
 assert.equal(value,42);assert.equal(n,2);assert.deepEqual(calls,['get','begin','rollback','release','get','begin','commit','release']);
});
test('transaction is bounded and does not retry application or ambiguous failures',async()=>{
 const {calls,pool}=fixture();await assert.rejects(transaction(pool,async()=>{throw deadlock()}),/deadlock/);assert.equal(calls.filter(x=>x==='get').length,3);
 const second=fixture();await assert.rejects(transaction(second.pool,async()=>{throw Error('network')}),/network/);assert.equal(second.calls.filter(x=>x==='get').length,1);
});
