import {ACTIVITY_MAP} from './activity-met.js';
import {$,element as el,fullButton as btn,fmt} from './ui.js';
import {createAccountRequest} from './account-request.js';
const labels={recorded:'Marcaje online disponibile',unverified:'Neverificată',needs_review:'Necesită analiză',approved:'Acceptată pentru concurs',excluded:'Exclusă din concurs',reset:'Decizie retrasă'};
const title=r=>r.kind==='sport'?(ACTIVITY_MAP[r.title]?.label||r.title):r.title;
export function createIntegrityUI({account,openDialog,telemetry}){
 const me=()=>account.selection?.id;let generation=0;
 const request=createAccountRequest(account,{timeout:20000,identity:p=>p.actorId??p.userId});
 function loading(name){openDialog(name,'<p id="integrityLoading" role="status">Se încarcă…</p>');return $('integrityLoading')}
 function render(r,admin=false){
  openDialog('Verificarea activității','<div id="integrityReport"></div><p id="integrityFeedback" role="status" class="menu-caption"></p>');
  const host=$('integrityReport');host.append(el('h2',title(r)),el('p',r.date+' · '+(labels[r.status]||r.status),'accent'),el('p','Semnalele sunt orientative. Nu demonstrează că o persoană a trișat. Activitatea rămâne în jurnal.','menu-caption'));
  const e=r.evidence;host.append(el('p','Evenimente: '+e.eventCount+' · Start online: '+(e.liveStart?'da':'nu')+' · Final online: '+(e.liveFinish?'da':'nu'),'muted'));
  for(const f of r.flags){const p=el('div',null,'panel');p.append(el('strong',f.severity==='review'?'De analizat':'Informativ'),el('p',f.message+(f.count>1?' (×'+f.count+')':'')));host.append(p)}
  if(!r.flags.length)host.append(el('p','Nu s-au găsit semnale neobișnuite în datele disponibile.'));
  if(r.review)host.append(el('p','Ultima decizie: '+labels[r.review.decision]+(r.review.stale&&r.review.decision!=='excluded'?' · dovezi schimbate':'')+' · '+r.review.note,'menu-caption'));
  host.append(el('p',r.eligibleForCompetition?'Eligibilă automat după sincronizare și validarea timpului.':'Exclusă explicit din clasament.','menu-caption'));
  if(admin){
   if(r.userId===me()){host.append(el('p','Propriile activități nu pot fi moderate de tine.','menu-caption'));return}
   const label=el('label','Motivul deciziei (obligatoriu)'),note=el('textarea');note.maxLength=500;label.append(note);host.append(label);
   let busy=false;for(const [decision,text] of [['excluded','Exclude doar din concurs'],['reset','Retrage excluderea']])host.append(btn(text,async()=>{if(busy)return;if(note.value.trim().length<3){$('integrityFeedback').textContent='Introdu motivul deciziei.';return}busy=true;try{const p=await request('admin/integrity/review','POST',{review:{userId:r.userId,kind:r.kind,id:r.id,decision,note:note.value,evidenceHash:r.evidenceHash}});if(host.isConnected)render(p,true)}catch(e){if(host.isConnected)$('integrityFeedback').textContent=e.message}finally{busy=false}},decision==='excluded'?'danger full':'secondary full'));
   host.append(btn('Înapoi la verificări',()=>showAdmin()))
  }
 }
 async function showOwn(kind,id){const g=++generation,marker=loading('Verificarea activității');if(!account.member){marker.textContent='Mod local: activitatea este salvată, fără verificare server.';return}try{await telemetry.flush();const r=await request('integrity?kind='+encodeURIComponent(kind)+'&id='+encodeURIComponent(id));if(g===generation&&marker.isConnected&&$('dialog').open)render(r)}catch(e){if(marker.isConnected)marker.textContent=e.message+' Dacă activitatea nu a ajuns la server, sincronizează și revino.'}}
 async function showReport(r){const g=++generation,marker=loading('Raport administrativ');try{const p=await request('admin/integrity/report?participant='+encodeURIComponent(r.userId)+'&kind='+encodeURIComponent(r.kind)+'&id='+encodeURIComponent(r.id));if(g===generation&&marker.isConnected&&$('dialog').open)render(p,true)}catch(e){if(marker.isConnected)marker.textContent=e.message}}
 async function showAdmin(page=0,participant=null){const g=++generation,marker=loading('Verificare activități');try{const p=await request('admin/integrity?page='+page+(participant?'&participant='+encodeURIComponent(participant):''));if(g!==generation||!marker.isConnected||!$('dialog').open)return;openDialog('Verificare activități','<p class="menu-caption">Activități finalizate, inclusiv cele manuale. Un semnal necesită analiză, nu reprezintă verdict. Nu se afișează măsurători corporale.</p><div id="integrityAdminList"></div>');const host=$('integrityAdminList');if(participant)host.append(btn('Toate conturile',()=>showAdmin()));const rows=[...p.activities].sort((a,b)=>(b.status==='needs_review')-(a.status==='needs_review'));for(const r of rows){const row=el('div',null,'panel');row.append(el('strong',r.displayName||r.email),el('p',r.date+' · '+title(r)),el('p',(labels[r.status]||r.status)+' · '+r.flags.filter(f=>f.severity==='review').length+' semnale de analizat','muted'),btn('Analizează',()=>showReport(r)));if(!participant)row.append(btn('Doar acest cont',()=>showAdmin(0,r.userId)));host.append(row)}if(!rows.length)host.append(el('p','Nu există activități pe această pagină.'));if(page>0)host.append(btn('← Anterior',()=>showAdmin(page-1,participant)));if(p.hasMore)host.append(btn('Următor →',()=>showAdmin(page+1,participant)))}catch(e){if(marker.isConnected)marker.textContent=e.message}}
 async function showBody(){const marker=loading('Verificarea măsurătorilor');if(!account.member){marker.textContent='Verificarea serverului necesită cont online.';return}try{const p=await request('integrity/body');if(!marker.isConnected)return;const host=marker.parentElement;marker.textContent='Semnale private, orientative; nu reprezintă diagnostic sau dovadă de fraudă.';for(const f of p.flags)host.append(el('p',f.date+' · '+f.message));if(!p.flags.length)host.append(el('p','Nu s-au găsit diferențe mari în măsurătorile analizate.'))}catch(e){if(marker.isConnected)marker.textContent=e.message}}
 $('bodyIntegrity').onclick=showBody;
 $('accountIntegrity').onclick=()=>showAdmin();
 return {showOwn,showAdmin};
}
