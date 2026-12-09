import {digest} from './security.js';
import {transaction} from './database.js';
// Persistent fixed-window counters. No raw e-mail or address stored.
// The per-origin ingress cap deliberately does not trust forwarded IP headers.
export async function consumeLimit(pool,key,limit,windowMs,now=Date.now()){
 const hash=digest(key);
 return transaction(pool,async c=>{
  await c.execute('INSERT INTO auth_limits (key_hash,attempts,expires_at) VALUES (?,0,?) ON DUPLICATE KEY UPDATE key_hash=VALUES(key_hash)',[hash,now+windowMs]);
  const [rows]=await c.execute('SELECT attempts,expires_at FROM auth_limits WHERE key_hash=? FOR UPDATE',[hash]);
  const expired=Number(rows[0].expires_at)<=now,n=expired?1:Math.min(limit+1,Number(rows[0].attempts)+1),expires=expired?now+windowMs:Number(rows[0].expires_at);
  await c.execute('UPDATE auth_limits SET attempts=?,expires_at=? WHERE key_hash=?',[n,expires,hash]);return n<=limit;
 });
}
export async function pruneLimits(pool,now=Date.now()){await pool.execute('DELETE FROM auth_limits WHERE expires_at<=? LIMIT 200',[now])}
