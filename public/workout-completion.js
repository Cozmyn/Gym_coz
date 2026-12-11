import * as E from './engine.js';
import * as F from './focus-engine.js';
import { localDate } from './journal.js';
import { closeGymPartial } from './session-timeout.js';
import { fmt, clockMs as time } from './ui.js';

export function completeGymRecord(session, {partial = false, at = Date.now(), reason = null} = {}) {
  if (partial) closeGymPartial(session, at, reason);
  session.journalDate ||= localDate(session.start);
  session.title ||= 'Workout ' + session.program;
  session.notes ||= '';
  session.archived = !!session.archived;
  return session;
}

export function workoutSummary(saved) {
  const m = E.sessionMetrics(saved);
  return m.sets + ' serii · ' + m.reps + ' repetări · ' + fmt(m.volume) + ' kg volum · ' +
    Math.round((saved.finished - saved.start) / 60000) + ' min · ' +
    (saved.status === 'partial' ? 'Parțial' : 'Completat') +
    (saved.warmup ? ' · Încălzire: ' + F.warmupMachines[saved.warmup.machine] + ' ' +
      time((saved.warmup.elapsedSeconds ?? 0) * 1000) +
      (saved.warmup.distanceKm != null ? ' · ' + fmt(saved.warmup.distanceKm) + ' km' : '') : '');
}
