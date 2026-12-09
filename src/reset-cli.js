import {createPool} from './database.js';
import {resetPassword} from './reset-password.js';
import {createInterface} from 'node:readline';
if(process.argv.length!==3||process.stdin.isTTY){console.error('Usage: provide the email as argument and a new password through non-echoed stdin (see docs/STEP-5.md).');process.exit(1)}
const rl=createInterface({input:process.stdin,crlfDelay:Infinity});
let password;for await(const line of rl){password=line;break}rl.close();
if(typeof password!=='string'){console.error('No password received.');process.exit(1)}
const pool=createPool();try{if(!await resetPassword(pool,process.argv[2],password)){console.error('Account not found.');process.exitCode=1}else console.log('Password reset; all sessions revoked.')}catch{console.error('Password reset failed. Verify password policy and DB connection.');process.exitCode=1}finally{password=undefined;await pool.end()}
