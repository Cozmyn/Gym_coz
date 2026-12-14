import {createAccountRequest,isSelectedAccount} from './account-request.js';
// Best-effort evidence, never a dependency of the personal workout flow.
export function createTelemetry(account){
 const user=account.member?account.selection.id:null,key='gym-integrity-v1:'+user,consentKey='gym-session-location-v2:'+user;
 let queue=[],running=null,timer=null,seen=null;
 const matches=()=>isSelectedAccount(user);
 try{if(user){const stored=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(stored))queue=stored.filter(e=>e&&Number.isFinite(e.at)&&e.at>Date.now()-7*86400000).slice(-2000)}}catch{}
 function persist(){try{if(matches()&&!queue.length)localStorage.removeItem(key)}catch{}}
 try{if(matches())localStorage.removeItem(consentKey)}catch{}
 function schedule(delay=1200){if(!user||timer!==null||!queue.length)return;timer=setTimeout(()=>{timer=null;void flush()},delay)}
 const request=createAccountRequest(account,{timeout:10000,prefix:'integrity/'});
 function flush(){if(running)return running;if(!matches()||!navigator.onLine||!queue.length)return Promise.resolve(false);
  running=(async()=>{try{while(queue.length&&matches()){const batch=queue.slice(0,40),p=await request('events','POST',{events:batch}),ids=new Set(p.accepted);if(!batch.every(e=>ids.has(e.eventId)))return false;queue=queue.filter(e=>!ids.has(e.eventId));persist()}return true}catch(e){if(e.status===400||e.status===409){queue=queue.slice(40);persist()}return false}})().finally(()=>{running=null;if(queue.length&&navigator.onLine)schedule(30000)});return running
 }
 function event(kind,activityId,type,at=Date.now(),data={}){if(!matches()||!navigator.onLine||!account.available||!activityId)return;try{queue.push({eventId:crypto.randomUUID(),kind,activityId,type,at,...data});if(queue.length>2000)queue=queue.slice(-2000);persist();schedule()}catch{}}
 function observeGym(w){if(!user||!w)return;try{
  if(seen?.id!==w.id){seen={id:w.id,phase:null,sets:new Set((w.logs||[]).map(l=>l.id))}}
  if(seen.phase!==w.phase){seen.phase=w.phase;event('gym',w.id,'phase',Date.now(),{phase:w.phase})}
  for(const l of w.logs||[]){if(!seen.sets.has(l.id)){seen.sets.add(l.id);event('gym',w.id,'set',l.confirmedAt??Date.now(),{setId:l.id})}}
 }catch{}}
 function endpoint(kind,id,type,at=Date.now()){event(kind,id,type,at);void flush()}
 if(user){window.addEventListener('online',()=>void flush());schedule(3000)}
 return {event,endpoint,observeGym,flush};
}
