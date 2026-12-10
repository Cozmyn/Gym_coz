// Best-effort evidence, never a dependency of the personal workout flow.
export function createTelemetry(account){
 const user=account.member?account.selection.id:null,key='gym-integrity-v1:'+user,consentKey='gym-integrity-location:'+user;
 let queue=[],running=null,timer=null,seen=null,generation=0,locationTasks=new Set();
 const matches=()=>{try{return !!user&&JSON.parse(localStorage.getItem('gym-selected-v2'))?.id===user}catch{return false}};
 try{if(user){const stored=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(stored))queue=stored.filter(e=>e&&Number.isFinite(e.at)&&e.at>Date.now()-7*86400000).slice(-2000)}}catch{}
 function persist(){try{if(matches())localStorage.setItem(key,JSON.stringify(queue))}catch{}}
 const consent=()=>{try{return matches()&&localStorage.getItem(consentKey)==='1'}catch{return false}};
 function schedule(delay=1200){if(!user||timer!==null||!queue.length)return;timer=setTimeout(()=>{timer=null;void flush()},delay)}
 async function request(path,method,body){if(!matches())throw Error('Cont schimbat.');const r=await fetch('./api/integrity/'+path,{method,credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json','X-Gym-Request':'1'},body:JSON.stringify({...body,userId:user})});const p=await r.json();if(!r.ok||p.userId!==user||!matches()){const e=Error(p.error||'Dovezi indisponibile.');e.status=r.status;throw e}return p}
 function flush(){if(running)return running;if(!matches()||!navigator.onLine||!queue.length)return Promise.resolve(false);
  running=(async()=>{try{while(queue.length&&matches()){const batch=queue.slice(0,40),p=await request('events','POST',{events:batch}),ids=new Set(p.accepted);if(!batch.every(e=>ids.has(e.eventId)))return false;queue=queue.filter(e=>!ids.has(e.eventId));persist()}return true}catch(e){if(e.status===400||e.status===409){queue=queue.slice(40);persist()}return false}})().finally(()=>{running=null;if(queue.length&&navigator.onLine)schedule(30000)});return running
 }
 function event(kind,activityId,type,at=Date.now(),data={}){if(!matches()||!activityId)return;try{queue.push({eventId:crypto.randomUUID(),kind,activityId,type,at,...data});if(queue.length>2000)queue=queue.slice(-2000);persist();schedule()}catch{}}
 function observeGym(w){if(!user||!w)return;try{
  if(seen?.id!==w.id){seen={id:w.id,phase:null,sets:new Set((w.logs||[]).map(l=>l.id))}}
  if(seen.phase!==w.phase){seen.phase=w.phase;event('gym',w.id,'phase',Date.now(),{phase:w.phase})}
  for(const l of w.logs||[]){if(!seen.sets.has(l.id)){seen.sets.add(l.id);event('gym',w.id,'set',l.confirmedAt??Date.now(),{setId:l.id})}}
 }catch{}}
 function capture(kind,id,endpoint){
  if(!consent()||!navigator.onLine||document.hidden||!navigator.geolocation||!globalThis.isSecureContext)return;
  const g=generation;
  try{navigator.geolocation.getCurrentPosition(pos=>{
   if(g!==generation||!consent()||!navigator.onLine)return;
   const c=pos.coords;if(!Number.isFinite(c.accuracy)||c.accuracy>1000)return;
   const task=(async()=>{try{await flush();if(g!==generation||!consent())return;await request('location','POST',{location:{consent:true,kind,activityId:id,endpoint,lat:Math.round(c.latitude*1000)/1000,lon:Math.round(c.longitude*1000)/1000,accuracy:c.accuracy,at:Math.round(pos.timestamp)}})}catch{}})();
   locationTasks.add(task);void task.finally(()=>locationTasks.delete(task));
  },()=>{},{enableHighAccuracy:false,maximumAge:0,timeout:10000})}catch{}
 }
 function endpoint(kind,id,type,at=Date.now()){event(kind,id,type,at);void flush();capture(kind,id,type)}
 function setConsent(value){generation++;try{if(matches()){if(value)localStorage.setItem(consentKey,'1');else localStorage.removeItem(consentKey)}}catch{}}
 async function eraseLocations(){setConsent(false);await Promise.allSettled([...locationTasks]);if(!matches())throw Error('Reconectează-te pentru ștergerea localizărilor.');return request('location','DELETE',{})}
 if(user){window.addEventListener('online',()=>void flush());window.addEventListener('storage',e=>{if(e.key==='gym-selected-v2'||e.key===consentKey)generation++});schedule(3000)}
 return {event,endpoint,observeGym,flush,consent,setConsent,eraseLocations};
}
