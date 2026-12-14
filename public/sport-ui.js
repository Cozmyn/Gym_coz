import {activityMuscles,rolesText} from './muscle-model.js';
import { ACTIVITIES, ACTIVITY_MAP, activityName, variantFor } from './activity-met.js';
import { estimateSport, weightAt } from './energy.js';
import { createSportHistoryUI, clock, localSummary } from './sport-history-ui.js';
import { createSportTracker } from './sport-tracker.js';
import { closeSportRecord } from './session-timeout.js';
import { elapsedSeconds, pauseSession, resumeSession, MAX_SECONDS } from './sport-model.js';
import { localDate } from './journal.js';
import { csv, downloadFile } from './export.js';
import { $, fmt, element as el, button as btn } from './ui.js';
const num = (id) => ($(id).value.trim() === '' ? null : Number($(id).value));
export function sportCsv(rows) {
  return [
    [
      'Data',
      'Sport',
      'Variantă',
      'Timp activ (sec)',
      'Timp total (sec)',
      'Distanță (km)',
      'Sursă distanță',
      'MET',
      'Cod MET',
      'kcal active estimate',
      'kcal totale estimate',
      'kcal declarate',
      'Tip kcal declarate',
      'Sursă kcal declarate',
      'Greutate folosită (kg)',
      'Sursă activitate',
      'Observații',
      'RPE',
      'Altitudine (m)',
      'Putere (W)',
      'Bazin (m)',
      'Lungimi',
      'Scor',
    ],
    ...rows.map((r) => [
      r.date,
      r.activity === 'other' ? r.customName : activityName(r),
      variantFor(r.activity, r.variant)?.label,
      r.activeSeconds,
      r.totalSeconds,
      r.distanceKm,
      r.distanceSource,
      r.energy?.met,
      r.energy?.code,
      r.energy?.active,
      r.energy?.gross,
      r.externalKcal,
      r.externalKind,
      r.externalSource,
      r.energy?.weightKg,
      r.source,
      r.notes,
      r.rpe,
      r.elevationM,
      r.powerW,
      r.poolLengthM,
      r.laps,
      r.score,
    ]),
  ];
}
export function createSportUI({
  store,
  account,
  telemetry = null,
  openIntegrity = () => {},
  getMeasurements,
  hasGym,
  show,
  isShown,
  home,
  openDialog,
  uid,
  onChange = () => {},
  onExpired = () => {},
  wakeEnabled = () => true,
}) {
  let working = false,
    reviewId = null,
    reviewManual = false,
    tickTimer = null;
  function message(s) {
    $('sportFeedback').textContent = s || '';
  }
  const tracker = createSportTracker({
    store,
    isShown,
    wakeEnabled,
  });
  const {stopTracking, requestWake} = tracker;
  function fillVariants() {
    const a = ACTIVITY_MAP[$('sportType').value];
    $('sportVariant').replaceChildren();
    for (const v of a.variants) {
      const o = el('option', v.label);
      o.value = v.id;
      $('sportVariant').append(o);
    }
    $('sportCustomWrap').hidden = a.id !== 'other';

  }
  function fillTypes() {
    const selected = $('sportType').value;
    $('sportType').replaceChildren();
    for (const a of ACTIVITIES) {
      const o = el('option', a.label);
      o.value = a.id;
      $('sportType').append(o);
    }
    $('sportType').value = ACTIVITY_MAP[selected] ? selected : 'run';
    fillVariants();
  }
  function getChoice() {
    const activity = $('sportType').value,
      variant = $('sportVariant').value,
      customName = $('sportCustom').value.trim();
    if (activity === 'other' && !customName) throw Error('Introdu numele sportului.');
    return { activity, variant, customName: activity === 'other' ? customName : '' };
  }
  function syncText() {
    return store.error || (store.ready ? 'Date de pe server' : 'Se încarcă de pe server…');
  }
  function renderLive() {
    const s = store.active;
    if (!s || s.stage !== 'running' || !isShown()) return;
    const sec = elapsedSeconds(s, Date.now());
    $('sportClock').textContent = clock(sec);
    $('sportLiveTitle').textContent = s.activity === 'other' ? s.customName : activityName(s);
    $('sportTogglePause').textContent = s.runningSince == null ? 'Continuă' : 'Pauză';
    const e = estimateSport({ ...s, activeSeconds: sec }, weightAt(getMeasurements(), localDate(s.start)));
    $('sportLiveKcal').textContent = e.active == null ? '—' : fmt(e.active) + ' kcal active est.';
  }
  function renderHistory() { $('sportSync').textContent = syncText(); }
  function render() {
    if (!isShown()) return;
    const s = store.active;
    $('sportSetup').hidden = !!s || reviewManual;
    $('sportLive').hidden = !s || s.stage !== 'running';
    $('sportReview').hidden = !reviewManual && (!s || s.stage !== 'review');
    $('sportStart').disabled = hasGym() || !store.ready || store.blocked;
    $('sportManual').disabled = hasGym() || !store.ready || store.blocked;
    if (hasGym() && !s) message('Finalizează antrenamentul de sală înainte de o activitate sportivă.');
    if (s?.stage === 'running') renderLive();
    if (s?.stage === 'review' && reviewId !== s.id) fillReview(s);
    if (!s && !reviewManual) renderHistory();
  }
  function fillReview(s = null) {
    reviewId = s?.id ?? 'manual';
    reviewManual = !s;
    const a = ACTIVITY_MAP[s?.activity ?? $('sportType').value];
    const choice = s ?? getChoice(),
      now = Date.now();
    $('sportReviewTitle').textContent = a.id === 'other' ? choice.customName : a.label;
    $('sportReviewDate').value = s ? localDate(s.start) : localDate(now);
    $('sportReviewDate').readOnly = !!s;
    $('sportReviewMinutes').value = s ? (elapsedSeconds(s, s.finishedAt) / 60).toFixed(3) : '';
    $('sportReviewMinutes').readOnly = !!s;
    $('sportReviewPauseWrap').hidden = !!s;
    $('sportReviewPause').value = '';
    $('sportReviewSeconds').textContent = s
      ? 'Timp activ: ' +
        clock(elapsedSeconds(s, s.finishedAt)) +
        ' · Total: ' +
        clock(Math.round((s.finishedAt - s.start) / 1000))
      : '';
    $('sportReviewDistance').value = s?.distanceKm ?? '';
    for (const id of [
      'sportReviewKcal',
      'sportReviewApp',
      'sportReviewNotes',
      'sportReviewRpe',
      'sportReviewElevation',
      'sportReviewPower',
      'sportReviewPool',
      'sportReviewLaps',
      'sportReviewScore',
    ])
      $(id).value = '';
    $('sportReviewKind').value = 'active';
    $('sportReviewSwim').hidden = a.id !== 'swim';
    $('sportReviewCycling').hidden = !['bike', 'stationary', 'rowing'].includes(a.id);
    $('sportReviewAltitude').hidden = !a.gps;
    $('sportReviewMatch').hidden = ![
      'football',
      'basketball',
      'tennis',
      'padel',
      'futnet',
      'pingpong',
      'badminton',
      'volleyball',
      'handball',
      'squash',
    ].includes(a.id);
    $('sportReviewDistanceWrap').hidden = ![
      'walk',
      'run',
      'hike',
      'nordic',
      'bike',
      'treadmill',
      'treadmillwalk',
      'stationary',
      'elliptical',
      'swim',
      'rowing',
      'other',
    ].includes(a.id);
    $('sportReviewVariant').textContent = variantFor(choice.activity, choice.variant)?.label || '';
    $('sportReviewMuscles').textContent = rolesText(activityMuscles(choice.activity,choice.variant));
    reviewChoice = choice;
    preview();
  }
  let reviewChoice = null;
  function preview() {
    if (!reviewChoice) return;
    const s = store.active,
      seconds = s ? elapsedSeconds(s, s.finishedAt) : Math.round((num('sportReviewMinutes') || 0) * 60),
      e = estimateSport(
        { ...reviewChoice, activeSeconds: seconds },
        weightAt(getMeasurements(), $('sportReviewDate').value),
      );
    $('sportReviewEstimate').textContent =
      e.active == null
        ? 'Estimare kcal indisponibilă (greutate, durată sau MET lipsă).'
        : 'Estimare MET: ' +
          fmt(e.active) +
          ' kcal active · ' +
          fmt(e.gross) +
          ' kcal totale · greutate ' +
          fmt(e.weightKg) +
          ' kg';
    $('sportReviewExternal').textContent =
      num('sportReviewKcal') == null
        ? ''
        : fmt(num('sportReviewKcal')) + ' kcal declarate separat; nu se adună cu estimarea MET.';
  }
  async function action(fn) {
    if (working) return;
    if (!account.available) {message('Conexiune necesară.');return;}
    working = true;
    message('');
    try {
      await fn();
    } catch (e) {
      message(e.message);
    } finally {
      working = false;
      render();
      onChange();
    }
  }
  async function start() {
    if (hasGym() || store.active) throw Error('Există deja o sesiune activă.');
    const choice = getChoice(), now = Date.now();
    await store.setActive({
      ...choice,
      id: uid(),
      start: now,
      runningSince: now,
      accumulated: 0,
      stage: 'running',
      finishedAt: null,
    });
    const id = store.active.id;
    telemetry?.endpoint('sport', id, 'start', now);
    reviewId = null;
    render();
    void requestWake();
  }
  async function toggle() {
    const s = store.active;
    if (!s || s.stage !== 'running') return;
    const now = Date.now();
    if (s.runningSince != null) {
      stopTracking();
      await store.patchActive(s.id, (n) => {
        pauseSession(n, now);
      });
      telemetry?.event('sport', s.id, 'pause', now);
    } else {
      await store.patchActive(s.id, (n) => resumeSession(n, now));
      telemetry?.event('sport', s.id, 'resume', now);
      
      void requestWake();
    }
  }
  async function finish() {
    const s = store.active;
    if (!s) return;
    const now = Date.now();
    if (elapsedSeconds(s, now) < 1) throw Error('Activitatea trebuie să dureze cel puțin o secundă.');
    if (now - s.start > MAX_SECONDS * 1000)
      throw Error('Sesiunea depășește 24 h. Anuleaz-o și introdu datele manual.');
    stopTracking();
    await store.patchActive(s.id, (n) => {
      pauseSession(n, now);
      n.finishedAt = now;
      n.stage = 'review';
    });
    telemetry?.endpoint('sport', s.id, 'finish', now);
    fillReview(store.active);
  }
  async function expire(expiration) {
    if (working || !store.active) return false;
    working = true;
    const session = store.active;
    stopTracking();
    try {
      const row = closeSportRecord(session, expiration.at, expiration.reason);
      await store.save(row);
      if (session.stage !== 'review') telemetry?.event('sport', session.id, 'finish', row.finishedAt);
      reviewManual = false;
      reviewId = null;
      reviewChoice = null;
      onExpired();
      return true;
    } catch (e) {
      message('Închiderea automată nu a putut salva sesiunea: ' + e.message);
      return false;
    } finally { working = false; render(); onChange(); }
  }
  async function saveReview() {
    const s = store.active,
      choice = reviewChoice,
      manual = !s;
    if (!choice) throw Error('Alege activitatea.');
    if (hasGym() && manual) throw Error('Încheie întâi sesiunea de sală.');
    if (manual && (num('sportReviewPause') ?? 0) < 0) throw Error('Pauză invalidă.');
    const seconds = manual
        ? Math.round((num('sportReviewMinutes') || 0) * 60)
        : elapsedSeconds(s, s.finishedAt),
      distance =
        num('sportReviewDistance') ??
        (choice.activity === 'swim' && num('sportReviewPool') != null && num('sportReviewLaps') != null
          ? (num('sportReviewPool') * num('sportReviewLaps')) / 1000
          : null),
      distanceSource = distance == null ? 'none' : 'manual';
    const r = {
      ...choice,
      id: s?.id ?? uid(),
      date: $('sportReviewDate').value,
      source: manual ? 'manual' : 'timer',
      startedAt: s?.start ?? null,
      finishedAt: s?.finishedAt ?? null,
      activeSeconds: seconds,
      totalSeconds: manual
        ? seconds + Math.round((num('sportReviewPause') || 0) * 60)
        : Math.max(seconds, Math.round((s.finishedAt - s.start) / 1000)),
      distanceKm: distance,
      distanceSource,
      externalKcal: num('sportReviewKcal'),
      externalKind: $('sportReviewKind').value,
      externalSource: $('sportReviewApp').value.trim(),
      notes: $('sportReviewNotes').value,
      rpe: num('sportReviewRpe'),
      elevationM: num('sportReviewElevation'),
      powerW: num('sportReviewPower'),
      poolLengthM: num('sportReviewPool'),
      laps: num('sportReviewLaps'),
      score: $('sportReviewScore').value,
    };
    await store.save(r);
    reviewManual = false;
    reviewId = null;
    reviewChoice = null;
    if (store.member) void store.flush();
    home();
  }
  async function cancel() {
    if (store.active) {
      if (!confirm('Renunți la activitatea nesalvată?')) return;
      stopTracking();
      telemetry?.event('sport', store.active.id, 'cancel');
      await store.setActive(null);
    }
    reviewManual = false;
    reviewId = null;
    reviewChoice = null;
    home();
  }
  const {showDetail} = createSportHistoryUI({store,openDialog,openIntegrity,message,onChange:()=>{render();onChange()}});
  function open(activity = null) {
    if (activity && Object.hasOwn(ACTIVITY_MAP, activity) && !store.active) {
      $('sportType').value = activity;
      fillVariants();
    }
    show('sports');
    message('');
    void store.initialize.then((ok) => {
      if (!ok) {
        message(store.error || 'Serverul activităților indisponibil.');
        return;
      }
      render();
      if (store.active?.stage === 'running') {
        
        void requestWake();
      }
      if (store.member && !store.active) void store.refresh().then(() => render());
    });
  }
  function navigate(visible) {
    if (!visible) {
      stopTracking();
      if (reviewManual) {
        reviewManual = false;
        reviewChoice = null;
        reviewId = null;
      }
      return;
    }
    render();
    if (store.active?.stage === 'running') {
      
      void requestWake();
    }
  }
  function visibility() {
    if (document.hidden) stopTracking();
    else if (isShown()) {
      
      void requestWake();
    }
  }
  fillTypes();
  $('sportType').onchange = fillVariants;
  $('sportStart').onclick = () => void action(start);
  $('sportManual').onclick = () =>
    void action(async () => {
      if (hasGym() || store.active) throw Error('Există o sesiune activă.');
      fillReview();
      render();
    });
  $('sportTogglePause').onclick = () => void action(toggle);
  $('sportFinish').onclick = () => void action(finish);
  $('sportReviewSave').onclick = () => void action(saveReview);
  $('sportCancel').onclick = () => void action(cancel);
  $('sportReviewCancel').onclick = () => void action(cancel);
  $('sportBack').onclick = home;
  $('sportSyncNow').onclick = () =>
    void action(async () => {
      if (store.member && !(await store.refresh())) throw Error(store.error || 'Sincronizare nereușită.');
      renderHistory();
    });
  for (const id of ['sportReviewMinutes', 'sportReviewDate', 'sportReviewKcal']) $(id).oninput = preview;
  $('sportExport').onclick = () => void action(async () => {
    if(!await store.refresh())throw Error('Serverul nu a confirmat istoricul.');
    downloadFile('gym-sporturi-'+localDate(Date.now())+'.csv',csv(sportCsv(store.rows)),'text/csv;charset=utf-8');
  });
  $('sportBackup').onclick = () => void action(async () => {
    if(!await store.refresh())throw Error('Serverul nu a confirmat istoricul.');
    await store.loadComposition();
    downloadFile('gym-sporturi-'+localDate(Date.now())+'.json',JSON.stringify(store.localExport(),null,2),'application/json');
  });
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', () => stopTracking());
  window.addEventListener('online', () => {
    if (store.member) void store.refresh();
  });
  tickTimer = setInterval(() => {
    if (isShown() && store.active?.stage === 'running') {
      if (store.blocked) {
        stopTracking();
        return;
      }
      renderLive();
    }
  }, 1000);
  void store.initialize.then((ok) => {
    if (ok && store.member && store.pending) void store.flush();
  });
  return { open, navigate, render, stopGps:stopTracking, showDetail, renderHistory, expire, active: () => store.active };
}
