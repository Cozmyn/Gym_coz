import {validateAccount} from './validate.js';
import {hashPassword} from './security.js';
import {createPool,transaction} from './database.js';
import './config.js';
// For the hosting administrator only; password is read from stdin, never argv.
export async function resetPassword(pool,email,password){
 const input=validateAccount({email,password},true),hash=await hashPassword(input.password);
 return transaction(pool,async c=>{const [rows]=await c.execute('SELECT id FROM users WHERE email=? FOR UPDATE',[input.email]);if(!rows.length)return false;const id=rows[0].id;await c.execute('UPDATE users SET password_hash=? WHERE id=?',[hash,id]);await c.execute('DELETE FROM login_sessions WHERE user_id=?',[id]);return true});
}
