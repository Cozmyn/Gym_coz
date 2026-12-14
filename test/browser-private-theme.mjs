import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createTestAccount,loginTestAccount} from './fixture-accounts.mjs';
import {emptyState} from '../public/state-validation.js';
import * as F from '../public/focus-engine.js';
import {localDate} from '../public/journal.js';

const origin='http://localhost:3000';
const ready=page=>page.locator('html[data-gym-ready=true]').waitFor({state:'attached'});
async function readState(context){
 const r=await context.request.get(origin+'/api/state');
 try{assert.equal(r.status(),200,await r.text());return await r.json()}finally{await r.dispose()}
}
async function synced(page){
 await page.waitForFunction(()=>document.querySelector('#homeSync').textContent.startsWith('Sincronizat'),{},{timeout:20000});
}
async function contrast(page,selectors,label){
 const checks=await page.evaluate(selectors=>{
  const rgb=color=>color.match(/[\d.]+/g)?.slice(0,3).map(Number);
  const channel=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};
  const lum=c=>{const [r,g,b]=c.map(channel);return .2126*r+.7152*g+.0722*b};
  return selectors.map(selector=>{
   const el=document.querySelector(selector);
   if(!el||!el.getClientRects().length)return {selector,missing:true};
   const style=getComputedStyle(el),fg=el.namespaceURI.includes('svg')?style.fill:style.color;
   let bg;
   for(let p=el;p;p=p.parentElement){
    const c=getComputedStyle(p).backgroundColor;
    if(c!=='rgba(0, 0, 0, 0)'&&c!=='transparent'){bg=c;break}
   }
   const a=rgb(fg),b=rgb(bg||'');
   if(!a||!b||a.length!==3||b.length!==3)return {selector,fg,bg,error:true};
   const l1=lum(a),l2=lum(b);
   return {selector,fg,bg,ratio:(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05)};
  });
 },selectors);
 for(const check of checks)assert.ok(check.ratio>=4.5,label+' '+JSON.stringify(check));
 console.log(label+' minimum contrast '+Math.min(...checks.map(c=>c.ratio)).toFixed(2)+':1');
}
const homeColors=['#home h1','#standardDescription','#homeSync','#quickActivity','nav button','nav .nav-link'];
const focusColors=['#phase','#time','#timerLabel','#phaseHint','#mainAction','#exercise','#target'];
async function settings(page,theme,rest){
 await page.locator('#homeSettings').click();
 await contrast(page,['#dialogTitle','#dialogBody label','#std_rest','#pref_theme','#dialogSave'],'settings '+(await page.locator('html').getAttribute('data-theme')));
 await page.locator('#pref_theme').selectOption(theme);
 if(rest!=null)await page.locator('#std_rest').fill(String(rest));
 await page.locator('#dialogSave').click();
 await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
}
async function home(page){await page.locator('[data-nav=home]').click();await page.locator('#home').waitFor({state:'visible'})}
async function logout(page){
 await page.locator('#headerAccount').click();await page.locator('#accountLogout').click();
 await page.locator('#accountLogin').waitFor({state:'visible'});await ready(page);
}
async function editBuiltin(page,count){
 await page.locator('#openPrograms').click();
 const card=page.locator('.program-card').filter({hasText:'Workout A'}).first();
 await card.getByRole('button',{name:'Editează serii'}).click();
 const input=page.locator('#builtinSetRows').getByRole('spinbutton',{name:'Serii Leg Press',exact:true});
 await input.fill(String(count));await input.blur();
 await page.locator('#dialogSave').click();
}
for(const [engine,browserType,mobile] of [['desktop',chromium,false],['mobile',webkit,true]]){
 const browser=await browserType.launch();
 try{
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,acceptDownloads:true});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.message().startsWith('Permiți accesul la GPS')?d.dismiss():d.accept());
  const seed=emptyState(),at=Date.now()-86400000;
  const w=F.create('A',at,'private-history',{work:1,rest:0,transition:0,prepare:0});
  w.items=w.items.slice(0,1);w.items[0].sets=1;F.start(w,at);F.tick(w,at+1000);
  F.confirmSet(w,{kg:40,reps:12,pain:0},at+1000,'private-set');w.journalDate=localDate(at);seed.history=[w];
  seed.configs['A:ex1']={...seed.standard,sets:5,min:7,max:11};
  const a=await createTestAccount(seed),b=await createTestAccount();
  await page.goto(origin);await loginTestAccount(page,a);
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');await synced(page);
  await contrast(page,homeColors,engine+' dark Home');
  await settings(page,'light',117);
  await contrast(page,homeColors,engine+' light Home');
  await page.screenshot({path:'theme-'+engine+'-light-home.png'});
  await editBuiltin(page,8);
  await page.locator('.program-card').filter({hasText:'Workout A'}).first().getByRole('button',{name:'Copiază & editează'}).click();
  await page.locator('#programName').fill('Program privat A');await page.locator('#programSave').click();await home(page);
  await page.locator('#openLibrary').click();await page.locator('#librarySearch').fill('Dumbbell Bench Press');
  const press=page.locator('.library-card').filter({hasText:'Dumbbell Bench Press'});
  await press.locator('.series-number').fill('6');await press.locator('.series-number').blur();
  await home(page);await synced(page);
  let ownA=await readState(context);
  assert.equal(ownA.user.id,a.id);assert.equal(ownA.state.standard.rest,117);
  assert.equal(ownA.state.prefs.theme,'light');assert.equal(ownA.state.exerciseSets['A:ex0'],8);
  assert.equal(ownA.state.exerciseSets.ex16,6);assert.equal(ownA.state.programs[0].name,'Program privat A');
  assert.equal(ownA.state.configs['A:ex1'].sets,5);
  await page.locator('#openAnalytics').click();await page.locator('#volumeChart svg text').first().waitFor({state:'visible'});
  await contrast(page,['#analyticsRange','#volumeChart svg text','.journal-kpi small'],engine+' light analytics');
  await page.screenshot({path:'theme-'+engine+'-light-analytics.png',fullPage:true});
  await home(page);
  await page.locator('#openJournal').click();await page.locator('#journalAll').click();
  await contrast(page,['#journalFilter','#journalList .journal-card strong','#journalList .journal-meta'],engine+' light Journal');
  await home(page);
  await page.locator('[data-program=A]').click();await page.locator('#skipWarmup').click();
  await contrast(page,focusColors,engine+' light Focus');
  await page.screenshot({path:'theme-'+engine+'-light-focus.png'});
  await page.locator('#menu').click();await page.locator('#mFinish').click();await page.locator('#finishSave').click();
  await page.locator('#done').waitFor({state:'visible'});await page.locator('#backHome').click();await synced(page);
  await page.locator('#headerAccount').click();
  const download=page.waitForEvent('download');await page.locator('#exportLocal').click();
  const backup=await readFile(await (await download).path());const parsed=JSON.parse(backup.toString());assert.equal(parsed.ownerId,a.id);
  // A legacy device snapshot is intentionally left on the same origin; the
  // next member must never see it through login or import/export controls.
  await page.evaluate(raw=>localStorage.setItem('gym-command-v1',raw),JSON.stringify(parsed.state));
  await page.locator('#accountBack').click();await logout(page);
  await loginTestAccount(page,b);await synced(page);
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  assert.equal(await page.locator('[data-custom-program]').count(),0);
  assert.match(await page.locator('[data-program=A]').innerText(),/15 serii/);
  const ownB=await readState(context);assert.equal(ownB.user.id,b.id);assert.deepEqual(ownB.state.programs,[]);
  assert.deepEqual(ownB.state.exerciseSets,{});assert.deepEqual(ownB.state.configs,{});assert.deepEqual(ownB.state.history,[]);
  assert.equal(ownB.state.standard.rest,90);assert.equal(ownB.state.prefs.theme,'dark');
  await page.locator('#headerAccount').click();
  assert.equal(await page.locator('#accountExportGuest,#accountExportLegacySports,#importGuest').count(),0);
  await page.locator('#restoreFile').setInputFiles({name:'other-account.json',mimeType:'application/json',buffer:backup});
  await page.waitForFunction(()=>document.querySelector('#accountError').textContent.includes('altui cont'));
  assert.deepEqual((await readState(context)).state,ownB.state);
  await page.locator('#accountBack').click();
  await settings(page,'dark',45);await editBuiltin(page,4);await home(page);await synced(page);
  const bSaved=await readState(context);assert.equal(bSaved.state.exerciseSets['A:ex0'],4);assert.equal(bSaved.state.standard.rest,45);
  await logout(page);await loginTestAccount(page,a);await synced(page);
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  assert.match(await page.locator('#customPrograms').innerText(),/Program privat A/);
  const aSaved=await readState(context);
  assert.equal(aSaved.state.exerciseSets['A:ex0'],8);assert.equal(aSaved.state.exerciseSets.ex16,6);
  assert.equal(aSaved.state.standard.rest,117);assert.equal(aSaved.state.configs['A:ex1'].sets,5);
  await page.reload();await ready(page);assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  await page.locator('#home').waitFor({state:'visible'});await settings(page,'dark',null);
  await contrast(page,homeColors,engine+' dark Home after return');
  await page.screenshot({path:'theme-'+engine+'-dark-home.png'});
  assert.deepEqual(errors,[]);
  console.log(engine+': account switch, distinct series/program/config/history, cross-account backup rejection, theme persistence and contrast passed');
 }finally{await browser.close()}
}
