import { ACTIVITIES, ACTIVITY_MAP } from './activity-met.js';
import { $, element as el, fullButton as btn, fmt } from './ui.js';
import { createAccountRequest } from './account-request.js';
const sign = (v) => (v == null ? '—' : (v > 0 ? '+' : '') + fmt(v));
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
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
export function createCompetitionUI({ account, show, isShown, home, openAccount, openDialog }) {
  let admin = false,
    page = 0,
    current = null,
    generation = 0,
    working = false;
  const me = () => account.selection?.id;
  const feedback = (s) => ($('competitionFeedback').textContent = s || '');
  const request = createAccountRequest(account, { timeout: 60000 });
  async function action(fn) {
    if (working) return;
    working = true;
    feedback('');
    try {
      await fn();
    } catch (e) {
      if (isShown()) feedback(e.message);
      if ($('dialog').open) $('dialogError').textContent = e.message;
    } finally {
      working = false;
    }
  }
  function setList() {
    current = null;
    $('competitionListView').hidden = false;
    $('competitionBoardView').hidden = true;
    $('competitionAdminCreate').hidden = !admin;
    $('competitionJoin').hidden = admin || !account.member;
    $('competitionTitle').textContent = admin ? 'Administrare competiții' : 'Competițiile mele';
    $('competitionMode').textContent = admin
      ? 'Administrator · rezultate și înscrieri'
      : 'Participare voluntară · clasamente private';
    $('competitionGuest').hidden = !!account.member;
  }
  function codeDialog(code, title) {
    openDialog(
      title,
      '<p class="menu-caption">Trimite codul privat participanților. Codul este disponibil doar acum; poți genera altul din administrare.</p><label>Cod concurs<input id="competitionInviteCode" readonly autocomplete="off"></label><button id="competitionCopyCode" type="button" class="secondary full">Copiază codul</button>',
    );
    $('competitionInviteCode').value = code;
    $('competitionCopyCode').onclick = async () => {
      try {
        await navigator.clipboard.writeText(code);
        $('dialogError').textContent = 'Cod copiat.';
      } catch {
        $('competitionInviteCode').select();
        $('dialogError').textContent = 'Selectează și copiază codul manual.';
      }
    };
  }
  async function loadList(next = 0) {
    const g = ++generation;
    page = next;
    setList();
    feedback('');
    const host = $('competitionList');
    host.replaceChildren();
    if (!account.member) {
      host.append(
        el(
          'p',
          'Contul online este necesar pentru a intra într-o competiție. Antrenamentele locale rămân disponibile.',
          'menu-caption',
        ),
      );
      return;
    }
    host.append(el('p', 'Se încarcă…', 'muted'));
    try {
      const p = await request((admin ? 'admin/' : '') + 'competitions?page=' + page);
      if (g !== generation || !isShown()) return;
      host.replaceChildren();
      for (const c of p.competitions) {
        const panel = el('div', null, 'panel');
        panel.append(
          el('h2', c.title),
          el('p', c.from + ' – ' + c.to + ' · UTC', 'muted'),
          el('p', statusLabels[c.status] || c.status, 'accent'),
        );
        if (admin)
          panel.append(
            el(
              'p',
              c.memberCount +
                ' înscrieri neretrase' +
                (c.teams.length ? ' · ' + c.teams.length + ' echipe' : ''),
              'menu-caption',
            ),
          );
        else
          panel.append(
            el(
              'p',
              'Alias: ' +
                c.alias +
                (c.team ? ' · ' + c.team : '') +
                ' · Obiectiv: ' +
                c.goalMinutes +
                ' min/săptămână',
              'menu-caption',
            ),
          );
        panel.append(btn('Vezi clasamentul', () => void openBoard(c)));
        if (admin) {
          if (['active', 'upcoming'].includes(c.status))
            panel.append(
              btn(
                'Generează alt cod',
                () =>
                  void action(async () => {
                    if (!confirm('Generezi alt cod? Codul vechi nu va mai permite înscrieri.')) return;
                    const p = await request('admin/competitions/' + c.id + '/rotate', 'POST', {});
                    codeDialog(p.code, 'Cod nou de înscriere');
                  }),
              ),
            );
          if (c.status === 'ended')
            panel.append(
              btn(
                'Finalizează rezultatele',
                () =>
                  void action(async () => {
                    if (
                      !confirm(
                        'Îngheți rezultatele aprobate acum? Modificările ulterioare ale jurnalului nu vor modifica rezultatul final.',
                      )
                    )
                      return;
                    feedback('Se calculează rezultatul final…');
                    await request('admin/competitions/' + c.id + '/finalize', 'POST', {});
                    await loadList(page);
                    feedback('Rezultatul a fost finalizat.');
                  }),
                'primary full',
              ),
            );
        } else {
          panel.append(
            btn(
              c.shareBody ? 'Oprește comparația corporală' : 'Permite comparația corporală',
              () =>
                void action(async () => {
                  await request('competitions/' + c.id + '/body', 'POST', { shareBody: !c.shareBody });
                  await loadList(page);
                }),
            ),
          );
          panel.append(
            btn(
              'Părăsește concursul',
              () =>
                void action(async () => {
                  if (
                    !confirm(
                      'Părăsești concursul și elimini rezultatul tău din clasamente? Nu te vei putea reînscrie. Jurnalul personal rămâne.',
                    )
                  )
                    return;
                  await request('competitions/' + c.id + '/leave', 'POST', {});
                  await loadList(page);
                }),
              'danger full',
            ),
          );
        }
        host.append(panel);
      }
      if (!p.competitions.length)
        host.append(
          el('p', admin ? 'Nu există competiții.' : 'Nu ești înscris în nicio competiție.', 'muted'),
        );
      if (page > 0) host.append(btn('← Anterior', () => void loadList(page - 1)));
      if (p.hasMore) host.append(btn('Următor →', () => void loadList(page + 1)));
    } catch (e) {
      if (g === generation && isShown()) {
        host.replaceChildren();
        feedback(e.message);
      }
    }
  }
  function open(mode = false, detail = null) {
    admin = mode;
    show('competitions', {admin, detail});
    if (detail) {
      // A direct link is authorized by the board endpoint, not by the URL.
      const g = ++generation;
      setList();
      $('competitionList').replaceChildren(el('p','Se încarcă…','muted'));
      void request((admin ? 'admin/' : '') + 'competitions/' + encodeURIComponent(detail) + '/board')
        .then(p => {
          if (g === generation && isShown()) void openBoard({...p.competition, shareBody: !!p.own?.shareBody}, p);
        })
        .catch(e => {
          if (g !== generation || !isShown()) return;
          $('competitionList').replaceChildren();
          feedback(e.message);
        });
    } else void loadList(0);
  }
  function create() {
    openDialog(
      'Creează competiție',
      '<div class="menu-list"><label>Denumire<input id="competitionName" maxlength="100"></label><label>Începe la (UTC)<input id="competitionFrom" type="date"></label><label>Durată<select id="competitionLength"><option value="7">7 zile</option><option value="30">30 zile</option><option value="60">60 zile</option><option value="90">90 zile</option><option value="custom">Personalizată</option></select></label><label>Ultima zi inclusă (UTC)<input id="competitionTo" type="date"></label><label>Echipe opționale (un nume pe rând, 2–10)<textarea id="competitionTeams" maxlength="700" placeholder="Echipa A&#10;Echipa B"></textarea></label><p class="menu-caption">Concurs privat, 1–90 zile, maximum 100 de înscriși. Punctaj fix și plafonat. Participanții aleg aliasul, echipa și obiectivul.</p><button id="competitionCreateSave" type="button" class="primary full">Creează și generează cod</button></div>',
    );
    $('competitionFrom').value = today();
    $('competitionFrom').min = today();
    const update = () => {
      const from = $('competitionFrom').value,
        len = $('competitionLength').value;
      $('competitionTo').readOnly = len !== 'custom';
      if (from && len !== 'custom') $('competitionTo').value = addDays(from, Number(len) - 1);
      $('competitionTo').min = from || today();
      if (from) $('competitionTo').max = addDays(from, 89);
    };
    $('competitionFrom').onchange = update;
    $('competitionLength').onchange = update;
    update();
    $('competitionCreateSave').onclick = () =>
      void action(async () => {
        const b = $('competitionCreateSave');
        b.disabled = true;
        try {
          const p = await request('admin/competitions', 'POST', {
            competition: {
              title: $('competitionName').value,
              from: $('competitionFrom').value,
              to: $('competitionTo').value,
              teams: $('competitionTeams')
                .value.split(/\r?\n/)
                .map((x) => x.trim())
                .filter(Boolean),
            },
          });
          await loadList(0);
          codeDialog(p.code, 'Competiție creată');
        } finally {
          b.disabled = false;
        }
      });
  }
  function join() {
    openDialog(
      'Înscrie-te în concurs',
      '<label>Cod de concurs<input id="competitionJoinCode" maxlength="24" autocomplete="off"></label><button id="competitionPreview" type="button" class="primary full">Verifică invitația</button><div id="competitionJoinDetails"></div>',
    );
    $('competitionPreview').onclick = () =>
      void action(async () => {
        const code = $('competitionJoinCode').value.trim(),
          marker = $('competitionJoinDetails');
        const p = await request('competitions/preview', 'POST', { code });
        if (!marker.isConnected) return;
        const c = p.competition;
        marker.replaceChildren(
          el('h2', c.title),
          el('p', c.from + ' – ' + c.to + ' · UTC'),
          el(
            'p',
            'Activează distribuirea statisticilor în Profilul meu. Aliasul, punctele, numărul de activități, minutele și statisticile sportive agregate vor fi vizibile membrilor și administratorilor. Nu se distribuie automat e-mailul, traseele, înălțimea sau greutatea exactă.',
            'menu-caption',
          ),
        );
        const alias = el('input');
        alias.maxLength = 80;
        alias.id = 'competitionAlias';
        alias.autocomplete = 'nickname';
        const al = el('label', 'Alias în concurs');
        al.append(alias);
        marker.append(al);
        const goal = el('select');
        goal.id = 'competitionGoal';
        for (let n = 60; n <= 150; n += 15) {
          const option = el('option', n + ' min/săptămână');
          option.value = String(n);
          goal.append(option);
        }
        goal.value = '120';
        const gl = el('label', 'Obiectiv personal (fixat la înscriere)');
        gl.append(goal);
        marker.append(gl);
        const team = el('select');
        team.id = 'competitionTeam';
        if (c.teams.length) {
          for (const t of c.teams) {
            const o = el('option', t);
            o.value = t;
            team.append(o);
          }
          const tl = el('label', 'Echipa');
          tl.append(team);
          marker.append(tl);
        }
        const body = el('input');
        body.type = 'checkbox';
        body.id = 'competitionShareBody';
        const bl = el('label', ' Partajează și diferențele de greutate/compoziție, opțional (neclasate)');
        bl.prepend(body);
        marker.append(bl);
        const accept = el('input');
        accept.type = 'checkbox';
        accept.id = 'competitionAccept';
        const cl = el('label', ' Accept participarea și distribuirea statisticilor în acest concurs');
        cl.prepend(accept);
        marker.append(cl);
        marker.append(
          el(
            'p',
            'GPS rămâne opțional. Numai activitățile aprobate sunt luate în calcul. Înscrierea ulterioară nu acordă puncte retroactiv pentru zilele anterioare.',
            'menu-caption',
          ),
          btn(
            'Confirmă înscrierea',
            () =>
              void action(async () => {
                if (!accept.checked) throw Error('Confirmă acordul pentru înscriere.');
                await request('competitions/join', 'POST', {
                  membership: {
                    code,
                    alias: alias.value,
                    goalMinutes: Number(goal.value),
                    team: c.teams.length ? team.value : null,
                    shareBody: body.checked,
                    accept: true,
                  },
                });
                $('dialog').close();
                await loadList(0);
                feedback('Înscriere confirmată.');
              }),
            'primary full',
          ),
        );
      });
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
  async function openBoard(c, initialBoard = null) {
    show('competitions',{admin,detail:c.id});
    current = c;
    $('competitionListView').hidden = true;
    $('competitionBoardView').hidden = false;
    $('competitionTitle').textContent = c.title;
    $('competitionWindow').value = 'all';
    $('competitionDiscipline').value = '';
    fillMetrics();
    $('competitionBody').checked = false;
    $('competitionBodyWrap').hidden = admin || !c.shareBody;
    if(initialBoard){
      for(const id of ['competitionRefresh','competitionWindow','competitionDiscipline','competitionMetric','competitionBody']) $(id).disabled=false;
      renderBoard(initialBoard);
    } else await loadBoard();
  }
  async function loadBoard() {
    if (!current) return;
    const c = current,
      g = ++generation,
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
          ...(!admin && $('competitionBody').checked ? { body: '1' } : {}),
        }),
        p = await request((admin ? 'admin/' : '') + 'competitions/' + c.id + '/board?' + q);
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
          '#' + r.rank + ' · ' + r.alias + (r.isMe ? ' (eu)' : '') + (r.team ? ' · ' + r.team : ''),
        ),
        el('p', fmt(v) + ' ' + metricLabel[p.metric], 'accent'),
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
          'În întregul concurs: ' +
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
  $('competitionGuest').onclick = openAccount;
  $('competitionJoin').onclick = join;
  $('competitionAdminCreate').onclick = create;
  $('competitionBoardBack').onclick = () => {show('competitions',{admin});void loadList(page)};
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
