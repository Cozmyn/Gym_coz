import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createPool} from '../src/database.js';
import {grantAdmin} from '../src/profiles.js';
const origin='http://localhost:3000',browser=await chromium.launch(),pool=createPool();
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const errors=[];const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
const email='integrity-ui-'+randomUUID()+'@test.invalid',password='browser-password-2026';
await context.addInitScript(()=>{window.__verificationFixes=0;Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition(success){window.__verificationFixes++;success({coords:{latitude:50.123456,longitude:8.123456,accuracy:10},timestamp:Date.now()})},watchPosition(){throw Error('Sport GPS must remain disabled')},clearWatch(){}}})});
try{
 await page.goto(origin);await page.locator('#signupMode').click();await page.locator('#accountEmail').fill(email);await page.locator('#accountPassword').fill(password);await page.locator('#accountInvite').fill(process.env.SIGNUP_TOKEN);await page.locator('#accountSubmit').click();await page.locator('#home').waitFor({state:'visible'});
 const userId=await page.evaluate(()=>JSON.parse(localStorage.getItem('gym-selected-v2')).id);
 await page.locator('#homeAccount').click();await page.locator('#accountProfile').waitFor({state:'visible'});assert.equal(await page.locator('#accountIntegrity').isVisible(),false);await page.locator('#accountBack').click();
 await page.locator('#homeSettings').click();assert.equal(await page.locator('#pref_integrity_location').isChecked(),false);assert.equal(await page.locator('#pref_gps').isChecked(),false);await page.locator('#pref_integrity_location').check();await page.locator('#dialogSave').click();
 await page.locator('#openSports').click();await page.waitForFunction(()=>!document.querySelector('#sportStart').disabled);await page.locator('#sportType').selectOption('run');assert.equal(await page.locator('#sportGps').isChecked(),false);await page.locator('#sportStart').click();await page.waitForFunction(()=>window.__verificationFixes===1);await page.waitForTimeout(1200);await page.locator('#sportFinish').click();await page.locator('#sportReview').waitFor({state:'visible'});await page.locator('#sportReviewDistance').fill('0.005');await page.locator('#sportReviewSave').click();
 // Retain the exact ID returned by the successful evidence check. Do not issue
 // a second list request and assume its first element is still available.
 const evidence=await page.waitForFunction(async expectedUser=>{
  const response=await fetch('./api/sports',{cache:'no-store'});if(!response.ok)return false;
  const r=await response.json();if(r.userId!==expectedUser||!r.rows?.length)return false;
  const id=r.rows[0].id;if(typeof id!=='string'||!id)return false;
  const result=await fetch('./api/integrity?kind=sport&id='+encodeURIComponent(id),{cache:'no-store'});if(!result.ok)return false;
  const p=await result.json();return p.userId===expectedUser&&p.id===id&&p.evidence?.locationCount===2&&p.evidence.liveStart&&p.evidence.liveFinish?id:false;
 },userId,{timeout:20000,polling:250});
 const activityId=await evidence.jsonValue();await evidence.dispose();
 assert.match(activityId,/^[a-zA-Z0-9_-]{1,80}$/);
 await page.locator('#sportHistoryList').getByRole('button',{name:'Detalii',exact:true}).first().click();await page.locator('#sportDetailIntegrity').click();await page.locator('#integrityReport').waitFor({state:'visible'});assert.match(await page.locator('#integrityReport').innerText(),/Marcaje online disponibile/);assert.match(await page.locator('#integrityReport').innerText(),/50\.123/);await page.locator('#dialog').evaluate(d=>d.close());
 await page.locator('#sportBack').click();await page.locator('#homeAccount').click();await page.locator('#integrityLocationClear').click();await page.waitForFunction(()=>document.querySelector('#accountError').textContent.includes('au fost șterse'));const p=await page.evaluate(async id=>{const r=await fetch('./api/integrity?kind=sport&id='+encodeURIComponent(id),{cache:'no-store'});return {status:r.status,body:await r.json()}},activityId);assert.equal(p.status,200);assert.equal(p.body.id,activityId);assert.equal(p.body.locations.length,0);
 // A different administrator is required. Test the actual access-controlled UI.
 const adminEmail='integrity-admin-'+randomUUID()+'@test.invalid';
 const signup=await fetch(origin+'/api/auth/signup',{method:'POST',headers:{origin,'content-type':'application/json','x-gym-request':'1'},body:JSON.stringify({email:adminEmail,password,invite:process.env.SIGNUP_TOKEN})});assert.equal(signup.status,201);await grantAdmin(pool,adminEmail);
 const adminContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),admin=await adminContext.newPage();admin.on('pageerror',e=>errors.push(e.message));
 await admin.goto(origin);await admin.locator('#accountEmail').fill(adminEmail);await admin.locator('#accountPassword').fill(password);await admin.locator('#accountSubmit').click();await admin.locator('#home').waitFor({state:'visible'});await admin.locator('#homeAccount').click();await admin.locator('#accountIntegrity').waitFor({state:'visible'});await admin.locator('#accountIntegrity').click();await admin.locator('#integrityAdminList').waitFor({state:'visible'});
 const card=()=>admin.locator('#integrityAdminList .panel').filter({hasText:email});
 for(let n=0;n<10&&!await card().count();n++){const next=admin.locator('#integrityAdminList').getByRole('button',{name:'Următor →'});if(!await next.count())break;await next.click();await admin.locator('#integrityAdminList').waitFor({state:'visible'})}
 assert.equal(await card().count(),1);await card().getByRole('button',{name:'Analizează',exact:true}).click();await admin.locator('#integrityReport').waitFor({state:'visible'});await admin.locator('#integrityReport textarea').fill('Activitate analizată în test.');await admin.getByRole('button',{name:'Acceptă pentru concurs',exact:true}).click();await admin.waitForFunction(()=>document.querySelector('#integrityReport')?.textContent.includes('Acceptată pentru concurs'));await admin.screenshot({path:'integrity-admin.png',fullPage:true});
 const final=await page.evaluate(async id=>{const r=await fetch('./api/integrity?kind=sport&id='+encodeURIComponent(id),{cache:'no-store'});return {status:r.status,body:await r.json()}},activityId);assert.equal(final.status,200);assert.equal(final.body.id,activityId);assert.equal(final.body.status,'approved');assert.equal(final.body.eligibleForCompetition,true);assert.deepEqual(errors,[]);
 console.log('Integrity UI: opt-in separate from sports GPS, private endpoints, deletion, admin access and manual review passed.');
}finally{await pool.end();await browser.close()}
