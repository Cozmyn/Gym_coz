import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {testInvitation} from './fixture-accounts.mjs';
const origin='http://localhost:3000',browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:360,height:640},isMobile:true,hasTouch:true,acceptDownloads:true});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
const ready=()=>page.locator('html[data-gym-ready=true]').waitFor({state:'attached'});
async function view(hash,id){await page.waitForURL(u=>u.hash===hash);await page.locator('#'+id).waitFor({state:'visible'})}
try{
 await page.goto(origin+'/#/jurnal');await ready();await view('#/autentificare','account');
 assert.equal(await page.locator('#accountGuest').count(),0);
 assert.equal(await page.locator('#headerAccount').isVisible(),false);
 assert.equal(await page.locator('#home').isVisible(),false);
 // A previously selected guest profile cannot unlock private views.
 const legacy=await page.evaluate(async()=>{const {emptyState}=await import('./state-validation.js');const s=emptyState();s.measurements=[{id:'legacy',date:'2026-12-01',weight:80,waist:null,chest:null,hips:null,arm:null,thigh:null,notes:''}];const raw=JSON.stringify(s);localStorage.setItem('gym-command-v1',raw);localStorage.setItem('gym-selected-v2',JSON.stringify({kind:'guest'}));return raw});
 await page.goto(origin+'/#/competitii');await view('#/autentificare','account');
 await page.reload();await ready();await view('#/autentificare','account');
 assert.equal(await page.evaluate(()=>localStorage.getItem('gym-command-v1')),legacy);
 const email=randomUUID()+'@test.invalid',password='browser-password-2026',invite=await testInvitation(email);
 await page.locator('#signupMode').click();assert.ok(await page.locator('#accountInvite').isVisible());
 await page.locator('#accountEmail').fill(email);await page.locator('#accountPassword').fill(password);await page.locator('#accountInvite').fill(invite);
 assert.equal(await page.locator('#importGuest').isChecked(),false);
 await page.locator('#accountSubmit').click();await ready();await view('#/acasa','home');
 await page.locator('#headerAccount').click();await view('#/cont','account');
 assert.equal(await page.locator('#accountEmailLabel').innerText(),email);
 assert.equal(await page.locator('#accountLogin').isVisible(),false);
 assert.ok(await page.locator('#accountLogout').isVisible());
 assert.ok(await page.locator('#accountExportGuest').isVisible());
 await page.goBack();await view('#/acasa','home');
 await page.locator('#openJournal').click();await view('#/jurnal','journal');
 await page.locator('[data-nav=Exerciții]').click();await view('#/exercitii','library');
 await page.locator('.library-open').first().click();await page.waitForURL(/#\/exercitii\/ex\d+$/);const exerciseUrl=page.url();
 await page.reload();await ready();assert.equal(page.url(),exerciseUrl);assert.ok(await page.locator('#exerciseDetailName').isVisible());
 await page.goBack();await view('#/exercitii','library');assert.equal(await page.locator('#exerciseDetailName').isVisible(),false);
 await page.goBack();await view('#/jurnal','journal');
 await page.goForward();await view('#/exercitii','library');
 await page.locator('[data-nav=Progres]').click();await view('#/progres','analytics');
 await page.locator('[data-analytics-tab=body]').click();await view('#/progres/body','analytics');assert.ok(await page.locator('#analytics_body').isVisible());
 await page.goBack();await view('#/progres','analytics');assert.ok(await page.locator('#analytics_overview').isVisible());
 await page.goBack();await view('#/exercitii','library');
 await page.locator('#headerAccount').click();await view('#/cont','account');await page.locator('#accountLogout').click();
 await ready();await view('#/autentificare','account');assert.equal(await page.locator('#memberActions').isVisible(),false);
 await page.goBack();await view('#/autentificare','account');assert.equal(await page.locator('#library').isVisible(),false);
 const session=await context.request.get(origin+'/api/auth/session');assert.equal(session.status(),401);
 // After explicit logout a stale account URL cannot be used even offline.
 await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await page.reload();await ready();await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await context.setOffline(true);await page.goto(origin+'/#/sporturi');await view('#/autentificare','account');assert.equal(await page.locator('#sports').isVisible(),false);
 assert.deepEqual(errors,[]);
 console.log('Mandatory accounts, legacy preservation, real invitation signup, URL refresh, Back/Forward and logout route guards passed.');
}finally{await browser.close()}
