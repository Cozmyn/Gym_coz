// Spotify's browser Authorization Code + PKCE flow.
// Global application identity comes only from the same-origin server.
// User authorization stays in the browser session, separate from Gym's data.
const AUTH='https://accounts.spotify.com',API='https://api.spotify.com/v1';
const SCOPE='user-read-playback-state user-modify-playback-state',BASE='gym-spotify-v2:';
export const validClientId=v=>typeof v==='string'&&/^[a-f0-9]{32}$/i.test(v);
const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
export function generateVerifier(){return b64url(crypto.getRandomValues(new Uint8Array(48)))}
export async function challenge(verifier){return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))))}
export function authorizationUrl(clientId,redirectUri,state,codeChallenge){if(!validClientId(clientId))throw Error('Client ID Spotify invalid.');const params=new URLSearchParams({client_id:clientId,response_type:'code',redirect_uri:redirectUri,scope:SCOPE,state,code_challenge_method:'S256',code_challenge:codeChallenge});return AUTH+'/authorize?'+params}
function explanation(status){return status===401?'Autorizarea Spotify a expirat. Reconectează Spotify.':status===403?'Acces Spotify refuzat (403). Verifică Premium, User Management și permisiunile aplicației.':status===404||status===204?'Deschide Spotify pe telefon și pornește o melodie.':status===429?'Spotify limitează temporar comenzile. Încearcă mai târziu.':'Spotify indisponibil ('+status+'). Încearcă din nou.'}
export function createSpotify({profile,canConnect,notify,update,request=fetch,store=sessionStorage,place=location,online=()=>navigator.onLine,replaceUrl=value=>history.replaceState(null,'',value),configuration=null}){
 const suffix=profile?.kind==='account'?profile.id:'guest',key=BASE+suffix,redirect=place.origin+'/';
 const read=()=>{try{return JSON.parse(store.getItem(key))||{}}catch{return {}}};
 let conf={status:'loading',clientId:'',redirectUri:redirect},local={},busy=false,playing=null,feedback='',error=false,blockedUntil=0;
 const connected=()=>conf.status==='configured'&&!!profile&&typeof local.token==='string'&&local.token.length>0;
 const save=()=>{try{store.setItem(key,JSON.stringify(local))}catch{throw Error('Stocarea sesiunii Spotify este indisponibilă. Folosește același browser.') }};
 const render=()=>update({status:conf.status,redirectUri:redirect,connected:connected(),playing,busy,feedback,error});
 const say=(value,isError=false)=>{feedback=value;error=isError;notify(value,isError);render()};
 function clearAuth(){local={clientId:conf.clientId,redirectUri:redirect};playing=null;try{store.removeItem(key)}catch{try{save()}catch{}}}
 function configure(value){
  if(busy)return false;
  const previous=conf.clientId;
  const valid=value?.status==='configured'&&validClientId(value.clientId)&&value.redirectUri===redirect;
  conf=valid?{status:'configured',clientId:value.clientId,redirectUri:redirect}:{status:['loading','missing','invalid','unavailable'].includes(value?.status)?value.status:'invalid',clientId:'',redirectUri:redirect};
  local={};playing=null;blockedUntil=0;feedback='';error=false;
  if(valid&&profile){
   const saved=read();
   if(saved.clientId===conf.clientId&&saved.redirectUri===redirect)local=saved;
   else if(saved.clientId){clearAuth()}
   // The old release used a different scope and per-user client ID. Reauthorize once.
   try{store.removeItem?.('gym-spotify-v1:'+suffix)}catch{}
  }
  if(previous&&valid&&previous!==conf.clientId)feedback='Configurația Spotify s-a schimbat. Reconectează contul.';
  render();return valid;
 }
 function disconnect(){if(busy)return false;clearAuth();say('Spotify deconectat pe acest dispozitiv.');return true}
 function allowed(){if(!online())throw Error('Comenzile Spotify necesită internet.');if(Date.now()<blockedUntil)throw Error('Spotify limitează temporar comenzile. Încearcă mai târziu.')}
 async function rateLimit(res){let quota=false;try{quota=(await res.json()).error?.reason==='QUOTA_EXCEEDED'}catch{}const raw=res.headers?.get?.('Retry-After'),seconds=raw&&Number(raw);blockedUntil=Date.now()+1000*(Number.isFinite(seconds)&&seconds>0?seconds:quota?600:60);throw Error(quota?'Limita de utilizare Spotify a fost atinsă. Încearcă mai târziu.':explanation(429))}
 async function tokenForm(params){
  allowed();const res=await request(AUTH+'/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params),signal:AbortSignal.timeout(10000),cache:'no-store'});
  if(res.status===429)return rateLimit(res);
  if(!res.ok){if(res.status===400||res.status===401){clearAuth();throw Error('Autorizarea Spotify nu mai este validă ('+res.status+'). Reconectează Spotify.')}throw Error('Autorizarea Spotify a eșuat ('+res.status+').')}
  const data=await res.json();if(typeof data.access_token!=='string'||!Number.isFinite(data.expires_in)||data.expires_in<=0)throw Error('Răspuns Spotify invalid.');
  local.token=data.access_token;local.refresh=data.refresh_token||local.refresh||null;local.expires=Date.now()+data.expires_in*1000;save();return local.token;
 }
 async function ensureToken(){if(local.token&&local.expires>Date.now()+30000)return local.token;if(!local.refresh){clearAuth();throw Error('Reconectează Spotify.')}return tokenForm({grant_type:'refresh_token',refresh_token:local.refresh,client_id:conf.clientId})}
 async function player(path='',method='GET'){
  allowed();const token=await ensureToken(),res=await request(API+'/me/player'+(path?'/'+path:''),{method,headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000),cache:'no-store'});
  if(res.status===429)return rateLimit(res);
  if(res.status===401){clearAuth();throw Error(explanation(401))}if(!res.ok)throw Error(explanation(res.status));return res;
 }
 async function readPlayback(){
  const res=await player();if(res.status===204){playing=null;return null}
  const state=await res.json();if(typeof state.is_playing!=='boolean')throw Error('Starea redării Spotify este indisponibilă.');
  playing=state.is_playing;return state;
 }
 async function run(fn){if(busy)return false;busy=true;render();try{return await fn()}catch(e){say(e instanceof TypeError?'Conexiunea cu Spotify a eșuat. Verifică internetul și încearcă din nou.':e.message||'Spotify indisponibil.',true);return false}finally{busy=false;render()}}
 async function refresh(){if(!connected()||busy||!online()||Date.now()<blockedUntil)return false;return run(async()=>{const state=await readPlayback();if(!state)say(explanation(204));else{feedback=state.is_playing?'Spotify conectat · Redare':'Spotify conectat · Pauză';error=false;render()}return true})}
 async function connect(){
  if(!profile||!canConnect())throw Error('Sesiunea Gym trebuie salvată înainte de conectare.');
  if(conf.status!=='configured')throw Error('Configurează SPOTIFY_CLIENT_ID în .env pe server.');
  if(busy)return false;
  allowed();busy=true;render();
  try{
   const verifier=generateVerifier(),state=generateVerifier();
   local={clientId:conf.clientId,redirectUri:redirect,oauth:{state,verifier,createdAt:Date.now(),redirect}};
   save();const url=authorizationUrl(conf.clientId,redirect,state,await challenge(verifier));
   say('Se deschide pagina oficială Spotify pentru autorizare.');place.assign(url);return true;
  }catch(e){busy=false;render();throw e}
 }
 async function handleCallback(){
  const url=new URL(place.href);if(!url.searchParams.has('code')&&!url.searchParams.has('error'))return false;
  // Leave the callback intact if the runtime configuration could not be loaded.
  if(conf.status!=='configured'){say('Configurația Spotify nu este disponibilă. Reîncarcă pagina online.',true);return false}
  const state=url.searchParams.get('state'),code=url.searchParams.get('code'),denied=url.searchParams.get('error'),pending=local.oauth;
  for(const name of ['state','code','error','error_description'])url.searchParams.delete(name);
  replaceUrl(url.pathname+url.search+url.hash);
  if(!profile||!pending||!state||state!==pending.state||Date.now()-pending.createdAt>600000||pending.redirect!==redirect){say('Autorizare Spotify expirată sau invalidă. Conectează-te din aceeași filă de browser.',true);return false}
  delete local.oauth;save();
  if(denied||!code){say('Conectarea Spotify a fost anulată sau refuzată. Încearcă din nou.',true);return false}
  return run(async()=>{await tokenForm({client_id:conf.clientId,grant_type:'authorization_code',code,redirect_uri:redirect,code_verifier:pending.verifier});say('Spotify conectat. Pornește muzica pe telefon.');try{const p=await readPlayback();if(!p)say(explanation(204));else say(p.is_playing?'Spotify conectat · Redare':'Spotify conectat · Pauză')}catch(e){say(e.message||'Spotify indisponibil.',true)}return connected()});
 }
 async function toggle(){if(!connected()||busy)return false;return run(async()=>{const state=await readPlayback();if(!state)throw Error(explanation(204));const isPlaying=state.is_playing;await player(isPlaying?'pause':'play','PUT');playing=!isPlaying;say(isPlaying?'Spotify · pauză':'Spotify · redare');return true})}
 async function next(){if(!connected()||busy)return false;return run(async()=>{await player('next','POST');say('Spotify · următoarea melodie');return true})}
 if(configuration)configure(configuration);else render();
 return {configure,connect,handleCallback,toggle,next,refresh,disconnect,get connected(){return connected()},get status(){return conf.status}};
}
