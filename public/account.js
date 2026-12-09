const selectionKey='gym-selected-v2',guestKey='gym-command-v1',memberKey=id=>'gym-account-v2:'+id;
function read(key){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
function write(key,value){localStorage.setItem(key,JSON.stringify(value))}
function selected(){const value=read(selectionKey);return value?.kind==='guest'||value?.kind==='account'&&typeof value.id==='string'&&typeof value.email==='string'?value:null}
function sameSelection(a,b){return a?.kind===b?.kind&&(a?.kind!=='account'||a.id===b.id)}
function hasLocal(s){return !!(s?.session||s?.history?.length||s?.programs?.length||s?.measurements?.length||Object.keys(s?.configs||{}).length)}
function isEmpty(s){return !s?.session&&!s?.history?.length&&!s?.programs?.length&&!s?.measurements?.length}
function err(message,status=0){const e=new Error(message);e.status=status;return e}
async function request(path,method='GET',body){let response;try{response=await fetch('./api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','X-Gym-Request':'1'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(12000)})}catch{throw err('Conexiune indisponibilă. Datele locale rămân salvate.')}
 let payload;try{payload=await response.json()}catch{throw err('Server indisponibil.',response.status)}
 if(!response.ok)throw err(payload.error||'Cerere nereușită.',response.status);return payload}
function download(state,label='gym-backup'){const file=new Blob([JSON.stringify({schemaVersion:2,exportedAt:new Date().toISOString(),state},null,2)],{type:'application/json'}),url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=label+'-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
export function initialAccount(){
 let selection=selected();
 // Preserve stage-one data in its original local-only profile.
 if(!selection&&!read(selectionKey)&&hasLocal(read(guestKey))){selection={kind:'guest'};try{write(selectionKey,selection)}catch{}}
 const envelope=selection?.kind==='account'?read(memberKey(selection.id)):null;
 return {selection,envelope,state:selection?.kind==='account'?envelope?.state:selection?.kind==='guest'?read(guestKey):null,handoff:!!envelope?.handoff};
}
export function createAccountClient({initial,getState,applyState,report,canAdopt}){
 const selection=initial.selection;let envelope=initial.envelope,serial=initial.state?JSON.stringify(initial.state):null,running=false,scheduled=null,status='',conflict=!!envelope?.conflict,remote=null,stopped=false,blocked=false,storageOK=true;
 const member=selection?.kind==='account';
 function publish(text){status=text;report(text)}
 function persistEnvelope(){try{if(member)write(memberKey(selection.id),envelope);storageOK=true;return true}catch{storageOK=false;publish('Stocare locală indisponibilă — nu închide aplicația.');return false}}
 function save(state){
  const next=JSON.stringify(state);
  if(blocked){try{write('gym-recovery-v2:'+selection.id,state)}catch{}publish('Altă filă activă · exportă copia locală și reîncarcă pagina.');return false}
  if(!member){try{if(selection?.kind==='guest')write(guestKey,state);storageOK=true;publish(selection?'Doar local · fără cont':'');return true}catch{storageOK=false;publish('Stocare locală indisponibilă');return false}}
  if(!envelope)envelope={state,revision:0,dirty:true,conflict:false,handoff:false};
  if(next!==serial){envelope={...envelope,state:JSON.parse(next),dirty:true};serial=next;if(!conflict)publish('Salvat local · sincronizare în așteptare')}
  const ok=persistEnvelope();if(ok&&envelope.dirty&&!conflict)schedule();return ok;
 }
 function schedule(delay=600){if(stopped||!member||conflict)return;clearTimeout(scheduled);scheduled=setTimeout(()=>{scheduled=null;flush()},delay)}
 function markHandoffDone(){if(member&&envelope){envelope.handoff=false;persistEnvelope()}}
 function adopt(payload){
  if(payload.user?.id!==selection.id)throw err('Contul de pe server diferă. Reconectează-te.',401);
  envelope={state:payload.state,revision:payload.revision,dirty:false,conflict:false,handoff:!!payload.state.session};serial=JSON.stringify(payload.state);conflict=false;remote=null;
  if(!persistEnvelope())return false;
  applyState(payload.state,{handoff:envelope.handoff});publish('Sincronizat · '+new Date(payload.updatedAt||Date.now()).toLocaleTimeString('ro-RO',{hour:'2-digit',minute:'2-digit'}));return true;
 }
 async function flush(){
  if(!member||stopped||running||!envelope)return false;
  if(!sameSelection(selection,selected())){stopped=true;blocked=true;publish('Contul a fost schimbat în altă filă. Reîncarcă pagina.');return false}
  if(!navigator.onLine){publish('Offline · salvat local');return false}
  if(conflict){publish('Conflict de sincronizare · copia locală păstrată');return false}
  running=true;
  try{
   if(envelope.dirty){
    if(!storageOK)return false;
    const sent=serial,body=JSON.parse(sent),base=envelope.revision;
    const payload=await request('state','PUT',{userId:selection.id,revision:base,state:body});
    envelope={...envelope,revision:payload.revision,dirty:serial!==sent,conflict:false};
    if(!persistEnvelope())return false;
    publish(envelope.dirty?'Salvat local · sincronizare în așteptare':'Sincronizat · '+new Date(payload.updatedAt||Date.now()).toLocaleTimeString('ro-RO',{hour:'2-digit',minute:'2-digit'}));
   }else if(canAdopt()){
    const revision=envelope.revision,payload=await request('state');
    if(payload.user?.id!==selection.id)throw err('Contul serverului diferă. Reconectează-te.',401);
    if(!envelope.dirty&&envelope.revision===revision&&canAdopt()&&payload.revision!==revision)adopt(payload);
    else publish(envelope.dirty?'Salvat local · sincronizare în așteptare':'Sincronizat');
   }else publish('Salvat local · cont conectat');
   return !envelope.dirty;
  }catch(e){
   if(e.status===409){conflict=true;envelope.conflict=true;persistEnvelope();publish('Conflict de sincronizare · nicio dată nu a fost suprascrisă')}
   else if(e.status===401)publish('Sesiune expirată · reconectează-te din Cont');
   else if(e.status===400||e.status===413){publish('Datele locale sunt păstrate, dar serverul le-a respins: '+e.message)}
   else publish('Server indisponibil · salvat local');
   return false;
  }finally{running=false;if(envelope?.dirty&&!conflict&&navigator.onLine&&!stopped)schedule(5000)}
 }
 async function login({email,password,invite,signup,importGuest}){
  const payload=await request('auth/'+(signup?'signup':'login'),'POST',{email,password,invite});
  const id=payload.user.id,existing=read(memberKey(id)),guest=read(guestKey);
  let next;
  if(existing?.dirty){next=existing;next.conflict=existing.revision!==payload.revision||!!existing.conflict}
  else if(importGuest&&isEmpty(payload.state)&&hasLocal(guest)){
   next={state:guest,revision:payload.revision,dirty:true,conflict:false,handoff:false};
  }else next={state:payload.state,revision:payload.revision,dirty:false,conflict:false,handoff:!!payload.state.session};
  // Explicit opt-in; the guest copy is not deleted. Never merge across account identities.
  write(memberKey(id),next);write(selectionKey,{kind:'account',id,email:payload.user.email});location.reload();
 }
 function guest(){if(member)throw err('Deconectează contul înainte de modul local.');write(selectionKey,{kind:'guest'});location.reload()}
 async function logout(){
  if(!member){write(selectionKey,{kind:'signedout'});location.reload();return}
  if(blocked)throw err('Altă filă activă. Reîncarcă pagina.');if(running)throw err('Sincronizarea este în curs. Încearcă din nou după terminare.');
  stopped=true;clearTimeout(scheduled);
  try{
   if(envelope?.dirty||conflict){stopped=false;const ok=await flush();stopped=true;if(!ok||envelope.dirty||conflict)throw err('Există date nesincronizate. Sincronizează sau rezolvă conflictul înainte de deconectare.')}
   await request('auth/logout','POST',{userId:selection.id});
   localStorage.removeItem(memberKey(selection.id));write(selectionKey,{kind:'signedout'});location.reload();
  }catch(e){stopped=false;throw e}
 }
 async function inspectConflict(){if(!member)throw err('Cont necesar.');if(running)throw err('Sincronizarea este în curs.');const p=await request('state');if(p.user?.id!==selection.id)throw err('Alt cont conectat. Reconectează-te.',401);remote=p;return p}
 async function resolve(choice,expected){
  if(!member||!remote||remote.revision!==expected||running)throw err('Reîncarcă versiunile înainte de rezolvare.');
  if(getState().session||remote.state.session)throw err('Încheie sesiunea activă înainte de rezolvarea manuală sau exportă copia locală și reia de pe dispozitivul inițial.');
  if(choice==='remote'){const latest=await inspectConflict();if(latest.revision!==expected)throw err('Serverul s-a schimbat. Verifică din nou.');download(getState(),'gym-local-conflict');adopt(latest);return}
  if(choice==='local'){
   download(remote.state,'gym-server-conflict');
   const sent=JSON.stringify(getState());const payload=await request('state','PUT',{userId:selection.id,revision:expected,state:JSON.parse(sent)});
   envelope={...envelope,state:JSON.parse(serial),revision:payload.revision,dirty:serial!==sent,conflict:false,handoff:false};conflict=false;remote=null;persistEnvelope();publish('Sincronizat');if(envelope.dirty)schedule();return
  }
  throw err('Opțiune invalidă.')
 }
 function start(){
  if(!selection){publish('');return}
  if(!member){publish('Doar local · fără cont');return}
  if(conflict)publish('Conflict de sincronizare · copia locală păstrată');else{publish(navigator.onLine?'Cont conectat · verificare sincronizare':'Offline · salvat local');schedule(50)}
  window.addEventListener('online',()=>{publish('Reconectat · sincronizare');schedule(30)});
  window.addEventListener('offline',()=>publish('Offline · salvat local'));
  window.addEventListener('storage',e=>{if(e.key===selectionKey&&!sameSelection(selection,selected())){stopped=true;publish('Contul a fost schimbat în altă filă. Reîncarcă pagina.')}else if(e.key===memberKey(selection.id)){stopped=true;blocked=true;publish('Cont deschis în altă filă. Reîncarcă pagina înainte de sincronizare.')}});
  setInterval(()=>{if(!running&&!conflict&&!stopped)flush()},30000);
 }
 return {selection,member,save,start,flush,login,guest,logout,inspectConflict,resolve,markHandoffDone,exportLocal:()=>download(getState()),exportGuest:()=>download(read(guestKey)||getState(),'gym-local'),get status(){return status},get dirty(){return !!envelope?.dirty},get conflict(){return conflict}};
}
