import {createAccountRequest,isSelectedAccount} from './account-request.js';
import {normalizeSportPrivate,privateSportCache,privateActive} from './sport-model.js';
const DB='gym-sports-v1',TABLE='scopes';
const clone=x=>structuredClone(x);
const dateSort=(a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id);
// Old IndexedDB is opened ONLY for one-time recovery. New account data is never
// written here. A dirty old copy that cannot be migrated remains exportable.
function openLegacy(){return new Promise((resolve,reject)=>{
 if(!globalThis.indexedDB){resolve(null);return}
 const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(TABLE))r.result.createObjectStore(TABLE)};
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>resolve(null)
})}
function readLegacy(db,key){return new Promise((resolve,reject)=>{
 const r=db.transaction(TABLE,'readonly').objectStore(TABLE).get(key);r.onsuccess=()=>resolve(r.result??null);r.onerror=()=>reject(r.error)
})}
function clearLegacy(db,key,revision){return new Promise((resolve,reject)=>{
 const tx=db.transaction(TABLE,'readwrite'),os=tx.objectStore(TABLE),r=os.get(key);
 r.onsuccess=()=>{if(r.result?.revision===revision)os.delete(key)};
 tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)
})}
export function createSportStore({account,getMeasurements,onChange=()=>{},onError=()=>{}}){
 const member=!!account.member,scope=member?'account:'+account.selection.id:null,userId=member?account.selection.id:null;
 let state={active:null,activeRevision:0,rows:[],composition:[],truncated:false},ready=false,blocked=false,chain=Promise.resolve(),refreshing=null,lastError='',legacy=null;
 const notify=()=>onChange();
 const error=e=>{lastError=e?.message||String(e);onError(lastError);return e};
 const transport=createAccountRequest(account,{timeout:15000});
 const assertScope=()=>{if(!member||!isSelectedAccount(userId)||blocked){blocked=true;throw Error('Contul s-a schimbat. Reconectează-te.')}};
 async function request(path,method='GET',body){assertScope();if(!navigator.onLine)throw Error('Conexiune necesară.');return transport(path,method,body)}
 function setRemoteActive(p){state.active=p.active;state.activeRevision=p.revision}
 async function fetchRows(){
  const rows=[];let more=false;
  for(let page=0;page<20;page++){const p=await request('sports?page='+page);rows.push(...p.rows);more=p.hasMore;if(!more)break}
  state.rows=rows.sort(dateSort);state.truncated=more;
 }
 async function loadRemote(){const p=await request('sports/active');setRemoteActive(p);await fetchRows();lastError='';ready=true}
 async function recoverOld(){
  let db;try{
   db=await openLegacy();if(!db)return;
   const old=await readLegacy(db,scope);if(!old)return;
   const clean=privateSportCache(old);
   if(!clean.pending.length&&!clean.active){await clearLegacy(db,scope,old.revision);return}
   // Pending inserts are idempotent. Never replay a queued deletion on a newer
   // server record; preserve any ambiguous legacy operations for explicit export.
   const remaining=[];
   for(const p of clean.pending){
    if(p.kind==='put'){try{await request('sports','POST',{record:p.record})}catch{remaining.push(p)}}
    else remaining.push(p);
   }
   await loadRemote();
   let active=clean.active;
   if(active&&state.rows.some(r=>r.id===active.id))active=null;
   if(active&&state.active?.id===active.id)active=null;
   if(active&&!state.active){try{setRemoteActive(await request('sports/active','PUT',{revision:state.activeRevision,active:privateActive(active)}));active=null}catch{}}
   if(!remaining.length&&!active)await clearLegacy(db,scope,old.revision);
   else{legacy={pending:remaining,active};lastError='Există activități vechi neconfirmate. Exportă backupul de recuperare.';onError(lastError)}
  }catch(e){if(!ready)error(e)}finally{db?.close()}
 }
 const initialize=(async()=>{if(!member)return false;try{await loadRemote();await recoverOld();notify();return true}catch(e){error(e);notify();return false}})();
 function run(fn){
  const task=chain.then(async()=>{
   await initialize;assertScope();
   if(!navigator.onLine||!account.available)throw Error('Conexiune necesară. Modificarea nu a fost trimisă.');
   if(!ready)await loadRemote();
   try{const value=await fn();lastError='';notify();return value}
   catch(e){
    // A timed-out request may have committed; refresh instead of replaying.
    try{await loadRemote()}catch{}
    throw e;
   }
  });
  chain=task.catch(()=>{});return task.catch(e=>{error(e);notify();throw e});
 }
 function refresh(){
  if(!member)return Promise.resolve(false);if(refreshing)return refreshing;
  refreshing=run(async()=>{await loadRemote();return true}).catch(()=>false).finally(()=>{refreshing=null});return refreshing;
 }
 function setActive(value){return run(async()=>{setRemoteActive(await request('sports/active','PUT',{revision:state.activeRevision,active:privateActive(value)}));return state.active})}
 function patchActive(id,fn){return run(async()=>{
  if(state.active?.id!==id)throw Error('Sesiunea de pe server s-a schimbat.');
  const next=clone(state.active);fn(next);
  setRemoteActive(await request('sports/active','PUT',{revision:state.activeRevision,active:privateActive(next)}));
 })}
 function save(record){return run(async()=>{
  const clean=normalizeSportPrivate(record),p=await request('sports','POST',{record:clean,expectedActiveRevision:state.activeRevision});
  setRemoteActive(p.activeState);
  state.rows=[p.record,...state.rows.filter(r=>r.id!==p.record.id)].sort(dateSort);return p.record
 })}
 function remove(id){return run(async()=>{await request('sports/'+encodeURIComponent(id),'DELETE',{});state.rows=state.rows.filter(r=>r.id!==id)})}
 async function detail(id){await initialize;assertScope();return (await request('sports/'+encodeURIComponent(id))).record}
 function edit(id,expected,patch){return run(async()=>{
  const saved=(await request('sports/'+encodeURIComponent(id),'PUT',{expected,patch})).record;
  state.rows=[saved,...state.rows.filter(r=>r.id!==id)].sort(dateSort);return saved
 })}
 function loadComposition(){return run(async()=>{const p=await request('composition');state.composition=p.rows;return clone(p.rows)})}
 function saveComposition(row){return run(async()=>{const saved=(await request('composition','PUT',{record:row})).record;state.composition=[saved,...state.composition.filter(r=>r.date!==saved.date)].sort((a,b)=>b.date.localeCompare(a.date));return saved})}
 function removeComposition(date){return run(async()=>{await request('composition','DELETE',{date});state.composition=state.composition.filter(r=>r.date!==date)})}
 async function prepareLogout(){await initialize;await chain;return !state.active&&await refresh()}
 async function clearCache(){state={active:null,activeRevision:0,rows:[],composition:[],truncated:false}}
 function localExport(){return {schemaVersion:1,scope,activities:clone(state.rows),active:clone(state.active),composition:clone(state.composition),legacyRecovery:legacy?clone(legacy):undefined,note:'Date citite de pe server; eventualele activități vechi neconfirmate apar doar în legacyRecovery.'}}
 if(member){
  const update=()=>{if(!document.hidden&&navigator.onLine&&account.available)void refresh()};
  document.addEventListener('visibilitychange',update);window.addEventListener('online',update);setInterval(update,15000);
 }
 return {initialize,member,scope,setActive,patchActive,save,remove,flush:refresh,refresh,detail,edit,loadComposition,saveComposition,removeComposition,prepareLogout,clearCache,localExport,
  get ready(){return ready},get active(){return state.active},get rows(){return state.rows},get composition(){return state.composition},
  get pending(){return 0},get truncated(){return state.truncated},get blocked(){return blocked},get error(){return lastError||(legacy?'Există un backup vechi de recuperat din exportul JSON.':'')}};
}
