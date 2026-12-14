import {testInvitation} from './fixture-accounts.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {createPool} from '../src/database.js';
import {grantAdmin} from '../src/profiles.js';
const origin='http://localhost:3000',browser=await chromium.launch(),pool=createPool();
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const errors=[];const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
const email='integrity-ui-'+randomUUID()+'@test.invalid',password='browser-password-2026';
// The APIRequestContext shares cookies with the browser context. Poll in Node,
// awaiting each response, instead of passing an async predicate to waitForFunction.
async function getApi(path){
 const response=await context.request.get(origin+'/api/'+path,{headers:{'Cache-Control':'no-store'},timeout:5000});
 try{return {status:response.status(),body:await response.json()}}finally{await response.dispose()}
}
async function waitForEvidence(userId,activityId){
 const deadline=Date.now()+20000;let last=null;
 do{
  const result=await getApi('integrity?kind=sport&id='+encodeURIComponent(activityId));
  last=result;
  if(result.status===200){
   const p=result.body;
   assert.equal(p.userId,userId);assert.equal(p.id,activityId);
   if(p.evidence?.locationCount===0&&p.evidence.liveStart===true&&p.evidence.liveFinish===true)return p;
  }else if(result.status!==404){assert.fail('Unexpected integrity HTTP '+result.status+': '+JSON.stringify(result.body))}
  if(Date.now()>=deadline)break;
  await delay(250);
 }while(Date.now()<deadline);
 assert.fail('Timed out waiting for both online endpoints without locations: '+JSON.stringify(last));
}
await context.addInitScript(()=>{window.__verificationFixes=0;Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(success){window.__verificationFixes++;success({coords:{latitude:50.123456,longitude:8.123456,accuracy:10},timestamp:Date.now()})},watchPosition(){throw Error('Sport GPS must remain disabled')},clearWatch(){}}})});
try{
 await page.goto(origin);await page.locator('#signupMode').click();await page.locator('#accountEmail').fill(email);await page.locator('#accountPassword').fill(password);await page.locator('#accountInvite').fill(await testInvitation(email));await page.locator('#accountSubmit').click();await page.locator('#home').waitFor({state:'visible'});
 const userId=await page.evaluate(()=>JSON.parse(localStorage.getItem('gym-selected-v2')).id);
 await page.locator('#homeAccount').click();await page.locator('#accountProfile').waitFor({state:'visible'});assert.equal(await page.locator('#accountIntegrity').isVisible(),false);await page.locator('#accountBack').click();
 await page.locator('#homeSettings').click();assert.equal(await page.locator('#pref_integrity_location,#pref_gps').count(),0);await page.locator('#dialogSave').click();
 await page.locator('#quickActivity').click();await page.getByRole('button',{name:'Fotbal',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('#sportStart').disabled);assert.equal(await page.locator('#sportGps,#sportVerificationLocation').count(),0);await page.locator('#sportStart').click();await page.locator('#sportLive').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>window.__verificationFixes),0);await page.waitForTimeout(1200);await page.locator('#sportFinish').click();await page.locator('#sportReview').waitFor({state:'visible'});
 // Capture the actual successful save response, not an arbitrary list entry.
 const savedResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/sports'&&r.request().method()==='POST'&&r.status()===200,{timeout:20000});
 await page.locator('#sportReviewSave').click();
 const saved=await (await savedResponse).json();assert.equal(saved.userId,userId);
 const activityId=saved.record?.id;assert.equal(typeof activityId,'string');assert.match(activityId,/^[a-zA-Z0-9_-]{1,80}$/);
 const evidence=await waitForEvidence(userId,activityId);assert.equal(evidence.status,'recorded');assert.equal(evidence.eligibleForCompetition,true);
 const listed=await getApi('sports');assert.equal(listed.status,200);assert.equal(listed.body.userId,userId);assert.equal(listed.body.rows.length,1);assert.equal(listed.body.rows[0].id,activityId);
 await page.locator('#home').waitFor({state:'visible'});await page.locator('#openJournal').click();await page.locator('#journalAll').click();await page.locator('#journalSportsList .journal-card').first().click();await page.locator('#sportDetailIntegrity').click();await page.locator('#integrityReport').waitFor({state:'visible'});assert.match(await page.locator('#integrityReport').innerText(),/Marcaje online disponibile/);assert.doesNotMatch(await page.locator('#integrityReport').innerText(),/50\.123/);await page.locator('#dialog').evaluate(d=>d.close());
 await page.locator('[data-nav=home]').click();await page.locator('#homeAccount').click();assert.equal(await page.locator('#integrityLocationClear').count(),0);const p=await getApi('integrity?kind=sport&id='+encodeURIComponent(activityId));assert.equal(p.status,200);assert.equal(p.body.userId,userId);assert.equal(p.body.id,activityId);assert.equal(p.body.locations.length,0);
 // A different administrator is required. Test the actual access-controlled UI.
 const adminEmail='integrity-admin-'+randomUUID()+'@test.invalid';
 const signup=await fetch(origin+'/api/auth/signup',{method:'POST',headers:{origin,'content-type':'application/json','x-gym-request':'1'},body:JSON.stringify({email:adminEmail,password,invite:await testInvitation(adminEmail)})});assert.equal(signup.status,201);await grantAdmin(pool,adminEmail);
 const adminContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),admin=await adminContext.newPage();admin.on('pageerror',e=>errors.push(e.message));
 await admin.goto(origin);await admin.locator('#accountEmail').fill(adminEmail);await admin.locator('#accountPassword').fill(password);await admin.locator('#accountSubmit').click();await admin.locator('#home').waitFor({state:'visible'});await admin.locator('#homeAccount').click();await admin.locator('#accountIntegrity').waitFor({state:'visible'});await admin.locator('#accountIntegrity').click();await admin.locator('#integrityAdminList').waitFor({state:'visible'});
 const card=()=>admin.locator('#integrityAdminList .panel').filter({hasText:email});
 for(let n=0;n<10&&!await card().count();n++){const next=admin.locator('#integrityAdminList').getByRole('button',{name:'Următor →'});if(!await next.count())break;await next.click();await admin.locator('#integrityAdminList').waitFor({state:'visible'})}
 assert.equal(await card().count(),1);await card().getByRole('button',{name:'Analizează',exact:true}).click();await admin.locator('#integrityReport').waitFor({state:'visible'});await admin.locator('#integrityReport textarea').fill('Activitate analizată în test.');await admin.getByRole('button',{name:'Exclude doar din concurs',exact:true}).click();await admin.waitForFunction(()=>document.querySelector('#integrityReport')?.textContent.includes('Exclusă din concurs'));await admin.screenshot({path:'integrity-admin.png',fullPage:true});
 const final=await getApi('integrity?kind=sport&id='+encodeURIComponent(activityId));assert.equal(final.status,200);assert.equal(final.body.userId,userId);assert.equal(final.body.id,activityId);assert.equal(final.body.status,'excluded');assert.equal(final.body.eligibleForCompetition,false);assert.equal(final.body.review.note,'Activitate analizată în test.');assert.equal(final.body.review.stale,false);
 await admin.locator('#integrityReport textarea').fill('Retragere excludere în test.');await admin.getByRole('button',{name:'Retrage excluderea',exact:true}).click();
 await admin.waitForFunction(()=>document.querySelector('#integrityReport')?.textContent.includes('Marcaje online disponibile'));
 assert.equal((await getApi('integrity?kind=sport&id='+encodeURIComponent(activityId))).body.eligibleForCompetition,true);assert.deepEqual(errors,[]);
 console.log('Integrity UI: no location, automatic eligibility, admin exclusion and reset passed.');
}finally{await pool.end();await browser.close()}
