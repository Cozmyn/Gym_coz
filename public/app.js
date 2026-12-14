import { weightForEstimate } from './energy.js';
import * as E from './engine.js';
import * as F from './focus-engine.js';
import { restoreAccount, createAccountClient } from './account.js';
import { loadState } from './state-validation.js';
import { applyTheme } from './theme.js';
import { createNavigation, observeDialogs } from './navigation.js';
import { registerPwa } from './pwa.js';
import { bindQuickActivity } from './quick-activity.js';
import { createTimeoutController, closureLabel } from './session-timeout.js';
import { completeGymRecord, workoutSummary } from './workout-completion.js';
import { createProfileUI } from './profile-ui.js';
import { createTelemetry } from './telemetry.js';
import { createIntegrityUI } from './integrity-ui.js';
import { createCompetitionUI } from './competition-ui.js';
import { createSportStore } from './sport-store.js';
import { createSportUI } from './sport-ui.js';
import { createBodyUI } from './body-ui.js';
import { rangeFor } from './analytics.js';
import { createJournal, localDate } from './journal.js';
import { createLibraryUI } from './library-ui.js';
import { createAnalyticsUI } from './analytics-ui.js';
import { createSpotifyUI } from './spotify-ui.js';
import { createAccountUI, bindServerConnection, displayServerStatus, reportAccountStatus } from './account-ui.js';
import { createFocusView } from './focus-view.js';
import { bindFocusDialogs } from './focus-dialogs.js';
import { createWorkoutDevice } from './workout-device.js';
import { $, txt, fmt, clockMs as time } from './ui.js';
const initial = await restoreAccount();
let storageOk = true, finishing = false, updateConnection = () => {},
  sportStore = null,
  sportsUI = null,
  bodyUI = null,
  telemetry = null,
  integrityUI = null;
let data = loadState(initial.state);
applyTheme(data.prefs.theme);
let handoff = initial.handoff,
  syncStatus = '', navigation = null, timeoutController = null;
let s = F.restoreFocus(data.session, data.prefs.workoutMinutes),
  screen = initial.selection ? (s && !handoff ? 'live' : 'home') : 'account',
  lastSecond = -1,
  dialogHandler = null,
  message = '',
  messageError = false;
const uid = () => crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
const visible = () =>
  screen === 'live' && document.visibilityState === 'visible' && !document.querySelector('dialog[open]');
function persist() {
  if (s && !handoff) telemetry?.observeGym(s);
  data.session = s;
  storageOk = account.save(data);
  showMessage();
  return storageOk;
}
async function persistServer() {
  data.session = s;
  storageOk = await account.commit(data);
  showMessage();
  return storageOk;
}
function showMessage() {
  displayServerStatus(account,message,messageError,storageOk);
  if (screen === 'live') fitFocusPhoto();
}
function notify(msg, error = false) {
  message = msg;
  messageError = error;
  showMessage();
}
function shown(name, route = {}) {
  if (!initial.selection) name = 'account';
  if (name === 'live' && (!s || handoff)) name = 'home';
  navigation?.go({ screen: name, ...route }, screen === 'sports' && name === 'home' && !sportStore?.active);
  const previous = screen;
  screen = name;
  document.body.classList.toggle('focus-live', name === 'live');
  for (const id of [
    'home',
    'live',
    'done',
    'later',
    'account',
    'journal',
    'library',
    'programs',
    'programEditor',
    'analytics',
    'sports',
    'competitions',
  ])
    $(id).hidden = id !== name;
  document.body.classList.toggle('account-only', name === 'account' && !initial.selection);
  document
    .querySelectorAll('[data-nav]')
    .forEach((b) =>
      b.classList.toggle(
        'active',
        b.dataset.nav ===
          (name === 'analytics'
            ? 'Progres'
            : name === 'library'
              ? 'Exerciții'
              : name === 'journal'
                ? 'Jurnal'
                : name === 'programs' || name === 'programEditor'
                  ? 'home'
                  : name),
      ),
    );
  for (const link of document.querySelectorAll('[data-route]')) {
    const active = link.dataset.route === name;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (name !== 'live') {
    releaseWake();
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  } else requestWake();
  if (previous !== name) {
    window.scrollTo(0, 0);
    sportsUI?.navigate(name === 'sports');
  }
  if (name === 'journal') sportsUI?.renderHistory();
  if ((name === 'analytics' || name === 'journal') && sportStore?.member && !sportStore.active)
    void sportStore.refresh();
}
const { speak, beep, unlock, requestWake, releaseWake } = createWorkoutDevice({
  getPreferences: () => data.prefs,
  isLive: () => !!s && screen === 'live',
});
function signal(oldPhase, oldIndex) {
  if (
    !s ||
    (oldPhase === s.phase && oldIndex === s.index) ||
    screen !== 'live' ||
    document.visibilityState !== 'visible'
  )
    return;
  lastSecond = -1;
  beep();
  if (data.prefs.vibrate) navigator.vibrate?.([100, 70, 100]);
  if (s.phase === 'work' || s.phase === 'untimed') speak('Începe seria. ' + E.current(s).name);
  else if (s.phase === 'rest' || s.phase === 'transition') speak('Pauză. Confirmă greutatea și repetările.');
  else if (s.phase === 'wait') speak('Confirmă seria pentru a continua.');
  else if (s.phase === 'warmup') speak('Începe încălzirea. ' + F.warmupMachines[s.warmup.machine]);
  else if (s.phase === 'warmup-log') speak('Încălzire terminată. Introdu distanța.');
  else if (s.phase === 'warmup-transition') speak('Încălzirea este salvată. Pregătește primul exercițiu.');
  else if (s.phase === 'prepare') speak('Pregătește următorul exercițiu.');
  else if (s.phase === 'complete') speak('Antrenament terminat.');
}
async function finish(partial = false, expiration = null) {
  if (!s || finishing || !account.available) return false;
  finishing = true;
  const saved = completeGymRecord(s, {partial, at: expiration?.at, reason: expiration?.reason});
  if (!data.history.some(x => x.id === saved.id)) data.history.push(saved);
  s = null; handoff = false;
  const ok = await persistServer();
  finishing = false;
  if (!ok) { notify('Serverul nu a confirmat antrenamentul. Verifică jurnalul.', true); return false; }
  telemetry?.observeGym(saved);
  telemetry?.endpoint('gym', saved.id, 'finish', saved.finished ?? Date.now());
  account.markHandoffDone();
  timeoutController?.forget('gym');releaseWake();
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  if (expiration) {
    shown('home');renderHome();timeoutNotice(closureLabel);
  } else {
    shown('done');txt('summary', workoutSummary(saved));
  }
  return true;
}
function timeoutNotice(value) {
  $('sessionTimeoutNotice').hidden = !value;
  txt('sessionTimeoutNotice', value);
}
function renderHome() {
  txt(
    'standardDescription',
    (data.standard.work ? data.standard.work + ' s execuție' : 'Execuție liberă') +
      ' · ' +
      data.standard.rest +
      ' s pauză · ' +
      data.standard.transition +
      ' s tranziție',
  );
  txt('homeTransitionValue', data.standard.transition + ' s');
  $('resume').hidden = !s;
  document.querySelectorAll('[data-program]').forEach((b) => (b.disabled = !!s || !!sportStore?.active));
  $('quickActivity').textContent = sportStore?.active ? '◉ Reia activitatea sportivă' : '＋ Activitate rapidă';
  const history = data.history.filter((w) => !w.archived).sort((a, b) => b.start - a.start);
  txt(
    'recent',
    history.length
      ? history.length +
          ' sesiuni în jurnal · ultima: ' +
          new Date(history[0].start).toLocaleDateString('ro-RO')
      : 'Niciun antrenament înregistrat încă.',
  );
  txt('homeAccountLabel', account.member ? account.selection.email : 'Conectează-te');
  txt('homeSync', syncStatus || '');
  $('resume').textContent = handoff ? 'Reia sesiunea de pe server aici' : 'Reia antrenamentul';
  libraryUI.renderHome();
}
for (const b of $('warmupChoices').querySelectorAll('[data-machine]'))
  b.onclick = () => {
    if (s?.phase === 'warmup-ready') act(() => F.selectWarmup(s, b.dataset.machine, Date.now()));
  };
const focusView = createFocusView({
  getSession: () => s,
  getHistory: () => data.history,
  isLive: () => screen === 'live',
});
const { draftVolume, fitFocusPhoto, drawClock } = focusView;
function render() {
  if (finishing || !account.available) return;
  if (!s || handoff) {
    persist();
    renderHome();
    return;
  }
  if (s.phase === 'complete') {
    finish();
    return;
  }
  focusView.render();
  persist();
  drawClock();
  fitFocusPhoto();
  requestWake();
}
function loop() {
  if (!s || handoff || finishing || !account.available) return;
  if (timeoutController?.checkGym()) return;
  const before = s.phase,
    index = s.index;
  if (F.tick(s, Date.now(), data.history, visible())) {
    signal(before, index);
    render();
    return;
  }
  if (s.clock && s.clock.end !== null && visible()) {
    const sec = Math.ceil(E.remaining(s.clock, Date.now()) / 1000);
    if (sec !== lastSecond) {
      lastSecond = sec;
      if (sec === 10 && ['rest', 'transition', 'warmup-transition'].includes(s.phase))
        speak('Mai ai zece secunde.');
      if (sec > 0 && sec <= 5) beep();
    }
  }
  drawClock();
}
function act(fn) {
  if (!s || handoff || finishing || !account.available || timeoutController?.checkGym()) return;
  unlock();
  try {
    const old = s.phase,
      index = s.index;
    fn();
    signal(old, index);
    render();
  } catch (e) {
    notify(e.message, true);
    persist();
  }
}
async function begin(p) {
  if (!initial.selection) {
    shown('account');
    return;
  }
  if (!account.available || finishing) return;
  if (sportStore?.scope && !sportStore.ready) await sportStore.initialize;
  if (sportStore?.active) {
    sportsUI?.open();
    return;
  }
  if (!s) {
    try {
      const template = data.programs.find((x) => x.id === p);
      s = F.create(p, Date.now(), uid(), data.standard, data.configs, template, data.exerciseSets, {
        smartTimers: true, manualFinish: true, optimized: true, targetMinutes: data.prefs.workoutMinutes ?? 50,
      });
      F.selectWarmup(s, 'bike', Date.now());
      notify('');
      telemetry?.endpoint('gym', s.id, 'start', s.start);
    } catch (e) {
      txt('status', e.message);
      return;
    }
  }
  timeoutController?.checkGym(true);
  shown('live');
  render();
}
function returnHome() {
  shown(initial.selection ? 'home' : 'account');
  renderHome();
  persist();
}
function resumeLive() {
  if (!s || finishing || !account.available || timeoutController?.checkGym()) return;
  if (handoff) {
    if (!confirm('Reiei sesiunea pe acest dispozitiv? Oprește antrenamentul pe celălalt dispozitiv.')) return;
    if (s.clock?.end != null) {
      s.clock.left = E.remaining(s.clock, Date.now());
      s.clock.end = null;
    }
    F.pauseFreeWarmup(s, Date.now(), true);
    handoff = false;
    telemetry?.event('gym', s.id, 'handoff');
    account.markHandoffDone();
    notify('Sesiune preluată · continuă timerul manual.');
    persist();
  }
  shown('live');
  loop();
  render();
}
document.querySelectorAll('[data-program]').forEach((b) => (b.onclick = () => begin(b.dataset.program)));
$('resume').onclick = resumeLive;
$('backHome').onclick = returnHome;
$('openJournal').onclick = () => {
  shown('journal');
  journal.reset();
};
$('doneJournal').onclick = () => {
  shown('journal');
  journal.reset();
};
document.querySelectorAll('[data-nav]').forEach(
  (b) =>
    (b.onclick = () => {
      const p = b.dataset.nav;
      if (!initial.selection) {
        shown('account');
        return;
      }
      if (p === 'home') returnHome();
      else if (p === 'live') {
        if (s) resumeLive();
        else returnHome();
      } else if (p === 'Jurnal') {
        shown('journal');
        journal.reset();
      } else if (p === 'Exerciții') {
        libraryUI.showLibrary();
      } else if (p === 'Progres') {
        shown('analytics');
        analyticsUI.open();
      } else {
        shown('later');
        txt('laterTitle', p);
      }
    }),
);
$('mainAction').onclick = () =>
  act(() => {
    notify('');
    if (s.phase === 'review') finishDialog.askFinish();
    else F.start(s, Date.now(), data.history);
  });
$('warmupStart').onclick = () =>
  act(() => {
    notify('');
    F.startFreeWarmup(s, Date.now());
  });
$('skipWarmup').onclick = () => act(() => F.skipWarmup(s, Date.now()));
for (const [id, delta] of [
  ['distanceMinus', -0.1],
  ['distancePlus', 0.1],
])
  $(id).onclick = () =>
    act(() => {
      if (s.phase === 'warmup-log') {
        const n = Math.max(0, Math.min(200, (Number($('warmupDistance').value) || 0) + delta));
        $('warmupDistance').blur();
        s.warmup.distanceKm = Number(n.toFixed(3));
        $('warmupDistance').value = s.warmup.distanceKm;
      }
    });
$('pauseWarmup').onclick = () =>
  act(() => {
    const paused = s.warmup?.plannedSeconds === null ? s.warmup.pausedAt != null : s.clock?.end == null;
    if (F.pause(s, Date.now(), data.history, visible()))
      telemetry?.event('gym', s.id, paused ? 'resume' : 'pause');
  });
$('endWarmup').onclick = () => act(() => F.finishWarmup(s, Date.now()));
$('warmupDistance').oninput = () => {
  if (s?.phase !== 'warmup-log') return;
  try {
    s.warmup.distanceKm = F.warmupDistance($('warmupDistance').value);
    persist();
  } catch {}
};
$('warmupLog').onsubmit = (ev) => {
  ev.preventDefault();
  act(() => {
    F.confirmWarmup(s, $('warmupDistance').value, Date.now(), data.history);
    notify('✓ Încălzire salvată');
  });
};
$('nextSeries').onclick = () => {
  if (s?.phase === 'review') return finishDialog.askFinish();
  act(() => {
    F.startNextNow(s, Date.now(), data.history);
    notify('');
  });
};
$('startAfterWarmup').onclick = () => act(() => F.startNextNow(s, Date.now(), data.history));
$('endWork').onclick = () =>
  act(() => {
    F.finishWork(s, Date.now());
    F.tick(s, Date.now(), data.history, visible());
  });
for (const id of ['pauseWork', 'pauseRest', 'pauseConfirmed'])
  $(id).onclick = () =>
    act(() => {
      const paused = s.clock?.end == null;
      if (F.pause(s, Date.now(), data.history, visible()))
        telemetry?.event('gym', s.id, paused ? 'resume' : 'pause');
    });
for (const id of ['kg', 'reps'])
  $(id).addEventListener('input', () => {
    if (s && F.patchDraft(s, { [id]: $(id).value })) {
      persist();
      draftVolume();
    }
  });
document.querySelectorAll('[data-step]').forEach(
  (b) =>
    (b.onclick = () =>
      act(() => {
        const [field, dir] = b.dataset.step.split(':'),
          step = field === 'kg' ? E.current(s).step : 1,
          min = field === 'kg' ? 0 : 1,
          max = field === 'kg' ? 2000 : 500,
          v = s.draft[field],
          next = Math.max(
            min,
            Math.min(max, Number(((v === '' ? 0 : Number(v)) + Number(dir) * step).toFixed(3))),
          );
        $(field).blur();
        F.patchDraft(s, { [field]: next });
      })),
);
function confirmCurrent(usePrevious = false) {
  act(() => {
    const last = F.previous(s, data.history);
    if (usePrevious && !last) throw Error('Nu există o serie precedentă.');
    const input = usePrevious
      ? { ...s.draft, kg: last.kg, reps: last.reps }
      : { ...s.draft, kg: $('kg').value, reps: $('reps').value };
    const row = F.confirmSet(s, input, Date.now(), uid(), data.history);
    notify('✓ ' + fmt(row.kg) + ' kg × ' + row.reps + ' rep. salvate');
  });
}
$('quickLog').onsubmit = (ev) => {
  ev.preventDefault();
  confirmCurrent();
};
$('same').onclick = () => confirmCurrent(true);
async function fullscreen() {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
      return;
    }
  } catch {}
  notify('Modul Focus ocupă ecranul disponibil. Pe iPhone: Adaugă pe ecranul principal (PWA).');
}
$('fullscreen').onclick = fullscreen;
function openDialog(title, body, handler = null) {
  if ($('dialog').open) $('dialog').close();
  txt('dialogTitle', title);
  $('dialogBody').innerHTML = body;
  txt('dialogError', '');
  dialogHandler = handler;
  $('dialogSave').hidden = !handler;
  $('dialog').showModal();
}
$('closeDialog').onclick = () => $('dialog').close();
$('dialogForm').onsubmit = async (ev) => {
  ev.preventDefault();
  try {
    if (!account.available) return;
    if (dialogHandler) await dialogHandler();
    if (account.dirty && !await account.flush()) throw Error('Serverul nu a confirmat modificarea.');
    $('dialog').close();
    loop();
    render();
    if (!s) renderHome();
  } catch (e) {
    txt('dialogError', e.message);
  }
};
for (const id of ['dialog', 'photoDialog'])
  $(id).addEventListener('close', () => {
    if (s) {
      loop();
      render();
    }
  });
const account = createAccountClient({
  initial,
  getState: () => ({ ...data, session: s }),
  applyState: (remote, opts) => {
    data = loadState(remote);
    applyTheme(data.prefs.theme);
    s = F.restoreFocus(data.session, data.prefs.workoutMinutes);
    handoff = opts.handoff;
    renderHome();
    if (screen === 'journal') journal.render();
    if (screen === 'programs') libraryUI.renderPrograms();
    if (screen === 'library' && !libraryUI.editing) libraryUI.renderLibrary();
    if (screen === 'analytics') analyticsUI.render();
    if (screen === 'live' && (!s || handoff)) shown('home');
    else if (screen === 'live') {focusView.render();drawClock()}
  },
  report: (value) => {
    syncStatus = value;
    reportAccountStatus(value,account);updateConnection();showMessage();
  },
});
const journal = createJournal({
  getHistory: () => data.history,
  getEnergyWeight: w => weightForEstimate(data.measurements, w.journalDate||localDate(w.start), data.prefs.energyWeightKg),
  openIntegrity: (id) => integrityUI?.showOwn('gym', id),
  getSports: () => sportStore?.rows || [],
  openSport: (id) => sportsUI?.showDetail(id),
  onRoute: (id) => navigation?.go({screen:'journal',detail:id}),
  onChange: persistServer,
  openDialog,
  closeDialog: () => $('dialog').close(),
  notify: (value) => {
    txt('journalFeedback', value);
    notify(value);
  },
});
const libraryUI = createLibraryUI({
  getData: () => data,
  hasSession: () => !!s || !!sportStore?.active,
  onChange: () => {
    persist();
    renderHome();
  },
  show: shown,
  begin,
  uid,
  openDialog,
  notify: (value) => {
    txt('status', value);
    notify(value);
  },
});
$('openPrograms').onclick = () => libraryUI.openPrograms();
$('openLibrary').onclick = () => libraryUI.showLibrary();
const analyticsUI = createAnalyticsUI({
  onRoute: (tab) => navigation?.go({screen:'analytics',detail:tab}),
  getData: () => data,
  getSports: () => sportStore?.rows || [],
  getComposition: () => sportStore?.composition || [],
  sportsTruncated: () => !!sportStore?.truncated,
  renderBodyExtension: () => {
    bodyUI?.render();
    bodyUI?.ensure();
  },
  onChange: () => persist(),
  openDialog,
  uid,
  exportBackup: () => account.exportLocal(),
  notify: (value) => {
    txt('analyticsFeedback', value);
    notify(value);
  },
});
$('openAnalytics').onclick = () => {
  shown('analytics');
  analyticsUI.open();
};
const spotifyUI = createSpotifyUI({
  profile: initial.selection,
  hasSession: () => !!s,
  canConnect: () => {
    if (!initial.selection) return false;
    if (s) {
      persist();
      return storageOk;
    }
    return true;
  },
  notify: (value, error) => {
    if (screen === 'live') notify(value, error);
  },
  openDialog,
});
const spotifySettings = spotifyUI.open;
telemetry = createTelemetry(account);
integrityUI = createIntegrityUI({ account, openDialog, telemetry });
sportStore = createSportStore({
  account,
  getMeasurements: () => data.measurements || [],
  onChange: () => {
    if (sportStore?.ready && sportStore.active && timeoutController) void timeoutController.checkSport();
    if (screen === 'home') renderHome();
    else if (screen === 'sports') sportsUI?.render();
    else if (screen === 'journal') {journal.render();sportsUI?.renderHistory()}
    else if (screen === 'analytics') analyticsUI.render();
  },
  onError: (value) => {
    if (screen === 'sports') txt('sportFeedback', value);
  },
});
sportsUI = createSportUI({
  store: sportStore,
  account,
  telemetry,
  openIntegrity: (id) => integrityUI.showOwn('sport', id),
  getMeasurements: () => data.measurements || [],
  hasGym: () => !!s,
  show: shown,
  isShown: () => screen === 'sports',
  home: returnHome,
  openDialog,
  uid,
  wakeEnabled: () => data.prefs.wake,
  onChange: () => {
    if (screen === 'home') renderHome();
  },
  onExpired: () => {
    timeoutController?.forget('sport');
    shown('home');
    renderHome();
    timeoutNotice(closureLabel);
  },
});
bindQuickActivity({ sports: sportsUI, hasGym: () => !!s, openGym: resumeLive, openDialog });
bodyUI = createBodyUI({
  store: sportStore,
  account,
  getMeasurements: () => data.measurements || [],
  openDialog,
  range: () => rangeFor($('analyticsRange').value),
});
const competitionUI = createCompetitionUI({
  account,
  show: shown,
  isShown: () => screen === 'competitions',
  home: returnHome,
  openAccount,
  openDialog,
});
const profileUI = createProfileUI({
  account,
  openDialog,
  weight: () => data.measurements || [],
  openMeasurements: () => {
    shown('analytics', { detail: 'body' });
    analyticsUI.open('body');
  },
});
const accountUI = createAccountUI({
  account,
  initial,
  hasSession: () => !!s,
  getData: () => data,
  sportStore,
  disconnectSpotify: spotifyUI.disconnect,
  refreshProfile: profileUI.refresh,
  show: shown,
  home: returnHome,
  openDialog,
  renderHome,
});
function openAccount() {
  accountUI.open();
}
const renderAccount = accountUI.render;
const finishDialog = bindFocusDialogs({
  getSession: () => s,
  getTelemetry: () => telemetry,
  uid,
  getData: () => data,
  account,
  openDialog,
  releaseWake,
  unlock,
  persist,
  renderHome,
  act,
  notify,
  spotifySettings,
  returnHome,
  finish,
  discard: async () => {
    if (!s || handoff || finishing || !account.available) return;
    finishing = true;s = null;
    const ok = await persistServer();finishing = false;
    if (!ok) {notify('Serverul nu a confirmat anularea.', true);return;}
    account.markHandoffDone();
    timeoutController?.forget('gym');
    releaseWake();
    shown('home');
    renderHome();
  },
});
timeoutController = createTimeoutController({
  account,
  getGym: () => s,
  canCloseGym: () => !handoff && !finishing && !account.blocked,
  getSport: () => sportStore.active,
  sportReady: () => sportStore.ready && !sportStore.blocked,
  expireGym: expiration => finish(true, expiration),
  expireSport: sportsUI.expire,
});
document.addEventListener('visibilitychange', () => {
  timeoutController.check(true);
  if (document.visibilityState === 'visible') {
    loop();
    requestWake();
    account.flush();
  }
});
window.addEventListener('online', () => {void account.flush(true);});
window.addEventListener('offline', () => { timeoutController.check(true); showMessage(); });
window.addEventListener('pagehide', () => { timeoutController.check(true); persist(); });
navigation = createNavigation({
  member: account.member,
  dismissOverlay: () => { for (const d of document.querySelectorAll('dialog[open]')) d.close(); },
  restore(route) {
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    if (!account.member) route = { screen: 'account' };
    if (route.screen === 'live' && (!s || handoff)) route = { screen: 'home' };
    if (route.screen === 'sports' && !sportStore.active) route = { screen: 'home' };
    if (route.screen === 'done' && !$('summary').textContent) route = { screen: 'journal' };
    shown(route.screen, route);
    switch (route.screen) {
      case 'account': accountUI.open(); break;
      case 'journal':
        if (!route.detail || !journal.open(route.detail)) { journal.reset(); route = {screen:'journal'}; }
        break;
      case 'library':
        route = libraryUI.restoreRoute(route);
        break;
      case 'programs': libraryUI.openPrograms(); break;
      case 'programEditor':
        if (!libraryUI.restoreEditor(route.detail)) { libraryUI.openPrograms(); route={screen:'programs'}; }
        break;
      case 'analytics': analyticsUI.open(route.detail || 'overview'); break;
      case 'sports': sportsUI.open(); break;
      case 'competitions': competitionUI.open(); route={screen:'competitions'}; break;
      case 'live': render(); break;
      case 'home': renderHome(); break;
    }
    return route;
  },
});
if (account.member) await sportStore.initialize;
timeoutController.checkGym(true);
await timeoutController.checkSport(true);
navigation.start({screen});
observeDialogs(navigation, [$('dialog'), $('photoDialog')]);
renderAccount();
if (initial.notice) txt('accountError',initial.notice);
updateConnection = bindServerConnection(account);
loop();
render();
renderHome();
account.start();updateConnection();
document.documentElement.dataset.gymReady = 'true';
setInterval(loop, 200);
setInterval(timeoutController.check, 1000);
registerPwa(notify);
