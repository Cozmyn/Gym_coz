import './config.js';
import {createPool} from './database.js';
import {grantAdmin} from './profiles.js';
if(process.argv.length!==3){console.error('Usage: npm run account:admin -- existing-account@example.com');process.exit(1)}
const pool=createPool();try{if(await grantAdmin(pool,process.argv[2]))console.log('Administrator configured. Sign in again.');else{console.error('Existing account not found.');process.exitCode=1}}catch{console.error('Cannot grant administrator. Check migration, account status and database connection.');process.exitCode=1}finally{await pool.end()}
