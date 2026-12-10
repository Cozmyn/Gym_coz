import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const origin='http://localhost:3000';
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,acceptDownloads:true});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
try{
 const index=await fetch(origin),etag=index.headers.get('etag');assert.ok(etag);assert.match(index.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.equal(index.headers.get('x-content-type-options'),'nosniff');assert.match(index.headers.get('permissions-policy'),/camera=\(\)/);assert.equal((await fetch(origin,{headers:{'if-none-match':etag}})).status,304);assert.equal((await fetch(origin+'/.env')).status,404);assert.equal((await fetch(origin+'/db/schema.sql')).status,404);assert.equal((await fetch(origin+'/package.json')).status,404);assert.equal((await fetch(origin+'/api/state')).headers.get('cache-control'),'no-store');assert.equal((await fetch(origin+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json','X-Gym-Request':'1',origin},body:JSON.stringify({email:'a@example.invalid',password:'x'.repeat(17000)})})).status,413);
 for(const [name,n] of [['icon-192.png',192],['icon-512.png',512],['apple-touch-icon.png',180]]){const r=await fetch(origin+'/'+name),b=Buffer.from(await r.arrayBuffer());assert.equal(r.status,200);assert.equal(b.readUInt32BE(16),n);assert.equal(b.readUInt32BE(20),n)}
 const email='release-'+Date.now()+'@test.invalid',password='release-test-password-2026';
 await page.goto(origin);await page.locator('#signupMode').click();await page.locator('#accountEmail').fill(email);await page.locator('#accountPassword').fill(password);await page.locator('#accountInvite').fill(process.env.SIGNUP_TOKEN);await page.locator('#accountSubmit').click();await page.locator('#home').waitFor({state:'visible'});
 await page.waitForFunction(()=>document.querySelector('#homeSync').textContent.startsWith('Sincronizat'),{},{timeout:20000});await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await page.reload();await page.locator('#home').waitFor({state:'visible'});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);await page.waitForFunction(()=>document.querySelector('#homeSync').textContent.startsWith('Sincronizat'),{},{timeout:20000});
 const sample=await page.evaluate(async()=>{const A=await import('./analytics.js'),F=await import('./focus-engine.js'),V=await import('./state-validation.js'),J=await import('./journal.js'),state=V.emptyState(),at=Date.now()-86400000,s=F.create('A',at,'backup-workout',{work:1,rest:0,transition:0,prepare:0});s.items=s.items.slice(0,1);s.items[0].sets=1;F.start(s,at);F.tick(s,at+1000);F.confirmSet(s,{kg:40,reps:12,pain:0},at+1000,'backup-set');s.journalDate=J.localDate(at);state.history=[s];A.saveMeasurement(state.measurements,{id:'backup-measure',date:J.localDate(at),weight:80,notes:'Test'});return JSON.stringify({schemaVersion:2,state})});
 await page.locator('#homeAccount').click();
 // Reproduce the race deliberately: keep a clean-state GET in flight while
 // the user selects the backup. It must restore after the GET completes.
 let seenResolve,releaseResolve,held=false;
 const seen=new Promise(resolve=>{seenResolve=resolve}),release=new Promise(resolve=>{releaseResolve=resolve});
 await page.route('**/api/state',async route=>{if(!held&&route.request().method()==='GET'){held=true;seenResolve();await release}await route.continue()});
 try{
  await page.locator('#syncNow').click();await Promise.race([seen,new Promise((_,reject)=>setTimeout(()=>reject(Error('Expected synchronization GET did not start')),5000))]);
  await page.locator('#restoreFile').setInputFiles({name:'gym-backup.json',mimeType:'application/json',buffer:Buffer.from(sample)});
  assert.match(await page.locator('#accountError').innerText(),/Restaurare în curs/);
 }finally{releaseResolve()}
 await page.waitForFunction(()=>document.querySelector('#accountError').textContent.includes('Backup restaurat'));await page.unroute('**/api/state');await page.waitForFunction(()=>document.querySelector('#accountSync').textContent.startsWith('Sincronizat'),{},{timeout:20000});const remote=await page.evaluate(()=>fetch('./api/state').then(r=>r.json()));assert.equal(remote.state.history[0].logs[0].kg,40);assert.equal(remote.state.measurements[0].weight,80);
 await page.locator('#restoreFile').setInputFiles({name:'gym-backup.json',mimeType:'application/json',buffer:Buffer.from(sample)});await page.waitForFunction(()=>document.querySelector('#accountError').textContent.includes('profil gol'));await page.screenshot({path:'release-account.png',fullPage:true});
 const cached=await page.evaluate(async()=>{const cache=await caches.open('gym-command-v21');return (await cache.keys()).map(r=>new URL(r.url).pathname)});assert.equal(cached.filter(x=>x.startsWith('/media/')).length,103);assert.ok(cached.includes('/apple-touch-icon.png'));assert.ok(cached.includes('/profile-ui.js'));assert.ok(cached.includes('/sport-ui.js'));assert.ok(cached.includes('/gps.js'));assert.ok(cached.includes('/integrity-ui.js'));assert.ok(cached.includes('/telemetry.js'));assert.ok(cached.includes('/competition-ui.js'));assert.ok(!cached.some(x=>x.startsWith('/api/')));
 await context.setOffline(true);await page.locator('#accountBack').click();await page.locator('#openJournal').click();assert.match(await page.locator('#journalList').innerText(),/480 kg/);await page.locator('[data-nav=home]').click();await page.locator('[data-program=A]').click();await page.locator('#skipWarmup').click();await page.locator('#mainAction').click();await page.locator('#menu').click();await page.locator('#mSkip').click();await page.waitForFunction(()=>document.querySelector('#quickLog').hidden===false);
 const layout=await page.locator('#live').evaluate(el=>({h:el.clientHeight,scroll:el.scrollHeight,bottom:el.querySelector('#save').getBoundingClientRect().bottom,vh:innerHeight}));assert.ok(layout.scroll<=layout.h+1&&layout.bottom<=layout.vh,JSON.stringify(layout));await page.screenshot({path:'release-focus.png'});
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
