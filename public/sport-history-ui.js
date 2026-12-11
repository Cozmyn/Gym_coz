import { activityName } from './activity-met.js';
import { routePaths } from './gps.js';
import { closureLabel } from './session-timeout.js';
import { $, fmt, element as el } from './ui.js';

export const clock = (s) =>
  [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
export const gpsLabels = {
  off: 'GPS dezactivat',
  recorded: 'Traseu înregistrat',
  partial: 'Traseu parțial',
  unavailable: 'GPS indisponibil',
};
export function renderRoute(host, route) {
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
export function localSummary(row) {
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


export function createSportHistoryUI({store,openDialog,openIntegrity,onChange,message}) {
  let detailGeneration=0, working=false;
  async function run(fn) {
    if (working) return;
    working=true;
    try{await fn()}catch(e){if($('dialog').open)$('dialogError').textContent=e.message;else message(e.message)}
    finally{working=false}
  }
  function edit(r) {
    openDialog('Editează activitatea sportivă',
      '<p class="menu-caption">Corectează datele din jurnal. Timpii originali și traseul GPS sunt păstrați. Modificările relevante necesită o nouă verificare pentru competiții.</p>' +
      '<div class="fields"><label>Durată activă (minute)<input id="sportEditActive" type="number" step="any" min="0" max="1440"></label>' +
      '<label>Durată totală (minute)<input id="sportEditTotal" type="number" step="any" min="0" max="1440"></label></div>' +
      '<label>Data<input id="sportEditDate" type="date"></label>' +
      '<label>Distanță km (opțional)<input id="sportEditDistance" type="number" step="any" min="0" max="1000"></label>' +
      '<label>Kcal declarate (opțional)<input id="sportEditKcal" type="number" min="0" max="30000" step="any"></label>' +
      '<label>Tip kcal<select id="sportEditKind"><option value="active">Active</option><option value="total">Totale</option><option value="unknown">Necunoscut</option></select></label>' +
      '<label>Sursă kcal<input id="sportEditSource" maxlength="80"></label>' +
      '<label>Observații<textarea id="sportEditNotes" maxlength="1000"></textarea></label>' +
      '<button id="sportEditSave" type="button" class="primary full">Salvează corecția</button>');
    const value=(id,v)=>{$(id).value=v??''};
    value('sportEditActive',r.activeSeconds/60);value('sportEditTotal',r.totalSeconds/60);
    value('sportEditDate',r.date);$('sportEditDate').readOnly=r.source==='timer';
    value('sportEditDistance',r.distanceKm);value('sportEditKcal',r.externalKcal);
    value('sportEditKind',r.externalKind||'active');value('sportEditSource',r.externalSource);
    value('sportEditNotes',r.notes);
    const number=id=>$(id).value.trim()===''?null:Number($(id).value);
    $('sportEditSave').onclick=()=>void run(async()=>{
      const active=number('sportEditActive'),total=number('sportEditTotal');
      if(!Number.isFinite(active)||!Number.isFinite(total)||active<0||total<active||total>1440)
        throw Error('Verifică duratele: timpul total trebuie să includă timpul activ.');
      await store.edit(r.id,r.editVersion,{
        activeSeconds:Math.round(active*60),totalSeconds:Math.round(total*60),date:$('sportEditDate').value,
        distanceKm:number('sportEditDistance'),externalKcal:number('sportEditKcal'),
        externalKind:$('sportEditKind').value,externalSource:$('sportEditSource').value,
        notes:$('sportEditNotes').value,
      });
      $('dialog').close();
      onChange();
      message('Activitate actualizată.');
    });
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
      '<p id="sportDetailText"></p><p id="sportDetailEnergy" class="menu-caption"></p><div id="sportDetailRoute"></div><button id="sportDetailEdit" type="button" class="secondary full">Editează activitatea</button><button id="sportDetailIntegrity" type="button" class="secondary full">Verificarea activității</button><button id="sportDetailDelete" class="danger full" type="button">Șterge activitatea și traseul</button>',
    );
    $('sportDetailText').textContent =
      localSummary(r) +
      ' · Pauze: ' +
      clock(r.totalSeconds - r.activeSeconds) +
      (r.distanceKm > 0 && r.activeSeconds > 0 ? ' · Viteză medie: ' + fmt((r.distanceKm * 3600) / r.activeSeconds) + ' km/h' : '') +
      ' · ' +
      (gpsLabels[r.gpsStatus] || '') +
      ' · ' +
      (r.closedReason ? closureLabel + ' · ' : '') +
      (r.recordedTiming ? 'Durată corectată manual · ' : '') +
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
    $('sportDetailEdit').onclick = () => edit(r);
    $('sportDetailEdit').disabled = !r.editVersion || !navigator.onLine;
    if (!r.editVersion || !navigator.onLine)
      $('sportDetailEdit').textContent = 'Sincronizează online pentru editare';
    $('sportDetailIntegrity').onclick = () => openIntegrity(id);
    $('sportDetailDelete').onclick = () =>
      void run(async () => {
        if (!confirm('Ștergi această activitate și traseul?')) return;
        await store.remove(id);
        $('dialog').close();
        onChange();
      });
  }

  return {showDetail};
}
