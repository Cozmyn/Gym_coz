import {ACTIVITY_MAP,variantFor} from '../public/activity-met.js';
import {normalizeSportPrivate,withoutLocation,correctSport} from '../public/sport-model.js';
import {estimateSport} from '../public/energy.js';
import {BadInput} from './validate.js';
import {digest} from './security.js';
import {transaction} from './database.js';
import {accessFor} from './profiles.js';
import {recordRevision,removeEvidenceLocations} from './integrity-repository.js';
const fail=(s,status=400)=>{throw new BadInput(s,status)};
const idOk=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(v);
const dateOk=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>='1970-01-01'&&v<='2100-12-31'&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
async function activeAccount(c,id){const [rows]=await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE',[id]);if(!rows.length||(await accessFor(c,id)).suspended)fail('Cont indisponibil.',403)}
async function weight(c,id,date){const [rows]=await c.execute('SELECT weight_kg,measurement_date FROM body_measurements WHERE user_id=? AND measurement_date<=? AND weight_kg IS NOT NULL ORDER BY measurement_date DESC LIMIT 1',[id,date]);return rows[0]?{kg:Number(rows[0].weight_kg),date:rows[0].measurement_date}:null}
function summary(row){const r=withoutLocation(JSON.parse(row.payload));const w=row.weight_kg==null?null:{kg:Number(row.weight_kg),date:row.weight_date};return {...r,energy:estimateSport(r,w),verification:'unverified',createdAt:Number(row.created_at)}}
export function normalizeSportInput(raw){try{return normalizeSportPrivate(raw)}catch(e){fail(e.message)}}
// Active timers are persisted on the server, with an independent CAS revision.
export function normalizeActiveSport(raw){
 if(raw===null)return null;
 if(!raw||typeof raw!=='object'||!idOk(raw.id)||!Object.hasOwn(ACTIVITY_MAP,raw.activity)||!variantFor(raw.activity,raw.variant))fail('Sesiune sportivă invalidă.');
 const {id,activity,variant,start,runningSince,accumulated,stage,finishedAt}=raw;
 const customName=typeof raw.customName==='string'?raw.customName.trim():'';
 const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=Date.UTC(2101,0,1);
 if(customName.length>80||activity==='other'&&!customName||!time(start)||!Number.isSafeInteger(accumulated)||accumulated<0||accumulated>86400000)fail('Sesiune sportivă invalidă.');
 if(!['running','review'].includes(stage)||runningSince!==null&&(!time(runningSince)||runningSince<start)||stage==='review'&&(runningSince!==null||!time(finishedAt)||finishedAt<start)||stage==='running'&&finishedAt!==null)fail('Timpii sesiunii sunt invalizi.');
 const distanceKm=raw.distanceKm==null?null:Number(raw.distanceKm);
 if(distanceKm!==null&&(!Number.isFinite(distanceKm)||distanceKm<0||distanceKm>2000))fail('Distanță invalidă.');
 return {id,activity,variant,customName,start,runningSince,accumulated,stage,finishedAt,distanceKm};
}
async function activeSport(c,id,lock=false){
 const [rows]=await c.execute('SELECT revision,payload FROM sport_active_state WHERE user_id=?'+(lock?' FOR UPDATE':''),[id]);
 return rows.length?{active:JSON.parse(rows[0].payload),revision:Number(rows[0].revision)}:{active:null,revision:0};
}
export function readActiveSport(pool,id){return activeSport(pool,id)}
async function storeActive(c,id,revision,active){
 const next=revision+1;
 await c.execute('INSERT INTO sport_active_state (user_id,revision,payload,updated_at) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE revision=VALUES(revision),payload=VALUES(payload),updated_at=VALUES(updated_at)',[id,next,JSON.stringify(active),Date.now()]);
 return {active,revision:next};
}
export async function writeActiveSport(pool,id,expected,raw){
 if(!Number.isSafeInteger(expected)||expected<0)fail('Revizie invalidă.');
 const next=normalizeActiveSport(raw);
 return transaction(pool,async c=>{
  await activeAccount(c,id);
  const old=await activeSport(c,id,true);
  if(old.revision!==expected)fail('Sesiunea sportivă s-a modificat pe server.',409);
  if(next){
   if(old.active&&old.active.id!==next.id)fail('Există deja o sesiune sportivă.',409);
   const [[account]]=await c.execute('SELECT snapshot FROM account_state WHERE user_id=?',[id]);
   if(JSON.parse(account.snapshot).session)fail('Încheie întâi antrenamentul de sală.',409);
   const [done]=await c.execute('SELECT activity_id FROM sport_activities WHERE user_id=? AND activity_id=?',[id,next.id]);
   if(done.length)fail('Activitatea este deja înregistrată sau ștearsă.',409);
  }
  if(JSON.stringify(old.active)===JSON.stringify(next))return old;
  return storeActive(c,id,old.revision,next);
 });
}
export async function insertSport(pool,id,raw,expectedActiveRevision=undefined){
 const record=normalizeSportInput(raw),meta=record,hash=digest(JSON.stringify(record));
 return transaction(pool,async c=>{await activeAccount(c,id);
 const active=await activeSport(c,id,true);
 const [rows]=await c.execute('SELECT digest,deleted_at,created_at,payload FROM sport_activities WHERE user_id=? AND activity_id=? FOR UPDATE',[id,record.id]);
 if(rows.length){if(rows[0].deleted_at!==null)fail('Activitatea a fost ștearsă.',410);const existing=withoutLocation(JSON.parse(rows[0].payload));if(rows[0].digest!==hash&&digest(JSON.stringify(existing))!==hash)fail('Activitate existentă cu date diferite.',409);return {...existing,energy:estimateSport(existing,await weight(c,id,existing.date)),verification:'unverified',createdAt:Number(rows[0].created_at)}}
 if(expectedActiveRevision!==undefined){
  if(!Number.isSafeInteger(expectedActiveRevision)||expectedActiveRevision!==active.revision)fail('Sesiunea sportivă s-a modificat pe server.',409);
  if(record.source==='timer'&&active.active?.id!==record.id||record.source==='manual'&&active.active)fail('Sesiunea sportivă activă diferă.',409);
 }
 const now=Date.now();await c.execute('INSERT INTO sport_activities (user_id,activity_id,activity_date,payload,route_json,digest,created_at) VALUES (?,?,?,?,?,?,?)',[id,record.id,record.date,JSON.stringify(meta),'[]',hash,now]);
 await recordRevision(c,id,'sport',meta,null,now);
 if(active.active?.id===record.id)await storeActive(c,id,active.revision,null);
 return {...meta,energy:estimateSport(meta,await weight(c,id,meta.date)),verification:'unverified',createdAt:now};
 });
}
export async function listSports(pool,id,{page=0,from=null,to=null}={}){
 if(!Number.isInteger(page)||page<0||page>10000||from!==null&&!dateOk(from)||to!==null&&!dateOk(to)||from&&to&&from>to)fail('Filtru invalid.');
 const where=['s.user_id=?','s.deleted_at IS NULL'],params=[id];if(from){where.push('s.activity_date>=?');params.push(from)}if(to){where.push('s.activity_date<=?');params.push(to)}
 const [rows]=await pool.execute('SELECT s.payload,s.created_at,m.weight_kg,m.measurement_date AS weight_date FROM sport_activities s LEFT JOIN body_measurements m ON m.user_id=s.user_id AND m.measurement_date=(SELECT MAX(b.measurement_date) FROM body_measurements b WHERE b.user_id=s.user_id AND b.measurement_date<=s.activity_date AND b.weight_kg IS NOT NULL) WHERE '+where.join(' AND ')+' ORDER BY s.activity_date DESC,s.activity_id DESC LIMIT 101 OFFSET ?',[...params,page*100]);
 return {rows:rows.slice(0,100).map(summary),page,hasMore:rows.length>100};
}
export async function readSport(pool,id,activityId){
 if(!idOk(activityId))fail('Activitate invalidă.');
 const [rows]=await pool.execute('SELECT payload,created_at,digest FROM sport_activities WHERE user_id=? AND activity_id=? AND deleted_at IS NULL',[id,activityId]);if(!rows.length)fail('Activitatea nu există.',404);const r=withoutLocation(JSON.parse(rows[0].payload));return {...r,energy:estimateSport(r,await weight(pool,id,r.date)),verification:'unverified',createdAt:Number(rows[0].created_at),editVersion:rows[0].digest};
}
export async function editSport(pool,id,activityId,expected,patch){
 if(!idOk(activityId)||typeof expected!=='string'||!/^[a-f0-9]{64}$/.test(expected))fail('Versiune de editare invalidă.');
 return transaction(pool,async c=>{
  await activeAccount(c,id);
  const [rows]=await c.execute('SELECT payload,digest,created_at FROM sport_activities WHERE user_id=? AND activity_id=? AND deleted_at IS NULL FOR UPDATE',[id,activityId]);
  if(!rows.length)fail('Activitatea nu există.',404);
  const old=rows[0],previous=withoutLocation(JSON.parse(old.payload));
  if(old.digest!==expected)fail('Activitatea s-a modificat. Redeschide detaliile înainte de editare.',409);
  let corrected;
  try{corrected=withoutLocation(correctSport(previous,patch))}catch(e){fail(e.message)}
  const meta=corrected,hash=digest(JSON.stringify(corrected));
  await c.execute('UPDATE sport_activities SET activity_date=?,payload=?,route_json=?,digest=? WHERE user_id=? AND activity_id=?',[meta.date,JSON.stringify(meta),'[]',hash,id,activityId]);
  await recordRevision(c,id,'sport',meta,previous);
  return {...meta,energy:estimateSport(meta,await weight(c,id,meta.date)),verification:'unverified',createdAt:Number(old.created_at),editVersion:hash};
 });
}
export async function deleteSport(pool,id,activityId){
 if(!idOk(activityId))fail('Activitate invalidă.');
 return transaction(pool,async c=>{await activeAccount(c,id);const [r]=await c.execute("UPDATE sport_activities SET deleted_at=?,payload='{}',route_json='[]' WHERE user_id=? AND activity_id=? AND deleted_at IS NULL",[Date.now(),id,activityId]);if(!r.affectedRows){const [rows]=await c.execute('SELECT deleted_at FROM sport_activities WHERE user_id=? AND activity_id=?',[id,activityId]);if(!rows.length)fail('Activitatea nu există.',404)}await removeEvidenceLocations(c,id,'sport',activityId);return {id:activityId,deleted:true}});
}
export function normalizeComposition(r){if(!r||!dateOk(r.date)||!['bia','dxa','professional','other'].includes(r.method))fail('Măsurătoare invalidă.');
 const clean=(v,min,max)=>{if(v==null)return null;if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail('Măsurătoare invalidă.');return Math.round(v*100)/100};
 const fatPercent=clean(r.fatPercent,1,80),muscleKg=clean(r.muscleKg,1,250);if(fatPercent===null&&muscleKg===null)fail('Introdu cel puțin o valoare măsurată.');return {date:r.date,fatPercent,muscleKg,method:r.method}}
export async function listComposition(pool,id){const [rows]=await pool.execute('SELECT measurement_date,fat_percent,muscle_kg,method FROM body_composition WHERE user_id=? ORDER BY measurement_date DESC LIMIT 5001',[id]);return {rows:rows.slice(0,5000).map(r=>({date:r.measurement_date,fatPercent:r.fat_percent==null?null:Number(r.fat_percent),muscleKg:r.muscle_kg==null?null:Number(r.muscle_kg),method:r.method})),truncated:rows.length>5000}}
export async function saveComposition(pool,id,raw){const r=normalizeComposition(raw);return transaction(pool,async c=>{await activeAccount(c,id);await c.execute('INSERT INTO body_composition (user_id,measurement_date,fat_percent,muscle_kg,method,updated_at) VALUES (?,?,?,?,?,?) ON DUPLICATE KEY UPDATE fat_percent=VALUES(fat_percent),muscle_kg=VALUES(muscle_kg),method=VALUES(method),updated_at=VALUES(updated_at)',[id,r.date,r.fatPercent,r.muscleKg,r.method,Date.now()]);return r})}
export async function deleteComposition(pool,id,date){if(!dateOk(date))fail('Dată invalidă.');return transaction(pool,async c=>{await activeAccount(c,id);await c.execute('DELETE FROM body_composition WHERE user_id=? AND measurement_date=?',[id,date]);return {date,deleted:true}})}
