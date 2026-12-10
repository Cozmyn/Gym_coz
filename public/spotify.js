// Optional personal Spotify Connect remote, using public-client Authorization Code + PKCE.
// No Spotify client secret, music content, or tokens in the Gym database.
const AUTH='https://accounts.spotify.com',API='https://api.spotify.com/v1',SCOPE='user-read-currently-playing user-modify-playback-state';
const BASE='gym-spotify-v1:';
export const validClientId=v=>typeof v==='string'&&/^[a-f0-9]{32}$/i.test(v);
const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
export function generateVerifier(){return b64url(crypto.getRandomValues(new Uint8Array(48)))}
export async function challenge(verifier){return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))))}
export function authorizationUrl(clientId,redirectUri,state,codeChallenge){if(!validClientId(clientId))throw Error('Client ID Spotify invalid.');const params=new URLSearchParams({client_id:clientId,response_type:'code',redirect_uri:redirectUri,scope:SCOPE,state,code_challenge_method:'S256',code_challenge:codeChallenge});return AUTH+'/authorize?'+params}
function explanation(status){return status===401?'Reconectează Spotify.':status===403?'Este necesar Spotify Premium, acces autorizat și un dispozitiv compatibil.':status===404||status===204?'Deschide Spotify pe telefon și pornește o melodie.':status===429?'Spotify limitează temporar comenzile. Încearcă mai târziu.':'Spotify indisponibil. Încearcă din nou.'}
export function createSpotify({profile,canConnect,notify,update,request=fetch,store=sessionStorage,place=location,online=()=>navigator.onLine,replaceUrl=value=>history.replaceState(null,'',value)}){
 const key=BASE+(profile?.kind==='account'?profile.id:'guest'),read=()=>{try{return JSON.parse(store.getItem(key))||{}}catch{return {}}};let local=profile?read():{},busy=false,playing=null;
 const redirect=place.origin+'/';const save=()=>{try{store.setItem(key,JSON.stringify(local))}catch{throw Error('Stocarea sesiunii Spotify este indisponibilă.')}};
 const render=()=>update({connected:!!local.token,playing,busy,clientId:local.clientId||''});
 const disconnect=()=>{local={clientId:local.clientId};try{save()}catch{}playing=null;render()};
 async function tokenForm(params){
  const res=await request(AUTH+'/api/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params),signal:AbortSignal.timeout(10000)});
  if(!res.ok)throw Error('Autorizarea Spotify a eșuat ('+res.status+').');
  const data=await res.json();if(typeof data.access_token!=='string'||!Number.isFinite(data.expires_in)||data.expires_in<=0)throw Error('Răspuns Spotify invalid.');
  local.token=data.access_token;local.refresh=data.refresh_token||local.refresh||null;local.expires=Date.now()+data.expires_in*1000;save();return local.token;
 }
 async function ensureToken(){if(local.token&&local.expires>Date.now()+30000)return local.token;if(!local.refresh){disconnect();throw Error('Reconectează Spotify.')}return tokenForm({grant_type:'refresh_token',refresh_token:local.refresh,client_id:local.clientId})}
 async function player(path,method='GET'){
  const token=await ensureToken(),res=await request(API+'/me/player/'+path,{method,headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(10000),cache:'no-store'});
  if(res.status===401){disconnect();throw Error(explanation(401))}if(!res.ok)throw Error(explanation(res.status));return res;
 }
 async function refresh(){if(!local.token||!online())return;try{const res=await player('currently-playing');playing=res.status===204?null:!!(await res.json()).is_playing}catch{playing=null}render()}
 async function connect(clientId){
  if(!profile||!canConnect())throw Error('Conectează Spotify înainte de antrenament, din Acasă.');
  if(!validClientId(clientId))throw Error('Introdu Client ID-ul din Spotify Developer Dashboard.');
  if(!online())throw Error('Conectarea Spotify necesită internet.');
  const verifier=generateVerifier(),state=generateVerifier();local={clientId,oauth:{state,verifier,createdAt:Date.now(),redirect}};save();
  const url=authorizationUrl(clientId,redirect,state,await challenge(verifier));place.assign(url);
 }
 async function handleCallback(){
  const url=new URL(place.href);if(!url.searchParams.has('state')||!url.searchParams.has('code')&&!url.searchParams.has('error'))return;
  const state=url.searchParams.get('state'),code=url.searchParams.get('code'),error=url.searchParams.get('error'),pending=local.oauth;
  for(const name of ['state','code','error','error_description'])url.searchParams.delete(name);
  replaceUrl(url.pathname+url.search+url.hash);
  if(!profile||!pending||state!==pending.state||Date.now()-pending.createdAt>600000||pending.redirect!==redirect){notify('Autorizare Spotify expirată sau invalidă. Reconectează-te.');return}
  delete local.oauth;save();if(error||!code){notify('Conectarea Spotify a fost anulată.');return}
  busy=true;render();try{await tokenForm({client_id:local.clientId,grant_type:'authorization_code',code,redirect_uri:redirect,code_verifier:pending.verifier});notify('Spotify conectat. Pornește muzica pe telefon.');await refresh()}catch(e){disconnect();notify(e.message)}finally{busy=false;render()}
 }
 async function toggle(){
  if(!local.token||busy)return false;
  if(!online()){notify('Comenzile Spotify necesită internet.');return false}
  busy=true;render();try{const res=await player('currently-playing');if(res.status===204)throw Error(explanation(204));const state=await res.json(),isPlaying=!!state.is_playing;await player(isPlaying?'pause':'play','PUT');playing=!isPlaying;notify(isPlaying?'Spotify · pauză':'Spotify · redare');return true}catch(e){playing=null;notify(e.message||'Spotify indisponibil.');return false}finally{busy=false;render()}
 }
 async function next(){
  if(!local.token||busy)return false;
  if(!online()){notify('Comenzile Spotify necesită internet.');return false}
  busy=true;render();
  try{await player('next','POST');notify('Spotify · următoarea melodie');await refresh();return true}
  catch(e){playing=null;notify(e.message||'Spotify indisponibil.');return false}
  finally{busy=false;render()}
 }
 render();return {connect,handleCallback,toggle,next,refresh,disconnect,get connected(){return !!local.token},get clientId(){return local.clientId||''}};
}
