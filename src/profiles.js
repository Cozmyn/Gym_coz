import {randomUUID} from 'node:crypto';
import {BadInput,validateAccount} from './validate.js';
import {transaction} from './database.js';
import {token,digest} from './security.js';

export const goalTypes=Object.freeze(['none','consistency','weight_loss','muscle_gain','strength','maintenance']);
const defaults=Object.freeze({displayName:'',heightCm:null,goalType:'none',targetWeightKg:null,targetDate:null,shareStats:false,shareBody:false});
const fail=(message,status=400)=>{throw new BadInput(message,status)};
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const cleanNumber=(v,min,max)=>{if(v===null)return null;if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail('Valoare numerică invalidă.');return Math.round(v*100)/100};
const dateOk=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>='1970-01-01'&&v<='2100-12-31'&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export function validateProfile(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!Object.hasOwn(defaults,k)))fail('Profil invalid.');
 const {displayName,heightCm,goalType,targetWeightKg,targetDate,shareStats,shareBody}={...defaults,...v};
 if(typeof displayName!=='string'||displayName.trim().length>80||/[\u0000-\u001f\u007f]/.test(displayName)||!goalTypes.includes(goalType)||targetDate!==null&&!dateOk(targetDate)||typeof shareStats!=='boolean'||typeof shareBody!=='boolean')fail('Profil invalid.');
 if(shareBody&&!shareStats)fail('Distribuirea măsurătorilor necesită și distribuirea statisticilor.');
 return {displayName:displayName.trim(),heightCm:cleanNumber(heightCm,50,250),goalType,targetWeightKg:cleanNumber(targetWeightKg,20,500),targetDate,shareStats,shareBody};
}
export function normalizeInviteEmail(email){return validateAccount({email,password:'placeholder-not-a-credential'},true).email}
export function validateInvite(v){
 if(!v||typeof v!=='object'||Array.isArray(v))fail('Invitație invalidă.');
 const hours=v.hours??48;if(!Number.isInteger(hours)||hours<1||hours>168)fail('Valabilitate între 1 și 168 ore.');
 return {email:normalizeInviteEmail(v.email),hours};
}
export function inviteStatus(row,now=Date.now()){return row.used_at!=null?'used':row.revoked_at!=null?'revoked':Number(row.expires_at)<=now?'expired':'active'}
export async function assertInvitation(c,hash,email,now=Date.now()){
 const [rows]=await c.execute('SELECT id,email,expires_at,revoked_at,used_at FROM account_invitations WHERE token_hash=? FOR UPDATE',[hash]);
 const row=rows[0];if(!row||row.email!==email||inviteStatus(row,now)!=='active')fail('Cod de invitație invalid, expirat sau utilizat.',403);
 return row.id;
}
export async function consumeInvitation(c,id,userId,now=Date.now()){
 const [r]=await c.execute('UPDATE account_invitations SET used_at=?,used_by=? WHERE id=? AND used_at IS NULL AND revoked_at IS NULL AND expires_at>?',[now,userId,id,now]);
 if(r.affectedRows!==1)fail('Cod de invitație invalid, expirat sau utilizat.',403);
}
export async function accessFor(c,id){
 const [rows]=await c.execute('SELECT access_role,is_suspended FROM user_access WHERE user_id=?',[id]);
 return {role:rows[0]?.access_role==='admin'?'admin':'user',suspended:!!Number(rows[0]?.is_suspended??0)};
}
async function lockUser(c,id){const [rows]=await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE',[id]);if(!rows.length)fail('Contul nu există.',404);return accessFor(c,id)}
async function audit(c,actor,action,subject){await c.execute('INSERT INTO admin_audit_log (actor_id,action,subject_id,created_at) VALUES (?,?,?,?)',[actor,action,subject,Date.now()])}
async function lockAdmin(c,actor){const a=await lockUser(c,actor);if(a.role!=='admin'||a.suspended)fail('Acces administrativ necesar.',403)}
export async function getProfile(pool,id){
 const [rows]=await pool.execute('SELECT display_name,height_cm,goal_type,target_weight_kg,target_date,share_stats,share_body FROM user_profiles WHERE user_id=?',[id]);
 const r=rows[0],a=await accessFor(pool,id);
 const [weights]=await pool.execute('SELECT weight_kg,measurement_date FROM body_measurements WHERE user_id=? AND weight_kg IS NOT NULL AND measurement_date<=? ORDER BY measurement_date DESC LIMIT 1',[id,new Date().toISOString().slice(0,10)]);
 const w=weights[0];
 return {userId:id,role:a.role,profile:r?{displayName:r.display_name,heightCm:r.height_cm==null?null:Number(r.height_cm),goalType:r.goal_type,targetWeightKg:r.target_weight_kg==null?null:Number(r.target_weight_kg),targetDate:r.target_date,shareStats:!!Number(r.share_stats),shareBody:!!Number(r.share_body)}:{...defaults},latestWeight:w?{kg:Number(w.weight_kg),date:w.measurement_date}:null};
}
export async function saveProfile(pool,id,input){
 const v=validateProfile(input);
 await transaction(pool,async c=>{const a=await lockUser(c,id);if(a.suspended)fail('Cont suspendat.',403);await c.execute('INSERT INTO user_profiles (user_id,display_name,height_cm,goal_type,target_weight_kg,target_date,share_stats,share_body,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE display_name=VALUES(display_name),height_cm=VALUES(height_cm),goal_type=VALUES(goal_type),target_weight_kg=VALUES(target_weight_kg),target_date=VALUES(target_date),share_stats=VALUES(share_stats),share_body=VALUES(share_body),updated_at=VALUES(updated_at)',[id,v.displayName,v.heightCm,v.goalType,v.targetWeightKg,v.targetDate,v.shareStats?1:0,v.shareBody?1:0,Date.now()])});
 return getProfile(pool,id);
}
export function parsePage(v){if(v===null)return 0;if(!/^\d{1,5}$/.test(v)||Number(v)>10000)fail('Pagină invalidă.');return Number(v)}
export async function listUsers(pool,page=0){
 const [rows]=await pool.execute("SELECT u.id,u.email,u.created_at,p.display_name,COALESCE(a.access_role,'user') AS access_role,COALESCE(a.is_suspended,0) AS is_suspended FROM users u LEFT JOIN user_access a ON a.user_id=u.id LEFT JOIN user_profiles p ON p.user_id=u.id ORDER BY u.created_at DESC,u.id DESC LIMIT 51 OFFSET ?",[page*50]);
 return {users:rows.slice(0,50).map(r=>({id:r.id,email:r.email,displayName:r.display_name||'',role:r.access_role==='admin'?'admin':'user',suspended:!!Number(r.is_suspended),createdAt:Number(r.created_at)})),hasMore:rows.length>50,page};
}
export async function setSuspended(pool,actor,target,suspended){
 if(!uuid(target)||typeof suspended!=='boolean')fail('Cont sau stare invalidă.');
 if(actor===target)fail('Nu îți poți suspenda propriul cont.',403);
 return transaction(pool,async c=>{await lockAdmin(c,actor);const a=await lockUser(c,target);if(a.role==='admin')fail('Administratorii nu pot fi suspendați din interfață.',403);
 if(a.suspended!==suspended){await c.execute("INSERT INTO user_access (user_id,access_role,is_suspended,updated_at) VALUES (?,'user',?,?) ON DUPLICATE KEY UPDATE is_suspended=VALUES(is_suspended),updated_at=VALUES(updated_at)",[target,suspended?1:0,Date.now()]);
 if(suspended)await c.execute('DELETE FROM login_sessions WHERE user_id=?',[target]);await audit(c,actor,suspended?'account.suspend':'account.activate',target)}
 return {id:target,suspended};});
}
async function issueInvitation(pool,actor,input){
 const {email,hours}=validateInvite(input),code=token(),id=randomUUID(),now=Date.now(),expiresAt=now+hours*3600000;
 await transaction(pool,async c=>{if(actor!==null)await lockAdmin(c,actor);const [existing]=await c.execute('SELECT id FROM users WHERE email=?',[email]);if(existing.length)fail('Contul există deja.',409);await c.execute('INSERT INTO account_invitations (id,token_hash,email,created_by,created_at,expires_at) VALUES (?,?,?,?,?,?)',[id,digest(code),email,actor,now,expiresAt]);await audit(c,actor,'invite.create',id)});
 return {id,email,code,expiresAt};
}
export async function createInvitation(pool,actor,input){
 if(!uuid(actor))fail('Acces administrativ necesar.',403);
 return issueInvitation(pool,actor,input);
}
// Hosting operator only. This function is not exposed by any HTTP route.
export function createHostingInvitation(pool,email){return issueInvitation(pool,null,{email,hours:48})}
export async function listInvitations(pool,page=0){
 const [rows]=await pool.execute('SELECT id,email,created_at,expires_at,revoked_at,used_at FROM account_invitations ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET ?',[page*50]);
 return {invitations:rows.slice(0,50).map(r=>({id:r.id,email:r.email,createdAt:Number(r.created_at),expiresAt:Number(r.expires_at),status:inviteStatus(r)})),page,hasMore:rows.length>50};
}
export async function revokeInvitation(pool,actor,id){
 if(!uuid(id))fail('Invitație invalidă.');
 return transaction(pool,async c=>{await lockAdmin(c,actor);const [rows]=await c.execute('SELECT id,expires_at,revoked_at,used_at FROM account_invitations WHERE id=? FOR UPDATE',[id]);if(!rows.length)fail('Invitația nu există.',404);if(inviteStatus(rows[0])==='active'){await c.execute('UPDATE account_invitations SET revoked_at=? WHERE id=?',[Date.now(),id]);await audit(c,actor,'invite.revoke',id);return {id,status:'revoked'}}return {id,status:inviteStatus(rows[0])}});
}
// Hosting operator only. No HTTP endpoint can promote an account.
export async function grantAdmin(pool,email){
 const normalized=normalizeInviteEmail(email);
 return transaction(pool,async c=>{const [rows]=await c.execute('SELECT id FROM users WHERE email=? FOR UPDATE',[normalized]);if(!rows.length)return false;const id=rows[0].id,a=await accessFor(c,id);if(a.suspended)fail('Reactivează contul înainte de promovare.',409);if(a.role==='admin')return true;
 await c.execute("INSERT INTO user_access (user_id,access_role,is_suspended,updated_at) VALUES (?,'admin',0,?) ON DUPLICATE KEY UPDATE access_role='admin',updated_at=VALUES(updated_at)",[id,Date.now()]);await c.execute('DELETE FROM login_sessions WHERE user_id=?',[id]);await audit(c,null,'admin.grant',id);return true});
}
