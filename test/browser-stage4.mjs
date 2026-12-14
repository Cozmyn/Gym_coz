import {testInvitation} from './fixture-accounts.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createPool} from '../src/database.js';
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:360,height:640},isMobile:true,hasTouch:true,deviceScaleFactor:1,acceptDownloads:true});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
const origin='http://localhost:3000',email='analytics-'+Date.now()+'@test.invalid',password='browser-password-2026';
try{
 await page.goto(origin);await page.locator('#signupMode').click();await page.locator('#accountEmail').fill(email);await page.locator('#accountPassword').fill(password);await page.locator('#accountInvite').fill(await testInvitation(email));await page.locator('#accountSubmit').click();await page.locator('#home').waitFor({state:'visible'});
 await page.locator('#openAnalytics').click();assert.match(await page.locator('#analyticsKpis').innerText(),/Antrenamente\s+0/);assert.match(await page.locator('#volumeChart').innerText(),/Nu există date/);
 const seeded=await page.evaluate(async()=>{const F=await import('./focus-engine.js'),J=await import('./journal.js'),p=await fetch('./api/state').then(r=>r.json());const state=p.state;for(const [i,days,kg,reps] of [[0,14,40,12],[1,1,50,12],[2,0,100,12]]){const at=Date.now()-days*86400000,s=F.create('A',at,'analytics-'+i,{work:1,rest:0,transition:0,prepare:0});s.items=s.items.slice(0,1);s.items[0].sets=2;F.start(s,at);F.tick(s,at+1000);F.confirmSet(s,{kg,reps,rir:2,rpe:8,pain:0},at+1000,'set'+i+'a');F.tick(s,at+2000);F.confirmSet(s,{kg,reps,rir:2,rpe:8,pain:0},at+2000,'set'+i+'b');s.journalDate=J.localDate(at);s.archived=i===2;state.history.push(s)}const response=await fetch('./api/state',{method:'PUT',headers:{'Content-Type':'application/json','X-Gym-Request':'1'},body:JSON.stringify({userId:p.user.id,revision:p.revision,state})});return {status:response.status,userId:p.user.id}});
 assert.equal(seeded.status,200);await page.reload();await page.locator('#analytics').waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelector('#analyticsKpis').textContent.includes('2.160 kg'),{},{timeout:20000});await page.locator('#muscleBodies svg').first().waitFor({state:'visible'});
 assert.equal(await page.locator('#muscleBodies svg').count(),2);
 assert.equal(await page.locator('#analytics #journalDays').count(),0);
 await page.locator('[data-nav=Jurnal]').click();
 const dates=await page.locator('#journalDays [data-date]').evaluateAll(nodes=>nodes.map(n=>[n.dataset.date,n.textContent]));
 assert.ok(dates.length>=28&&dates.length<=31);assert.ok(dates.every(([d,n])=>Number(d.slice(8))===Number(n)));
 assert.match(await page.locator('#heatLegend').innerText(),/20–39 min/);
 await page.locator('#journalDays').screenshot({path:'activity-calendar.png'});
 const current=await page.evaluate(async()=>{const J=await import('./journal.js');return J.localDate(Date.now())});
 assert.ok(dates.every(([d])=>d.slice(0,7)===current.slice(0,7)));
 const active=page.locator('#journalDays button[data-level]:not([data-level="0"])').first();
 if(await active.count()){await active.click();await page.locator('#journalDetail').waitFor({state:'visible'});assert.ok(await page.locator('#journalDelete').isVisible());}
 await page.locator('[data-nav=Progres]').click();
 await page.locator('#muscleMetric').selectOption('sets');
 const quads=page.locator('#muscleBodies [data-muscle=quads]').first();await quads.locator('path').first().click();
 assert.match(await page.locator('#muscleDetail').innerText(),/Cvadricepși/);assert.doesNotMatch(await page.locator('#muscleDetail').innerText(),/kg×rep|secundare/);
 const colors=await page.locator('#muscleBodies [data-muscle]').evaluateAll(nodes=>[...new Set(nodes.map(n=>n.getAttribute('fill')))]);
 assert.ok(colors.includes('#d95d58')&&colors.includes('#188748'),JSON.stringify(colors));
 await page.locator('#muscleMetric').selectOption('sportMinutes');assert.match(await page.locator('#muscleScale').innerText(),/Nu există activități/);
 await page.locator('#muscleMetric').selectOption('sets');await page.locator('#muscleBodies').screenshot({path:'muscle-atlas.png'});
 await page.screenshot({path:'analytics-overview.png',fullPage:true});
 await page.locator('#analyticsRange').selectOption('7');assert.match(await page.locator('#analyticsKpis').innerText(),/1.200 kg/);await page.locator('#analyticsRange').selectOption('30');await page.locator('[data-analytics-tab=exercise]').click();assert.match(await page.locator('#recordKpis').innerText(),/50 kg/);assert.match(await page.locator('#progressionKg').innerText(),/52,5 kg/);await page.screenshot({path:'analytics-exercise.png',fullPage:true});
 await page.locator('#analyticsExercise').selectOption('ex31');assert.match(await page.locator('#exerciseChart').innerText(),/Nu există date/);await page.locator('#analyticsExercise').selectOption('ex0');
 await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await page.reload();await page.locator('#analytics').waitFor({state:'visible'});await page.locator('[data-analytics-tab=body]').click();await page.locator('#bodyAdd').click();await page.locator('#measure_weight').fill('82.4');await page.locator('#measure_waist').fill('92');await page.locator('#measureNotes').fill('Dimineața');await page.locator('#dialogSave').click();await page.locator('#dialog').waitFor({state:'hidden'});assert.match(await page.locator('#bodyKpis').innerText(),/82,4 kg/);await page.locator('.measure-card button').click();await page.locator('#measure_weight').fill('82.1');await page.locator('#dialogSave').click();await page.locator('#dialog').waitFor({state:'hidden'});assert.match(await page.locator('#bodyKpis').innerText(),/82,1 kg/);await page.screenshot({path:'analytics-body.png',fullPage:true});
 await page.locator('[data-analytics-tab=export]').click();const xlPromise=page.waitForEvent('download');await page.locator('#exportExcel').click();const xl=await xlPromise;assert.match(xl.suggestedFilename(),/\.xlsx$/);await xl.saveAs('analytics-test.xlsx');const csvPromise=page.waitForEvent('download');await page.locator('#exportCsvBody').click();await (await csvPromise).saveAs('analytics-test.csv');await page.screenshot({path:'analytics-export.png',fullPage:true});
 await page.waitForFunction(()=>document.querySelector('#analyticsSync').textContent.startsWith('Sincronizat'),{},{timeout:20000});const remote=await page.evaluate(()=>fetch('./api/state').then(r=>r.json()));assert.equal(remote.state.measurements[0].weight,82.1);
 const db=createPool();try{const [ms]=await db.execute('SELECT weight_kg,waist_cm,notes FROM body_measurements WHERE user_id=?',[seeded.userId]);assert.equal(ms.length,1);assert.equal(Number(ms[0].weight_kg),82.1);assert.equal(Number(ms[0].waist_cm),92);assert.equal(ms[0].notes,'Dimineața')}finally{await db.end()}
 await page.locator('[data-nav=Jurnal]').click();await page.locator('#journalAll').click();await page.locator('.journal-card').first().click();await page.locator('.journal-exercise button').last().click();await page.locator('#jsKg').fill('47.5');await page.locator('#dialogSave').click();await page.locator('#dialog').waitFor({state:'hidden'});await page.locator('[data-nav=Progres]').click();assert.match(await page.locator('#analyticsKpis').innerText(),/2.130 kg/);
 await page.locator('[data-nav=Jurnal]').click();await page.locator('#journalAll').click();await page.locator('.journal-card').first().click();
 page.once('dialog',d=>d.dismiss());await page.locator('#journalDelete').click();assert.ok(await page.locator('#journalDetail').isVisible());
 page.once('dialog',d=>d.accept());await page.locator('#journalDelete').click();
 await page.waitForFunction(()=>document.querySelector('#journalSync').textContent.startsWith('Sincronizat'),{},{timeout:20000});
 const afterDelete=await page.evaluate(()=>fetch('./api/state').then(r=>r.json()));assert.equal(afterDelete.state.history.length,2);
 assert.ok(!afterDelete.state.history.some(w=>w.id==='analytics-1'));assert.ok(afterDelete.state.history.some(w=>w.id==='analytics-0'));assert.ok(afterDelete.state.history.some(w=>w.id==='analytics-2'));
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
