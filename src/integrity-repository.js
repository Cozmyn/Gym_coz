import { randomUUID } from 'node:crypto';
import { transaction } from './database.js';
import { BadInput } from './validate.js';
import { accessFor } from './profiles.js';
import { digest } from './security.js';
import {
  assess,
  fingerprint,
  interval,
  normalizeEvent,
  normalizeLocation,
  validId,
  uuid,
  KINDS,
  LOCATION_TTL,
  EVENT_TTL,
  RULE_VERSION,
  measurementSignals,
} from './integrity.js';
const fail = (s, status = 400) => {
  throw new BadInput(s, status);
};
const validTarget = (kind, id) => {
  if (!KINDS.has(kind) || !validId(id)) fail('Activitate invalidă.');
};
async function lock(c, user, admin = false) {
  const [rows] = await c.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [user]);
  if (!rows.length) fail('Cont indisponibil.', 404);
  const a = await accessFor(c, user);
  if (a.suspended || (admin && a.role !== 'admin')) fail('Acces nepermis.', 403);
}
const checked = (fn, v) => {
  try {
    return fn(v);
  } catch (e) {
    fail(e.message);
  }
};
export async function recordEvents(pool, user, sessionTag, raw, now = Date.now()) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 40) fail('Trimite între 1 și 40 de evenimente.');
  const events = raw.map((e) => checked(normalizeEvent, e));
  if (new Set(events.map((e) => e.eventId)).size !== events.length) fail('Evenimente duplicate în lot.');
  return transaction(pool, async (c) => {
    await lock(c, user);
    const [count] = await c.execute(
      'SELECT COUNT(*) AS n FROM integrity_events WHERE user_id=? AND received_at>?',
      [user, now - 86400000],
    );
    const [known] = await c.execute(
      'SELECT event_id,activity_kind,activity_id,event_type,client_at,event_data FROM integrity_events WHERE user_id=? AND event_id IN (' +
        events.map(() => '?').join(',') +
        ')',
      [user, ...events.map((e) => e.eventId)],
    );
    const knownMap = new Map(known.map((e) => [e.event_id, e]));
    for (const e of events) {
      const k = knownMap.get(e.eventId);
      if (
        k &&
        (k.activity_kind !== e.kind ||
          k.activity_id !== e.activityId ||
          k.event_type !== e.type ||
          Number(k.client_at) !== e.at ||
          k.event_data !== JSON.stringify(e.data))
      )
        fail('Identificator de eveniment reutilizat cu date diferite.', 409);
    }
    const fresh = events.filter((e) => !knownMap.has(e.eventId));
    if (Number(count[0].n) + fresh.length > 5000) fail('Limita de evenimente a fost atinsă.', 429);
    const groups = new Map();
    for (const e of fresh) {
      const key = e.kind + ':' + e.activityId;
      const list = groups.get(key) || [];
      list.push(e);
      groups.set(key, list);
    }
    for (const list of groups.values()) {
      const e = list[0];
      const [rows] = await c.execute(
        'SELECT COUNT(*) AS n FROM integrity_events WHERE user_id=? AND activity_kind=? AND activity_id=?',
        [user, e.kind, e.activityId],
      );
      if (Number(rows[0].n) + list.length > 2000)
        fail('Limita de evenimente pentru activitate a fost atinsă.', 429);
    }
    await c.execute(
      'INSERT INTO integrity_events (user_id,activity_kind,activity_id,event_id,event_type,client_at,received_at,session_tag,event_data) VALUES ' +
        events.map(() => '(?,?,?,?,?,?,?,?,?)').join(',') +
        ' ON DUPLICATE KEY UPDATE event_id=VALUES(event_id)',
      events.flatMap((e) => [
        user,
        e.kind,
        e.activityId,
        e.eventId,
        e.type,
        e.at,
        now,
        sessionTag,
        JSON.stringify(e.data),
      ]),
    );
    return { accepted: events.map((e) => e.eventId), receivedAt: now };
  });
}
export async function saveLocation(pool, user, raw, now = Date.now()) {
  const v = checked((x) => normalizeLocation(x, now), raw);
  return transaction(pool, async (c) => {
    await lock(c, user);
    // Only a corresponding, recent server-received endpoint event permits a location.
    const [rows] = await c.execute(
      'SELECT seq FROM integrity_events WHERE user_id=? AND activity_kind=? AND activity_id=? AND event_type=? AND received_at>=? AND client_at BETWEEN ? AND ? LIMIT 1',
      [user, v.kind, v.activityId, v.endpoint, now - 120000, v.at - 120000, v.at + 120000],
    );
    if (!rows.length) fail('Marcajul de activitate nu a ajuns la server.', 409);
    await c.execute(
      'INSERT INTO integrity_locations (user_id,activity_kind,activity_id,endpoint,lat,lon,accuracy_m,client_at,received_at) VALUES (?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE endpoint=VALUES(endpoint)',
      [user, v.kind, v.activityId, v.endpoint, v.lat, v.lon, v.accuracy, v.at, now],
    );
    return { saved: true };
  });
}
export async function clearLocations(pool, user) {
  return transaction(pool, async (c) => {
    await lock(c, user);
    const [r] = await c.execute('DELETE FROM integrity_locations WHERE user_id=?', [user]);
    return { deleted: Number(r.affectedRows) };
  });
}
export async function pruneEvidence(pool, now = Date.now()) {
  // Bounded batches; never delete private sports routes here.
  for (let i = 0; i < 20; i++) {
    const [r] = await pool.execute('DELETE FROM integrity_locations WHERE received_at<=? LIMIT 1000', [
      now - LOCATION_TTL,
    ]);
    if (r.affectedRows < 1000) break;
  }
  for (let i = 0; i < 20; i++) {
    const [r] = await pool.execute('DELETE FROM integrity_events WHERE received_at<=? LIMIT 1000', [
      now - EVENT_TTL,
    ]);
    if (r.affectedRows < 1000) break;
  }
}
export async function recordRevision(c, user, kind, record, previous = null, now = Date.now()) {
  const hash = fingerprint(kind, record),
    first = previous ? fingerprint(kind, previous) : hash;
  await c.execute(
    'INSERT INTO integrity_revisions (user_id,activity_kind,activity_id,first_hash,latest_hash,first_seen,last_changed,changes_count) VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE changes_count=changes_count+IF(latest_hash<>VALUES(latest_hash),1,0),last_changed=IF(latest_hash<>VALUES(latest_hash),VALUES(last_changed),last_changed),latest_hash=VALUES(latest_hash)',
    [user, kind, record.id, first, hash, now, now, first === hash ? 0 : 1],
  );
}
export async function removeEvidenceLocations(c, user, kind, id) {
  await c.execute('DELETE FROM integrity_locations WHERE user_id=? AND activity_kind=? AND activity_id=?', [
    user,
    kind,
    id,
  ]);
}
async function loadRecord(c, user, kind, id) {
  validTarget(kind, id);
  if (kind === 'gym') {
    const [rows] = await c.execute('SELECT snapshot FROM account_state WHERE user_id=?', [user]);
    const r = rows[0] && JSON.parse(rows[0].snapshot).history.find((w) => w.id === id && !w.archived);
    if (!r) fail('Activitatea nu există sau este arhivată.', 404);
    return r;
  }
  const [rows] = await c.execute(
    'SELECT payload FROM sport_activities WHERE user_id=? AND activity_id=? AND deleted_at IS NULL',
    [user, id],
  );
  if (!rows.length) fail('Activitatea nu există.', 404);
  return JSON.parse(rows[0].payload);
}
async function related(c, user, kind, r) {
  const span = interval(kind, r);
  const others = [];
  if (span) {
    const [gym] = await c.execute(
      'SELECT workout_id,started_at,finished_at FROM workouts WHERE user_id=? AND archived=0 AND finished_at IS NOT NULL AND started_at<? AND finished_at>? LIMIT 200',
      [user, span.end, span.start],
    );
    for (const x of gym)
      others.push({
        kind: 'gym',
        record: { id: x.workout_id, start: Number(x.started_at), finished: Number(x.finished_at) },
      });
  }
  const date = kind === 'gym' ? r.journalDate || new Date(r.start).toISOString().slice(0, 10) : r.date;
  const from = span ? new Date(span.start - 86400000).toISOString().slice(0, 10) : date,
    to = span ? new Date(span.end + 86400000).toISOString().slice(0, 10) : date;
  const [sports] = await c.execute(
    'SELECT payload FROM sport_activities WHERE user_id=? AND deleted_at IS NULL AND activity_date>=? AND activity_date<=? LIMIT 1000',
    [user, from, to],
  );
  for (const x of sports) others.push({ kind: 'sport', record: JSON.parse(x.payload) });
  return others;
}
async function report(c, user, kind, id, now = Date.now(), serverRecord = null) {
  const record = serverRecord ?? (await loadRecord(c, user, kind, id));
  const [er] = await c.execute(
    'SELECT seq,event_type,client_at,received_at,session_tag,event_data FROM integrity_events WHERE user_id=? AND activity_kind=? AND activity_id=? AND received_at>? ORDER BY seq LIMIT 2000',
    [user, kind, id, now - EVENT_TTL],
  );
  const events = er.map((e) => ({
    seq: String(e.seq),
    type: e.event_type,
    at: Number(e.client_at),
    receivedAt: Number(e.received_at),
    sessionTag: e.session_tag,
    data: JSON.parse(e.event_data),
  }));
  const [lr] = await c.execute(
    'SELECT endpoint,lat,lon,accuracy_m,client_at,received_at FROM integrity_locations WHERE user_id=? AND activity_kind=? AND activity_id=? AND received_at>? ORDER BY endpoint',
    [user, kind, id, now - LOCATION_TTL],
  );
  const locations = lr.map((l) => ({
    endpoint: l.endpoint,
    lat: Number(l.lat),
    lon: Number(l.lon),
    accuracy: Number(l.accuracy_m),
    at: Number(l.client_at),
    receivedAt: Number(l.received_at),
  }));
  const [rv] = await c.execute(
    'SELECT changes_count,first_seen,last_changed FROM integrity_revisions WHERE user_id=? AND activity_kind=? AND activity_id=?',
    [user, kind, id],
  );
  const result = assess({
    kind,
    record,
    events,
    locations,
    others: await related(c, user, kind, record),
    revision: rv[0],
    now,
  });
  // Bind reviews to the current data AND evidence. New/expired evidence requires review again.
  const evidenceHash = digest(
    JSON.stringify([
      RULE_VERSION,
      fingerprint(kind, record),
      events.at(-1)?.seq ?? null,
      events.length,
      locations,
      result.flags,
    ]),
  );
  const [reviews] = await c.execute(
    'SELECT id,evidence_hash,decision,note,created_at FROM integrity_reviews WHERE user_id=? AND activity_kind=? AND activity_id=? ORDER BY created_at DESC,id DESC LIMIT 1',
    [user, kind, id],
  );
  const latest = reviews[0],
    current = latest?.evidence_hash === evidenceHash;
  const review = latest
    ? { decision: latest.decision, note: latest.note, createdAt: Number(latest.created_at), stale: !current }
    : null;
  const status = current && latest.decision !== 'reset' ? latest.decision : result.status;
  const title =
    kind === 'gym'
      ? record.title || 'Workout ' + record.program
      : record.activity === 'other'
        ? record.customName
        : record.activity;
  return {
    userId: user,
    kind,
    id,
    title,
    date:
      kind === 'gym' ? record.journalDate || new Date(record.start).toISOString().slice(0, 10) : record.date,
    ...result,
    status,
    automaticStatus: result.status,
    evidenceHash,
    review,
    locations,
    eligibleForCompetition: status === 'approved',
  };
}
// Internal only: use a record already read from the database in the same scoring transaction.
export async function competitionEvidence(c, user, kind, record, now) {
  return report(c, user, kind, record.id, now, record);
}
export async function ownReport(pool, user, kind, id, now = Date.now()) {
  const r = await report(pool, user, kind, id, now);
  return r;
}
export async function adminReport(pool, actor, user, kind, id) {
  if (!uuid(user)) fail('Cont invalid.');
  return transaction(pool, async (c) => {
    await lock(c, actor, true);
    const r = await report(c, user, kind, id);
    if (r.locations.length)
      await c.execute(
        'INSERT INTO admin_audit_log (actor_id,action,subject_id,created_at) VALUES (?,?,?,?)',
        [actor, 'integrity.location.read', user, Date.now()],
      );
    return r;
  });
}
export async function listForAdmin(pool, actor, page = 0, target = null) {
  if (!Number.isInteger(page) || page < 0 || page > 10000 || (target !== null && !uuid(target)))
    fail('Filtru invalid.');
  const a = await accessFor(pool, actor);
  if (a.suspended || a.role !== 'admin') fail('Acces administrativ necesar.', 403);
  const where = target ? ' AND user_id=?' : '',
    params = target ? [target] : [];
  const [rows] = await pool.execute(
    "SELECT x.user_id,x.kind,x.activity_id,x.activity_date,u.email,p.display_name FROM (SELECT user_id,'gym' AS kind,workout_id AS activity_id,COALESCE(journal_date,DATE(FROM_UNIXTIME(started_at/1000))) AS activity_date FROM workouts WHERE archived=0 AND finished_at IS NOT NULL" +
      where +
      " UNION ALL SELECT user_id,'sport' AS kind,activity_id,activity_date FROM sport_activities WHERE deleted_at IS NULL" +
      where +
      ') x JOIN users u ON u.id=x.user_id LEFT JOIN user_profiles p ON p.user_id=x.user_id ORDER BY x.activity_date DESC,x.user_id,x.kind,x.activity_id LIMIT 21 OFFSET ?',
    [...params, ...params, page * 20],
  );
  const activities = [];
  for (const x of rows.slice(0, 20)) {
    try {
      const r = await report(pool, x.user_id, x.kind, x.activity_id);
      const { locations, evidenceHash, ...safe } = r;
      activities.push({
        ...safe,
        email: x.email,
        displayName: x.display_name || '',
        locationCount: locations.length,
      });
    } catch (e) {
      if (e.status !== 404) throw e;
    }
  }
  return { activities, page, hasMore: rows.length > 20 };
}
export async function reviewActivity(pool, actor, input) {
  const { userId: user, kind, id, decision, note, evidenceHash } = input || {};
  if (
    !uuid(user) ||
    !['approved', 'excluded', 'reset'].includes(decision) ||
    typeof note !== 'string' ||
    note.trim().length < 3 ||
    note.length > 500 ||
    typeof evidenceHash !== 'string' ||
    !/^[a-f0-9]{64}$/.test(evidenceHash)
  )
    fail('Decizie, motiv sau versiune invalidă.');
  validTarget(kind, id);
  if (actor === user) fail('Nu îți poți verifica propria activitate.', 403);
  return transaction(pool, async (c) => {
    // Lock in a stable order to avoid concurrent cross-admin deadlocks.
    for (const id of [actor, user].sort()) await lock(c, id, id === actor);
    const r = await report(c, user, kind, id);
    if (r.evidenceHash !== evidenceHash) fail('Dovezile s-au schimbat. Reîncarcă raportul.', 409);
    const reviewId = randomUUID(),
      now = Date.now();
    await c.execute(
      'INSERT INTO integrity_reviews (id,user_id,activity_kind,activity_id,reviewer_id,evidence_hash,decision,note,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      [reviewId, user, kind, id, actor, evidenceHash, decision, note.trim(), now],
    );
    await c.execute('INSERT INTO admin_audit_log (actor_id,action,subject_id,created_at) VALUES (?,?,?,?)', [
      actor,
      'integrity.' + decision,
      reviewId,
      now,
    ]);
    return { reviewId, ...(await report(c, user, kind, id, now)) };
  });
}

export async function bodyReport(pool, user) {
  const [weights] = await pool.execute(
    'SELECT measurement_date AS date,weight_kg FROM body_measurements WHERE user_id=? AND weight_kg IS NOT NULL ORDER BY measurement_date DESC LIMIT 1000',
    [user],
  );
  const [comp] = await pool.execute(
    'SELECT measurement_date AS date,fat_percent,muscle_kg,method FROM body_composition WHERE user_id=? ORDER BY measurement_date DESC LIMIT 1000',
    [user],
  );
  return {
    userId: user,
    flags: measurementSignals(
      weights.map((x) => ({ date: x.date, weight: Number(x.weight_kg) })),
      comp.map((x) => ({
        date: x.date,
        method: x.method,
        fatPercent: x.fat_percent == null ? null : Number(x.fat_percent),
        muscleKg: x.muscle_kg == null ? null : Number(x.muscle_kg),
      })),
    ),
  };
}
