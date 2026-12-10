import test from 'node:test';
import assert from 'node:assert/strict';
import {generateVerifier,challenge,authorizationUrl,createSpotify} from '../public/spotify.js';
import {config} from '../src/config.js';
const clientId='0123456789abcdef0123456789abcdef',origin='https://gym.example.invalid',redirect=origin+'/',configuration={status:'configured',clientId,redirectUri:redirect};
function storage(){const mem=new Map();return {mem,store:{getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)}}}
test('global public config: optional, valid ID only, exact redirect, no secrets',()=>{
 const env={APP_ORIGIN:origin,NODE_ENV:'production',SIGNUP_TOKEN:'x'.repeat(32),DB_PASSWORD:'private-password',SPOTIFY_CLIENT_SECRET:'never-return-this'};
 assert.deepEqual(config(env).spotify,{status:'missing',clientId:'',redirectUri:redirect});
 assert.deepEqual(config({...env,SPOTIFY_CLIENT_ID:'not-an-id'}).spotify,{status:'invalid',clientId:'',redirectUri:redirect});
 assert.deepEqual(config({...env,SPOTIFY_CLIENT_ID:' '+clientId+' '}).spotify,configuration);
});
test('PKCE S256 and least-privilege playback scopes',async()=>{
 assert.equal(await challenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');assert.match(generateVerifier(),/^[a-zA-Z0-9_-]{64}$/);
 const u=new URL(authorizationUrl(clientId,redirect,'csrf-state','challenge'));assert.equal(u.origin,'https://accounts.spotify.com');assert.equal(u.searchParams.get('redirect_uri'),redirect);assert.equal(u.searchParams.get('state'),'csrf-state');assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert.equal(u.searchParams.get('scope'),'user-read-playback-state user-modify-playback-state');assert.throws(()=>authorizationUrl('secret',redirect,'s','c'));
});
test('global config, OAuth consent, state verification, pause/resume, next, refresh, disconnect and profile isolation',async()=>{
 const {mem,store}=storage(),place={origin,href:redirect,assign(url){this.href=url}},profile={kind:'account',id:'user-one'};
 let active=true,playing=true,online=true,available=true,notice='',ui,requests=[],refreshes=0;
 const request=async(url,opts)=>{requests.push([url,opts.method]);if(url.includes('/api/token')){assert.equal(opts.body.get('client_id'),clientId);if(opts.body.get('grant_type')==='authorization_code'){assert.equal(opts.body.get('code'),'oauth-code');assert.ok(opts.body.get('code_verifier'))}else{assert.equal(opts.body.get('refresh_token'),'test-refresh');refreshes++}return {ok:true,status:200,json:async()=>({access_token:'test-access',refresh_token:'test-refresh',expires_in:3600})}}assert.equal(opts.headers.Authorization,'Bearer test-access');if(!available)return {ok:false,status:404};if(url.endsWith('/me/player'))return {ok:true,status:200,json:async()=>({is_playing:playing})};if(url.endsWith('/next'))assert.equal(opts.method,'POST');else playing=url.endsWith('/play');return {ok:true,status:204}};
 const create=(p=profile,c=configuration)=>createSpotify({profile:p,canConnect:()=>active,notify:x=>notice=x,update:x=>ui=x,request,store,place,online:()=>online,replaceUrl:value=>place.href=origin+value,configuration:c});
 let music=create(profile,{status:'missing'});assert.equal(music.connected,false);await assert.rejects(music.connect(),/SPOTIFY_CLIENT_ID/);
 music.configure(configuration);assert.equal(ui.status,'configured');await music.connect();const oauth=new URL(place.href);assert.equal(oauth.origin,'https://accounts.spotify.com');assert.equal(oauth.searchParams.get('client_id'),clientId);const state=oauth.searchParams.get('state');
 place.href=redirect+'?code=oauth-code&state=wrong';music=create();assert.equal(await music.handleCallback(),false);assert.equal(music.connected,false);assert.equal(requests.length,0);
 place.href=redirect+'?code=oauth-code&state='+state;music=create();assert.ok(await music.handleCallback());assert.equal(music.connected,true);assert.equal(ui.playing,true);assert.equal(place.href,redirect);assert.ok(await music.toggle());assert.equal(playing,false);assert.ok(await music.toggle());assert.equal(playing,true);assert.ok(await music.next());assert.ok(requests.some(([url,method])=>url==='https://api.spotify.com/v1/me/player/next'&&method==='POST'));
 const key='gym-spotify-v2:user-one',record=JSON.parse(mem.get(key));record.expires=Date.now()-1;store.setItem(key,JSON.stringify(record));music=create();assert.ok(await music.refresh());assert.equal(refreshes,1);
 assert.equal(create({kind:'account',id:'user-two'}).connected,false);
 available=false;assert.equal(await music.next(),false);assert.match(notice,/Deschide Spotify/);online=false;const requestCount=requests.length;assert.equal(await music.next(),false);assert.equal(requests.length,requestCount);assert.match(notice,/internet/);music.disconnect();assert.equal(music.connected,false);assert.equal(ui.connected,false);assert.ok(!mem.has(key));active=false;await assert.rejects(music.connect(),/salvată/);
});
test('next is serialized, rate-limited without retry, config changes invalidate tokens',async()=>{
 const {mem,store}=storage(),key='gym-spotify-v2:guest';mem.set(key,JSON.stringify({clientId,redirectUri:redirect,token:'token',expires:Date.now()+3600000}));
 let release,count=0,notices=[],fail=false;
 const request=async(url,opts)=>{if(url.endsWith('/next')){count++;assert.equal(opts.method,'POST');if(fail)return {ok:false,status:429,headers:{get:()=> '120'},json:async()=>({error:{reason:'QUOTA_EXCEEDED'}})};await new Promise(r=>release=r);return {ok:true,status:204}}return {ok:true,status:200,json:async()=>({is_playing:true})}};
 const music=createSpotify({profile:{kind:'guest'},canConnect:()=>true,notify:x=>notices.push(x),update:()=>{},request,store,place:{origin,href:redirect},online:()=>true,configuration});
 const first=music.next();assert.equal(await music.next(),false);assert.equal(await music.toggle(),false);assert.equal(count,1);release();assert.equal(await first,true);fail=true;assert.equal(await music.next(),false);assert.equal(count,2);assert.match(notices.at(-1),/Limita/);assert.equal(await music.next(),false);assert.equal(count,2);
 music.configure({...configuration,clientId:'fedcba9876543210fedcba9876543210'});assert.equal(music.connected,false);assert.ok(!mem.has(key));
});
