import * as E from './engine.js';
import * as F from './focus-engine.js';
import * as P from './programs.js';
import { details } from './catalog.js';
import { estimateGym, weightAt } from './energy.js';
import { localDate } from './journal.js';
import { $, txt, fmt } from './ui.js';

// Dialogs read current state through getters, never a captured account snapshot.
export function bindFocusDialogs({
  getSession,
  getData,
  getSportsUI,
  getTelemetry,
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
        '<label><input id="pref_gps" type="checkbox" ' +
        (getSportsUI()?.gpsEnabled() ? 'checked' : '') +
        '> GPS pentru sporturi outdoor (opțional)</label>' +
        (account.member
          ? '<label><input id="pref_integrity_location" type="checkbox" ' +
            (getTelemetry()?.consent() ? 'checked' : '') +
            '> Partajează localizarea aproximativă pentru verificare</label><p class="menu-caption">Opțional, doar la început și final, vizibilă administratorului, maximum 30 zile. Separată de GPS-ul sportiv. Evenimentele de cronometrare se transmit pentru verificare; antrenamentul funcționează și offline.</p>'
          : '') +
        '<p class="menu-caption">GPS funcționează numai cu pagina vizibilă; poți completa datele manual. Sunetul și vibrația nu sunt garantate când browserul este suspendat.</p>',
      () => {
        const data = getData(),
          sportsUI = getSportsUI(),
          telemetry = getTelemetry();
        const vals = {};
        for (const [k, , min, max] of standardFields) {
          const v = Number($('std_' + k).value);
          if (!Number.isFinite(v) || v < min || v > max || (k !== 'step' && !Number.isInteger(v)))
            throw Error('Verifică valorile.');
          vals[k] = v;
        }
        data.standard = vals;
        for (const k of ['sound', 'voice', 'vibrate', 'wake']) data.prefs[k] = $('pref_' + k).checked;
        if (!data.prefs.wake) releaseWake();
        sportsUI?.setGpsEnabled($('pref_gps').checked);
        if ($('pref_integrity_location')) telemetry?.setConsent($('pref_integrity_location').checked);
        unlock();
        persist();
        renderHome();
      },
    );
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
    const e = E.current(s),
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
        if (!s || s.id !== session || E.current(s).key !== slot) throw Error('Exercițiul s-a schimbat.');
        const vals = Object.fromEntries(fields.map(([k]) => [k, $('cfg_' + k).value]));
        F.configure(s, vals);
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
    const energy = estimateGym(s, weightAt(data.measurements, localDate(s.start)));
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
  function replaceExercise() {
    const s = getSession();
    if (!s) return;
    const slot = E.current(s).key;
    openDialog(
      'Înlocuiește exercițiul',
      '<label>Alternativă<select id="alternative">' +
        [...E.library]
          .filter((e) => e.id !== E.current(s).id)
          .sort(
            (a, b) =>
              Number((details[E.current(s).id]?.alternatives || []).includes(b.id)) -
              Number((details[E.current(s).id]?.alternatives || []).includes(a.id)),
          )
          .map(
            (e) =>
              '<option value="' +
              e.id +
              '">' +
              ((details[E.current(s).id]?.alternatives || []).includes(e.id) ? 'Alternativă: ' : '') +
              e.name +
              '</option>',
          )
          .join('') +
        '</select></label>',
      () => {
        const s = getSession(),
          data = getData();
        if (!s || E.current(s).key !== slot) throw Error('Exercițiul s-a schimbat.');
        F.replace(
          s,
          E.library.find((e) => e.id === $('alternative').value),
          Date.now(),
          data.standard,
          data.history,
        );
        persist();
      },
    );
  }
  function showMenu() {
    const s = getSession();
    if (!s) return;
    openDialog(
      'Meniu antrenament',
      '<div class="menu-list"><button type="button" id="mExercise">⚙ Setări exercițiu</button><button type="button" id="mStandard">⚙ Setări standard</button><button type="button" id="mTransition">⏱ Durată tranziție</button><button type="button" id="mSets">▤ Seriile și statisticile</button><button type="button" id="mMinus">−15 secunde</button><button type="button" id="mPlus">+15 secunde</button><button type="button" id="mSkip">Sari etapa / termină acum</button><button type="button" id="mReplace">Înlocuiește exercițiul</button><button type="button" id="mSkipEx">Sari exercițiul</button><button type="button" id="mSpotify">♫ Spotify</button><button type="button" id="mHome">Înapoi acasă</button><button type="button" id="mFinish" class="danger">Încheie antrenamentul</button></div>',
    );
    $('mExercise').onclick = exerciseSettings;
    $('mStandard').onclick = standardSettings;
    $('mTransition').onclick = transitionSettings;
    $('mSets').onclick = showSets;
    $('mReplace').onclick = replaceExercise;
    $('mReplace').disabled = s.phase !== 'ready';
    for (const [id, n] of [
      ['mMinus', -15],
      ['mPlus', 15],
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
    $('mSkipEx').disabled = ['warmup-ready', 'warmup', 'warmup-log', 'warmup-transition'].includes(s.phase);
    $('mExercise').disabled = ['warmup-ready', 'warmup', 'warmup-log'].includes(s.phase);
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
    $('mFinish').onclick = () => {
      const s = getSession();
      if (!s) return;
      if (
        confirm(
          F.needsConfirmation(s)
            ? 'Seria neconfirmată nu va fi salvată. Închei sesiunea parțial?'
            : 'Închei sesiunea ca parțială?',
        )
      ) {
        $('dialog').close();
        finish(true);
      }
    };
  }
  $('menu').onclick = showMenu;
}
