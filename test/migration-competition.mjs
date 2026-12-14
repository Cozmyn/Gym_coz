// Run only on a fresh isolated CI database BEFORE db:init.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {createPool,initialize} from '../src/database.js';
import {emptyState} from '../src/validate.js';
import {readState} from '../src/repository.js';
if(process.env.TEST_MYSQL!=='1'||process.env.NODE_ENV==='production'||process.env.DB_NAME!=='gym_test'||!['127.0.0.1','localhost'].includes(process.env.DB_HOST))throw Error('Isolated CI database required');
const pool=createPool(),user=randomUUID();
try{
 const [existing]=await pool.query('SHOW TABLES');assert.equal(existing.length,0,'Migration test requires an empty database');
 const old=execFileSync('git',['show','afd26715107d0685585782f36a15fde7cff15d7f:db/schema.sql'],{encoding:'utf8'});
 for(const stmt of old.split(';').map(s=>s.trim()).filter(Boolean))await pool.query(stmt);
 const state=emptyState();delete state.prefs.theme;state.measurements=[{id:'m1',date:'2026-12-01',weight:80,waist:null,chest:null,hips:null,arm:null,thigh:null,notes:''}];
 const raw=JSON.stringify(state);
 await pool.execute('INSERT INTO users (id,email,password_hash,created_at) VALUES (?,?,?,?)',[user,user+'@test.invalid','old-fixture',Date.now()]);
 await pool.execute('INSERT INTO account_state (user_id,revision,snapshot,updated_at) VALUES (?,7,?,?)',[user,raw,Date.now()]);
 await pool.execute('INSERT INTO body_measurements (user_id,measurement_id,measurement_date,weight_kg,notes) VALUES (?,?,?,?,?)',[user,'m1','2026-12-01',80,'']);
 await initialize(pool);await initialize(pool);
 assert.deepEqual((await readState(pool,user)).state,state);assert.equal((await readState(pool,user)).revision,7);
 const [rows]=await pool.execute('SELECT weight_kg FROM body_measurements WHERE user_id=?',[user]);assert.equal(Number(rows[0].weight_kg),80);
 const [tables]=await pool.query('SHOW TABLES');assert.deepEqual(tables.map(r=>Object.values(r)[0]).sort(),["account_invitations","account_state","admin_audit_log","auth_limits","body_composition","body_measurements","competition_members","competition_scores","competitions","integrity_events","integrity_locations","integrity_reviews","integrity_revisions","login_sessions","sport_active_state","sport_activities","user_access","user_profiles","users","workout_sets","workouts"]);
 for(const name of ['user_profiles','integrity_events','sport_active_state','sport_activities','competitions','competition_members','competition_scores']){const [r]=await pool.query('SELECT COUNT(*) AS n FROM '+name);assert.equal(Number(r[0].n),0)}
 await pool.execute('DELETE FROM users WHERE id=?',[user]);console.log('Original main schema -> competition schema; repeat migration, preserved old snapshot, revision and measurement passed.');
}finally{await pool.end()}
