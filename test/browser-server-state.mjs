import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createTestAccount,loginTestAccount} from './fixture-accounts.mjs';
import {emptyState} from '../public/state-validation.js';
import * as F from '../public/focus-engine.js';
import {localDate} from '../public/journal.js';
const origin='http://localhost:3000',browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:360,height:640}}),second=await browser.newContext({viewport:{width:390,height:844}});
const page=await context.newPage(),other=await second.newPage(),errors=[];
for(const p of [page,other])p.on('pageerror',e=>errors.push(e.message));
const synced=p=>p.waitForFunction(()=>document.querySelector('#homeSync').textContent.startsWith('Sincronizat'),{},{timeout:20000});
const api=async(ctx,path='state')=>{const r=await ctx.request.get(origin+'/api/'+path);assert.equal(r.status(),200,await r.text());return r.json()};
const historyCount=async(p,n)=>p.waitForFunction(n=>document.querySelectorAll('#journalList .journal-card').length===n,n,{timeout:20000});
try{
 const seed=emptyState(),at=Date.now()-60000,w=F.create('A',at,'server-delete-test',{work:1,rest:0,transition:0,prepare:0});
 w.items=w.items.slice(0,1);w.items[0].sets=1;F.start(w,at);F.tick(w,at+1000);F.confirmSet(w,{kg:40,reps:12},at+1000,'server-delete-set');
 w.journalDate=localDate(at);seed.history=[w];const user=await createTestAccount(seed);
 await page.goto(origin);await loginTestAccount(page,user);await synced(page);
 await other.goto(origin);await loginTestAccount(other,user);await synced(other);
 const stored=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('gym-account-v2:')));
 assert.deepEqual(await stored(),[]);
 await page.locator('#openJournal').click();await other.locator('#openJournal').click();
 await historyCount(page,1);await historyCount(other,1);
 // A failed server write must never remove an item from the authoritative journal.
 await page.locator('#journalList .journal-card').first().click();
 await page.route('**/api/state',route=>route.request().method()==='PUT'?route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Server de test indisponibil'})}):route.continue());
 page.once('dialog',d=>d.accept());await page.locator('#journalDelete').click();
 await page.waitForFunction(()=>document.querySelector('#journalFeedback').textContent.includes('nu a confirmat'),{},{timeout:20000});
 assert.equal((await api(context)).state.history.length,1);assert.equal((await api(second)).state.history.length,1);
 await page.unroute('**/api/state');await synced(page);
 page.once('dialog',d=>d.accept());await page.locator('#journalDelete').click();
 await page.waitForFunction(()=>document.querySelector('#journalFeedback').textContent.includes('șters de pe server'),{},{timeout:20000});
 assert.equal((await api(context)).state.history.length,0);await historyCount(other,0);
 assert.deepEqual(await stored(),[]);
 // No offline mutations or cached private account access after reloading.
 await page.locator('[data-nav=home]').click();await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await page.reload();await synced(page);
 await context.setOffline(true);await page.locator('#serverConnection').waitFor({state:'visible'});
 assert.equal(await page.locator('#app').getAttribute('inert'),'');assert.equal((await api(second)).state.session,null);
 await page.reload();await page.locator('#account').waitFor({state:'visible'});assert.equal(await page.locator('#home').isVisible(),false);
 await context.setOffline(false);await page.waitForFunction(()=>document.querySelector('#home')&&!document.querySelector('#home').hidden,{},{timeout:20000});await synced(page);
 // A live sport timer is persisted on the server and can be seen by the second device.
 await page.locator('#quickActivity').click();await page.getByRole('button',{name:'Alergare',exact:true}).click();
 await page.locator('#sportStart').click();await page.locator('#sportLive').waitFor({state:'visible'});
 const active=(await api(context,'sports/active')).active;assert.equal(active.activity,'run');assert.equal((await api(second,'sports/active')).active.id,active.id);
 await other.reload();await other.locator('html[data-gym-ready=true]').waitFor({state:'attached'});
 assert.equal((await api(second,'sports/active')).active.id,active.id);
 await page.waitForTimeout(1200);await page.locator('#sportFinish').click();await page.locator('#sportReview').waitFor({state:'visible'});
 await page.locator('#sportReviewSave').click();await page.locator('#home').waitFor({state:'visible'});
 assert.equal((await api(second,'sports/active')).active,null);assert.equal((await api(second,'sports')).rows[0].id,active.id);
 assert.deepEqual(errors,[]);
 console.log('Server-only: failed deletion, cross-device journal, offline gate, no durable account snapshot and server active sport passed.');
}finally{await browser.close()}
