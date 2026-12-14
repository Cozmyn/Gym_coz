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
          ['sessions', 'Activități creditate'],
        ]
      : [
          ['points', 'Punctaj general'],
          ['sessions', 'Activități creditate'],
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
    $('competitionCharts').replaceChildren(el('p','Se încarcă graficele pe 30 de zile…','muted'));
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
      if(window==='30')renderCharts(p);
      else {
        try{const monthly=await request('competitions/board?window=30&metric=points');if(g===generation&&isShown())renderCharts(monthly)}
        catch(e){if(g===generation&&isShown())$('competitionCharts').replaceChildren(el('p','Graficele pe 30 de zile nu sunt disponibile: '+e.message,'muted'))}
      }
    } catch (e) {
      if (g === generation && isShown()) {
        host.replaceChildren();
        $('competitionCharts').replaceChildren();
        feedback(e.message);
      }
    } finally {
      if (g === generation) for (const id of controls) $(id).disabled = false;
    }
  }
  function renderCharts(p){
    const host=$('competitionCharts');
    host.replaceChildren(el('h2','Comparație · ultimele 30 de zile'),
      el('p',p.range.from+' – '+p.range.to,'muted'));
    const groups=[
      {id:'points',title:'Puncte',unit:'pct.',get:r=>r.score.points},
      {id:'time',title:'Timp de activitate',unit:'min',get:r=>r.score.recorded?.minutes},
      {id:'kcal',title:'Calorii totale estimate',unit:'kcal',get:r=>r.score.recorded?.estimatedGrossKcal}
    ];
    for(const group of groups){
      const section=el('section',null,'panel competition-chart');section.dataset.chart=group.id;
      section.append(el('h3',group.title));
      const rows=[...p.rows].sort((a,b)=>(group.get(b)??-1)-(group.get(a)??-1)||a.alias.localeCompare(b.alias));
      const max=Math.max(1,...rows.map(r=>group.get(r)??0));
      for(const row of rows){
        const value=group.get(row),b=el('div',null,'competition-bar-row'),label=el('div',null,'competition-bar-label');
        label.append(el('span',row.alias+(row.isMe?' (eu)':'')),el('strong',value==null?'—':fmt(value)+' '+group.unit));
        const track=el('div',null,'competition-bar-track'),fill=el('div',null,'competition-bar-fill');
        if(row.isMe)b.classList.add('competition-me');
        if(value!=null){fill.style.width=100*value/max+'%';track.append(fill)}
        b.append(label,track);
        if(group.id==='kcal'){
          const r=row.score.recorded;
          if(r?.sessions&&r.estimatedCount<r.sessions)b.append(el('small',r.estimatedCount+' / '+r.sessions+' activități cu estimare','muted'));
        }
        section.append(b);
      }
      if(!rows.length)section.append(el('p','Niciun participant.','muted'));
      host.append(section);
    }
    host.append(el('p','Timp și calorii: totaluri din jurnal, înainte de plafonul de punctare. Kcal totale estimate, fără a aduna valorile declarate; — înseamnă date insuficiente.','menu-caption'));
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
            ' activități excluse explicit · ' +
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
