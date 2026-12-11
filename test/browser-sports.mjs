import {createTestAccount,loginTestAccount} from './fixture-accounts.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const origin='http://localhost:3000',browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
await context.addInitScript(()=>{
 let watchId=0;window.__gpsWatches=0;window.__gpsClears=0;window.__gpsCallbacks={};window.__gpsFixes=0;window.__denyFix=false;
 Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(success,error){window.__gpsFixes++;if(window.__denyFix)error({code:1});else success({coords:{latitude:50,longitude:8,accuracy:5},timestamp:Date.now()})},watchPosition(success,error){window.__gpsWatches++;window.__gpsCallbacks={success,error};return ++watchId},clearWatch(){window.__gpsClears++;window.__gpsCallbacks={}}}});
});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
async function openSport(name){
 await page.locator('#quickActivity').click();
 await page.getByRole('button',{name,exact:true}).click();
 await page.locator('#sports').waitFor({state:'visible'});
 await page.waitForFunction(()=>!document.querySelector('#sportStart').disabled);
}
async function home(){await page.locator('#home').waitFor({state:'visible'});assert.equal(new URL(page.url()).hash,'#/acasa')}
async function journal(){
 await page.locator('#openJournal').click();await page.locator('#journalAll').click();
 await page.locator('#journalSportsList').waitFor({state:'visible'});
}
async function homeFromJournal(){await page.locator('[data-nav=home]').click();await home()}
try{
 const user=await createTestAccount();await page.goto(origin);await loginTestAccount(page,user);
 assert.equal(await page.locator('nav #openSports').count(),0);
 await openSport('Alergare');assert.equal(await page.locator('#sportGps,#sportVerificationLocation').count(),0);
 await page.locator('#sportManual').click();await page.locator('#sportReviewMinutes').fill('32');
 await page.locator('#sportReviewPause').fill('3');await page.locator('#sportReviewDistance').fill('5.2');
 await page.locator('#sportReviewKcal').fill('350');await page.locator('#sportReviewApp').fill('Samsung Health');
 await page.locator('#sportReviewSave').click();await home();await journal();
 assert.match(await page.locator('#journalSportsList').innerText(),/350 kcal declarate/);await homeFromJournal();
 assert.equal(await page.evaluate(()=>window.__gpsWatches),0);assert.equal(await page.evaluate(()=>window.__gpsFixes),0);
 await openSport('Fotbal');await page.locator('#sportManual').click();await page.locator('#sportReviewMinutes').fill('60');
 assert.equal(await page.locator('#sportReviewDistanceWrap').isVisible(),false);
 await page.locator('#sportReviewSave').click();await home();await journal();assert.match(await page.locator('#journalSportsList').innerText(),/Fotbal/);await homeFromJournal();
 // A browser-level refusal must produce clear instructions and not start a watch.
 await page.evaluate(()=>{window.__denyFix=true});
 await openSport('Alergare');await page.locator('#sportStart').click();
 await page.waitForFunction(()=>document.querySelector('#sportFeedback').textContent.includes('setările site-ului'));
 assert.equal(await page.evaluate(()=>window.__gpsWatches),0);assert.equal(await page.evaluate(()=>window.__gpsFixes),1);
 await page.waitForTimeout(1200);await page.locator('#sportFinish').click();
 await page.locator('#sportReview').waitFor({state:'visible'});await page.locator('#sportReviewDistance').fill('1');
 await page.locator('#sportReviewSave').click();await home();await journal();assert.match(await page.locator('#journalSportsList').innerText(),/1 km/);await homeFromJournal();
 await page.locator('#homeSettings').click();assert.equal(await page.locator('#pref_gps,#pref_integrity_location').count(),0);await page.locator('#dialogSave').click();
 await page.locator('#openAnalytics').click();assert.match(await page.locator('#combinedActivityKpis').innerText(),/350/);
 assert.match(await page.locator('#sportBreakdown').innerText(),/Fotbal/);await page.locator('[data-nav=home]').click();
 await page.evaluate(()=>{window.__denyFix=false});await openSport('Alergare');await page.locator('#sportStart').click();
 await page.waitForFunction(()=>window.__gpsWatches===1);
 await page.evaluate(()=>window.__gpsCallbacks.success({coords:{latitude:50,longitude:8,accuracy:5},timestamp:Date.now()}));
 await page.waitForFunction(()=>!document.querySelector('#sportLiveRoute').hidden);
 await page.waitForTimeout(4200);
 await page.evaluate(()=>window.__gpsCallbacks.success({coords:{latitude:50.0001,longitude:8,accuracy:5},timestamp:Date.now()}));
 await page.waitForFunction(()=>document.querySelector('#sportLiveDistance').textContent.includes('km GPS'));
 await page.locator('#sportFinish').click();await page.locator('#sportReview').waitFor({state:'visible'});
 await page.screenshot({path:'sports-review.png',fullPage:true});
 await page.locator('#sportReviewClearRoute').click();await page.locator('#sportReviewDistance').fill('0.2');
 await page.locator('#sportReviewSave').click();await home();await journal();assert.match(await page.locator('#journalSportsList').innerText(),/0,2 km/);
 assert.ok(await page.evaluate(()=>window.__gpsClears)>=1);await homeFromJournal();
 // Explicit decline: no browser permission request and no tracking.
 await page.evaluate(()=>{window.__beforeFix=window.__gpsFixes});
 page.removeAllListeners('dialog');page.on('dialog',d=>d.message().startsWith('Permiți accesul la GPS')?d.dismiss():d.accept());
 await openSport('Alergare');await page.locator('#sportStart').click();await page.locator('#sportLive').waitFor({state:'visible'});
 assert.equal(await page.evaluate(()=>window.__gpsFixes),await page.evaluate(()=>window.__beforeFix));
 await page.locator('#sportCancel').click();await home();
 await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await page.reload();await home();
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);await openSport('Înot');await page.locator('#sportManual').click();
 await page.locator('#sportReviewMinutes').fill('30');await page.locator('#sportReviewPool').fill('25');
 await page.locator('#sportReviewLaps').fill('40');await page.locator('#sportReviewSave').click();await home();await journal();
 assert.match(await page.locator('#journalSportsList').innerText(),/Înot/);assert.match(await page.locator('#journalSportsList').innerText(),/1 km/);
 await homeFromJournal();await page.locator('[data-program=A]').click();await page.locator('#live').waitFor({state:'visible'});
 assert.deepEqual(errors,[]);
 console.log('Quick sports: manual, external kcal, per-session GPS permission, denial guidance, route, offline, Home return and gym regression passed.');
}finally{await browser.close()}
