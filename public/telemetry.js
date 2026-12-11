import {createAccountRequest,isSelectedAccount,SELECTION_KEY} from './account-request.js';
import {askLocation,requestLocation} from './location-permission.js';
// Best-effort evidence, never a dependency of the personal workout flow.
export function createTelemetry(account){
 const user=account.member?account.selection.id:null,key='gym-integrity-v1:'+user,consentKey='gym-session-location-v2:'+user;
 let queue=[],running=null,timer=null,seen=null,generation=0,locationTasks=new Set();
 const matches=()=>isSelectedAccount(user);
 try{if(user){const stored=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(stored))queue=stored.filter(e=>e&&Number.isFinite(e.at)&&e.at>Date.now()-7*86400000).slice(-2000)}}catch{}
 function persist(){try{if(matches())localStorage.setItem(key,JSON.stringify(queue))}catch{}}
 const sessionKey=(kind,id)=>kind+':'+id;
 const grants=()=>{try{return matches()?JSON.parse(localStorage.getItem(consentKey)||'{}'):{} }catch{return {}}};
 const consent=(kind,id)=>!!grants()[sessionKey(kind,id)];
 function grant(kind,id,value){try{if(!matches())return;const map=grants(),k=sessionKey(kind,id);if(value)map[k]=true;else delete map[k];localStorage.setItem(consentKey,JSON.stringify(Object.fromEntries(Object.entries(map).slice(-8))))}catch{}};
 function schedule(delay=1200){if(!user||timer!==null||!queue.length)return;timer=setTimeout(()=>{timer=null;void flush()},delay)}
 const request=createAccountRequest(account,{timeout:10000,prefix:'integrity/'});
 function flush(){if(running)return running;if(!matches()||!navigator.onLine||!queue.length)return Promise.resolve(false);
  running=(async()=>{try{while(queue.length&&matches()){const batch=queue.slice(0,40),p=await request('events','POST',{events:batch}),ids=new Set(p.accepted);if(!batch.every(e=>ids.has(e.eventId)))return false;queue=queue.filter(e=>!ids.has(e.eventId));persist()}return true}catch(e){if(e.status===400||e.status===409){queue=queue.slice(40);persist()}return false}})().finally(()=>{running=null;if(queue.length&&navigator.onLine)schedule(30000)});return running
 }
 function event(kind,activityId,type,at=Date.now(),data={}){if(!matches()||!activityId)return;try{queue.push({eventId:crypto.randomUUID(),kind,activityId,type,at,...data});if(queue.length>2000)queue=queue.slice(-2000);persist();schedule()}catch{}}
 function observeGym(w){if(!user||!w)return;try{
  if(seen?.id!==w.id){seen={id:w.id,phase:null,sets:new Set((w.logs||[]).map(l=>l.id))}}
  if(seen.phase!==w.phase){seen.phase=w.phase;event('gym',w.id,'phase',Date.now(),{phase:w.phase})}
  for(const l of w.logs||[]){if(!seen.sets.has(l.id)){seen.sets.add(l.id);event('gym',w.id,'set',l.confirmedAt??Date.now(),{setId:l.id})}}
 }catch{}}
 // Requests are initiated directly from the user's choice. A rejected
 // permission never causes another implicit prompt on the next timer tick.
 function ask(kind,track=false){return askLocation(kind,track)}
 function endpoint(kind,id,type,at=Date.now(),decision=null,onStatus=()=>{}){
  event(kind,id,type,at);void flush();
  if(type==='start'&&decision)grant(kind,id,decision.allowed);
  if(!consent(kind,id))return Promise.resolve({status:'declined'});
  const g=generation;
  const fix=decision?.fix??(navigator.onLine&&!document.hidden?requestLocation():Promise.resolve({status:'unavailable'}));
  const permission=fix.then(result=>{
   if(g!==generation||!consent(kind,id)||!matches())return {status:'declined'};
   if(result.status!=='granted'){
    if(type==='finish'||['denied','blocked'].includes(result.status))grant(kind,id,false);
    if(result.message)onStatus(result.message,true);
    return result;
   }
   return result;
  });
  const task=(async()=>{
   const result=await permission;
   if(result.status!=='granted')return result;
   const pos=result.position,c=pos.coords;
   if(navigator.onLine&&!document.hidden&&Number.isFinite(c.accuracy)&&c.accuracy<=1000){
    try{
     await flush();
     if(g===generation&&consent(kind,id))await request('location','POST',{location:{
      consent:true,kind,activityId:id,endpoint:type,lat:Math.round(c.latitude*1000)/1000,
      lon:Math.round(c.longitude*1000)/1000,accuracy:c.accuracy,at:Math.round(pos.timestamp)
     }});
    }catch{}
   }
   if(type==='finish')grant(kind,id,false);
   return result;
  })();
  locationTasks.add(task);void task.finally(()=>locationTasks.delete(task));
  return permission;
 }
 function revoke(kind,id){grant(kind,id,false)}
 async function eraseLocations(){
  generation++;try{if(matches())localStorage.removeItem(consentKey)}catch{}
  await Promise.allSettled([...locationTasks]);
  if(!matches())throw Error('Reconectează-te pentru ștergerea localizărilor.');
  return request('location','DELETE',{});
 }
 if(user){window.addEventListener('online',()=>void flush());window.addEventListener('storage',e=>{if(e.key===SELECTION_KEY||e.key===consentKey)generation++});schedule(3000)}
 return {event,endpoint,observeGym,flush,ask,revoke,eraseLocations};
}
