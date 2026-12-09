import './config.js';
import {createPool,initialize} from './database.js';const pool=createPool();try{await initialize(pool);console.log('Schema initialized.')}finally{await pool.end()}
