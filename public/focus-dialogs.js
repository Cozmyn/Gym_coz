import * as E from './engine.js';
import * as F from './focus-engine.js';
import * as P from './programs.js';
import { details, photoPath } from './catalog.js';
import { exerciseMuscles } from './muscle-model.js';
import { estimateGymSession, weightForEstimate, energyDescription } from './energy.js';
import { localDate } from './journal.js';
import { $, txt, fmt } from './ui.js';
import { applyTheme, themeValue } from './theme.js';

// Dialogs read current state through getters, never a captured account snapshot.
export function bindFocusDialogs({
  getSession,
  getTelemetry,
  uid,
  getData,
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
  discard,
}) {
  const field = (id, label, v, min, max, step = 1) =>
    '<label>' +
    label +
    '<input id="' +
    id +
    '" type="number" value="' +
    v +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="' +
    step +
    '" required></label>';
  const standardFields = [
    ['work', 'Execuție (sec.)', 0, 3600],
    ['rest', 'Pauză (sec.)', 0, 1800],
    ['transition', 'Tranziție (sec.)', 0, 1800],
    ['prepare', 'Pregătire (sec.)', 0, 1800],
    ['step', 'Pas greutate (kg)', 0.25, 100, 0.25],
  ];
  function standardSettings() {
    const data = getData();
    openDialog(
      'Setări standard',
      '<p class="menu-caption">Se aplică următoarelor sesiuni. Exercițiile cu setări proprii păstrează valorile lor. Execuție 0 = fără limită de timp.</p><div class="fields">' +
        standardFields
          .map(([k, label, min, max, step]) => field('std_' + k, label, data.standard[k], min, max, step))
          .join('') +
        '</div>' +
        field('pref_workoutMinutes', 'Durată țintă totală (min.)', data.prefs.workoutMinutes ?? 50, 30, 120) +
        '<label>Greutate pentru estimări kcal (kg, opțional)<input id="pref_energyWeight" type="number" min="1" max="500" step="0.1" value="'+(data.prefs.energyWeightKg??'')+'"></label>' +
        '<p class="menu-caption">Include 10 min încălzire. Estimarea avertizează, dar nu scurtează pauzele.</p>' +
        '<label>Aspect<select id="pref_theme"><option value="dark">Întunecat</option><option value="light">Deschis · fundal alb</option></select></label>' +
        [
          ['sound', 'Semnale sonore'],
          ['voice', 'Voce în română'],
          ['vibrate', 'Vibrație'],
          ['wake', 'Menține ecranul aprins'],
        ]
          .map(
            ([k, label]) =>
              '<label><input id="pref_' +
              k +
              '" type="checkbox" ' +
              (data.prefs[k] ? 'checked' : '') +
              '> ' +
              label +
              '</label>',
          )
          .join('') +
        '<p class="menu-caption">Sunetul și vibrația nu sunt garantate când browserul este suspendat.</p>',
      () => {
        const data = getData();
        const vals = {};
        for (const [k, , min, max] of standardFields) {
          const v = Number($('std_' + k).value);
          if (!Number.isFinite(v) || v < min || v > max || (k !== 'step' && !Number.isInteger(v)))
            throw Error('Verifică valorile.');
          vals[k] = v;
        }
        const minutes = Number($('pref_workoutMinutes').value);
        if (!P.validWorkoutMinutes(minutes)) throw Error('Durată țintă între 30 și 120 minute.');
        const rawWeight = $('pref_energyWeight').value.trim(), energyWeight = Number(rawWeight);
        if (rawWeight && (!Number.isFinite(energyWeight)||energyWeight<1||energyWeight>500)) throw Error('Greutate invalidă.');
        if (rawWeight) data.prefs.energyWeightKg = energyWeight; else delete data.prefs.energyWeightKg;
        data.standard = vals;
        data.prefs.workoutMinutes = minutes;
        const active = getSession();
        if (active) active.targetMinutes = minutes;
        for (const k of ['sound', 'voice', 'vibrate', 'wake']) data.prefs[k] = $('pref_' + k).checked;
        data.prefs.theme = applyTheme($('pref_theme').value);
        if (!data.prefs.wake) releaseWake();
        unlock();
        persist();
        renderHome();
      },
    );
    $('pref_theme').value = themeValue(data.prefs.theme);
  }
  function transitionSettings() {
    const active = getSession(),
      session = active?.id,
      data = getData();
    openDialog(
      'Durată tranziție între exerciții',
      field('transitionDefault', 'Tranziție standard (secunde)', data.standard.transition, 0, 1800) +
        '<p class="menu-caption">Se aplică următoarelor sesiuni, exercițiilor care folosesc timpii standard. Setările individuale rămân valabile.</p>' +
        (active
          ? '<label><input id="transitionApplySession" type="checkbox"> Aplică și exercițiilor rămase în sesiunea curentă (repornește și tranziția activă, dacă există)</label>'
          : ''),
      () => {
        const n = Number($('transitionDefault').value);
        if (!Number.isInteger(n) || n < 0 || n > 1800) throw Error('Durată invalidă.');
        if (active && $('transitionApplySession').checked) {
          const s = getSession();
          if (!s || s.id !== session) throw Error('Sesiunea s-a schimbat.');
          F.applyTransition(s, n, Date.now());
        }
        getData().standard.transition = n;
        persist();
        renderHome();
      },
    );
  }
  $('settings').onclick = standardSettings;
  $('homeSettings').onclick = standardSettings;
  $('homeTransition').onclick = transitionSettings;
  function exerciseSettings() {
    const s = getSession();
    if (!s) return;
    const e = s.items[F.displayIndex(s)],
      session = s.id,
      slot = e.key,
      fields = [
        ['sets', 'Serii', 1, 30],
        ['min', 'Rep. min.', 1, 500],
        ['max', 'Rep. max.', 1, 500],
        ...standardFields,
      ];
    openDialog(
      'Setări exercițiu',
      '<div class="fields">' +
        fields.map(([k, label, min, max, step]) => field('cfg_' + k, label, e[k], min, max, step)).join('') +
        '</div><label><input type="checkbox" id="future" checked> Păstrează pentru sesiunile viitoare</label><p class="menu-caption">Modificarea se aplică următoarei faze; timerul curent nu este resetat.</p>',
      () => {
        const s = getSession(),
          data = getData();
        if (!s || s.id !== session || s.items[F.displayIndex(s)].key !== slot) throw Error('Exercițiul s-a schimbat.');
        const vals = Object.fromEntries(fields.map(([k]) => [k, $('cfg_' + k).value]));
        F.configure(s, vals, F.displayIndex(s));
        if ($('future').checked) {
          const next = Object.fromEntries(Object.entries(vals).map(([k, v]) => [k, Number(v)]));
          if (P.programId(s.program)) {
            const template = data.programs.find((p) => p.id === s.program),
              item = template?.items.find((i) => i.key === e.key && i.exerciseId === e.id);
            if (item) Object.assign(item, next, { inheritTimers: false });
            else notify('Setările se aplică doar sesiunii curente.');
          } else {
            const key = s.program + ':' + e.id;
            data.configs[key] = next;
            delete data.exerciseSets[key];
          }
        }
        persist();
      },
    );
  }
  function detailFields() {
    return '<div class="fields"><label>RIR<input id="extraRir" type="number" min="0" max="10" step="any"></label><label>RPE<input id="extraRpe" type="number" min="0" max="10" step="any"></label><label>Durere (0–10)<input id="extraPain" type="number" min="0" max="10" step="1" placeholder="Nespecificat"></label></div><label>Observații<textarea id="extraNotes" maxlength="1000"></textarea></label>';
  }
  function fillDetails(row) {
    for (const [id, k] of [
      ['extraRir', 'rir'],
      ['extraRpe', 'rpe'],
      ['extraPain', 'pain'],
      ['extraNotes', 'notes'],
    ])
      $(id).value = row[k] ?? '';
  }
  const readDetails = () => ({
    rir: $('extraRir').value,
    rpe: $('extraRpe').value,
    pain: $('extraPain').value,
    notes: $('extraNotes').value,
  });
  $('details').onclick = () => {
    const s = getSession();
    if (!s || !F.needsConfirmation(s)) return;
    const pending = s.pendingSet;
    openDialog('Detalii opționale', detailFields(), () => {
      const s = getSession();
      if (!s || s.pendingSet !== pending || !F.needsConfirmation(s)) throw Error('Seria nu mai este activă.');
      F.patchDraft(s, readDetails());
      persist();
    });
    fillDetails(s.draft);
  };
  function editSet(id) {
    const row = getSession()?.logs.find((l) => l.id === id);
    if (!row) return;
    openDialog(
      'Editează seria ' + row.number,
      '<div class="fields">' +
        field('editKg', 'Greutate (kg)', row.kg, 0, 2000, 'any') +
        field('editReps', 'Repetări', row.reps, 1, 500) +
        '</div>' +
        detailFields(),
      () => {
        const s = getSession();
        if (!s) throw Error('Sesiunea s-a schimbat.');
        F.editSet(s, id, { kg: $('editKg').value, reps: $('editReps').value, ...readDetails() });
        persist();
        notify('✓ Serie corectată');
      },
    );
    fillDetails(row);
  }
  function showSets() {
    const s = getSession();
    if (!s) return;
    const data = getData(),
      m = E.sessionMetrics(s);
    openDialog('Seriile antrenamentului', '<p id="metrics" class="muted"></p><div id="setRows"></div>');
    txt('metrics', m.sets + ' serii · ' + m.reps + ' repetări · ' + fmt(m.volume) + ' kg volum');
    const energy = estimateGymSession(s, weightForEstimate(data.measurements, localDate(s.start), data.prefs.energyWeightKg));
    const energyLine = document.createElement('p'); energyLine.className='muted'; energyLine.textContent=energyDescription(energy); $('setRows').before(energyLine);
    for (const l of s.logs) {
      const d = document.createElement('div');
      d.className = 'set-row';
      const info = document.createElement('span');
      const est = energy.sets.find((e) => e.id === l.id);
      info.textContent =
        l.name +
        ' · S' +
        l.number +
        ' · ' +
        fmt(l.kg) +
        ' kg × ' +
        l.reps +
        (est?.active == null ? '' : ' · ≈' + fmt(est.active) + ' kcal active');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'Editează';
      b.onclick = () => editSet(l.id);
      d.append(info, b);
      $('setRows').append(d);
    }
    if (!s.logs.length) $('setRows').textContent = 'Nicio serie confirmată încă.';
  }
  $('setsButton').onclick = showSets;
  // Both pickers use the same photo-and-name cards, with no text-only select.
  function exerciseCard(e, choose) {
    const card = document.createElement('button'), image = document.createElement('img');
    const title = document.createElement('strong');
    card.type = 'button';
    card.className = 'alternative-card';
    card.dataset.exercise = e.id;
    image.src = photoPath(e.id, 0);
    image.alt = '';
    image.loading = 'lazy';
    title.textContent = e.name;
    card.append(image, title);
    card.onclick = () => choose(e, card);
    return card;
  }
  function replaceExercise() {
    const s = getSession();
    if (!F.canChangeExercise(s)) return;
    const original = s.items[F.displayIndex(s)], slot = original.key, session = s.id;
    const listed = details[original.id]?.alternatives || [];
    const primary = exerciseMuscles[original.id]?.primary || [];
    const overlap = e => (exerciseMuscles[e.id]?.primary || []).filter(m => primary.includes(m)).length;
    const different = e => details[e.id]?.equipment !== details[original.id]?.equipment;
    const options = E.library.filter(e => e.id !== original.id && (listed.includes(e.id) || overlap(e)))
      .sort((a,b) => Number(listed.includes(b.id))-Number(listed.includes(a.id)) ||
        Number(different(b))-Number(different(a)) || overlap(b)-overlap(a));
    openDialog('Înlocuiește exercițiul','<div id="alternativeCards" class="alternative-cards" role="group" aria-label="Alternative recomandate"></div>');
    const cards = $('alternativeCards');
    for (const e of options) {
      cards.append(exerciseCard(e, exercise => {
        const active = getSession();
        if (!active || active.id !== session || !F.canChangeExercise(active) ||
            active.items[F.displayIndex(active)].key !== slot) {
          txt('dialogError', 'Exercițiul s-a schimbat. Închide și redeschide alternativele.');
          return;
        }
        $('dialog').close();
        act(() => F.replace(active, exercise, Date.now(), getData().standard, getData().history));
      }));
    }
    if (!options.length) cards.textContent='Nu există o alternativă potrivită în bibliotecă.';
  }
  function deferCurrent(){
    const active=getSession();
    if (!F.canDefer(active)) return;
    if (!confirm('Muți exercițiul la final? Seriile confirmate rămân.')) return;
    if ($('dialog').open) $('dialog').close();
    act(()=>{F.deferExercise(active,Date.now());getTelemetry()?.event('gym',active.id,'skip');notify('Exercițiu mutat la final.');});
  }
  function askFinish(){
    const s=getSession();if(!s)return;const id=s.id;
    openDialog('Închei antrenamentul?',
      '<p class="menu-caption">'+(F.needsConfirmation(s)?'Seria neconfirmată nu va fi salvată. ':'')+
      'Poți salva seriile confirmate sau renunța la această sesiune.</p><div class="menu-list">'+
      '<button id="finishSave" type="button" class="primary">Încheie și salvează</button>'+
      '<button id="finishContinue" type="button" class="secondary">Continuă antrenamentul</button>'+
      '<button id="finishDiscard" type="button" class="danger">Încheie fără salvare</button></div>');
    $('finishSave').onclick=()=>{
      const active=getSession();if(!active||active.id!==id)return;
      $('dialog').close();
      if(active.phase==='review')act(()=>F.startNextNow(active,Date.now(),getData().history));
      else finish(true);
    };
    $('finishContinue').onclick=()=>$('dialog').close();
    $('finishDiscard').onclick=()=>{
      if(getSession()?.id!==id||!confirm('Ștergi această sesiune nesalvată? Seriile din ea se vor pierde.'))return;
      $('dialog').close();discard();
    };
  }
  function appendExercise() {
    const s = getSession();
    if (!s || s.status !== 'active' || s.phase === 'complete' || s.items.length >= 60) return;
    const session = s.id;
    let selected = null;
    openDialog('Adaugă exercițiu la final',
      '<div id="appendCards" class="alternative-cards append-cards" role="group" aria-label="Alege exercițiul"></div>' +
      '<div id="appendSettings" hidden><label>Serii<input id="appendSets" type="number" min="1" max="30" ' +
      'step="1" required disabled></label></div>',
      () => {
        const active = getSession(), data = getData();
        if (!active || active.id !== session) throw Error('Sesiunea s-a schimbat.');
        if (!selected) throw Error('Alege exercițiul din imagini.');
        F.appendExercise(active, selected.id, Number($('appendSets').value), uid(), Date.now(), data.standard);
        persist();
        notify('Exercițiu adăugat la final.');
      });
    const cards = $('appendCards');
    const options = [...E.library].sort((a, b) => a.name.localeCompare(b.name, 'ro'));
    for (const e of options) {
      const card = exerciseCard(e, (exercise, button) => {
        selected = exercise;
        for (const item of cards.querySelectorAll('button'))
          item.setAttribute('aria-pressed', String(item === button));
        $('appendSettings').hidden = false;
        $('appendSets').disabled = false;
        $('appendSets').value = P.librarySets(exercise.id, getData().exerciseSets);
        txt('dialogError', '');
      });
      card.setAttribute('aria-pressed', 'false');
      cards.append(card);
    }
  }
  function showMenu() {
    const s = getSession();
    if (!s) return;
    openDialog(
      'Meniu antrenament',
      '<div class="menu-list"><button type="button" id="mExercise">⚙ Setări exercițiu</button><button type="button" id="mStandard">⚙ Setări standard</button><button type="button" id="mTransition">⏱ Durată tranziție</button><button type="button" id="mSets">▤ Seriile și statisticile</button><button type="button" id="mMinus">−15 secunde</button><button type="button" id="mPlus">+15 secunde</button><button type="button" id="mPlus30">+30 secunde</button><button type="button" id="mPlus60">+60 secunde</button><button type="button" id="mSkip">Sari etapa / termină acum</button><button type="button" id="mReplace">Înlocuiește exercițiul</button><button type="button" id="mDefer">Sari exercițiul (mai târziu)</button><button type="button" id="mSkipEx">Omite exercițiul definitiv</button><button type="button" id="mAppend">Adaugă exercițiu la final</button><button type="button" id="mSpotify">♫ Spotify</button><button type="button" id="mHome">Înapoi acasă</button><button type="button" id="mFinish" class="danger">Încheie antrenamentul</button></div>',
    );
    $('mExercise').onclick = exerciseSettings;
    $('mStandard').onclick = standardSettings;
    $('mTransition').onclick = transitionSettings;
    $('mSets').onclick = showSets;
    $('mReplace').onclick = replaceExercise;
    $('mReplace').disabled = !F.canChangeExercise(s);
    $('mAppend').onclick = appendExercise;
    $('mAppend').disabled = s.items.length >= 60;
    $('mDefer').disabled = !F.canDefer(s);
    $('mDefer').onclick = deferCurrent;
    for (const [id, n] of [
      ['mMinus', -15],
      ['mPlus', 15],
      ['mPlus30', 30],
      ['mPlus60', 60],
    ]) {
      $(id).disabled = !s.clock || s.phase === 'warmup';
      $(id).onclick = () => {
        $('dialog').close();
        act(() => {
          const s = getSession();
          F.adjust(s, n, Date.now(), getData().history);
          getTelemetry()?.event('gym', s.id, 'adjust', Date.now(), { seconds: n });
        });
      };
    }
    $('mSkip').disabled = !s.clock && !['warmup', 'untimed', 'wait'].includes(s.phase);
    $('mSkip').onclick = () => {
      $('dialog').close();
      act(() => {
        const s = getSession();
        F.skipPhase(s, Date.now(), getData().history);
        getTelemetry()?.event('gym', s.id, 'skip');
      });
    };
    $('mSkipEx').disabled = !F.canChangeExercise(s) || s.phase === 'warmup-transition';
    $('mExercise').disabled = ['warmup-ready', 'warmup', 'warmup-log', 'review'].includes(s.phase);
    $('mSkipEx').onclick = () => {
      const s = getSession();
      if (!s) return;
      if (F.needsConfirmation(s)) {
        txt('dialogError', 'Confirmă seria înainte să sari exercițiul.');
        return;
      }
      if (confirm('Sari peste exercițiul curent? Seriile confirmate rămân.')) {
        $('dialog').close();
        act(() => {
          const s = getSession();
          F.abandonExercise(s, Date.now(), getData().history);
          getTelemetry()?.event('gym', s.id, 'skip');
        });
      }
    };
    $('mSpotify').onclick = spotifySettings;
    $('mHome').onclick = () => {
      $('dialog').close();
      returnHome();
    };
    $('mFinish').onclick = askFinish;
  }
  $('menu').onclick = showMenu;
  $('quickDefer').onclick = deferCurrent;
  $('quickReplace').onclick = replaceExercise;
  $('quickAppend').onclick = appendExercise;
  return {askFinish};
}
