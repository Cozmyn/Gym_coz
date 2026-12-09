import mysql from 'mysql2/promise';
import { readFile } from 'node:fs/promises';
const env=process.env;
export function createPool(){
 for(const key of ['DB_USER','DB_NAME'])if(!env[key])throw Error('Missing '+key);
 return mysql.createPool({host:env.DB_HOST||'127.0.0.1',port:Number(env.DB_PORT||3306),user:env.DB_USER,password:env.DB_PASSWORD||'',database:env.DB_NAME,charset:'utf8mb4',connectionLimit:5,waitForConnections:true,queueLimit:30,connectTimeout:10000,dateStrings:true,supportBigNumbers:true,bigNumberStrings:true});
}
export async function initialize(pool){const sql=await readFile(new URL('../db/schema.sql',import.meta.url),'utf8');for(const stmt of sql.split(';').map(s=>s.trim()).filter(Boolean))await pool.query(stmt)}
export async function transaction(pool,fn){const c=await pool.getConnection();try{await c.beginTransaction();const result=await fn(c);await c.commit();return result}catch(e){await c.rollback();throw e}finally{c.release()}}
