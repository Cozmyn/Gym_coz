import * as F from './focus-engine.js';
import { isSelectedAccount } from './account-request.js';
import { elapsedSeconds, MAX_SECONDS, normalizeSportPrivate, privateActive } from './sport-model.js';
import { localDate } from './journal.js';

export const OFFLINE_LIMIT = 2 * 60 * 60 * 1000;
const HEARTBEAT = 15000;
export const closureLabel = 'Închis automat după 2 ore offline sau fără aplicația activă.';
const validTime = n => Number.isSafeInteger(n) && n >= 0;

// The browser cannot execute after suspension. A durable heartbeat provides
// the last observed time, never an invented duration while the tab was closed.
export function observeSession(previous, id, now, online) {
  if (!previous || previous.id !== id || !validTime(previous.lastSeen) ||
      previous.lastSeen > now || previous.offlineSince > now) {
    return { stamp: {id, lastSeen: now, offlineSince: online ? null : now}, expired: null };
  }
  if (now - previous.lastSeen >= OFFLINE_LIMIT) {
    return {stamp: previous, expired: {at: previous.lastSeen, reason: 'inactive_timeout'}};
  }
  const offlineSince = validTime(previous.offlineSince) ? previous.offlineSince : online ? null : now;
  if (offlineSince !== null && now - offlineSince >= OFFLINE_LIMIT) {
    return {stamp: previous, expired: {at: offlineSince + OFFLINE_LIMIT, reason: 'offline_timeout'}};
  }
  return {stamp: {id, lastSeen: now, offlineSince: online ? null : offlineSince}, expired: null};
}

export function createSessionWatchdog({scope, enabled, storage = globalThis.localStorage}) {
  const entries = new Map(), written = new Map();
  const key = kind => 'gym-session-watchdog-v1:' + scope + ':' + kind;
  function check(kind, session, {now = Date.now(), online = navigator.onLine, force = false} = {}) {
    if (!scope || !enabled()) return null;
    if (!entries.has(kind)) {
      let stamp = null;
      try { stamp = JSON.parse(storage.getItem(key(kind)) || 'null'); } catch {}
      entries.set(kind, stamp);
    }
    const previous = entries.get(kind);
    if (!session) {
      if (previous) forget(kind);
      return null;
    }
    const {stamp, expired} = observeSession(previous, session.id, now, online);
    if (expired) return expired;
    entries.set(kind, stamp);
    if (force || previous?.id !== stamp.id || previous?.offlineSince !== stamp.offlineSince ||
        now - (written.get(kind) ?? -Infinity) >= HEARTBEAT) {
      try { storage.setItem(key(kind), JSON.stringify(stamp)); written.set(kind, now); } catch {}
    }
    return null;
  }
  function forget(kind) {
    entries.set(kind, null);
    written.delete(kind);
    try { if (scope && enabled()) storage.removeItem(key(kind)); } catch {}
  }
  return {check, forget};
}

function observedEnd(at, start, timestamps, now) {
  const known = timestamps.filter(validTime).filter(t => t <= now);
  return Math.min(now, Math.max(start, at, ...known));
}

export function closeGymPartial(session, at, reason = null, now = Date.now()) {
  const w = session.warmup, p = session.pendingSet;
  const end = observedEnd(at, session.start, [
    session.phaseAt, session.workStartedAt, w?.startedAt, w?.endedAt, w?.confirmedAt, w?.pausedAt,
    p?.endedAt, p?.restStartedAt, ...session.logs.flatMap(l => [l.timestamp,l.confirmedAt,l.workEndedAt]),
  ], now);
  if (session.phase === 'warmup-ready') F.skipWarmup(session, end);
  if (session.phase === 'warmup') F.finishWarmup(session, end);
  if (p?.logId) {
    const row = session.logs.find(l => l.id === p.logId);
    if (row) row.restActual = Math.min(31536000, Math.max(0, Math.round((end - p.restStartedAt) / 1000)));
  }
  session.finished = end;
  session.status = 'partial';
  session.phase = 'complete';
  session.clock = null;
  if (reason) session.closedReason = reason;
  return session;
}

export function closeSportRecord(session, at, reason, now = Date.now()) {
  const end = Math.min(session.start + MAX_SECONDS * 1000,
    session.finishedAt ?? observedEnd(at, session.start,
      [session.runningSince], now));
  const clean = privateActive({...session,route:(session.route||[]).filter(p=>p.t<=end+1000)});
  const seconds = elapsedSeconds(session, end);
  // A paused or just-started session can have zero active seconds. Preserve
  // it as an interrupted record, not a fictional second of exercise.
  return normalizeSportPrivate({
    id:session.id, activity:session.activity, variant:session.variant, customName:session.customName,
    source:'timer', date:localDate(session.start), startedAt:session.start, finishedAt:end,
    activeSeconds:seconds, totalSeconds:Math.max(seconds,Math.round((end-session.start)/1000)),
    distanceKm:clean.distanceKm??null,distanceSource:clean.distanceKm==null?'none':'manual',closedReason:reason,
  });
}

// Orchestration remains independent of the UI and the storage implementation.
// Do not auto-close a handed-off workout on the wrong device.
export function createTimeoutController({account, getGym, canCloseGym, getSport, sportReady, expireGym, expireSport}) {
  const scope = account.selection?.id;
  const watchdog = createSessionWatchdog({
    scope, enabled: () => account.member && !account.blocked && isSelectedAccount(scope),
  });
  const options = force => ({force, online: navigator.onLine && !account.unreachable});
  let pending = null, retryAt = 0;
  function checkGym(force = false) {
    if (!canCloseGym()) return false;
    const expiration = watchdog.check('gym', getGym(), options(force));
    if (!expiration || !account.available) return false;
    expireGym(expiration);
    return true;
  }
  function checkSport(force = false) {
    if (pending) return pending;
    if (!sportReady() || Date.now() < retryAt) return Promise.resolve(false);
    const expiration = watchdog.check('sport', getSport(), options(force));
    if (!expiration || !account.available) return Promise.resolve(false);
    pending = Promise.resolve().then(() => expireSport(expiration)).then(ok => {
      if (!ok) retryAt = Date.now() + 5000;
      return ok;
    }).finally(() => { pending = null; });
    return pending;
  }
  function check(force = false) {
    checkGym(force);
    void checkSport(force);
  }
  return {check, checkGym, checkSport, forget: watchdog.forget};
}
