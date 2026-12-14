import {digest} from './security.js';
import {transaction} from './database.js';
import {emptyState,BadInput} from './validate.js';
import {assertInvitation,consumeInvitation,accessFor} from './profiles.js';
import {recordRevision,removeEvidenceLocations} from './integrity-repository.js';
export async function register(pool,user,{inviteHash=null}={}){await transaction(pool,async c=>{const invitationId=inviteHash?await assertInvitation(c,inviteHash,user.email):null;await c.execute('INSERT INTO users (id,email,password_hash,created_at) VALUES (?,?,?,?)',[user.id,user.email,user.hash,Date.now()]);await c.execute('INSERT INTO account_state (user_id,revision,snapshot,updated_at) VALUES (?,0,?,?)',[user.id,JSON.stringify(emptyState()),Date.now()]);if(invitationId)await consumeInvitation(c,invitationId,user.id)})}
export async function readState(pool,user){const [rows]=await pool.execute('SELECT revision,snapshot,updated_at FROM account_state WHERE user_id=?',[user]);if(!rows.length)throw Error('Missing account state');return {revision:Number(rows[0].revision),state:JSON.parse(rows[0].snapshot),updatedAt:Number(rows[0].updated_at)}}
export async function writeState(pool,user,expected,state){return transaction(pool,async c=>{
 const [locked]=await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE',[user]);if(!locked.length||(await accessFor(c,user)).suspended)throw new BadInput('Cont indisponibil.',403);
 const [rows]=await c.execute('SELECT revision,snapshot,updated_at FROM account_state WHERE user_id=? FOR UPDATE',[user]);
 if(!rows.length)throw Error('Missing account state');
 const row=rows[0],current=Number(row.revision),encoded=JSON.stringify(state);
 if(row.snapshot===encoded)return {revision:current,updatedAt:Number(row.updated_at)};
 const previous=JSON.parse(row.snapshot);
 if(current!==expected||state.programs===undefined&&previous.programs?.length||state.measurements===undefined&&previous.measurements?.length)return {conflict:true,revision:current};
 if(state.session&&state.session.id!==previous.session?.id){
  const [sport]=await c.execute('SELECT payload FROM sport_active_state WHERE user_id=?',[user]);
  if(sport.length&&JSON.parse(sport[0].payload))throw new BadInput('Încheie întâi activitatea sportivă.',409);
 }
 const previousFinal=new Map(previous.history.map(w=>[w.id,w]));
 const now=Date.now(),workouts=[...state.history,...(state.session?[state.session]:[])];
 const [old]=await c.execute('SELECT workout_id,digest FROM workouts WHERE user_id=?',[user]),oldMap=new Map(old.map(w=>[w.workout_id,w.digest]));
 for(const w of workouts){
  const hash=digest(JSON.stringify(w));if(oldMap.get(w.id)===hash){oldMap.delete(w.id);continue}
  oldMap.delete(w.id);
  if(w.finished!=null&&w.status!=='active')await recordRevision(c,user,'gym',w,previousFinal.get(w.id),now);
  await c.execute('INSERT INTO workouts (user_id,workout_id,program,title,status,started_at,finished_at,journal_date,duration_seconds,notes,archived,digest) VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE program=VALUES(program),title=VALUES(title),status=VALUES(status),started_at=VALUES(started_at),finished_at=VALUES(finished_at),journal_date=VALUES(journal_date),duration_seconds=VALUES(duration_seconds),notes=VALUES(notes),archived=VALUES(archived),digest=VALUES(digest)',[user,w.id,w.program,w.title||'Workout '+w.program,w.status,w.start,w.finished??null,w.journalDate??null,w.durationSeconds??null,w.notes??'',w.archived?1:0,hash]);
  await c.execute('DELETE FROM workout_sets WHERE user_id=? AND workout_id=?',[user,w.id]);
  if(w.logs.length){
   const values=w.logs.map(l=>[user,w.id,l.id,l.exercise,l.name,l.slot,l.number,l.kg,l.reps,l.rir??null,l.rpe??null,l.pain??null,l.notes??'',l.timestamp,l.confirmedAt??null,l.workStartedAt??null,l.workEndedAt??null,l.restActual??null]);
   for(let i=0;i<values.length;i+=200){const chunk=values.slice(i,i+200);await c.execute('INSERT INTO workout_sets (user_id,workout_id,set_id,exercise_id,exercise_name,slot_id,set_number,weight_kg,reps,rir,rpe,pain,notes,performed_at,confirmed_at,work_started_at,work_ended_at,rest_seconds) VALUES '+chunk.map(()=>'(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').join(','),chunk.flat())}
  }
 }
 for(const id of oldMap.keys()){await removeEvidenceLocations(c,user,'gym',id);await c.execute('DELETE FROM workouts WHERE user_id=? AND workout_id=?',[user,id])}
 if(JSON.stringify(previous.measurements||[])!==JSON.stringify(state.measurements||[])){
  await c.execute('DELETE FROM body_measurements WHERE user_id=?',[user]);
  const values=(state.measurements||[]).map(m=>[user,m.id,m.date,m.weight,m.waist,m.chest,m.hips,m.arm,m.thigh,m.notes]);
  for(let i=0;i<values.length;i+=200){const chunk=values.slice(i,i+200);await c.execute('INSERT INTO body_measurements (user_id,measurement_id,measurement_date,weight_kg,waist_cm,chest_cm,hips_cm,arm_cm,thigh_cm,notes) VALUES '+chunk.map(()=>'(?,?,?,?,?,?,?,?,?,?)').join(','),chunk.flat())}
 }
 await c.execute('UPDATE account_state SET revision=?,snapshot=?,updated_at=? WHERE user_id=?',[current+1,encoded,now,user]);
 return {revision:current+1,updatedAt:now};
})}
