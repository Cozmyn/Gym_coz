import {createTestAccount,loginTestAccount} from './fixture-accounts.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const origin='http://localhost:3000',browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
await context.addInitScript(()=>{
 let watchId=0;window.__gpsWatches=0;window.__gpsClears=0;window.__gpsCallbacks={};
 Object.defineProperty(navigator,'geolocation',{configurable:true,value:{watchPosition(success,error){window.__gpsWatches++;window.__gpsCallbacks={success,error};return ++watchId},clearWatch(){window.__gpsClears++;window.__gpsCallbacks={}}}});
});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
try{
 const user=await createTestAccount();await page.goto(origin);await loginTestAccount(page,user);
 await page.locator('#openSports').click();await page.locator('#sportStart').waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('#sportStart').disabled);
 assert.equal(await page.locator('#sportGps').isChecked(),false);
 await page.locator('#sportType').selectOption('run');await page.locator('#sportManual').click();await page.locator('#sportReviewMinutes').fill('32');await page.locator('#sportReviewPause').fill('3');await page.locator('#sportReviewDistance').fill('5.2');await page.locator('#sportReviewKcal').fill('350');await page.locator('#sportReviewApp').fill('Samsung Health');await page.locator('#sportReviewSave').click();await page.waitForFunction(()=>document.querySelector('#sportHistoryList').textContent.includes('350 kcal declarate'));
 assert.equal(await page.evaluate(()=>window.__gpsWatches),0);
 await page.locator('#sportType').selectOption('football');await page.locator('#sportManual').click();await page.locator('#sportReviewMinutes').fill('60');assert.equal(await page.locator('#sportReviewDistanceWrap').isVisible(),false);await page.locator('#sportReviewSave').click();await page.waitForFunction(()=>document.querySelector('#sportHistoryList').textContent.includes('Fotbal'));
 await page.locator('#sportType').selectOption('run');await page.locator('#sportGps').check();await page.locator('#sportStart').click();await page.waitForFunction(()=>window.__gpsWatches===1);
 await page.evaluate(()=>window.__gpsCallbacks.error({code:1}));await page.waitForFunction(()=>document.querySelector('#sportGpsState').textContent.includes('refuzată'));
 await page.locator('#sportDisableGps').click();await page.waitForTimeout(1200);
 await page.locator('#sportFinish').click();await page.locator('#sportReview').waitFor({state:'visible'});await page.locator('#sportReviewDistance').fill('1');await page.locator('#sportReviewSave').click();await page.waitForFunction(()=>document.querySelector('#sportHistoryList').textContent.includes('1 km'));
 assert.equal(await page.evaluate(()=>window.__gpsWatches),1);assert.ok(await page.evaluate(()=>window.__gpsClears)>=1);
 await page.locator('#sportBack').click();await page.locator('#homeSettings').click();assert.equal(await page.locator('#pref_gps').isChecked(),false);await page.locator('#dialogSave').click();
 await page.locator('#openAnalytics').click();assert.match(await page.locator('#combinedActivityKpis').innerText(),/350/);assert.match(await page.locator('#sportBreakdown').innerText(),/Fotbal/);
 await page.locator('[data-nav=Jurnal]').click();await page.locator('#journalAll').click();assert.match(await page.locator('#journalSportsList').innerText(),/Fotbal/);
 await page.locator('#journalOpenSports').click();await page.locator('#sportType').selectOption('run');await page.locator('#sportGps').check();await page.locator('#sportStart').click();await page.waitForFunction(()=>window.__gpsWatches===2);
 await page.evaluate(()=>window.__gpsCallbacks.success({coords:{latitude:50,longitude:8,accuracy:5},timestamp:Date.now()}));await page.waitForFunction(()=>!document.querySelector('#sportLiveRoute').hidden);
 await page.waitForTimeout(4200);await page.evaluate(()=>window.__gpsCallbacks.success({coords:{latitude:50.0001,longitude:8,accuracy:5},timestamp:Date.now()}));await page.waitForFunction(()=>document.querySelector('#sportLiveDistance').textContent.includes('km GPS'));
 await page.locator('#sportFinish').click();await page.locator('#sportReview').waitFor({state:'visible'});await page.screenshot({path:'sports-review.png',fullPage:true});
 // Explicitly remove the stored route while keeping the activity.
 await page.locator('#sportReviewClearRoute').click();await page.locator('#sportReviewDistance').fill('0.2');await page.locator('#sportReviewSave').click();await page.waitForFunction(()=>document.querySelector('#sportHistoryList').textContent.includes('0,2 km'));
 await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await page.reload();await page.locator('#sports').waitFor({state:'visible'});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);await page.waitForFunction(()=>!document.querySelector('#sportManual').disabled);await page.locator('#sportType').selectOption('swim');await page.locator('#sportManual').click();await page.locator('#sportReviewMinutes').fill('30');await page.locator('#sportReviewPool').fill('25');await page.locator('#sportReviewLaps').fill('40');await page.locator('#sportReviewSave').click();await page.waitForFunction(()=>document.querySelector('#sportHistoryList').textContent.includes('Înot'));assert.match(await page.locator('#sportHistoryList').innerText(),/1 km/);
 await page.locator('#sportBack').click();await page.locator('[data-program=A]').click();await page.locator('#live').waitFor({state:'visible'});assert.deepEqual(errors,[]);
 console.log('Standalone sports: manual, external kcal, opt-in GPS, denial, route, settings, offline and gym regression passed.');
}finally{await browser.close()}
