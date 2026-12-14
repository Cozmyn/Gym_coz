import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createTestAccount,loginTestAccount} from './fixture-accounts.mjs';
const origin='http://localhost:3000',browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:360,height:640},isMobile:true,hasTouch:true});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
const view=async (hash,id)=>{await page.waitForURL(u=>u.hash===hash);await page.locator('#'+id).waitFor({state:'visible'})};
const hour=3600000;
const state=async()=>(await api('state')).state;
const synced=()=>page.waitForFunction(()=>document.querySelector('#homeSync').textContent.startsWith('Sincronizat'),{},{timeout:20000});
const marker=kind=>page.evaluate(k=>{const u=JSON.parse(localStorage.getItem('gym-selected-v2'));return JSON.parse(localStorage.getItem('gym-session-watchdog-v1:'+u.id+':'+k))},kind);
async function advance(ms){await page.clock.fastForward(ms)}
async function api(path){const r=await context.request.get(origin+'/api/'+path);try{assert.equal(r.status(),200,await r.text());return await r.json()}finally{await r.dispose()}}
try{
 const user=await createTestAccount();
 // Install before application timers are registered, including after reload.
 await page.clock.install({time:new Date(Date.now()-3*hour)});
 await page.goto(origin);await loginTestAccount(page,user);
 await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await page.reload();await view('#/acasa','home');
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 // Use the simulated clock to advance offline time without real waiting.
 await page.locator('#homeSettings').click();await page.locator('#std_work').fill('1');await page.locator('#std_rest').fill('90');await page.locator('#dialogSave').click();
 await page.locator('[data-program=A]').click();await view('#/live','live');await page.locator('#skipWarmup').click();await page.locator('#mainAction').click();await advance(1500);
 await page.locator('#kg').fill('40');await page.locator('#reps').fill('12');await page.locator('#save').click();
 await synced();const first=await state(),gymId=first.session.id;assert.equal(first.session.logs.length,1);
 await context.setOffline(true);
 await page.waitForFunction(()=>{const u=JSON.parse(localStorage.getItem('gym-selected-v2'));return JSON.parse(localStorage.getItem('gym-session-watchdog-v1:'+u.id+':gym'))?.offlineSince!=null});
 const start=await marker('gym');
 for(let i=0;i<3;i++)await advance(hour/2);
 assert.equal((await state()).session.id,gymId);
 await advance(hour/2+2000);assert.equal((await state()).session.id,gymId);assert.ok(await page.locator('#serverConnection').isVisible());
 await context.setOffline(false);await page.locator('#serverConnection').waitFor({state:'hidden'});await advance(1500);await view('#/acasa','home');await synced();
 const closed=await state();assert.equal(closed.session,null);assert.equal(closed.history.length,1);
 assert.equal(closed.history[0].closedReason,'offline_timeout');assert.equal(closed.history[0].status,'partial');
 assert.equal(closed.history[0].logs.length,1);assert.equal(closed.history[0].finished,start.offlineSince+2*hour);
 await page.reload();await view('#/acasa','home');assert.equal((await state()).history.length,1);
 await page.locator('#openJournal').click();await page.locator('.journal-card').first().click();await page.locator('#journalEdit').click();
 await page.locator('#jwMinutes').fill('45');await page.locator('#dialogSave').click();await page.locator('#dialog').waitFor({state:'hidden'});assert.equal((await state()).history[0].durationSeconds,2700);
 await context.setOffline(false);await page.waitForFunction(()=>document.querySelector('#journalSync').textContent.startsWith('Sincronizat'),{},{timeout:20000});
 assert.equal((await api('state')).state.history[0].durationSeconds,2700);
 // A suspended tab is a gap, not evidence of additional active sports time.
 await page.locator('[data-nav=home]').click();await page.locator('#quickActivity').click();await page.getByRole('button',{name:'Alergare',exact:true}).click();await view('#/activitate-rapida','sports');
 await page.waitForFunction(()=>!document.querySelector('#sportStart').disabled);
 assert.equal(await page.locator('#sportGps,#sportVerificationLocation').count(),0);
 await page.locator('#sportStart').click();await page.locator('#sportLive').waitFor({state:'visible'});
 await advance(10000);const sport=await marker('sport');assert.ok(sport?.id);
 await context.setOffline(true);
 await page.waitForFunction(()=>{const u=JSON.parse(localStorage.getItem('gym-selected-v2'));return JSON.parse(localStorage.getItem('gym-session-watchdog-v1:'+u.id+':sport'))?.offlineSince!=null});
 await advance(2*hour+1000);assert.equal((await api('sports/active')).active.id,sport.id);
 await context.setOffline(false);await page.locator('#serverConnection').waitFor({state:'hidden'});await advance(1500);await view('#/acasa','home');
 await page.locator('#openJournal').click();await view('#/jurnal','journal');await page.locator('#journalAll').click();await page.locator('#journalSportsList .journal-card').first().click();
 await page.locator('#sportDetailText').waitFor({state:'visible'});assert.match(await page.locator('#sportDetailText').innerText(),/Închis automat/);
 assert.equal(await page.locator('#sportDetailEdit').isDisabled(),false);
 await page.locator('#dialog').evaluate(d=>d.close());await context.setOffline(false);
 await page.locator('#sportSyncNow').click();await page.waitForFunction(()=>!document.querySelector('#sportSync').textContent.includes('așteptare'));
 const list=await api('sports');assert.equal(list.rows.length,1);const row=list.rows[0];assert.equal(row.id,sport.id);
 assert.equal(row.closedReason,'inactive_timeout');assert.ok(row.activeSeconds<60);
 await page.locator('#journalSportsList .journal-card').first().click();await page.locator('#sportDetailEdit').click();
 await page.locator('#sportEditActive').fill('20');await page.locator('#sportEditTotal').fill('25');await page.locator('#sportEditNotes').fill('Durată corectată din jurnal');await page.locator('#sportEditSave').click();
 await page.locator('#dialog').waitFor({state:'hidden'});
 const edited=await api('sports/'+row.id);assert.equal(edited.record.activeSeconds,1200);assert.equal(edited.record.totalSeconds,1500);assert.equal(edited.record.finishedAt,row.finishedAt);assert.equal(edited.record.recordedTiming.activeSeconds,row.activeSeconds);
 await page.reload();await view('#/jurnal','journal');assert.equal(await page.locator('#sportLive').isVisible(),false);assert.equal((await api('sports')).rows.length,1);
 assert.deepEqual(errors,[]);
 console.log('Offline cutoff, partial gym recovery, suspended sport closure, durable history and audited edits passed.');
}finally{await browser.close()}
