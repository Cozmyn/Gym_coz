import { ACTIVITIES, ACTIVITY_MAP, activityName, variantFor } from './activity-met.js';
import { estimateSport, weightAt } from './energy.js';
import { routeMetrics, routePaths } from './gps.js';
import { createSportTracker } from './sport-tracker.js';
import { closeSportRecord, closureLabel } from './session-timeout.js';
import { elapsedSeconds, pauseSession, resumeSession, MAX_SECONDS } from './sport-model.js';
import { localDate } from './journal.js';
import { csv, downloadFile } from './export.js';
import { $, fmt, element as el, button as btn } from './ui.js';
const clock = (s) =>
  [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
const num = (id) => ($(id).value.trim() === '' ? null : Number($(id).value));
const gpsLabels = {
  off: 'GPS dezactivat',
  recorded: 'Traseu înregistrat',
  partial: 'Traseu parțial',
  unavailable: 'GPS indisponibil',
};
function renderRoute(host, route) {
  host.replaceChildren();
  if (!route?.length) return;
  const ns = 'http://www.w3.org/2000/svg',
    svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 320 180');
  svg.setAttribute('width', '100%');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Schiță a traseului GPS, fără hartă stradală');
  for (const line of routePaths(route)) {
    const p = document.createElementNS(ns, 'polyline');
    p.setAttribute('points', line);
    p.setAttribute('class', 'sport-route-line');
    svg.append(p);
  }
  host.append(svg, el('small', 'Schiță locală · segmentele întrerupte nu sunt unite.', 'muted'));
}
function statusFor(s) {
  if (!s.gpsRequested) return 'off';
  if (s.route.length < 2) return 'unavailable';
  const m = routeMetrics(s.route, ACTIVITY_MAP[s.activity].maxKmh);
  return s.gpsGap || m.rejected || m.coveredSeconds < elapsedSeconds(s, s.finishedAt ?? Date.now()) * 0.8
    ? 'partial'
    : 'recorded';
}
function localSummary(row) {
  const e = row.energy;
  return (
    (row.activity === 'other' ? row.customName : activityName(row)) +
    ' · ' +
    row.date +
    ' · ' +
    clock(row.activeSeconds) +
    (row.distanceKm == null ? '' : ' · ' + fmt(row.distanceKm) + ' km') +
    (e?.active == null ? '' : ' · ' + fmt(e.active) + ' kcal active est.') +
    (row.externalKcal == null
      ? ''
      : ' · ' + fmt(row.externalKcal) + ' kcal declarate (' + row.externalSource + ')')
  );
}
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
      'GPS',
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
      r.gpsStatus,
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
    detailGeneration = 0,
    liveRouteKey = '',
    liveMetrics = null,
    tickTimer = null;
  function message(s) {
    $('sportFeedback').textContent = s || '';
  }
  const tracker = createSportTracker({
    store,
    isShown,
    wakeEnabled,
    message,
    renderLive,
    onSetting: (enabled) => {
      $('sportGps').checked = enabled;
      locationStatus();
    },
  });
  const { gpsEnabled, setGpsEnabled, startGps, stopGps, requestWake } = tracker;
  function locationStatus() {
    const consent = telemetry?.consent();
    const capable = ACTIVITY_MAP[$('sportType').value]?.gps;
    $('sportLocationStatus').textContent =
      (capable && gpsEnabled() ? 'GPS traseu: activat la Start.' : 'GPS traseu: dezactivat sau indisponibil pentru acest sport.') +
      (consent ? ' Verificare locație: la început și final, dacă ești online.' : ' Verificare locație: dezactivată din setări.');
  }
  function fillVariants() {
    const a = ACTIVITY_MAP[$('sportType').value];
    $('sportVariant').replaceChildren();
    for (const v of a.variants) {
      const o = el('option', v.label);
      o.value = v.id;
      $('sportVariant').append(o);
    }
    $('sportCustomWrap').hidden = a.id !== 'other';
    $('sportGpsWrap').hidden = !a.gps;
    $('sportGps').checked = gpsEnabled();
    locationStatus();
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
    const p = store.pending;
    return p
      ? p + ' activități / ștergeri în așteptare · sincronizare online'
      : store.member
        ? 'Istoric sincronizat la ultima conectare'
        : 'Doar local';
  }
  function renderLive() {
    const s = store.active;
    if (!s || s.stage !== 'running' || !isShown()) return;
    const sec = elapsedSeconds(s, Date.now()),
      key = s.id + ':' + s.route.length + ':' + (s.route.at(-1)?.t || 0),
      changed = key !== liveRouteKey;
    if (changed || !liveMetrics) {
      liveRouteKey = key;
      liveMetrics = routeMetrics(s.route, ACTIVITY_MAP[s.activity].maxKmh);
      renderRoute($('sportLiveRoute'), s.route);
    }
    const m = liveMetrics;
    $('sportClock').textContent = clock(sec);
    $('sportLiveTitle').textContent = s.activity === 'other' ? s.customName : activityName(s);
    $('sportLiveDistance').textContent = s.route.length >= 2 ? fmt(m.distanceKm) + ' km GPS' : '—';
    $('sportLivePace').textContent =
      m.distanceKm > 0 && sec > 0
        ? Math.floor(Math.round(sec / m.distanceKm) / 60) +
          ':' +
          String(Math.round(sec / m.distanceKm) % 60).padStart(2, '0') +
          ' /km · ' +
          fmt((m.distanceKm * 3600) / sec) +
          ' km/h'
        : '—';
    $('sportGpsState').textContent = s.gpsRequested
      ? tracker.message || gpsLabels[statusFor(s)]
      : 'GPS dezactivat · distanță manuală';
    $('sportTogglePause').textContent = s.runningSince == null ? 'Continuă' : 'Pauză';
    $('sportDisableGps').hidden = !gpsEnabled() || !s.gpsRequested;
    $('sportLiveRoute').hidden = !s.route.length;
    const e = estimateSport({ ...s, activeSeconds: sec }, weightAt(getMeasurements(), localDate(s.start)));
    $('sportLiveKcal').textContent = e.active == null ? '—' : fmt(e.active) + ' kcal active est.';
  }
  function renderHistory() {
    const host = $('sportHistoryList');
    host.replaceChildren();
    const rows = store.rows.slice(0, 100);
    for (const r of rows) {
      const p = el('div', null, 'panel');
      p.append(
        el('strong', r.activity === 'other' ? r.customName : activityName(r)),
        el('p', localSummary(r), 'muted'),
        el(
          'small',
          (gpsLabels[r.gpsStatus] || 'GPS') +
            ' · ' +
            (r.source === 'manual' ? 'Declarată manual' : 'Cronometru') +
            ' · Vezi verificarea în detalii',
          'muted',
        ),
        btn('Detalii', () => void showDetail(r.id).catch((e) => message(e.message))),
      );
      host.append(p);
    }
    if (!rows.length) host.append(el('p', 'Nu există încă activități sportive.', 'muted'));
    if (store.rows.length > 100 || store.truncated)
      host.append(
        el(
          'p',
          'Sunt afișate ultimele 100 de activități; exportul include istoricul încărcat (maximum 2.000).',
          'menu-caption',
        ),
      );
    $('sportSync').textContent = syncText();
  }
  function render() {
    if (!isShown()) return;
    const s = store.active;
    $('sportSetup').hidden = !!s || reviewManual;
    $('sportLive').hidden = !s || s.stage !== 'running';
    $('sportReview').hidden = !reviewManual && (!s || s.stage !== 'review');
    $('sportHistory').hidden = !!s || reviewManual;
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
    const complete = s && statusFor(s) === 'recorded' && s.route.length >= 2;
    $('sportReviewDistance').value = complete ? routeMetrics(s.route, a.maxKmh).distanceKm : '';
    $('sportReviewDistanceSource').value = complete ? 'gps' : 'manual';
    $('sportReviewDistanceSource').disabled = !s || s.route.length < 2;
    $('sportReviewDistance').readOnly = $('sportReviewDistanceSource').value === 'gps';
    $('sportReviewGps').textContent = s
      ? gpsLabels[statusFor(s)] +
        (s.route.length >= 2
          ? ' · segment măsurat: ' +
            fmt(routeMetrics(s.route, a.maxKmh).distanceKm) +
            ' km' +
            (complete ? '' : ' · Completează distanța totală manual dacă semnalul a lipsit.')
          : '')
      : 'Activitate manuală · fără GPS';
    $('sportReviewClearRoute').hidden = !s?.route.length;
    renderRoute($('sportReviewRoute'), s?.route || []);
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
    const choice = getChoice(),
      now = Date.now(),
      gpsRequested = ACTIVITY_MAP[choice.activity].gps && gpsEnabled();
    await store.setActive({
      ...choice,
      id: uid(),
      start: now,
      runningSince: now,
      accumulated: 0,
      stage: 'running',
      finishedAt: null,
      route: [],
      breakNext: true,
      gpsRequested,
      gpsGap: false,
    });
    telemetry?.endpoint('sport', store.active.id, 'start', now);
    tracker.resetMessage();
    reviewId = null;
    render();
    startGps();
    void requestWake();
  }
  async function toggle() {
    const s = store.active;
    if (!s || s.stage !== 'running') return;
    const now = Date.now();
    if (s.runningSince != null) {
      stopGps();
      await store.patchActive(s.id, (n) => {
        pauseSession(n, now);
        n.breakNext = true;
      });
      telemetry?.event('sport', s.id, 'pause', now);
    } else {
      await store.patchActive(s.id, (n) => resumeSession(n, now));
      telemetry?.event('sport', s.id, 'resume', now);
      startGps();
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
    stopGps();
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
    stopGps();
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
      distanceSource =
        $('sportReviewDistanceSource').value === 'gps' && s?.route.length >= 2
          ? 'gps'
          : distance == null
            ? 'none'
            : 'manual';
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
      route: s?.route || [],
      gpsStatus: s ? statusFor(s) : 'off',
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
    message('Activitate salvată.');
    render();
    if (store.member) void store.flush();
  }
  async function cancel() {
    if (store.active) {
      if (!confirm('Renunți la activitate și la traseul nesalvat?')) return;
      stopGps();
      telemetry?.event('sport', store.active.id, 'cancel');
      await store.setActive(null);
    }
    reviewManual = false;
    reviewId = null;
    reviewChoice = null;
    render();
  }
  async function showDetail(id) {
    const g = ++detailGeneration;
    openDialog('Activitate sportivă', '<p id="sportDetailLoading">Se încarcă detaliile…</p>');
    const marker = $('sportDetailLoading');
    let r;
    try {
      r = await store.detail(id);
    } catch (e) {
      if (marker?.isConnected) marker.textContent = e.message;
      return;
    }
    if (g !== detailGeneration || !marker?.isConnected || !$('dialog').open) return;
    openDialog(
      'Activitate sportivă',
      '<p id="sportDetailText"></p><p id="sportDetailEnergy" class="menu-caption"></p><div id="sportDetailRoute"></div><button id="sportDetailIntegrity" type="button" class="secondary full">Verificarea activității</button><button id="sportDetailDelete" class="danger full" type="button">Șterge activitatea și traseul</button>',
    );
    $('sportDetailText').textContent =
      localSummary(r) +
      ' · Pauze: ' +
      clock(r.totalSeconds - r.activeSeconds) +
      (r.distanceKm > 0 ? ' · Viteză medie: ' + fmt((r.distanceKm * 3600) / r.activeSeconds) + ' km/h' : '') +
      ' · ' +
      (gpsLabels[r.gpsStatus] || '') +
      ' · ' +
      (r.closedReason ? closureLabel + ' · ' : '') +
      (r.notes || '');
    $('sportDetailEnergy').textContent =
      'MET: ' +
      (r.energy?.code || '—') +
      ' · ' +
      (r.energy?.gross == null ? 'kcal indisponibile' : fmt(r.energy.gross) + ' kcal totale estimate') +
      ' · ' +
      (r.externalKcal == null
        ? 'Fără kcal declarate'
        : fmt(r.externalKcal) + ' kcal ' + r.externalKind + ' · ' + r.externalSource);
    renderRoute($('sportDetailRoute'), r.route);
    $('sportDetailIntegrity').onclick = () => openIntegrity(id);
    $('sportDetailDelete').onclick = () =>
      void action(async () => {
        if (!confirm('Ștergi această activitate și traseul?')) return;
        await store.remove(id);
        $('dialog').close();
        render();
      });
  }
  function open(activity = null) {
    if (activity && Object.hasOwn(ACTIVITY_MAP, activity) && !store.active) {
      $('sportType').value = activity;
      fillVariants();
    }
    locationStatus();
    show('sports');
    message('');
    void store.initialize.then((ok) => {
      if (!ok) {
        message(store.error || 'Stocarea activităților indisponibilă.');
        return;
      }
      render();
      if (store.active?.stage === 'running') {
        startGps();
        void requestWake();
      }
      if (store.member && !store.active) void store.refresh().then(() => render());
    });
  }
  function navigate(visible) {
    if (!visible) {
      stopGps(true);
      if (reviewManual) {
        reviewManual = false;
        reviewChoice = null;
        reviewId = null;
      }
      return;
    }
    render();
    if (store.active?.stage === 'running') {
      startGps();
      void requestWake();
    }
  }
  function visibility() {
    if (document.hidden) stopGps(true);
    else if (isShown()) {
      startGps();
      void requestWake();
    }
  }
  fillTypes();
  $('sportType').onchange = fillVariants;
  $('sportGps').onchange = () => setGpsEnabled($('sportGps').checked);
  $('sportStart').onclick = () => void action(start);
  $('sportManual').onclick = () =>
    void action(async () => {
      if (hasGym() || store.active) throw Error('Există o sesiune activă.');
      fillReview();
      render();
    });
  $('sportTogglePause').onclick = () => void action(toggle);
  $('sportFinish').onclick = () => void action(finish);
  $('sportDisableGps').onclick = () => setGpsEnabled(false);
  $('sportReviewSave').onclick = () => void action(saveReview);
  $('sportCancel').onclick = () => void action(cancel);
  $('sportReviewCancel').onclick = () => void action(cancel);
  $('sportBack').onclick = home;
  $('sportSyncNow').onclick = () =>
    void action(async () => {
      if (store.member && !(await store.refresh())) throw Error(store.error || 'Sincronizare nereușită.');
      renderHistory();
    });
  $('sportReviewDistanceSource').onchange = () => {
    $('sportReviewDistance').readOnly = $('sportReviewDistanceSource').value === 'gps';
    if ($('sportReviewDistanceSource').value === 'gps' && store.active)
      $('sportReviewDistance').value = routeMetrics(
        store.active.route,
        ACTIVITY_MAP[store.active.activity].maxKmh,
      ).distanceKm;
  };
  $('sportReviewClearRoute').onclick = () =>
    void action(async () => {
      const s = store.active;
      if (s && confirm('Ștergi coordonatele GPS înregistrate?')) {
        await store.patchActive(s.id, (n) => {
          n.route = [];
          n.gpsGap = true;
          n.gpsRequested = false;
        });
        $('sportReviewDistanceSource').value = 'manual';
        $('sportReviewDistanceSource').disabled = true;
        $('sportReviewDistance').readOnly = false;
        $('sportReviewGps').textContent = 'Traseu eliminat · distanță declarată manual';
        $('sportReviewClearRoute').hidden = true;
        renderRoute($('sportReviewRoute'), []);
      }
    });
  for (const id of ['sportReviewMinutes', 'sportReviewDate', 'sportReviewKcal']) $(id).oninput = preview;
  $('sportExport').onclick = () =>
    downloadFile(
      'gym-sporturi-' + localDate(Date.now()) + '.csv',
      csv(sportCsv(store.rows)),
      'text/csv;charset=utf-8',
    );
  $('sportBackup').onclick = () =>
    downloadFile(
      'gym-sporturi-local-' + localDate(Date.now()) + '.json',
      JSON.stringify(store.localExport(), null, 2),
      'application/json',
    );
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', () => stopGps(true));
  window.addEventListener('online', () => {
    if (store.member) void store.flush();
  });
  tickTimer = setInterval(() => {
    if (isShown() && store.active?.stage === 'running') {
      if (store.blocked) {
        stopGps();
        return;
      }
      renderLive();
    }
  }, 1000);
  // A recovered session may have a missing segment while the browser was closed.
  void store.initialize.then((ok) => {
    if (ok && store.active?.stage === 'running' && store.active.gpsRequested)
      void store
        .patchActive(store.active.id, (n) => {
          n.breakNext = true;
          n.gpsGap = true;
        })
        .catch(() => {});
    if (ok && store.member && store.pending) void store.flush();
  });
  return { open, navigate, render, gpsEnabled, setGpsEnabled, stopGps, showDetail, expire, active: () => store.active };
}
