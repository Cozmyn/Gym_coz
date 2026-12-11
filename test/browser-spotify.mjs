import {createTestAccount,loginTestAccount} from './fixture-accounts.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {challenge} from '../public/spotify.js';
const origin='http://localhost:3000',clientId=process.env.SPOTIFY_CLIENT_ID,redirect=origin+'/';
assert.ok(clientId);
const endpoint=await fetch(origin+'/api/spotify-config');
assert.equal(endpoint.status,200);assert.equal(endpoint.headers.get('cache-control'),'no-store');assert.deepEqual(await endpoint.json(),{status:'configured',clientId,redirectUri:redirect});assert.equal((await fetch(origin+'/api/spotify-config',{method:'POST'})).status,405);
const browser=await chromium.launch(),context=await browser.newContext({viewport:{width:411,height:960},deviceScaleFactor:2.625,isMobile:true,hasTouch:true,serviceWorkers:'block'}),page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
let playing=false,skipCount=0,tokenCount=0,denied=true,oauthState,codeChallenge,device=true,configFailures=0;
const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, PUT, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Cache-Control':'no-store'};
await page.route(/^https:\/\/accounts\.spotify\.com\/authorize\?/,async route=>{
 const u=new URL(route.request().url());assert.equal(u.searchParams.get('client_id'),clientId);assert.equal(u.searchParams.get('redirect_uri'),redirect);assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert.equal(u.searchParams.get('scope'),'user-read-playback-state user-modify-playback-state');oauthState=u.searchParams.get('state');codeChallenge=u.searchParams.get('code_challenge');assert.ok(oauthState);assert.ok(codeChallenge);
 const p=new URLSearchParams(denied?{error:'access_denied',state:oauthState}:{code:'mock-code',state:oauthState});
 await route.fulfill({status:302,headers:{Location:redirect+'?'+p}});
});
await page.route('https://accounts.spotify.com/api/token',async route=>{
 if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
 const b=new URLSearchParams(route.request().postData());assert.equal(b.get('client_id'),clientId);assert.equal(b.get('grant_type'),'authorization_code');assert.equal(b.get('code'),'mock-code');assert.equal(b.get('redirect_uri'),redirect);assert.equal(await challenge(b.get('code_verifier')),codeChallenge);assert.equal(b.has('client_secret'),false);tokenCount++;
 await route.fulfill({status:200,headers:cors,json:{access_token:'mock-access',refresh_token:'mock-refresh',expires_in:3600}});
});
await page.route(/^https:\/\/api\.spotify\.com\/v1\/me\/player(?:\/|$)/,async route=>{
 const req=route.request(),u=new URL(req.url());
 if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
 assert.equal(req.headers().authorization,'Bearer mock-access');
 if(u.pathname.endsWith('/me/player'))return device?route.fulfill({status:200,headers:cors,json:{is_playing:playing}}):route.fulfill({status:204,headers:cors});
 if(u.pathname.endsWith('/next')){assert.equal(req.method(),'POST');skipCount++}else{assert.equal(req.method(),'PUT');playing=u.pathname.endsWith('/play')}
 return route.fulfill({status:204,headers:cors});
});
try{
 // Exercise a failed configuration GET on the authenticated page, then recover using
 // the real server endpoint. Do not mock a valid config or bypass authorization.
 await page.route(origin+'/api/spotify-config',async route=>{
  const selected=await page.evaluate(()=>{try{return JSON.parse(localStorage.getItem('gym-selected-v2'))?.kind==='account'}catch{return false}}).catch(()=>false);
  if(selected&&configFailures===0){configFailures++;return route.fulfill({status:503,headers:{'Cache-Control':'no-store'},json:{error:'Temporary test outage'}})}
  await route.continue()
 });
 const user=await createTestAccount();await page.goto(origin);await loginTestAccount(page,user);
 await page.locator('#homeSpotify').click();
 try{await page.waitForFunction(()=>document.querySelector('#spotifyConnect')&&!document.querySelector('#spotifyConnect').disabled)}catch(e){console.error('Spotify startup:',await page.evaluate(()=>({state:document.querySelector('#spotifyState')?.textContent,feedback:document.querySelector('#spotifyFeedback')?.textContent,ready:document.documentElement.dataset.gymReady,homeVisible:!document.querySelector('#home').hidden})),errors);throw e}
 assert.equal(configFailures,1);assert.equal(await page.locator('#spotifyClientId').count(),0);
 await page.screenshot({path:'spotify-setup.png',scale:'css'});
 await page.locator('#spotifyConnect').click();await page.waitForFunction(()=>document.querySelector('#spotifyFeedback')?.textContent.includes('anulată'));assert.equal(tokenCount,0);assert.equal(await page.locator('#spotifyConnect').isVisible(),true);assert.equal(page.url(),redirect+'#/acasa');
 denied=false;await page.locator('#spotifyConnect').click();await page.waitForFunction(()=>document.querySelector('#spotifyState')?.textContent.includes('Conectat'));assert.equal(tokenCount,1);assert.equal(page.url(),redirect+'#/acasa');
 await page.locator('#spotifyToggle').click();await page.waitForFunction(()=>document.querySelector('#spotifyState')?.textContent.includes('Redare'));assert.equal(playing,true);
 await page.locator('#spotifyToggle').click();await page.waitForFunction(()=>document.querySelector('#spotifyState')?.textContent.includes('Pauză'));assert.equal(playing,false);
 await page.locator('#spotifyNextDialog').click();await page.waitForFunction(()=>document.querySelector('#spotifyFeedback')?.textContent.includes('următoarea melodie'));assert.equal(skipCount,1);
 await page.locator('#closeDialog').click();await page.locator('[data-program=A]').click();await page.locator('#spotifyNext').click();await page.waitForFunction(()=>!document.querySelector('#spotifyNext').disabled);assert.equal(skipCount,2);
 await page.locator('#menu').click();await page.locator('#mSpotify').click();await page.locator('#spotifyDisconnect').click();assert.ok(await page.locator('#spotifyConnect').isVisible());assert.ok(await page.locator('#spotifyConnect').isEnabled());assert.equal(await page.locator('#spotifyClientId').count(),0);
 await page.locator('#spotifyConnect').click();await page.waitForFunction(()=>document.querySelector('#spotifyState')?.textContent.includes('Conectat'));assert.equal(tokenCount,2);
 assert.ok(await page.locator('#live').isVisible());assert.equal(await page.locator('#live').getAttribute('data-phase'),'warmup-ready');
 await page.screenshot({path:'spotify-connected.png',scale:'css'});
 assert.deepEqual(errors,[]);
 console.log('Spotify global configuration, visible connection during active session, PKCE redirect/denial, playback and Next UI passed (mocked service).');
}finally{await browser.close()}
