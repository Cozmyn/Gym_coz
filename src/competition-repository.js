import {estimateGymSession,estimateSport,weightForEstimate} from '../public/energy.js';
import { randomUUID, randomBytes } from 'node:crypto';
import { transaction } from './database.js';
import { BadInput } from './validate.js';
import { accessFor } from './profiles.js';
import { digest } from './security.js';
import { uuid, interval } from './integrity.js';
import { ACTIVITY_MAP, MET_VERSION } from '../public/activity-met.js';
import {
  SCORE_VERSION,
  MAX_MEMBERS,
  MAX_APPROVED,
  utcDate,
  addDays,
  validateCompetition,
  validateMembership,
  windowFor,
  activityDate,
  approvedActivity,
  scoreMember,
  rankRows,
  teamRanks,
  bodyComparison,
} from './competition-score.js';
const fail = (s, status = 400) => {
  throw new BadInput(s, status);
};
const checked = (fn, ...args) => {
  try {
    return fn(...args);
  } catch (e) {
    fail(e.message);
  }
};
const validCode = (code) => typeof code === 'string' && /^[A-Za-z0-9_-]{24}$/.test(code);
const newCode = () => randomBytes(18).toString('base64url');
const asCompetition = (r) => ({
  id: r.id,
  title: r.title,
  from: r.date_from,
  to: r.date_to,
  teams: JSON.parse(r.teams_json),
  ruleVersion: r.rule_version,
  metVersion: r.met_version,
  createdAt: Number(r.created_at),
  finalizedAt: r.finalized_at == null ? null : Number(r.finalized_at),
});
const status = (c, now) =>
  c.finalizedAt != null
    ? 'finalized'
    : utcDate(now) < c.from
      ? 'upcoming'
      : utcDate(now) > c.to
        ? 'ended'
        : 'active';
const asMember = (r) => ({
  userId: r.user_id,
  alias: r.alias_name,
  team: r.team_name,
  goalMinutes: Number(r.goal_minutes),
  shareBody: !!Number(r.share_body),
  joinDate: utcDate(Number(r.joined_at)),
  withdrawn: r.withdrawn_at != null,
  shareStats: !!Number(r.share_stats),
  profileBody: !!Number(r.profile_body),
  suspended: !!Number(r.is_suspended),
});
const visible = (m) => !m.withdrawn && !m.suspended && m.shareStats;
const publicId = (competition, user) => digest('competition:' + competition + ':' + user).slice(0, 32);
let busy = false;
async function scoring(fn) {
  if (busy) fail('Se calculează deja un clasament. Reîncearcă după terminare.', 429);
  busy = true;
  try {
    return await fn();
  } finally {
    busy = false;
  }
}
async function lockUser(c, id, admin = false) {
  const [rows] = await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [id]);
  if (!rows.length) fail('Cont indisponibil.', 404);
  const a = await accessFor(c, id);
  if (a.suspended || (admin && a.role !== 'admin')) fail('Acces nepermis.', 403);
}
async function audit(c, actor, action, id, now) {
  await c.execute('INSERT INTO admin_audit_log (actor_id,action,subject_id,created_at) VALUES (?,?,?,?)', [
    actor,
    action,
    id,
    now,
  ]);
}
async function load(c, id, lock = false) {
  if (!uuid(id)) fail('Competiție invalidă.');
  const [rows] = await c.execute('SELECT * FROM competitions WHERE id=?' + (lock ? ' FOR UPDATE' : ''), [id]);
  if (!rows.length) fail('Competiția nu există.', 404);
  return asCompetition(rows[0]);
}
async function byCode(c, code, lock = false) {
  if (!validCode(code)) fail('Cod de concurs invalid.', 404);
  const [rows] = await c.execute(
    'SELECT * FROM competitions WHERE invite_hash=?' + (lock ? ' FOR UPDATE' : ''),
    [digest(code)],
  );
  if (!rows.length) fail('Cod de concurs invalid.', 404);
  return asCompetition(rows[0]);
}
async function members(c, id) {
  const [rows] = await c.execute(
    'SELECT m.*,COALESCE(p.share_stats,0) AS share_stats,COALESCE(p.share_body,0) AS profile_body,COALESCE(a.is_suspended,0) AS is_suspended FROM competition_members m LEFT JOIN user_profiles p ON p.user_id=m.user_id LEFT JOIN user_access a ON a.user_id=m.user_id WHERE m.competition_id=? ORDER BY m.user_id',
    [id],
  );
  return rows.map(asMember);
}
function ensureOpen(c, now) {
  if (c.finalizedAt != null || utcDate(now) > c.to) fail('Înscrierile s-au închis.', 409);
}
export async function createCompetition(pool, actor, input, now = Date.now()) {
  const v = checked(validateCompetition, input, now),
    id = randomUUID(),
    code = newCode();
  return transaction(pool, async (c) => {
    await lockUser(c, actor, true);
    await c.execute(
      'INSERT INTO competitions (id,title,date_from,date_to,teams_json,invite_hash,rule_version,met_version,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      [
        id,
        v.title,
        v.from,
        v.to,
        JSON.stringify(v.teams),
        digest(code),
        SCORE_VERSION,
        MET_VERSION,
        actor,
        now,
      ],
    );
    await audit(c, actor, 'competition.create', id, now);
    return {
      competition: {
        id,
        ...v,
        ruleVersion: SCORE_VERSION,
        metVersion: MET_VERSION,
        createdAt: now,
        finalizedAt: null,
      },
      code,
    };
  });
}
export async function rotateCompetitionCode(pool, actor, id, now = Date.now()) {
  const code = newCode();
  return transaction(pool, async (c) => {
    await lockUser(c, actor, true);
    const comp = await load(c, id, true);
    ensureOpen(comp, now);
    await c.execute('UPDATE competitions SET invite_hash=? WHERE id=?', [digest(code), id]);
    await audit(c, actor, 'competition.rotate', id, now);
    return { id, code };
  });
}
export async function previewCompetition(pool, user, code, now = Date.now()) {
  const c = await byCode(pool, code);
  ensureOpen(c, now);
  return { competition: c, status: status(c, now) };
}
export async function joinCompetition(pool, user, input, now = Date.now()) {
  return transaction(pool, async (c) => {
    await lockUser(c, user);
    const comp = await byCode(c, input?.code, true);
    ensureOpen(comp, now);
    const v = checked(validateMembership, input, comp.teams);
    const [profiles] = await c.execute('SELECT share_stats,share_body FROM user_profiles WHERE user_id=?', [
      user,
    ]);
    if (!Number(profiles[0]?.share_stats))
      fail('Activează distribuirea statisticilor în Profilul meu înainte de înscriere.', 403);
    if (v.shareBody && !Number(profiles[0]?.share_body))
      fail('Distribuirea măsurătorilor nu este activată în profil.', 403);
    const [existing] = await c.execute(
      'SELECT user_id,withdrawn_at FROM competition_members WHERE competition_id=? AND user_id=?',
      [comp.id, user],
    );
    if (existing.length)
      fail(
        existing[0].withdrawn_at == null
          ? 'Ești deja înscris.'
          : 'Ai părăsit acest concurs; reînscrierea nu este permisă.',
        409,
      );
    const [counts] = await c.execute('SELECT COUNT(*) AS n FROM competition_members WHERE competition_id=?', [
      comp.id,
    ]);
    if (Number(counts[0].n) >= MAX_MEMBERS) fail('Limita de participanți a fost atinsă.', 409);
    const [aliases] = await c.execute(
      'SELECT user_id FROM competition_members WHERE competition_id=? AND LOWER(alias_name)=LOWER(?) AND withdrawn_at IS NULL LIMIT 1',
      [comp.id, v.alias],
    );
    if (aliases.length) fail('Acest alias este deja folosit.', 409);
    await c.execute(
      'INSERT INTO competition_members (competition_id,user_id,alias_name,team_name,goal_minutes,share_body,joined_at) VALUES (?,?,?,?,?,?,?)',
      [comp.id, user, v.alias, v.team, v.goalMinutes, v.shareBody ? 1 : 0, now],
    );
    return { competition: comp };
  });
}
export async function leaveCompetition(pool, user, id, now = Date.now()) {
  return transaction(pool, async (c) => {
    await lockUser(c, user);
    await load(c, id, true);
    const [r] = await c.execute(
      'UPDATE competition_members SET withdrawn_at=?,share_body=0 WHERE competition_id=? AND user_id=? AND withdrawn_at IS NULL',
      [now, id, user],
    );
    if (!r.affectedRows) fail('Nu ești înscris.', 404);
    await c.execute('DELETE FROM competition_scores WHERE competition_id=? AND user_id=?', [id, user]);
    return { id, left: true };
  });
}
export async function bodySharing(pool, user, id, share, now = Date.now()) {
  if (typeof share !== 'boolean') fail('Preferință invalidă.');
  return transaction(pool, async (c) => {
    await lockUser(c, user);
    await load(c, id, true);
    const [p] = await c.execute('SELECT share_stats,share_body FROM user_profiles WHERE user_id=?', [user]);
    if (share && (!Number(p[0]?.share_stats) || !Number(p[0]?.share_body)))
      fail('Verifică preferințele din Profilul meu.', 403);
    const [r] = await c.execute(
      'UPDATE competition_members SET share_body=? WHERE competition_id=? AND user_id=? AND withdrawn_at IS NULL',
      [share ? 1 : 0, id, user],
    );
    if (!r.affectedRows) {
      const [rows] = await c.execute(
        'SELECT user_id FROM competition_members WHERE competition_id=? AND user_id=? AND withdrawn_at IS NULL',
        [id, user],
      );
      if (!rows.length) fail('Nu ești înscris.', 404);
    }
    return { id, shareBody: share };
  });
}
export async function listCompetitions(pool, user, admin = false, page = 0, now = Date.now()) {
  if (!Number.isInteger(page) || page < 0 || page > 10000) fail('Pagină invalidă.');
  if (admin) {
    const a = await accessFor(pool, user);
    if (a.role !== 'admin' || a.suspended) fail('Acces administrativ necesar.', 403);
  }
  const [rows] = await pool.execute(
    admin
      ? 'SELECT c.*,(SELECT COUNT(*) FROM competition_members m WHERE m.competition_id=c.id AND m.withdrawn_at IS NULL) AS member_count FROM competitions c ORDER BY c.date_from DESC,c.id LIMIT 21 OFFSET ?'
      : 'SELECT c.*,m.alias_name,m.team_name,m.goal_minutes,m.share_body,m.joined_at FROM competition_members m JOIN competitions c ON c.id=m.competition_id WHERE m.user_id=? AND m.withdrawn_at IS NULL ORDER BY c.date_from DESC,c.id LIMIT 21 OFFSET ?',
    admin ? [page * 20] : [user, page * 20],
  );
  return {
    competitions: rows.slice(0, 20).map((r) => {
      const c = asCompetition(r);
      return {
        ...c,
        status: status(c, now),
        ...(admin
          ? { memberCount: Number(r.member_count) }
          : {
              alias: r.alias_name,
              team: r.team_name,
              goalMinutes: Number(r.goal_minutes),
              shareBody: !!Number(r.share_body),
              joinDate: utcDate(Number(r.joined_at)),
            }),
      };
    }),
    page,
    hasMore: rows.length > 20,
  };
}
async function readMeasurements(c, user, from, to, withComposition = false) {
  // Include one historical weight before the start for the MET calculation.
  const [prior] = await c.execute(
    'SELECT measurement_date AS date,weight_kg FROM body_measurements WHERE user_id=? AND measurement_date<? AND weight_kg IS NOT NULL ORDER BY measurement_date DESC LIMIT 1',
    [user, from],
  );
  const [rows] = await c.execute(
    'SELECT measurement_date AS date,weight_kg FROM body_measurements WHERE user_id=? AND measurement_date>=? AND measurement_date<=? AND weight_kg IS NOT NULL ORDER BY measurement_date',
    [user, from, to],
  );
  const weights = [...prior, ...rows].map((r) => ({ date: r.date, weight: Number(r.weight_kg) }));
  let composition = [];
  if (withComposition) {
    const [data] = await c.execute(
      'SELECT measurement_date AS date,method,fat_percent,muscle_kg FROM body_composition WHERE user_id=? AND measurement_date>=? AND measurement_date<=? ORDER BY measurement_date',
      [user, from, to],
    );
    composition = data.map((r) => ({
      date: r.date,
      method: r.method,
      fatPercent: r.fat_percent == null ? null : Number(r.fat_percent),
      muscleKg: r.muscle_kg == null ? null : Number(r.muscle_kg),
    }));
  }
  return { weights, composition };
}
async function candidates(c, user, from, to, now) {
  const [snap] = await c.execute('SELECT snapshot FROM account_state WHERE user_id=?', [user]);
  const snapshot = snap[0] ? JSON.parse(snap[0].snapshot) : {history:[]};
  const gym = snapshot.history
    .filter((r) => r.finished != null && !r.archived && r.status !== 'active')
    .map((record) => ({ kind: 'gym', record }));
  // Device-local dates may differ from UTC by one day; credit uses actual UTC start.
  const [sport] = await c.execute(
    'SELECT payload FROM sport_activities WHERE user_id=? AND deleted_at IS NULL AND activity_date>=? AND activity_date<=? LIMIT 2001',
    [user, addDays(from, -1), addDays(to, 1)],
  );
  if (sport.length > 2000)
    fail('Prea multe activități într-un cont pentru calculul integral. Contactează administratorul.', 409);
  const items = [...gym, ...sport.map((r) => ({ kind: 'sport', record: JSON.parse(r.payload) }))].filter(
    ({ kind, record }) => {
      const date = activityDate(kind, record),
        span = interval(kind, record);
      return date && date >= from && date <= to && (!span || span.end <= now);
    },
  );
  return {items, fallbackKg:snapshot.prefs?.energyWeightKg??null};
}
function sharedRanks(rows,metric,discipline){
  const ranked=rankRows(rows,metric,discipline), ids=new Set(ranked.map(r=>r.memberId));
  return [...ranked,...rows.filter(r=>!ids.has(r.memberId)).sort((a,b)=>a.alias.localeCompare(b.alias)).map(r=>({...r,rank:null}))];
}
function maskedEmail(email){
  const [local,domain]=String(email||'').split('@');
  return local&&domain?local[0]+'•••@'+domain[0]+'•••'+(domain.includes('.')?'.'+domain.split('.').at(-1):''):'';
}
async function sharedMembers(c, now) {
  const [rows] = await c.execute(
    "SELECT u.id,u.email, p.display_name, COALESCE(p.share_body,0) AS profile_body FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id LEFT JOIN user_access a ON a.user_id=u.id WHERE COALESCE(a.is_suspended,0)=0 ORDER BY u.id"
  );
  return rows.map(r => ({
    userId:r.id, alias:r.display_name?.trim() || maskedEmail(r.email) || 'Membru ' + publicId('shared',r.id).slice(0,8),
    team:null, goalMinutes:120, shareBody:!!Number(r.profile_body), profileBody:!!Number(r.profile_body),
    joinDate:'1970-01-01', withdrawn:false, shareStats:true, suspended:false,
  }));
}
async function sharedCompetition(c,now,window) {
  const to=utcDate(now);
  let from=addDays(to,window==='7'?-6:-29);
  if(window==='all'){
    const [gym]=await c.execute("SELECT MIN(started_at) AS first_at FROM workouts WHERE archived=0 AND finished_at IS NOT NULL AND status<>'active'");
    const [sport]=await c.execute("SELECT MIN(activity_date) AS first_date FROM sport_activities WHERE deleted_at IS NULL");
    from=[to,gym[0]?.first_at==null?to:utcDate(Number(gym[0].first_at)),sport[0]?.first_date||to].sort()[0];
  }
  return {id:'shared',title:'Clasament comun',from,to,teams:[],ruleVersion:SCORE_VERSION,
    metVersion:MET_VERSION,createdAt:0,finalizedAt:null,shared:true};
}
function recordedTotals(items,range,weights=[],fallbackKg=null) {
  const days=new Set();let seconds=0,gym=0,sport=0,gross=0,active=0,estimatedCount=0;
  for(const {kind,record} of items){
    const date=activityDate(kind,record);
    if(date<range.from||date>range.to)continue;
    days.add(date);
    if(kind==='gym'){
      gym++;
      seconds+=Math.max(0,record.durationSeconds??Math.round((record.finished-record.start)/1000));
    }else{sport++;seconds+=record.activeSeconds}
    const weight=weightForEstimate(weights,record.journalDate||record.date||date,fallbackKg);
    const energy=kind==='gym'?estimateGymSession(record,weight):estimateSport(record,weight);
    if(energy.gross!=null&&energy.active!=null){gross+=energy.gross;active+=energy.active;estimatedCount++}
  }
  return {sessions:gym+sport,gym,sport,days:days.size,minutes:Math.round(seconds/60),estimatedCount,
    estimatedGrossKcal:estimatedCount?Math.round(gross):null,estimatedActiveKcal:estimatedCount?Math.round(active):null};
}
async function calculate(c, comp, ms, ranges, now) {
  if (comp.ruleVersion !== SCORE_VERSION || comp.metVersion !== MET_VERSION)
    fail('Versiunea regulilor nu mai este disponibilă pentru recalculare.', 409);
  const results = new Map();
  let checkedCount = 0;
  const from = comp.from,
    to = comp.to < utcDate(now) ? comp.to : utcDate(now);
  for (const m of ms) {
    const row = { windows: {}, unapproved: 0, noTiming: 0 };
    const {items,fallbackKg} = to >= from ? await candidates(c, m.userId, from, to, now) : {items:[],fallbackKg:null};
    // Include saved activities immediately. Only an explicit, latest moderation exclusion blocks them.
    const [exclusions] = await c.execute(
      "SELECT r.activity_kind,r.activity_id FROM integrity_reviews r WHERE r.user_id=? AND r.decision='excluded' AND NOT EXISTS (SELECT 1 FROM integrity_reviews n WHERE n.user_id=r.user_id AND n.activity_kind=r.activity_kind AND n.activity_id=r.activity_id AND (n.created_at>r.created_at OR (n.created_at=r.created_at AND n.id>r.id)))",
      [m.userId],
    );
    const excluded = new Set(exclusions.map(a=>a.activity_kind+':'+a.activity_id));
    const { weights } = to >= from ? await readMeasurements(c, m.userId, from, to) : { weights: [] },
      valid = [];
    for (const { kind, record } of items) {
      if (activityDate(kind, record) < m.joinDate) continue;
      if (excluded.has(kind + ':' + record.id)) {
        row.unapproved++;
        continue;
      }
      if (++checkedCount > MAX_APPROVED)
        fail(
          'Limita de 2.000 de verificări a fost depășită. Alege o perioadă mai scurtă; rezultatul nu a fost trunchiat.',
          409,
        );
      const activity = approvedActivity(kind, record, weights);
      if (activity) valid.push(activity);
      else row.noTiming++;
    }
    for (const [key, range] of Object.entries(ranges)) {
      row.windows[key] = scoreMember(valid, m, range);
      if(comp.shared)row.windows[key].recorded=recordedTotals(items,range,weights,fallbackKg);
    }
    results.set(m.userId, row);
  }
  return results;
}
function rangesFor(c, now) {
  return Object.fromEntries(['all', '7', '30'].map((w) => [w, windowFor(c.from, c.to, now, w)]));
}
export async function finalizeCompetition(pool, actor, id, now = Date.now()) {
  return scoring(() =>
    transaction(pool, async (c) => {
      await lockUser(c, actor, true);
      const comp = await load(c, id, true);
      if (comp.finalizedAt != null) fail('Rezultatul este deja finalizat.', 409);
      if (utcDate(now) <= comp.to) fail('Finalizarea este permisă după ultima zi a concursului (UTC).', 409);
      const ms = (await members(c, id)).filter(visible),
        results = await calculate(c, comp, ms, rangesFor(comp, now), now);
      for (const [user, row] of results)
        await c.execute('INSERT INTO competition_scores (competition_id,user_id,score_json) VALUES (?,?,?)', [
          id,
          user,
          JSON.stringify(row),
        ]);
      await c.execute('UPDATE competitions SET finalized_at=? WHERE id=?', [now, id]);
      await audit(c, actor, 'competition.finalize', id, now);
      return { id, finalizedAt: now, members: ms.length };
    }),
  );
}
export async function competitionBoard(
  pool,
  user,
  id,
  {
    admin = false,
    window = 'all',
    metric = 'points',
    discipline = null,
    includeBody = false,
    now = Date.now(),
  } = {},
) {
  const distanceCapable =
    discipline !== null &&
    Object.hasOwn(ACTIVITY_MAP, discipline) &&
    (ACTIVITY_MAP[discipline].gps ||
      ['treadmill', 'treadmillwalk', 'stationary', 'elliptical', 'swim', 'rowing'].includes(discipline));
  if (
    !['all', '7', '30'].includes(window) ||
    (discipline === null &&
      !['points', 'sessions', 'activeDays', 'minutes', 'estimatedActiveKcal'].includes(metric)) ||
    (discipline !== null &&
      ((discipline !== 'gym' && !Object.hasOwn(ACTIVITY_MAP, discipline)) ||
        !['sessions', 'minutes', 'distanceKm'].includes(metric) ||
        (metric === 'distanceKm' && !distanceCapable)))
  )
    fail('Filtru de clasament invalid.');
  return scoring(() =>
    transaction(pool, async (c) => {
      const comp = id==='shared' ? await sharedCompetition(c,now,window) : await load(c,id),
        a = await accessFor(c, user);
      if (a.suspended || (admin && a.role !== 'admin')) fail('Acces nepermis.', 403);
      const all = comp.shared ? await sharedMembers(c, now) : await members(c, id),
        mine = all.find((m) => m.userId === user);
      if (!admin && (!mine || !visible(mine)))
        fail('Clasamentul este privat. Înscrierea și distribuirea statisticilor sunt necesare.', 403);
      const ms = all.filter(visible),
        range = windowFor(comp.from, comp.to, now, window);
      let results;
      if (comp.finalizedAt != null) {
        const [data] = await c.execute(
          'SELECT user_id,score_json FROM competition_scores WHERE competition_id=?',
          [id],
        );
        results = new Map(data.map((r) => [r.user_id, JSON.parse(r.score_json)]));
      } else results = await calculate(c, comp, ms, { [window]: range }, now);
      const rows = [],
        bodyRows = [];
      for (const m of ms) {
        const s = results.get(m.userId)?.windows?.[window];
        if (!s) continue;
        const row = {
          memberId: publicId(id, m.userId),
          alias: m.alias,
          team: m.team,
          score: s,
          isMe: m.userId === user,
        };
        // Never expose body values to a nonmember admin or without BOTH consent settings.
        if (
          includeBody &&
          mine &&
          visible(mine) &&
          mine.shareBody &&
          mine.profileBody &&
          m.shareBody &&
          m.profileBody &&
          range.days > 0
        ) {
          const { weights, composition } = await readMeasurements(c, m.userId, range.from, range.to, true);
          bodyRows.push({
            memberId: row.memberId,
            alias: row.alias,
            body: bodyComparison(weights, composition, range),
          });
        }
        rows.push(row);
      }
      const own = results.get(user);
      return {
        competition: comp,
        status: status(comp, now),
        range,
        window,
        metric,
        discipline,
        scoreVersion: comp.ruleVersion,
        metVersion: comp.metVersion,
        calculatedAt: comp.finalizedAt ?? now,
        bodyAsOf: includeBody ? now : null,
        rows: comp.shared ? sharedRanks(rows,metric,discipline) : rankRows(rows, metric, discipline),
        bodyRows: bodyRows.sort((a, b) => a.alias.localeCompare(b.alias)),
        teams: teamRanks(rows, comp.teams),
        participantCount: rows.length,
        own:
          mine && visible(mine)
            ? {
                memberId: publicId(id, user),
                goalMinutes: mine.goalMinutes,
                shareBody: mine.shareBody,
                unapproved: own?.unapproved ?? 0,
                noTiming: own?.noTiming ?? 0,
                score: own?.windows?.[window] ?? null,
              }
            : null,
      };
    }),
  );
}
