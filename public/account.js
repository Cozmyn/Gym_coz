import {isRestorableEmpty,parseBackup,backupOwner,accountBackup,MAX_BACKUP_FILE} from './backup.js';
import {SELECTION_KEY as selectionKey} from './account-request.js';
const memberKey=id=>'gym-account-v2:'+id;
function read(key){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
function write(key,value){localStorage.setItem(key,JSON.stringify(value))}
function selected(){const value=read(selectionKey);return value?.kind==='account'&&typeof value.id==='string'&&typeof value.email==='string'?value:null}
function sameSelection(a,b){return a?.kind===b?.kind&&(a?.kind!=='account'||a.id===b.id)}
function err(message,status=0){const e=new Error(message);e.status=status;return e}
async function request(path,method='GET',body){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);try{const response=await fetch('./api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Gym-Request':'1'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:controller.signal});let payload;try{payload=await response.json()}catch{throw err('Server indisponibil.',response.status)}if(!response.ok)throw err(payload.error||'Cerere nereușită.',response.status);return payload}catch(e){if(e.status!==undefined)throw e;throw err('Conexiune indisponibilă. Datele locale rămân salvate.')}finally{clearTimeout(timer)}}
function download(state,ownerId,label='gym-backup'){const file=new Blob([JSON.stringify(accountBackup(state,ownerId),null,2)],{type:'application/json'}),url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=label+'-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function signedOut(message=''){
 // Preserve account envelopes and former local profiles for explicit recovery.
 try{write(selectionKey,{kind:'signedout'})}catch{}
 if(message)try{sessionStorage.setItem('gym-auth-notice',message)}catch{}
}
function loginPage(){history.replaceState(null,'',location.pathname+'#/autentificare');location.reload()}
export function initialAccount(){
 const selection=selected(),envelope=selection?read(memberKey(selection.id)):null;
 if(read(selectionKey)?.kind==='guest')signedOut();
 let notice='';try{notice=sessionStorage.getItem('gym-auth-notice')||'';sessionStorage.removeItem('gym-auth-notice')}catch{}
 if(selection&&envelope?.ownerId!=null&&envelope.ownerId!==selection.id){signedOut();return {selection:null,envelope:null,state:null,handoff:false,notice:'Copia locală nu aparține contului selectat. Datele au fost păstrate.'}}
 if(!selection||!envelope?.state||!Number.isSafeInteger(envelope.revision))return {selection:null,envelope:null,state:null,handoff:false,notice};
 return {selection,envelope,state:envelope.state,handoff:!!envelope.handoff,notice};
}
// Online, confirm the cached identity before displaying private views. An
// unavailable connection is not the same as a rejected session: a previously
// signed-in device can still use its account's saved data offline.
export async function restoreAccount(){
 const initial=initialAccount();
 if(!initial.selection||!navigator.onLine)return initial;
 try{
  const p=await request('auth/session');
  if(p.user?.id!==initial.selection.id||!sameSelection(initial.selection,selected()))throw err('Contul de pe server diferă.',401);
 }catch(e){
  if(e.status===401||e.status===403){
   if(sameSelection(initial.selection,selected()))signedOut('Sesiunea nu mai este valabilă. Conectează-te din nou. Datele locale au fost păstrate.');
   return initialAccount();
  }
 }
 return initial;
}
export function createAccountClient({initial,getState,applyState,report,canAdopt}){
 const selection=initial.selection;let envelope=initial.envelope,serial=initial.state?JSON.stringify(initial.state):null,running=false,runningDone=null,restoring=false,scheduled=null,status='',conflict=!!envelope?.conflict,remote=null,stopped=false,blocked=false,storageOK=true,lastStored=initial.envelope?JSON.stringify(initial.envelope):null,retryAt=0,failures=0,suspended=0,checkingSession=null,loggingOut=false,unreachable=false;
 const member=selection?.kind==='account';
 function publish(text){status=text;report(text)}
 function persistEnvelope(){if(blocked||member&&!sameSelection(selection,selected())){blocked=true;stopped=true;publish('Altă filă activă · exportă copia locală și reîncarcă pagina.');return false}try{if(member){envelope.ownerId=selection.id;const next=JSON.stringify(envelope);if(next!==lastStored||!storageOK){localStorage.setItem(memberKey(selection.id),next);lastStored=next}}storageOK=true;return true}catch{storageOK=false;publish('Stocare locală indisponibilă — nu închide aplicația.');return false}}
 function save(state){
  const next=JSON.stringify(state);
  if(!selection)return true;
  if(!sameSelection(selection,selected())){blocked=true;stopped=true}
  if(blocked){try{if(next!==serial){localStorage.setItem('gym-recovery-v2:'+(selection.id||'guest'),next);serial=next}}catch{}publish('Altă filă activă · exportă copia locală și reîncarcă pagina.');return false}
  if(!member)return false;
  if(!envelope)envelope={state,revision:0,dirty:true,conflict:false,handoff:false};
  if(next!==serial){envelope={...envelope,state:JSON.parse(next),dirty:true};serial=next;if(suspended===400||suspended===413){suspended=0;retryAt=0}if(!conflict&&!suspended)publish('Salvat local · sincronizare în așteptare')}
  const ok=persistEnvelope();if(ok&&envelope.dirty&&!conflict)schedule();return ok;
 }
 function schedule(delay=600){if(stopped||restoring||!member||conflict||suspended)return;clearTimeout(scheduled);scheduled=setTimeout(()=>{scheduled=null;flush()},Math.max(delay,retryAt-Date.now()))}
 function markHandoffDone(){if(member&&envelope&&!blocked){envelope.handoff=false;persistEnvelope()}}
 function adopt(payload){
  if(payload.user?.id!==selection.id)throw err('Contul de pe server diferă. Reconectează-te.',401);
  envelope={state:payload.state,revision:payload.revision,dirty:false,conflict:false,handoff:!!payload.state.session};serial=JSON.stringify(payload.state);conflict=false;remote=null;
  if(!persistEnvelope())return false;
  applyState(payload.state,{handoff:envelope.handoff});publish('Sincronizat · '+new Date(payload.updatedAt||Date.now()).toLocaleTimeString('ro-RO',{hour:'2-digit',minute:'2-digit'}));return true;
 }
 async function flush(force=false,forRestore=false){
  if(!member||stopped||running||restoring&&!forRestore||!envelope||(!force&&(suspended||Date.now()<retryAt)))return false;
  if(force){suspended=0;retryAt=0}
  if(!sameSelection(selection,selected())){stopped=true;blocked=true;publish('Contul a fost schimbat în altă filă. Reîncarcă pagina.');return false}
  if(!navigator.onLine){publish('Offline · salvat local');return false}
  if(conflict){publish('Conflict de sincronizare · copia locală păstrată');return false}
  running=true;let finishRun;runningDone=new Promise(resolve=>{finishRun=resolve});
  try{
   if(envelope.dirty){
    if(!storageOK)return false;
    const sent=serial,body=JSON.parse(sent),base=envelope.revision;
    const payload=await request('state','PUT',{userId:selection.id,revision:base,state:body});unreachable=false;
    if(blocked||!sameSelection(selection,selected()))return false;
    envelope={...envelope,revision:payload.revision,dirty:serial!==sent,conflict:false};
    if(!persistEnvelope())return false;
    publish(envelope.dirty?'Salvat local · sincronizare în așteptare':'Sincronizat · '+new Date(payload.updatedAt||Date.now()).toLocaleTimeString('ro-RO',{hour:'2-digit',minute:'2-digit'}));
   }else if(canAdopt()){
    const revision=envelope.revision,payload=await request('state');unreachable=false;
    if(payload.user?.id!==selection.id)throw err('Contul serverului diferă. Reconectează-te.',401);
    if(!blocked&&sameSelection(selection,selected())&&!envelope.dirty&&envelope.revision===revision&&canAdopt()&&payload.revision!==revision)adopt(payload);
    else publish(envelope.dirty?'Salvat local · sincronizare în așteptare':'Sincronizat');
   }else publish(unreachable?'Server indisponibil · salvat local':'Salvat local · cont conectat');
   failures=0;retryAt=0;suspended=0;return !envelope.dirty;
  }catch(e){
   if(blocked||!sameSelection(selection,selected()))return false;
   if(e.status===409){conflict=true;envelope.conflict=true;persistEnvelope();publish('Conflict de sincronizare · nicio dată nu a fost suprascrisă')}
   else if(e.status===401){invalidateSession()}
   else if(e.status===400||e.status===413){suspended=e.status;publish('Datele locale sunt păstrate, dar serverul le-a respins: '+e.message)}
   else{if(!e.status||e.status>=500)unreachable=true;failures++;retryAt=Date.now()+Math.min(120000,5000*2**Math.min(5,failures-1));publish('Server indisponibil · salvat local')}
   return false;
  }finally{running=false;runningDone=null;finishRun();if(envelope?.dirty&&!conflict&&navigator.onLine&&!stopped&&!suspended)schedule(5000)}
 }
 async function login({email,password,invite,signup}){
  const payload=await request('auth/'+(signup?'signup':'login'),'POST',{email,password,invite});
  const id=payload.user.id,existing=read(memberKey(id));
  if(existing?.ownerId!=null&&existing.ownerId!==id)throw err('Copia locală are alt proprietar. Datele au fost păstrate.');
  let next;
  if(existing?.dirty){next=existing;next.conflict=existing.revision!==payload.revision||!!existing.conflict}
  else next={state:payload.state,revision:payload.revision,dirty:false,conflict:false,handoff:!!payload.state.session};
  // Only restore the authenticated account's own snapshot. Never read or
  // import the former anonymous device profile into any account.
  next.ownerId=id;
  write(memberKey(id),next);write(selectionKey,{kind:'account',id,email:payload.user.email});history.replaceState(null,'',location.pathname+'#/acasa');location.reload();
 }
 function invalidateSession(){
  if(!member||stopped&&!loggingOut||!sameSelection(selection,selected()))return;
  stopped=true;suspended=401;clearTimeout(scheduled);
  signedOut('Sesiunea a expirat sau a fost revocată. Conectează-te din nou; datele locale sunt păstrate.');
  loginPage();
 }
 function verifySession(){
  if(!member||stopped||loggingOut||!navigator.onLine)return Promise.resolve(false);
  if(checkingSession)return checkingSession;
  checkingSession=(async()=>{try{const p=await request('auth/session');if(!sameSelection(selection,selected()))return false;if(p.user?.id!==selection.id){invalidateSession();return false}unreachable=false;return true}catch(e){if(e.status===401||e.status===403)invalidateSession();else if(!e.status||e.status>=500)unreachable=true;return false}})().finally(()=>{checkingSession=null});
  return checkingSession;
 }
 async function logout(){
  if(!member)return;
  if(blocked||!sameSelection(selection,selected()))throw err('Altă filă activă. Reîncarcă pagina.');if(restoring||loggingOut)throw err('Restaurarea sau deconectarea este în curs.');
  loggingOut=true;stopped=true;clearTimeout(scheduled);
  try{
   if(runningDone)await runningDone;
   if(!sameSelection(selection,selected()))throw err('Contul activ s-a schimbat.');
   if(envelope?.dirty||conflict){stopped=false;const ok=await flush();stopped=true;if(!ok||envelope.dirty||conflict)throw err('Există date nesincronizate. Sincronizează sau rezolvă conflictul înainte de deconectare.')}
   await request('auth/logout','POST',{userId:selection.id});
   localStorage.removeItem(memberKey(selection.id));signedOut();loginPage();
  }catch(e){stopped=false;loggingOut=false;if(envelope?.dirty&&!conflict)schedule();throw e}
 }
 async function inspectConflict(){if(!member)throw err('Cont necesar.');if(running||restoring)throw err('Sincronizarea sau restaurarea este în curs.');const p=await request('state');if(p.user?.id!==selection.id)throw err('Alt cont conectat. Reconectează-te.',401);remote=p;return p}
 async function resolve(choice,expected){
  if(!member||blocked||!remote||remote.revision!==expected||running||restoring)throw err('Reîncarcă versiunile înainte de rezolvare.');
  if(getState().session||remote.state.session)throw err('Încheie sesiunea activă înainte de rezolvarea manuală sau exportă copia locală și reia de pe dispozitivul inițial.');
  if(choice==='remote'){const latest=await inspectConflict();if(latest.revision!==expected)throw err('Serverul s-a schimbat. Verifică din nou.');download(getState(),selection.id,'gym-local-conflict');adopt(latest);return}
  if(choice==='local'){
   download(remote.state,selection.id,'gym-server-conflict');
   const sent=JSON.stringify(getState());const payload=await request('state','PUT',{userId:selection.id,revision:expected,state:JSON.parse(sent)});
   envelope={...envelope,state:JSON.parse(serial),revision:payload.revision,dirty:serial!==sent,conflict:false,handoff:false};conflict=false;remote=null;persistEnvelope();publish('Sincronizat');if(envelope.dirty)schedule();return
  }
  throw err('Opțiune invalidă.')
 }
 async function restore(file){
  // Reserve restoration before any await. Finish an already-running sync, but
  // do not let polling or visibility events start another sync during restore.
  const checkEmpty=()=>{if(!selection||blocked||conflict||!sameSelection(selection,selected())||!isRestorableEmpty(getState()))throw err('Restaurarea este permisă doar într-un profil gol, fără sesiune activă sau conflict.')};
  if(restoring)throw err('O restaurare este deja în curs.');checkEmpty();
  if(!file||file.size>MAX_BACKUP_FILE)throw err('Fișier invalid sau prea mare.');
  restoring=true;clearTimeout(scheduled);scheduled=null;
  try{
   if(runningDone)await runningDone;
   checkEmpty();
   const raw=await file.text(),state=parseBackup(raw,selection.id),owner=backupOwner(raw);
   checkEmpty();
   if(member){
    if(!navigator.onLine)throw err('Conectează-te la internet pentru a verifica dacă și contul de pe server este gol.');
    // Flush a pending normalization of an otherwise empty local snapshot using
    // the existing compare-and-swap revision; a conflict cannot overwrite remote data.
    if(envelope.dirty&&!await flush(false,true))throw err('Sincronizează profilul gol înainte de restaurare. Datele au rămas neschimbate.');
    checkEmpty();
    const payload=await request('state');
    if(payload.user?.id!==selection.id||!isRestorableEmpty(payload.state)||payload.revision!==envelope.revision||envelope.dirty)throw err('Contul serverului nu este gol sau sincronizat. Nu a fost înlocuită nicio dată.');
   }
   checkEmpty();
   const legacyNotice=owner===null?'Acest backup vechi nu identifică proprietarul. Confirmă că datele sunt exclusiv ale tale.\n\n':'';
   if(!confirm(legacyNotice+'Restaurezi '+state.history.length+' sesiuni, '+state.programs.length+' programe și '+state.measurements.length+' măsurători în acest profil gol?'))return false;
   if(!save(state))throw err('Nu s-a putut salva local backupul. Verifică spațiul disponibil.');
   applyState(state,{handoff:false});return true;
  }finally{restoring=false;if(member&&envelope?.dirty&&!conflict&&!stopped&&!suspended)schedule()}
 }
 function start(){
  if(!selection){publish('');return}
  window.addEventListener('storage',e=>{
   if(e.key===selectionKey&&!sameSelection(selection,selected())){stopped=true;blocked=true;location.reload();return}
   if(e.key===memberKey(selection.id)){stopped=true;blocked=true;publish('Altă filă activă · exportă copia locală și reîncarcă pagina.')}
  });
  window.addEventListener('pageshow',e=>{if(e.persisted){if(!sameSelection(selection,selected()))location.reload();else void verifySession()}});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void verifySession()});
  if(conflict)publish('Conflict de sincronizare · copia locală păstrată');else{publish(navigator.onLine?'Cont conectat · verificare sincronizare':'Offline · salvat local');schedule(50)}
  window.addEventListener('online',()=>{retryAt=0;void verifySession();if(!suspended){publish('Reconectat · sincronizare');schedule(30)}});
  window.addEventListener('offline',()=>publish('Offline · salvat local'));
  setInterval(()=>{if(!stopped){if(conflict||!canAdopt())void verifySession();if(!running&&!conflict)flush()}},30000);
 }
 return {selection,member,save,start,flush,login,logout,verifySession,inspectConflict,resolve,restore,markHandoffDone,exportLocal:()=>{if(member&&sameSelection(selection,selected()))download(getState(),selection.id)},get status(){return status},get dirty(){return !!envelope?.dirty},get conflict(){return conflict},get blocked(){return blocked},get unreachable(){return unreachable}};
}
