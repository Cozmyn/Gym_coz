// Loaded with the existing account screen; no workout engine or styles are changed.
const $=id=>document.getElementById(id);
const goals=[['none','Fără obiectiv'],['consistency','Consecvență'],['weight_loss','Scădere în greutate'],['muscle_gain','Dezvoltare musculară'],['strength','Forță'],['maintenance','Menținere']];
const statusLabels={active:'Activă',used:'Utilizată',expired:'Expirată',revoked:'Revocată'};
const fmtDate=n=>new Date(n).toLocaleString('ro-RO');
function element(tag,text){const e=document.createElement(tag);if(text!=null)e.textContent=text;return e}
function button(text,fn){const b=element('button',text);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){if($('dialogError'))$('dialogError').textContent=e.message}finally{b.disabled=false}};return b}
export function createProfileUI({account,openDialog,weight,openMeasurements}){
 let role='user',generation=0;
 const id=()=>account.selection?.id;
 async function request(path,method='GET',body){
  const userId=id();if(!account.member||!userId)throw Error('Conectează-te mai întâi.');
  const r=await fetch('./api/'+path,{method,credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(12000),headers:{'Content-Type':'application/json','X-Gym-Request':'1'},...(body===undefined?{}:{body:JSON.stringify({...body,userId})})});
  const p=await r.json();if(!r.ok)throw Error(p.error||'Date indisponibile.');if(p.userId!==userId||id()!==userId)throw Error('Identitatea contului diferă. Reconectează-te.');return p;
 }
 async function refresh(){
  const g=++generation;role='user';$('accountProfile').hidden=!account.member;$('accountAdmin').hidden=true;$('accountIntegrity').hidden=true;$('accountCompetitionsAdmin').hidden=true;if(!account.member)return;
  try{const p=await request('profile');if(g!==generation)return;role=p.role;$('accountAdmin').hidden=role!=='admin';$('accountIntegrity').hidden=role!=='admin';$('accountCompetitionsAdmin').hidden=role!=='admin'}catch{/* personal training remains available offline */}
 }
 function error(e){$('dialogError').textContent=e.message}
 async function showProfile(){
  openDialog('Profilul meu','<p id="profileLoading" role="status">Se încarcă profilul…</p>');
  const loading=$('profileLoading');let p;try{p=await request('profile')}catch(e){if(loading.isConnected)loading.textContent=e.message;return}if(!loading.isConnected||!$('dialog').open)return;
  openDialog('Profilul meu','<div class="menu-list"><label>Nume afișat<input id="profileName" maxlength="80" autocomplete="nickname"></label><label>Înălțime (cm)<input id="profileHeight" type="number" min="50" max="250" step="0.01"></label><p id="profileWeight" class="menu-caption"></p><button id="profileMeasurements" type="button">Măsurători corporale</button><label>Obiectiv<select id="profileGoal"></select></label><label>Greutate țintă (kg), opțional<input id="profileTargetWeight" type="number" min="20" max="500" step="0.01"></label><label>Data țintă, opțional<input id="profileTargetDate" type="date" min="1970-01-01" max="2100-12-31"></label><label><input id="profileShareStats" type="checkbox"> Permite distribuirea statisticilor în viitoarele competiții</label><label><input id="profileShareBody" type="checkbox"> Permite și distribuirea măsurătorilor corporale</label><p class="menu-caption">Preferințele sunt private implicit. Statisticile se distribuie doar în concursurile la care te înscrii voluntar. Poți opri distribuirea oricând; greutatea exactă rămâne în istoricul personal.</p><button id="profileSave" class="primary full" type="button">Salvează profilul</button><p id="profileStatus" role="status"></p></div>');
  const v=p.profile;for(const [value,name] of goals){const option=element('option',name);option.value=value;$('profileGoal').append(option)}
  $('profileName').value=v.displayName;$('profileHeight').value=v.heightCm??'';$('profileGoal').value=v.goalType;$('profileTargetWeight').value=v.targetWeightKg??'';$('profileTargetDate').value=v.targetDate??'';$('profileShareStats').checked=v.shareStats;$('profileShareBody').checked=v.shareBody;
  const local=weight().filter(x=>x.weight!=null&&x.date<=new Date().toISOString().slice(0,10)).sort((a,b)=>b.date.localeCompare(a.date))[0];const latest=local&&(!p.latestWeight||local.date>=p.latestWeight.date)?{kg:local.weight,date:local.date}:p.latestWeight;
  $('profileWeight').textContent=latest?'Ultima greutate: '+latest.kg+' kg · '+latest.date:'Greutatea nu a fost încă înregistrată.';
  $('profileShareStats').onchange=()=>{if(!$('profileShareStats').checked)$('profileShareBody').checked=false};$('profileShareBody').onchange=()=>{if($('profileShareBody').checked)$('profileShareStats').checked=true};
  $('profileMeasurements').onclick=()=>{$('dialog').close();openMeasurements()};
  $('profileSave').onclick=async()=>{const b=$('profileSave'),status=$('profileStatus');b.disabled=true;status.textContent='';try{
   const number=k=>$(k).value===''?null:Number($(k).value);
   await request('profile','PUT',{profile:{displayName:$('profileName').value,heightCm:number('profileHeight'),goalType:$('profileGoal').value,targetWeightKg:number('profileTargetWeight'),targetDate:$('profileTargetDate').value||null,shareStats:$('profileShareStats').checked,shareBody:$('profileShareBody').checked}});
   if(status.isConnected)status.textContent='Profil salvat.';
  }catch(e){if(status.isConnected)status.textContent=e.message}finally{b.disabled=false}};
 }
 async function showAdmin(){
  if(role!=='admin')return;
  openDialog('Administrare utilizatori','<p class="menu-caption">Invitațiile sunt individuale, valabile o singură dată. Suspendarea revocă accesul online, fără ștergerea antrenamentelor. Datele deja salvate offline pot rămâne pe dispozitiv.</p><div class="menu-list"><label>E-mail invitație<input id="adminInviteEmail" type="email" maxlength="254"></label><label>Valabilitate (ore)<input id="adminInviteHours" type="number" min="1" max="168" value="48"></label><button id="adminCreateInvite" type="button">Generează invitație</button><div id="adminCode" hidden><label>Cod disponibil o singură dată<input id="adminCodeValue" readonly></label><p class="menu-caption">Trimite codul privat persoanei invitate.</p></div></div><h2>Utilizatori</h2><div id="adminUsers"></div><h2>Invitații</h2><div id="adminInvites"></div>');
  const users=$('adminUsers'),invites=$('adminInvites');let userPage=0,invitePage=0;
  function pager(root,page,more,load){const row=element('div');row.className='row';if(page>0)row.append(button('← Anterior',()=>load(page-1)));if(more)row.append(button('Următor →',()=>load(page+1)));root.append(row)}
  async function loadUsers(page=0){const p=await request('admin/users?page='+page);if(!users.isConnected)return;userPage=page;users.replaceChildren();for(const u of p.users){const panel=element('div');panel.className='panel';panel.append(element('strong',u.displayName||u.email),element('p',u.email+' · '+(u.role==='admin'?'Administrator':u.suspended?'Suspendat':'Activ')));if(u.role!=='admin')panel.append(button(u.suspended?'Reactivează':'Suspendă',async()=>{if(!confirm((u.suspended?'Reactivezi':'Suspenzi')+' contul '+u.email+'?'))return;await request('admin/users/'+u.id+'/status','PUT',{suspended:!u.suspended});await loadUsers(userPage)}));users.append(panel)}pager(users,page,p.hasMore,loadUsers)}
  async function loadInvites(page=0){const p=await request('admin/invitations?page='+page);if(!invites.isConnected)return;invitePage=page;invites.replaceChildren();for(const i of p.invitations){const panel=element('div');panel.className='panel';panel.append(element('strong',i.email),element('p',(statusLabels[i.status]||i.status)+' · '+fmtDate(i.expiresAt)));if(i.status==='active')panel.append(button('Revocă',async()=>{if(!confirm('Revoci invitația?'))return;await request('admin/invitations/'+i.id+'/revoke','POST',{});await loadInvites(invitePage)}));invites.append(panel)}if(!p.invitations.length)invites.append(element('p','Nu există invitații.'));pager(invites,page,p.hasMore,loadInvites)}
  $('adminCreateInvite').onclick=async()=>{const b=$('adminCreateInvite'),code=$('adminCodeValue'),wrap=$('adminCode');b.disabled=true;wrap.hidden=true;code.value='';try{const p=await request('admin/invitations','POST',{email:$('adminInviteEmail').value,hours:Number($('adminInviteHours').value)});if(!code.isConnected)return;code.value=p.code;wrap.hidden=false;await loadInvites(0)}catch(e){if(b.isConnected)error(e)}finally{b.disabled=false}};
  try{await Promise.all([loadUsers(),loadInvites()])}catch(e){if(users.isConnected)error(e)}
 }
 $('accountProfile').onclick=()=>showProfile();$('accountAdmin').onclick=()=>showAdmin();return {refresh};
}
