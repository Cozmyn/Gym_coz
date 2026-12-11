import { ACTIVITIES, ACTIVITY_MAP } from './activity-met.js';
import { $, element as el, fmt } from './ui.js';
import { createAccountRequest } from './account-request.js';
const sign = (v) => (v == null ? '—' : (v > 0 ? '+' : '') + fmt(v));
const statusLabels = {
  active: 'În desfășurare',
  upcoming: 'Urmează',
  ended: 'Încheiată · provizoriu',
  finalized: 'Rezultat final',
};
const methodLabels = {
  bia: 'BIA / cântar (estimare)',
  dxa: 'DXA',
  professional: 'Evaluare profesională',
  other: 'Altă metodă',
};
export function createCompetitionUI({ account, show, isShown, home }) {
  let generation = 0;
  const feedback = s => $('competitionFeedback').textContent = s || '';
  const request = createAccountRequest(account,{timeout:60000});
  function open() {
    show('competitions');
    $('competitionWindow').value='30';
    $('competitionDiscipline').value='';
    fillMetrics();
    $('competitionBody').checked=false;
    void loadBoard();
  }
  function fillDisciplines() {
    const select = $('competitionDiscipline');
    select.replaceChildren();
    for (const [id, label] of [
      ['', 'Toate disciplinele'],
      ['gym', 'Sală'],
      ...ACTIVITIES.map((a) => [a.id, a.label]),
    ]) {
      const o = el('option', label);
      o.value = id;
      select.append(o);
    }
  }
  function fillMetrics() {
    const target = $('competitionMetric'),
      discipline = $('competitionDiscipline').value;
    target.replaceChildren();
    const options = discipline
      ? [
          ['minutes', 'Minute creditate'],
          ['sessions', 'Activități aprobate'],
        ]
      : [
          ['points', 'Punctaj general'],
          ['sessions', 'Activități aprobate'],
          ['activeDays', 'Zile active'],
          ['minutes', 'Minute creditate'],
          ['estimatedActiveKcal', 'Kcal active estimate'],
        ];
    if (
      ACTIVITY_MAP[discipline]?.gps ||
      ['treadmill', 'treadmillwalk', 'stationary', 'elliptical', 'swim', 'rowing'].includes(discipline)
    )
      options.push(['distanceKm', 'Distanță creditată']);
    for (const [v, label] of options) {
      const o = el('option', label);
      o.value = v;
      target.append(o);
    }
  }
  async function loadBoard() {
    const g = ++generation,
      window = $('competitionWindow').value,
      discipline = $('competitionDiscipline').value || null,
      metric = $('competitionMetric').value;
    const controls = [
      'competitionRefresh',
      'competitionWindow',
      'competitionDiscipline',
      'competitionMetric',
      'competitionBody',
    ];
    for (const id of controls) $(id).disabled = true;
    const host = $('competitionRankList');
    host.replaceChildren(el('p', 'Se calculează clasamentul pe server…', 'muted'));
    $('competitionTeamList').replaceChildren();
    $('competitionBodyList').replaceChildren();
    $('competitionOwn').replaceChildren();
    feedback('');
    try {
      const q = new URLSearchParams({
          window,
          metric,
          ...(discipline ? { discipline } : {}),
          ...($('competitionBody').checked ? { body: '1' } : {}),
        }),
        p = await request('competitions/board?' + q);
      if (g !== generation || !isShown()) return;
      renderBoard(p);
    } catch (e) {
      if (g === generation && isShown()) {
        host.replaceChildren();
        feedback(e.message);
      }
    } finally {
      if (g === generation) for (const id of controls) $(id).disabled = false;
    }
  }
  function renderBoard(p) {
    $('competitionBoardStatus').textContent =
      (statusLabels[p.status] || p.status) +
      ' · ' +
      p.range.from +
      ' – ' +
      p.range.to +
      ' UTC · ' +
      p.participantCount +
      ' participanți · ' +
      (p.status === 'finalized' ? 'Fixat la ' : 'Calculat la ') +
      new Date(p.calculatedAt).toLocaleString('ro-RO');
    const host = $('competitionRankList');
    host.replaceChildren();
    const metricLabel = {
      points: 'puncte',
      sessions: 'activități',
      activeDays: 'zile',
      minutes: 'min',
      estimatedActiveKcal: 'kcal estimate',
      distanceKm: 'km creditați',
    };
    for (const r of p.rows) {
      const box = el('div', null, 'panel'),
        s = r.score;
      const v = p.discipline ? s.disciplines[p.discipline]?.[p.metric] : s[p.metric];
      box.append(
        el(
          'strong',
          (r.rank == null ? '—' : '#' + r.rank) + ' · ' + r.alias + (r.isMe ? ' (eu)' : '') + (r.team ? ' · ' + r.team : ''),
        ),
        el('p', (v == null ? '—' : fmt(v) + ' ' + metricLabel[p.metric]), 'accent'),
        el(
          'p',
          s.sessions +
            ' activități · ' +
            s.activeDays +
            ' zile · ' +
            fmt(s.minutes) +
            ' min · ' +
            fmt(s.points) +
            ' puncte',
          'muted',
        ),
      );
      if(s.recorded)box.append(el('p',s.recorded.sessions+' înregistrate ('+s.recorded.gym+' sală · '+s.recorded.sport+' sport) · '+s.recorded.minutes+' min în jurnal','menu-caption'));
      host.append(box);
    }
    if (!p.rows.length) host.append(el('p', 'Nu există date eligibile pentru acest clasament.', 'muted'));
    const own = $('competitionOwn');
    own.replaceChildren();
    if (p.own?.score) {
      const s = p.own.score;
      own.append(
        el('h2', 'Rezultatul meu'),
        el('p', fmt(s.points) + ' / 100 puncte', 'accent'),
        el(
          'p',
          'Consecvență ' +
            fmt(s.parts.consistency) +
            '/40 · Activitate ' +
            fmt(s.parts.activity) +
            '/25 · Progres ' +
            fmt(s.parts.progress) +
            '/20 · Obiectiv ' +
            fmt(s.parts.goal) +
            '/15',
        ),
        el(
          'p',
          !s.progressAvailable
            ? 'Progres: încă nu există două ferestre complete de 7 zile; componentă neutră dacă există o zi activă.'
            : 'Progres calculat din zilele active ale primelor și ultimelor 7 zile.',
          'menu-caption',
        ),
        el(
          'p',
          'În perioada selectată: ' +
            p.own.unapproved +
            ' activități fără aprobare valabilă · ' +
            p.own.noTiming +
            ' fără timp eligibil. În interval: ' +
            s.duplicates +
            ' suprapuneri/duplicate eliminate.',
          'menu-caption',
        ),
      );
    }
    $('competitionBodyWrap').hidden = !p.own?.shareBody;
    const teams = $('competitionTeamList');
    teams.replaceChildren();
    if (p.teams.length) {
      teams.append(el('h2', 'Echipe · media punctelor generale'));
      for (const t of p.teams)
        teams.append(
          el(
            'p',
            '#' + t.rank + ' · ' + t.team + ' · ' + fmt(t.points) + ' puncte · ' + t.members + ' membri',
            'panel',
          ),
        );
    }
    const bodies = $('competitionBodyList');
    bodies.replaceChildren();
    const bodyRows = p.bodyRows || [];
    if (bodyRows.length) {
      bodies.append(
        el('h2', 'Comparație corporală voluntară · fără clasament'),
        el(
          'p',
          'Diferențe orientative, nu puncte. Greutatea și masa musculară exactă rămân private; BIA este estimare. Date actuale, nu parte a rezultatului înghețat.',
          'menu-caption',
        ),
      );
      for (const r of bodyRows) {
        const box = el('div', null, 'panel');
        box.append(
          el('strong', r.alias),
          el(
            'p',
            'Variație medie greutate: ' +
              sign(r.body.weightChangeKg) +
              ' kg · ' +
              sign(r.body.weightChangePercent) +
              ' %',
            'muted',
          ),
        );
        for (const c of r.body.composition)
          box.append(
            el(
              'p',
              (methodLabels[c.method] || c.method) +
                ': mușchi ' +
                sign(c.muscleChangeKg) +
                ' kg · grăsime ' +
                sign(c.fatChangePoints) +
                ' pp',
              'muted',
            ),
          );
        bodies.append(box);
      }
    } else if ($('competitionBody').checked)
      bodies.append(
        el('p', 'Nu există comparații partajate sau acordul din profil lipsește.', 'menu-caption'),
      );
  }
  fillDisciplines();
  fillMetrics();
  $('competitionBack').onclick = home;
  $('competitionRefresh').onclick = () => void loadBoard();
  $('competitionWindow').onchange = () => void loadBoard();
  $('competitionMetric').onchange = () => void loadBoard();
  $('competitionDiscipline').onchange = () => {
    fillMetrics();
    void loadBoard();
  };
  $('competitionBody').onchange = () => void loadBoard();
  return { open };
}
