import * as E from './engine.js';
import * as F from './focus-engine.js';
import * as P from './programs.js';
import { details } from './catalog.js';
import { $, txt, fmt, clockMs as time } from './ui.js';

// Rendering only: no workout lifecycle, persistence or network requests.
export function createFocusView({ getSession, getHistory, isLive }) {
  let mediaId = null,
    photoFrame = 0;
  const photoNames = {
    ex0: 'Leg Press',
    ex1: 'Ramat cu gantere, piept sprijinit',
    ex2: 'Romanian Deadlift',
    ex3: 'Chest Press la aparat cu pârghii',
    ex4: 'Seated Leg Curl',
    ex5: 'Pallof Press',
    ex6: 'Goblet Squat fără bancă — variantă ilustrativă',
    ex7: 'Lat Pulldown cu priză largă',
    ex8: 'Glute Bridge',
    ex9: 'Calf Raises din picioare',
    ex10: 'Dead Bug',
  };
  function photoImage(id, src, alt) {
    const el = $(id);
    if (el.getAttribute('src') !== src) el.src = src;
    el.alt = alt;
  }
  function warmupPhoto(machine) {
    const src = './media/cardio-' + machine + '.jpg',
      name = F.warmupMachines[machine];
    mediaId = null;
    photoFrame = 0;
    photoImage('exercisePhoto', src, name);
    photoImage('largePhoto', src, name);
    txt('photoTitle', name);
    txt('photoCaption', 'Încălzire cardio');
    $('prevPhoto').disabled = true;
    $('nextPhoto').disabled = true;
  }
  function drawPhoto(e) {
    if (mediaId !== e.id) {
      mediaId = e.id;
      photoFrame = 0;
    }
    const src = (frame) => './media/' + e.id + '-' + frame + '.jpg',
      alt = (frame) => (photoNames[e.id] || e.name) + ' — poziția ' + (frame + 1);
    photoImage('exercisePhoto', src(0), alt(0));
    photoImage('exercisePhotoEnd', src(1), alt(1));
    photoImage('largePhoto', src(photoFrame), alt(photoFrame));
    txt('photoTitle', e.name);
    txt('photoCaption', e.id === 'ex9'
      ? 'Ridicări controlate; începe fără greutate sau cu sarcină ușoară.'
      : details[e.id]?.note || photoNames[e.id] || e.name);
    $('prevPhoto').disabled = photoFrame === 0;
    $('nextPhoto').disabled = photoFrame === 1;
  }
  function switchPhoto(frame) {
    const s = getSession();
    if (!s || ['warmup-ready', 'warmup', 'warmup-log'].includes(s.phase)) return;
    const e = s.items[F.displayIndex(s)];
    if (mediaId !== e.id) mediaId = e.id;
    photoFrame = frame;
    drawPhoto(e);
  }
  $('showPhoto').onclick = () => {
    const s = getSession();
    if (!s) return;
    if (['warmup', 'warmup-log'].includes(s.phase)) {
      warmupPhoto(s.warmup.machine);
      $('photoDialog').showModal();
      return;
    }
    if (s.phase === 'warmup-ready') return;
    switchPhoto(0);
    $('photoDialog').showModal();
  };
  $('showPhotoEnd').onclick = () => {
    const s = getSession();
    if (!s || ['warmup-ready', 'warmup', 'warmup-log'].includes(s.phase)) return;
    switchPhoto(1);
    $('photoDialog').showModal();
  };
  $('closePhoto').onclick = () => $('photoDialog').close();
  $('prevPhoto').onclick = () => switchPhoto(0);
  $('nextPhoto').onclick = () => switchPhoto(1);
  function draftVolume() {
    const d = getSession()?.draft;
    if (!d) return;
    const kg = Number(d.kg),
      r = Number(d.reps);
    txt(
      'draftVolume',
      d.kg !== '' && d.reps !== '' && Number.isFinite(kg) && Number.isFinite(r) && kg >= 0 && r >= 1
        ? fmt(kg * r) + ' kg volum'
        : '— kg volum',
    );
  }
  function draftInputs() {
    const s = getSession();
    if (!s?.draft) return;
    for (const id of ['kg', 'reps'])
      if ($(id) !== document.activeElement && String($(id).value) !== String(s.draft[id]))
        $(id).value = s.draft[id];
    draftVolume();
  }
  function fitFocusPhoto() {
    const live = $('live');
    live.style.removeProperty('--fit-photo-height');
    live.style.removeProperty('--fit-timer-width');
    delete live.dataset.fitTimer;
    if (live.hidden || live.dataset.phase === 'warmup-ready' || innerHeight < 521) return;
    const photo = $('showPhoto');
    const original = photo.getBoundingClientRect().height;
    if (!original) return;
    const row = photo.closest('.exercise-row');
    // Reserve room for the action grid without sacrificing touch targets.
    const overflow = () => Math.max(0, live.scrollHeight - live.clientHeight);
    const timer = live.querySelector('.timer-face');
    if (overflow() > 2 && innerWidth < 700) {
      const width = timer.getBoundingClientRect().width;
      const reduction = Math.min(64, overflow() + 3, Math.max(0, width - 105));
      if (reduction > 0) {
        live.style.setProperty('--fit-timer-width', Math.floor(width - reduction) + 'px');
        live.dataset.fitTimer = 'true';
      }
    }
    const extra = Math.max(overflow(), row.scrollHeight - row.clientHeight);
    if (extra > 0)
      live.style.setProperty('--fit-photo-height', Math.max(44, Math.floor(original - extra - 3)) + 'px');
  }
  // Refit on the final box size, without touching Focus styles or controls.
  window.addEventListener('resize', fitFocusPhoto);
  window.visualViewport?.addEventListener('resize', fitFocusPhoto);
  if (typeof ResizeObserver === 'function') {
    const focusObserver = new ResizeObserver(() => {
      if (isLive()) fitFocusPhoto();
    });
    focusObserver.observe($('live'));
  }
  function renderWarmup(s) {
    const ready = s.phase === 'warmup-ready',
      logging = s.phase === 'warmup-log',
      w = s.warmup,
      machine = ready ? s.warmupMachine : w.machine;
    txt(
      'program',
      (P.programId(s.program) ? s.programName || s.title : 'WORKOUT ' + s.program) + ' · ÎNCĂLZIRE',
    );
    txt('position', 'CARDIO ÎNAINTE DE FORȚĂ');
    txt('exercise', F.warmupMachines[machine]);
    txt('series', 'Încălzire');
    txt('target', ready ? '10 min în ritm moderat. Alege aparatul, apoi Start.' : 'Distanță introdusă la final');
    txt('last', '');
    $('progress').style.width = '0%';
    $('warmupChoices').hidden = !ready;
    $('focusPhotos').hidden = ready;
    $('focusPhotos').classList.add('single-photo');
    $('showPhotoEnd').hidden = true;
    $('showPhoto').hidden = false;
    $('showPhoto').setAttribute('aria-label', 'Mărește fotografia aparatului');
    $('showPhoto').querySelector('span').textContent = '⤢';
    for (const b of $('warmupChoices').querySelectorAll('[data-machine]'))
      b.setAttribute('aria-pressed', String(b.dataset.machine === machine));
    warmupPhoto(machine);
    $('live').dataset.phase = s.phase;
    $('live').classList.toggle('entry', logging);
    for (const id of ['workActions', 'quickLog', 'confirmed']) $(id).hidden = true;
    $('quickExerciseActions').hidden = true;
    $('warmupActions').hidden = logging;
    $('warmupLog').hidden = !logging;
    $('warmupStart').hidden = !ready;
    $('skipWarmup').hidden = !ready;
    $('pauseWarmup').hidden = ready || logging;
    $('endWarmup').hidden = ready || logging;
    if (logging) {
      txt('warmupElapsed', time(w.elapsedSeconds * 1000));
      if ($('warmupDistance') !== document.activeElement) $('warmupDistance').value = w.distanceKm ?? '';
    }
    txt('next', '');
    $('next').hidden = true;
    $('next').title = '';
  }
  function render() {
    const s = getSession();
    if (!s || s.phase === 'complete') return;
    if (['warmup-ready', 'warmup', 'warmup-log'].includes(s.phase)) {
      renderWarmup(s);
      return;
    }
    $('quickExerciseActions').hidden = false;
    $('quickDefer').hidden = s.phase === 'review';
    $('quickReplace').hidden = s.phase === 'review';
    $('quickAppend').disabled = s.items.length >= 60;
    $('warmupChoices').hidden = true;
    $('focusPhotos').hidden = false;
    $('focusPhotos').classList.remove('single-photo');
    $('showPhotoEnd').hidden = false;
    $('showPhoto').hidden = false;
    $('showPhoto').setAttribute('aria-label', 'Mărește poziția 1');
    $('showPhoto').querySelector('span').textContent = '1 · ⤢';
    $('warmupActions').hidden = true;
    $('warmupLog').hidden = true;
    const display = F.displayIndex(s),
      e = s.items[display],
      n = E.count(s, display),
      p = s.pendingSet,
      showingNext = display !== s.index,
      need = F.needsConfirmation(s),
      previous = F.previous(s, getHistory()),
      displayPrevious = F.previousFor(s, e, getHistory()),
      saved = p?.logId ? s.logs.find((l) => l.id === p.logId) : null;
    txt(
      'program',
      (P.programId(s.program) ? s.programName || s.title || 'PROGRAM PERSONALIZAT' : 'WORKOUT ' + s.program) +
        ' · ' +
        s.logs.length +
        ' / ' +
        s.items.reduce((a, x) => a + x.sets, 0) +
        ' SERII',
    );
    txt('position', 'EXERCIȚIUL ' + (display + 1) + ' / ' + s.items.length);
    $('progress').style.width =
      Math.min(100, (s.logs.length / s.items.reduce((a, x) => a + x.sets, 0)) * 100) + '%';
    txt('exercise', e.name);
    txt('series', 'Seria ' + ((showingNext ? null : p?.number) ?? Math.min(n + 1, e.sets)) + ' / ' + e.sets);
    txt(
      'target',
      (e.min === e.max ? e.min : e.min + '–' + e.max) +
        ' rep.' +
        (e.perSide ? ' / parte' : '') +
        ' · ' +
        (e.work ? e.work + ' s exec.' : 'liber') +
        ' · ' +
        e.rest +
        ' s pauză',
    );
    txt('last', displayPrevious ? 'Ultima: ' + fmt(displayPrevious.kg) + ' kg × ' + displayPrevious.reps : 'Prima înregistrare');
    const suggestion = E.suggestion(getHistory(), e);
    $('last').title = e.id === 'ex9'
      ? 'Ridicări controlate; începe fără greutate sau cu sarcină ușoară.'
      : suggestion.reason;
    if (!p && !n && e.id !== 'ex9' && suggestion.last && suggestion.kg > suggestion.last.kg)
      txt('last', 'Progres opțional: ' + fmt(suggestion.kg) + ' kg · fără durere, tehnică bună');
    drawPhoto(e);
    $('live').dataset.phase = s.phase;
    $('live').classList.toggle('entry', need);
    $('quickLog').hidden = !need;
    $('workActions').hidden = need || !!saved;
    $('confirmed').hidden = !saved;
    $('savedInfo').hidden = showingNext || s.phase === 'review';
    $('confirmed').classList.toggle('transition-controls', showingNext || s.phase === 'review');
    $('quickDefer').disabled = !F.canDefer(s);
    $('quickReplace').disabled = !F.canChangeExercise(s);
    if (need) {
      txt('entryTitle', 'Confirmă seria ' + p.number + (showingNext ? ' · ' + E.current(s).name : ''));
      draftInputs();
      $('same').hidden = !previous;
      txt('same', previous ? 'La fel: ' + fmt(previous.kg) + ' kg × ' + previous.reps : 'La fel');
      $('same').disabled = !previous;
    }
    if (saved) {
      txt('savedValues', showingNext || s.phase === 'review' ? '' : fmt(saved.kg) + ' kg × ' + saved.reps + ' rep.');
      txt(
        'savedHint',
        s.phase === 'review'
          ? 'Poți adăuga exerciții înainte de finalizare.'
          : p.lastOfExercise
            ? 'Următorul exercițiu pornește automat.'
            : 'Următoarea serie pornește automat.',
      );
      txt(
        'nextSeries',
        p.lastOfExercise
          ? p.next >= s.items.length
            ? '✓ Finalizează'
            : '▶ Următorul exercițiu'
          : '▶ Seria următoare',
      );
    }
    const next = F.previewExercise(s);
    txt('next', next ? 'URMEAZĂ: ' + next.name : '');
    $('next').hidden = !next;
    $('next').title = $('next').textContent;
  }
  function drawBudget(s, now) {
    const budget = F.timeBudget(s, now);
    const finish = new Date(budget.finishAt).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' });
    const text = '~' + Math.ceil(budget.total / 60) + '/' + budget.target / 60 + ' min · ~' + finish +
      (budget.over ? ' ⚠' : '');
    const node = $('workoutBudget');
    if (node.textContent !== text) node.textContent = text;
    node.classList.toggle('danger', budget.over);
    node.title = budget.over
      ? 'Durata estimată depășește ținta. Nu scurta pauzele necesare.'
      : 'Final estimat, inclusiv încălzirea.';
  }
  function drawClock() {
    const s = getSession();
    if (!s || s.phase === 'complete') return;
    drawBudget(s, Date.now());
    if (['warmup-ready', 'warmup', 'warmup-log'].includes(s.phase)) {
      const t = s.clock,
        w = s.warmup,
        ready = s.phase === 'warmup-ready',
        logging = s.phase === 'warmup-log',
        legacy = w?.plannedSeconds != null,
        paused = legacy ? t?.end === null : w?.pausedAt != null,
        ms = ready
          ? 0
          : logging
            ? w.elapsedSeconds * 1000
            : legacy
              ? E.remaining(t, Date.now())
              : Math.floor(F.warmupElapsedMs(s, Date.now()) / 1000) * 1000;
      txt('phase', F.labels[s.phase]);
      txt('time', time(ms));
      txt(
        'timerLabel',
        ready
          ? 'TIMP SCURS'
          : logging
            ? 'TIMP EFECTIV'
            : paused
              ? 'TIMER OPRIT'
              : legacy
                ? 'TIMP RĂMAS'
                : 'TIMP SCURS',
      );
      $('ring').setAttribute(
        'stroke-dashoffset',
        String(legacy && t ? 647.17 * (1 - Math.min(1, ms / Math.max(1, t.total))) : 0),
      );
      txt(
        'phaseHint',
        ready
          ? 'Apasă Start o singură dată.'
          : logging
            ? 'Salvează distanța ca să continui.'
            : 'Execută în ritmul tău.',
      );
      txt('pauseWarmup', paused ? 'Continuă' : 'Pauză');
      return;
    }
    const e = E.current(s),
      t = s.clock,
      paused = t?.end === null,
      ms = t
        ? E.remaining(t, Date.now())
        : s.phase === 'ready'
          ? e.work * 1000
          : s.phase === 'untimed'
            ? Math.max(0, Date.now() - s.workStartedAt)
            : 0;
    txt('phase', F.labels[s.phase] || s.phase);
    txt('time', time(ms));
    txt(
      'timerLabel',
      paused
        ? 'TIMER OPRIT'
        : s.phase === 'review'
          ? 'PREGĂTIT'
          : s.phase === 'wait'
          ? 'DATE OBLIGATORII'
          : s.phase === 'untimed'
            ? 'TIMP SCURS'
            : s.phase === 'ready'
              ? 'TIMP CONFIGURAT'
              : 'TIMP RĂMAS',
    );
    $('ring').setAttribute(
      'stroke-dashoffset',
      String(t ? 647.17 * (1 - Math.min(1, ms / Math.max(1, t.total))) : 0),
    );
    txt(
      'phaseHint',
      s.phase === 'review'
        ? 'Adaugă exerciții sau finalizează.'
        : s.phase === 'wait'
        ? 'Pauza a expirat. Salvează seria ca să continui.'
        : s.phase === 'ready'
          ? 'Apasă Start o singură dată.'
          : s.phase === 'work' || s.phase === 'untimed'
            ? 'Execută repetările în ritmul tău.'
            : s.phase === 'warmup-transition'
              ? 'Schimbă aparatul. Primul exercițiu pornește la zero.'
              : s.phase === 'rest' || s.phase === 'transition'
                ? F.needsConfirmation(s)
                  ? 'Confirmă datele în timpul pauzei.'
                  : 'Continuare automată la zero.'
                : 'Pregătește-te.',
    );
    $('mainAction').hidden = !['ready', 'review'].includes(s.phase);
    txt('mainAction', s.phase === 'review' ? '✓ Finalizează' : '▶ Start antrenament');
    $('pauseWork').hidden = !['work', 'prepare', 'warmup-transition'].includes(s.phase);
    $('startAfterWarmup').hidden = s.phase !== 'warmup-transition';
    $('endWork').hidden = !['work', 'untimed'].includes(s.phase);
    txt('pauseWork', paused ? 'Continuă' : 'Pauză');
    txt('pauseRest', paused ? 'Continuă timer' : 'Pauză timer');
    txt('pauseConfirmed', paused ? 'Continuă timer' : 'Pauză timer');
    $('pauseRest').disabled = !t;
    $('pauseConfirmed').hidden = s.phase === 'review';
    $('pauseConfirmed').disabled = !t;
  }
  return { render, drawClock, draftVolume, fitFocusPhoto };
}
