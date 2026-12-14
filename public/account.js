import {isRestorableEmpty,parseBackup,backupOwner,accountBackup,MAX_BACKUP_FILE} from './backup.js';
import {SELECTION_KEY as selectionKey} from './account-request.js';
const memberKey=id=>'gym-account-v2:'+id;
const activeKey=id=>'gym-active-session:'+id;
function ownSession(id,session){try{return !!session&&sessionStorage.getItem(activeKey(id))===session.id}catch{return false}}
function rememberSession(id,session){try{if(session)sessionStorage.setItem(activeKey(id),session.id);else sessionStorage.removeItem(activeKey(id))}catch{}}
function read(key){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
function write(key,value){localStorage.setItem(key,JSON.stringify(value))}
function selected(){const value=read(selectionKey);return value?.kind==='account'&&typeof value.id==='string'&&typeof value.email==='string'?value:null}
function sameSelection(a,b){return a?.kind===b?.kind&&(a?.kind!=='account'||a.id===b.id)}
function err(message,status=0){const e=new Error(message);e.status=status;return e}
async function request(path,method='GET',body){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{
  const response=await fetch('./api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Gym-Request':'1'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:controller.signal});
  let payload;try{payload=await response.json()}catch{throw err('Server indisponibil.',response.status)}
  if(!response.ok)throw err(payload.error||'Cerere nereușită.',response.status);
  return payload;
 }catch(e){if(e.status!==undefined)throw e;throw err('Conexiune indisponibilă. Serverul nu a confirmat cererea.')}
 finally{clearTimeout(timer)}
}
function download(state,ownerId,label='gym-backup'){
 const file=new Blob([JSON.stringify(accountBackup(state,ownerId),null,2)],{type:'application/json'}),url=URL.createObjectURL(file),a=document.createElement('a');
 a.href=url;a.download=label+'-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function signedOut(message=''){
 try{write(selectionKey,{kind:'signedout'})}catch{}
 if(message)try{sessionStorage.setItem('gym-auth-notice',message)}catch{}
}
function loginPage(){history.replaceState(null,'',location.pathname+'#/autentificare');location.reload()}
export function initialAccount(){
 let notice='';try{notice=sessionStorage.getItem('gym-auth-notice')||'';sessionStorage.removeItem('gym-auth-notice')}catch{}
 if(read(selectionKey)?.kind==='guest')signedOut();
 return {selection:null,envelope:null,state:null,handoff:false,notice};
}
// A local envelope from releases <=35 is used only for one-time recovery.
// It never becomes the active UI state. CAS prevents overwriting newer data.
async function recoverLegacy(selection,payload){
 const key=memberKey(selection.id),old=read(key);
 if(!old)return {payload,notice:''};
 if(old.ownerId!=null&&old.ownerId!==selection.id)return {payload,notice:'Backup vechi cu alt proprietar. Nu a fost importat.'};
 if(!old.dirty||JSON.stringify(old.state)===JSON.stringify(payload.state)){
  try{localStorage.removeItem(key)}catch{}return {payload,notice:''};
 }
 if(old.state&&old.revision===payload.revision&&!old.conflict){
  try{
   const saved=await request('state','PUT',{userId:selection.id,revision:payload.revision,state:old.state});
   try{localStorage.removeItem(key)}catch{}
   return {payload:{...payload,...saved,state:old.state},notice:''};
  }catch{}
 }
 return {payload,notice:'Există un backup vechi neconfirmat. Serverul nu a fost suprascris. Îl poți descărca din Cont.'};
}
export async function restoreAccount(){
 const initial=initialAccount(),selection=selected();
 if(!navigator.onLine)return {...initial,notice:'Conexiune necesară. Datele contului sunt disponibile numai de pe server.'};
 try{
  let payload=await request('state');
  if(!payload.user?.id||!payload.state||!Number.isSafeInteger(payload.revision))throw err('Răspuns de autentificare invalid.',401);
  if(selection&&selection.id!==payload.user.id){signedOut();return {...initial,notice:'Contul s-a schimbat. Autentifică-te din nou.'}}
  const active={kind:'account',id:payload.user.id,email:payload.user.email};
  write(selectionKey,active);
  const recovered=await recoverLegacy(active,payload);payload=recovered.payload;
  return {selection:active,envelope:{state:payload.state,revision:payload.revision},state:payload.state,handoff:!!payload.state.session&&!ownSession(active.id,payload.state.session),notice:recovered.notice||initial.notice};
 }catch(e){
  if(e.status===401||e.status===403){if(selection)signedOut();return initial}
  return {...initial,notice:'Server indisponibil. Reîncarcă pagina după reconectare.'};
 }
}
export function createAccountClient({initial,getState,applyState,report}){
 const selection=initial.selection,member=selection?.kind==='account';
 let confirmed=initial.envelope?.state??null,revision=initial.envelope?.revision??0;
 let generation=0,pendingGeneration=0,confirmedGeneration=0;
 let serial=confirmed?JSON.stringify(confirmed):null,pending=null,running=null,restoring=false,stopped=false,blocked=false,unreachable=false,needsRefresh=false,status='',recoveryDraft=null,checkingSession=null,loggingOut=false;
 function publish(text){status=text;report(text)}
 const matches=()=>member&&sameSelection(selection,selected());
 function identity(p){if(!matches()||p.user?.id!==selection.id)throw err('Contul de pe server diferă.',401)}
 const synced=p=>'Sincronizat cu serverul'+(p?.updatedAt?' · '+new Date(p.updatedAt).toLocaleTimeString('ro-RO',{hour:'2-digit',minute:'2-digit'}):'');
 function adopt(p,{handoff=!!p.state.session}={}){
  identity(p);confirmed=p.state;revision=p.revision;serial=JSON.stringify(confirmed);pending=null;needsRefresh=false;unreachable=false;
  applyState(structuredClone(confirmed),{handoff});publish(synced(p));
 }
 function invalidateSession(){
  if(!matches()||stopped&&!loggingOut)return;
  stopped=true;signedOut('Sesiunea a expirat. Conectează-te din nou.');loginPage();
 }
 function offline(){
  needsRefresh=true;unreachable=true;
  if(pending&&!running){recoveryDraft=JSON.parse(pending);pending=null}
  publish('Conexiune necesară · nicio modificare offline');
 }
 function save(state){
  if(!member)return true;
  if(!matches()){blocked=true;stopped=true;publish('Cont schimbat. Reîncarcă pagina.');return false}
  const next=JSON.stringify(state);
  if(next===(pending??serial))return !unreachable&&!needsRefresh;
  if(stopped||blocked||!navigator.onLine||unreachable||needsRefresh||restoring){
   if(next!==serial)recoveryDraft=JSON.parse(next);
   if(!navigator.onLine)offline();return false;
  }
  pending=next;pendingGeneration=++generation;
  publish('Se salvează pe server…');
  // No localStorage snapshot, no background offline replay. Only in-flight RAM.
  queueMicrotask(()=>{void flush()});return true;
 }
 async function refresh(){
  const p=await request('state');identity(p);
  const changed=needsRefresh||p.revision!==revision;
  if(changed&&!pending)adopt(p,{handoff:!!p.state.session&&(p.revision!==revision||!ownSession(selection.id,p.state.session))});
  else {needsRefresh=false;unreachable=false;if(!pending)publish(synced(p))}
  return true;
 }
 function flush(force=false,forRestore=false){
  if(!member||stopped||blocked||restoring&&!forRestore)return Promise.resolve(false);
  if(running)return running;
  if(!navigator.onLine){offline();return Promise.resolve(false)}
  running=(async()=>{
   try{
    if(!matches())throw err('Cont schimbat.',401);
    if(needsRefresh){if(pending){recoveryDraft=JSON.parse(pending);pending=null}await refresh();return false}
    if(!pending){await refresh();return true}
    while(pending){
     const sent=pending,sentGeneration=pendingGeneration;
     const payload=await request('state','PUT',{userId:selection.id,revision,state:JSON.parse(sent)});
     if(!matches())throw err('Cont schimbat.',401);
     confirmed=JSON.parse(sent);serial=sent;revision=payload.revision;confirmedGeneration=sentGeneration;unreachable=false;
     rememberSession(selection.id,confirmed.session);
     if(pendingGeneration===sentGeneration)pending=null;
     if(!navigator.onLine){offline();return !pending}
    }
    publish(synced());return true;
   }catch(e){
    if(e.status===401||e.status===403){invalidateSession();return false}
    if(pending)recoveryDraft=JSON.parse(pending);pending=null;
    needsRefresh=true;unreachable=!e.status||e.status>=500;
    publish('Se verifică serverul · cererea nu a fost confirmată');
    // The failed edit is never replayed on top of a newer server revision.
    // On ambiguous timeouts read the authoritative state, including any commit.
    if(navigator.onLine){
     try{await refresh();publish('Server actualizat · ultima cerere nu a fost confirmată. Verifică datele.');return false}catch{}
    }
    publish('Server indisponibil · modificarea nu a fost confirmată');
    return false;
   }
  })().finally(()=>{running=null;if(pending&&!needsRefresh&&!stopped&&navigator.onLine)queueMicrotask(()=>void flush())});
  return running;
 }
 async function commit(state){
  if(!save(state))return false;
  const goal=pending?pendingGeneration:confirmedGeneration;
  while(confirmedGeneration<goal){
   if(!await flush())return false;
   if(!pending&&confirmedGeneration<goal)return false;
  }
  return !needsRefresh&&confirmedGeneration>=goal;
 }
 async function login({email,password,invite,signup}){
  const payload=await request('auth/'+(signup?'signup':'login'),'POST',{email,password,invite});
  write(selectionKey,{kind:'account',id:payload.user.id,email:payload.user.email});
  history.replaceState(null,'',location.pathname+'#/acasa');location.reload();
 }
 function verifySession(){
  if(!member||stopped||loggingOut||!navigator.onLine)return Promise.resolve(false);
  if(checkingSession)return checkingSession;
  checkingSession=(async()=>{try{const p=await request('auth/session');identity(p);return true}catch(e){if(e.status===401||e.status===403)invalidateSession();return false}})().finally(()=>{checkingSession=null});
  return checkingSession;
 }
 async function logout(){
  if(!member)return;
  if(blocked||!matches()||restoring||loggingOut)throw err('Reîncarcă pagina înainte de deconectare.');
  loggingOut=true;
  try{
   if(running)await running;
   if(pending||needsRefresh){if(!await flush(true))throw err('Verifică serverul înainte de deconectare.')}
   stopped=true;await request('auth/logout','POST',{userId:selection.id});
   rememberSession(selection.id,null);signedOut();loginPage();
  }catch(e){stopped=false;loggingOut=false;throw e}
 }
 async function restore(file){
  if(!member||blocked||restoring||!navigator.onLine)throw err('Conexiune necesară pentru restaurare.');
  if(!isRestorableEmpty(getState()))throw err('Restaurarea este permisă doar într-un profil gol.');
  if(!file||file.size>MAX_BACKUP_FILE)throw err('Fișier invalid sau prea mare.');
  restoring=true;
  try{
   if(running)await running;
   if(pending&&!await flush(false,true))throw err('Serverul nu a confirmat profilul gol.');
   const raw=await file.text(),state=parseBackup(raw,selection.id),owner=backupOwner(raw),p=await request('state');identity(p);
   if(!isRestorableEmpty(p.state)||!isRestorableEmpty(getState()))throw err('Restaurarea este permisă doar într-un profil gol.');
   if(!confirm((owner===null?'Acest backup vechi nu identifică proprietarul. Confirmă că datele sunt exclusiv ale tale.\n\n':'')+'Restaurezi '+state.history.length+' sesiuni, '+state.programs.length+' programe și '+state.measurements.length+' măsurători?'))return false;
   const saved=await request('state','PUT',{userId:selection.id,revision:p.revision,state});
   adopt({...p,...saved,state},{handoff:false});return true;
  }finally{restoring=false}
 }
 async function exportServer(){
  if(pending&&!await flush())throw err('Serverul nu a confirmat modificările.');
  const p=await request('state');identity(p);download(p.state,selection.id)
 }
 function exportRecovery(){
  const old=read(memberKey(selection.id)),state=recoveryDraft??(old?.dirty&&(!old.ownerId||old.ownerId===selection.id)?old.state:null);
  if(!state)throw err('Nu există un backup vechi neconfirmat.');
  download(state,selection.id,'gym-recuperare-neconfirmata');
 }
 function start(){
  if(!member){window.addEventListener('online',()=>{if(selected())location.reload()});return}
  window.addEventListener('storage',e=>{if(e.key===selectionKey&&!matches()){stopped=true;blocked=true;location.reload()}});
  const update=()=>{if(!stopped&&!restoring)void flush()};
  window.addEventListener('pageshow',e=>{if(e.persisted)update()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
  window.addEventListener('online',()=>{needsRefresh=true;publish('Se verifică serverul…');update()});
  window.addEventListener('offline',offline);
  setInterval(update,5000);
  publish(synced());update();
 }
 return {selection,member,save,commit,start,flush,login,logout,verifySession,restore,markHandoffDone:()=>rememberSession(selection.id,getState().session),
  exportLocal:exportServer,exportRecovery,get hasRecovery(){return !!recoveryDraft||!!(member&&read(memberKey(selection.id))?.dirty)},
  get status(){return status},get dirty(){return !!pending||!!running&&!!pending},
  get conflict(){return false},get blocked(){return blocked},get unreachable(){return unreachable||needsRefresh},
  get available(){return !!member&&navigator.onLine&&!blocked&&!unreachable&&!needsRefresh&&!stopped}};
}
