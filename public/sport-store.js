import {createAccountRequest,isSelectedAccount} from './account-request.js';
import {normalizeSport} from './sport-model.js';
import {estimateSport,weightAt} from './energy.js';
const DB='gym-sports-v1',TABLE='scopes',MAX_HISTORY=2000,MAX_PENDING=300;
const fresh=()=>({revision:0,active:null,rows:[],pending:[],routes:{},composition:[],truncated:false});
const clone=x=>structuredClone(x);
function openDb(){return new Promise((resolve,reject)=>{if(!globalThis.indexedDB){reject(Error('Stocarea activităților nu este disponibilă.'));return}const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(TABLE))r.result.createObjectStore(TABLE)};r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result);r.onblocked=()=>reject(Error('Închide celelalte file GYM.'))})}
function read(db,key){return new Promise((resolve,reject)=>{const tx=db.transaction(TABLE,'readonly'),r=tx.objectStore(TABLE).get(key);r.onsuccess=()=>resolve(r.result??fresh());r.onerror=()=>reject(r.error)})}
function write(db,key,expected,value){return new Promise((resolve,reject)=>{const tx=db.transaction(TABLE,'readwrite'),os=tx.objectStore(TABLE),r=os.get(key);let conflict=false;r.onsuccess=()=>{if((r.result?.revision??0)!==expected){conflict=true;tx.abort();return}os.put(value,key)};tx.oncomplete=()=>resolve();tx.onabort=()=>reject(Error(conflict?'Activitățile au fost modificate în altă filă. Reîncarcă pagina.':'Salvarea activității a eșuat.'));tx.onerror=()=>reject(tx.error??Error('Stocare indisponibilă.'))})}
const dateSort=(a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id);
function mergeRows(remote,pending){const map=new Map(remote.map(r=>[r.id,r]));for(const p of pending){if(p.kind==='put')map.set(p.record.id,p.summary);else map.delete(p.id)}return [...map.values()].sort(dateSort)}
export function createSportStore({account,getMeasurements,onChange=()=>{},onError=()=>{}}){
 const member=!!account.member,scope=member?'account:'+account.selection.id:null;
 const userId=member?account.selection.id:null;let db=null,state=fresh(),ready=false,blocked=false,chain=Promise.resolve(),syncing=null,refreshing=null,lastError='';
 const notify=()=>onChange();
 const error=e=>{lastError=e?.message||String(e);onError(lastError);return e};
 const selectionMatches=()=>member&&isSelectedAccount(userId);
 const assertScope=()=>{if(!scope||!selectionMatches()||blocked)throw Error('Contul sau fila activă s-a schimbat. Reîncarcă pagina.')};
 const initialize=(async()=>{if(!scope)return false;try{db=await openDb();state=await read(db,scope);ready=true;notify();return true}catch(e){error(e);return false}})();
 async function mutate(fn){
  const task=chain.then(async()=>{if(!await initialize||!db)throw Error('Stocarea locală a activităților nu este disponibilă.');assertScope();const next=clone(state);fn(next);next.revision=state.revision+1;try{await write(db,scope,state.revision,next)}catch(e){if(String(e.message).includes('altă filă'))blocked=true;throw e}state=next;lastError='';notify();return next});
  chain=task.catch(()=>{});return task.catch(e=>{throw error(e)});
 }
 const transport=createAccountRequest(account,{timeout:15000});
 async function request(path,method='GET',body){assertScope();return transport(path,method,body)}
 function summary(record){const {route,...rest}=record;return {...rest,energy:estimateSport(record,weightAt(getMeasurements(),record.date)),verification:'unverified'}}
 async function setActive(value){await mutate(n=>{n.active=clone(value)})}
 async function patchActive(id,fn){await mutate(n=>{if(n.active?.id===id)fn(n.active)})}
 async function save(record){
  const clean=normalizeSport(record),row=summary(clean);
  await mutate(n=>{if(n.rows.some(r=>r.id===row.id)||n.pending.some(p=>p.record?.id===row.id))throw Error('Activitatea este deja salvată.');if(member&&n.pending.length>=MAX_PENDING)throw Error('Prea multe activități nesincronizate. Conectează-te și sincronizează.');if(!member&&n.rows.length>=MAX_HISTORY)throw Error('Limita istoricului local. Exportă și șterge activități vechi.');n.rows=[row,...n.rows].sort(dateSort);if(member){n.pending.push({kind:'put',record:clean,summary:row})}else n.routes[row.id]=clean.route;if(n.active?.id===clean.id)n.active=null});
  if(member)void flush();return row;
 }
 async function remove(id){
  await mutate(n=>{if(!n.rows.some(r=>r.id===id))throw Error('Activitatea nu există.');if(member&&n.pending.length>=MAX_PENDING)throw Error('Sincronizează mai întâi activitățile.');n.rows=n.rows.filter(r=>r.id!==id);delete n.routes[id];if(member)n.pending.push({kind:'delete',id})});
  if(member)void flush();
 }
 async function flush(){
  if(!member)return true;if(syncing)return syncing;
  syncing=(async()=>{if(!await initialize)return false;try{while(state.pending.length){assertScope();const p=clone(state.pending[0]);let result=null;
    if(p.kind==='put'){try{result=(await request('sports','POST',{record:p.record})).record}catch(e){if(e.status!==410)throw e}}
    else{try{await request('sports/'+encodeURIComponent(p.id),'DELETE',{})}catch(e){if(e.status!==404)throw e}}
    await mutate(n=>{const head=n.pending[0];if(!head||head.kind!==p.kind||(head.record?.id??head.id)!==(p.record?.id??p.id))throw Error('Coada a fost schimbată.');n.pending.shift();if(p.kind==='put'&&result){if(!n.pending.some(x=>x.kind==='delete'&&x.id===result.id))n.rows=n.rows.map(r=>r.id===result.id?result:r)}else if(p.kind==='put'&&!result)n.rows=n.rows.filter(r=>r.id!==p.record.id)});
   }return true}catch(e){error(e);return false}})().finally(()=>{syncing=null;notify()});return syncing;
 }
 async function refresh(){
  if(!member)return true;if(refreshing)return refreshing;
  refreshing=(async()=>{if(!await initialize)return false;try{await flush();const baseline=state.revision,rows=[];let more=false;for(let page=0;page<20;page++){const p=await request('sports?page='+page);rows.push(...p.rows);more=p.hasMore;if(!more)break}
    if(state.revision!==baseline)return true;await mutate(n=>{if(n.revision===baseline){n.rows=mergeRows(rows,n.pending);n.truncated=more}});return true
   }catch(e){error(e);return false}})().finally(()=>{refreshing=null;notify()});return refreshing;
 }
 async function detail(id){
  if(!await initialize)throw Error('Stocare indisponibilă.');assertScope();const row=state.rows.find(r=>r.id===id);if(!row)throw Error('Activitatea nu există.');
  const pending=state.pending.find(p=>p.kind==='put'&&p.record.id===id);if(pending)return {...row,route:pending.record.route};
  if(!member)return {...row,route:state.routes[id]||[]};
  if(!navigator.onLine)return {...row,route:[],offlineDetail:true};
  return (await request('sports/'+encodeURIComponent(id))).record;
 }
 async function edit(id,expected,patch){
  if(!navigator.onLine)throw Error('Conectează-te pentru a corecta activitatea.');
  if(!await flush())throw Error('Sincronizează mai întâi activitățile locale.');
  const saved=(await request('sports/'+encodeURIComponent(id),'PUT',{expected,patch})).record;
  await mutate(n=>{if(n.rows.some(r=>r.id===id))n.rows=n.rows.map(r=>r.id===id?saved:r).sort(dateSort)});
  return saved;
 }
 async function loadComposition(){if(!await initialize)return [];if(member){const p=await request('composition');await mutate(n=>{n.composition=p.rows})}return clone(state.composition)}
 async function saveComposition(row){if(!await initialize)throw Error('Stocare indisponibilă.');const saved=member?(await request('composition','PUT',{record:row})).record:row;await mutate(n=>{n.composition=[saved,...n.composition.filter(r=>r.date!==saved.date)].sort((a,b)=>b.date.localeCompare(a.date))});return saved}
 async function removeComposition(date){if(member)await request('composition','DELETE',{date});await mutate(n=>{n.composition=n.composition.filter(r=>r.date!==date)})}
 async function prepareLogout(){if(!scope||!member)return true;if(!await initialize)return false;if(state.active)return false;return await flush()}
 async function clearCache(){if(!db||!member)return;await mutate(n=>{n.active=null;n.rows=[];n.pending=[];n.routes={};n.composition=[];n.truncated=false})}
 async function legacyBackup(){
  if(!member||!selectionMatches())return null;
  const legacyDb=await openDb();
  try{
   const legacy=await read(legacyDb,'guest');
   if(!selectionMatches())return null;
   if(!legacy.active&&!legacy.rows?.length&&!legacy.pending?.length&&!legacy.composition?.length)return null;
   return {schemaVersion:1,scope:'guest-legacy',activities:clone(legacy.rows||[]),pending:clone(legacy.pending||[]),localRoutes:clone(legacy.routes||{}),active:clone(legacy.active),composition:clone(legacy.composition||[]),note:'Copie veche locală; nu este sincronizată automat în cont.'};
  }finally{legacyDb.close()}
 }
 function localExport(){return {schemaVersion:1,scope,activities:clone(state.rows),pending:clone(state.pending),localRoutes:clone(state.routes),active:clone(state.active),composition:clone(state.composition),note:'Traseele deja sincronizate sunt în backupul SQL; exportul local nu le descarcă.'}}
 return {initialize,member,scope,setActive,patchActive,save,remove,flush,refresh,detail,edit,loadComposition,saveComposition,removeComposition,prepareLogout,clearCache,localExport,legacyBackup,get ready(){return ready},get active(){return state.active},get rows(){return state.rows},get composition(){return state.composition},get pending(){return state.pending.length},get truncated(){return state.truncated},get blocked(){return blocked},get error(){return lastError}};
}
