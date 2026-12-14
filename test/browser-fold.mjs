import {createTestAccount,loginTestAccount} from './fixture-accounts.mjs';
import {emptyState} from '../public/state-validation.js';
import {createSlot} from '../public/programs.js';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const origin='http://localhost:3000';
const sizes=[['cover',411,960],['cover-browser',411,800],['compact',360,640],['narrow',320,600],['inner',859,954],['inner-browser',859,820],['inner-rotated',954,859],['inner-compact',720,720],['cover-rotated',960,411],['landscape-compact',800,360]];
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:411,height:960},deviceScaleFactor:2.625,isMobile:true,hasTouch:true});
const page=await context.newPage(),errors=[],results=[];page.on('pageerror',e=>errors.push(e.message));
let skippedTracks=0;
await page.route(/^https:\/\/api\.spotify\.com\/v1\/me\/player(?:\/|$)/,async route=>{const request=route.request(),headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, PUT, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization','Cache-Control':'no-store'};if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});if(request.url().endsWith('/next')&&request.method()==='POST'){skippedTracks++;return route.fulfill({status:204,headers})}if(request.url().endsWith('/me/player')&&request.method()==='GET')return route.fulfill({status:200,headers,json:{is_playing:true}});return route.fulfill({status:400,headers})});
const session=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('gym-account-v2:'+JSON.parse(localStorage.getItem('gym-selected-v2')).id)).state.session);
async function fit(label,phase,selectors){
 const state=await session(),r=await page.locator('#live').evaluate((node,selectors)=>{
  const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height}};
  const controls=selectors.map(s=>{const e=document.querySelector(s),b=rect(e),style=getComputedStyle(e);const x=b.x+b.width/2,y=b.y+b.height/2,hit=document.elementFromPoint(x,y);const isButton=e.tagName==='BUTTON',singleLine=isButton&&!e.querySelector('img')&&e.textContent.trim().length>0;const range=document.createRange();range.selectNodeContents(e);const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);const lineCount=new Set(rects.map(r=>Math.round(r.top))).size;return {selector:s,...b,singleLine,lineCount,clipped:isButton&&e.scrollWidth>e.clientWidth+1,visible:style.display!=='none'&&style.visibility!=='hidden'&&b.width>0&&b.height>0,hit:!!hit&&(hit===e||e.contains(hit))}});
  const v=window.visualViewport;return {width:innerWidth,height:innerHeight,visualWidth:v?.width,visualHeight:v?.height,scrollH:node.scrollHeight,clientH:node.clientHeight,scrollW:node.scrollWidth,clientW:node.clientWidth,controls,layout:getComputedStyle(node).display,photo:rect(document.querySelector('#showPhoto')),photo2:rect(document.querySelector('#showPhotoEnd')),photoBox:rect(document.querySelector('#focusPhotos')),sources:['#exercisePhoto','#exercisePhotoEnd'].map(s=>document.querySelector(s).getAttribute('src')),timer:rect(document.querySelector('.timer-face')),copy:rect(document.querySelector('.exercise-copy')),
   shortcuts:['#quickDefer','#quickReplace','#quickAppend'].map(x=>rect(document.querySelector(x))),
   music:['#spotifyControl','#spotifyNext'].map(x=>rect(document.querySelector(x))),
   actionRows:[...node.querySelectorAll('.work-secondary,.next-actions,.quick-confirm,.log-extras')]
    .filter(x=>x.getBoundingClientRect().width>0&&x.getBoundingClientRect().height>0)
    .map(x=>[...x.querySelectorAll('button:not([hidden])')].filter(b=>b.getBoundingClientRect().width>0).map(rect))
  };
 },selectors);
 const d={label,phase,sessionId:state.id,...r};results.push(d);
 const equalRow=(row,name)=>{
  if(row.length<2)return;
  for(const b of row.slice(1)){
   assert.ok(Math.abs(b.y-row[0].y)<2&&Math.abs(b.width-row[0].width)<2&&Math.abs(b.height-row[0].height)<2,
    label+' '+phase+' '+name+' not aligned '+JSON.stringify(row));
  }
 };
 equalRow(r.shortcuts,'exercise shortcuts');equalRow(r.music,'Spotify');
 assert.ok(r.music[1].x-r.music[0].right>=0&&r.music[1].x-r.music[0].right<=8,'Spotify controls must stay adjacent');
 for(const row of r.actionRows)equalRow(row,'phase actions');
 assert.ok(r.scrollH<=r.clientH+2,label+' '+phase+' vertical overflow '+JSON.stringify(r));
 assert.ok(r.scrollW<=r.clientW+2,label+' '+phase+' horizontal overflow '+JSON.stringify(r));
 for(const b of r.controls){assert.ok(b.visible&&b.hit&&b.x>=-1&&b.y>=-1&&b.right<=r.width+1&&b.bottom<=r.height+1,label+' '+phase+' inaccessible '+JSON.stringify(b));if(b.singleLine)assert.ok(b.lineCount<=1&&!b.clipped,label+' '+phase+' button text wraps/clips '+JSON.stringify(b));if(!['#time','#exercise'].includes(b.selector))assert.ok(b.width>=44-1&&b.height>=44-1,label+' '+phase+' touch target too small '+JSON.stringify(b))}
 assert.ok(r.photo.height<=r.timer.height+1,label+' '+phase+' photo must not dominate timer '+JSON.stringify({photo:r.photo,timer:r.timer}));if(['cover','cover-browser','narrow','compact'].includes(label)){assert.ok(r.copy.y>=r.photo.bottom-1,label+' text not below photo');assert.ok(r.photoBox.width>=r.clientW-32,label+' photo pair not full width');}assert.ok(Math.abs(r.photo.y-r.photo2.y)<1&&r.photo2.x>=r.photo.right&&Math.abs(r.photo.width-r.photo2.width)<2,label+' photo pair not side by side');assert.ok(r.sources[0].endsWith('-0.jpg')&&r.sources[1]===r.sources[0].replace('-0.jpg','-1.jpg'));if(label==='cover'&&['ready','work','confirmed'].includes(phase))assert.ok(r.photo.height>=145,label+' '+phase+' photo too short');if(label==='inner'||label==='inner-rotated'||label==='inner-compact'||label==='inner-browser')assert.equal(r.layout,'grid');
 return d;
}
async function resizeAll(phase,selectors,screenshots=false){
 const before=await session();
 for(const [name,width,height] of sizes){await page.setViewportSize({width,height});await fit(name,phase,selectors);const after=await session();assert.equal(after.id,before.id);assert.equal(after.phase,before.phase);assert.equal(after.index,before.index);assert.equal(after.clock?.end,before.clock?.end);assert.deepEqual(after.draft,before.draft);assert.deepEqual(after.logs,before.logs);if(screenshots&&['cover','inner','inner-rotated','narrow','cover-rotated'].includes(name))await page.screenshot({path:'fold-'+name+'-'+phase+'.png',scale:'css'})}
}
async function noHorizontal(label){const r=await page.evaluate(()=>({w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert.ok(r.scroll<=r.w+2,label+' horizontal overflow '+JSON.stringify(r))}
try{
 await page.clock.install();
 const seed=emptyState();seed.prefs.sound=false;seed.prefs.vibrate=false;seed.prefs.wake=false;
 seed.standard={work:40,rest:90,transition:30,prepare:0,step:2.5};
 seed.programs=[{id:'p-fold',name:'Program personalizat cu nume foarte lung — GYM FOCUS Samsung Galaxy Fold Ultra',archived:false,items:[createSlot('ex46','slot1',seed.standard,{sets:2,min:10,max:12}),createSlot('ex43','slot2',seed.standard,{sets:1,min:8,max:10})]}];
 const user=await createTestAccount(seed);
 await page.goto(origin);await loginTestAccount(page,user);
 await page.evaluate(id=>sessionStorage.setItem('gym-spotify-v2:'+id,JSON.stringify({clientId:'0123456789abcdef0123456789abcdef',redirectUri:location.origin+'/',token:'mock-spotify-access',expires:Date.now()+86400000})),user.id);
 await page.reload();await page.locator('#home').waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('#spotifyNext').disabled);
 // Check real non-Focus screens on both viewport classes, including scrollable content.
 for(const [label,width,height] of [['cover',411,960],['inner',859,954],['narrow',320,600]]){
  await page.setViewportSize({width,height});await noHorizontal(label+' home');
  if(label!=='narrow')await page.screenshot({path:'fold-'+label+'-home.png',scale:'css',fullPage:true});
  await page.locator('#openLibrary').click();await noHorizontal(label+' library');if(label==='inner')await page.screenshot({path:'fold-inner-library.png',scale:'css'});
  await page.locator('[data-nav=home]').click();await page.locator('#openPrograms').click();await noHorizontal(label+' programs');
  await page.locator('.program-card').filter({hasText:'Program personalizat'}).getByRole('button',{name:'Editează',exact:true}).click();await noHorizontal(label+' editor');page.once('dialog',d=>d.accept());await page.locator('#programCancel').click(); 
  await page.locator('[data-nav=home]').click();await page.locator('#openAnalytics').click();await noHorizontal(label+' analytics');if(label==='inner')await page.screenshot({path:'fold-inner-analytics.png',scale:'css',fullPage:true});
  await page.locator('[data-nav=home]').click();await page.locator('#openJournal').click();await noHorizontal(label+' journal');await page.locator('[data-nav=home]').click();
 }
 await page.setViewportSize({width:411,height:960});await page.locator('[data-custom-program="p-fold"]').click();await page.locator('#skipWarmup').click();
 const basics=['#fullscreen','#menu','#spotifyControl','#spotifyNext','#showPhoto','#showPhotoEnd','#time','#exercise','#setsButton','#quickDefer','#quickReplace','#quickAppend'];
 await page.locator('#quickAppend').click();
 assert.equal(await page.locator('#appendCards .alternative-card').count(),50);
 assert.equal(await page.locator('#appendCards select').count(),0);
 const firstCard=page.locator('#appendCards .alternative-card').first();assert.match(await firstCard.locator('img').getAttribute('src'),/ex\d+-0\.jpg$/);
 await firstCard.click();assert.equal(await firstCard.getAttribute('aria-pressed'),'true');assert.ok(Number(await page.locator('#appendSets').inputValue())>=1);
 await page.locator('#closeDialog').click();assert.equal((await session()).items.length,2);
 await resizeAll('ready',[...basics,'#mainAction'],true);await page.setViewportSize({width:411,height:960});await page.locator('#showPhotoEnd').click();assert.match(await page.locator('#largePhoto').getAttribute('src'),/-1\.jpg$/);await page.locator('#closePhoto').click();assert.match(await page.locator('#exercisePhoto').getAttribute('src'),/-0\.jpg$/);
 await page.setViewportSize({width:411,height:960});await page.locator('#mainAction').click();const beforeMusic=await session();await page.locator('#spotifyNext').click();await page.waitForFunction(()=>!document.querySelector('#spotifyNext').disabled);assert.equal(skippedTracks,1);const afterMusic=await session();assert.equal(afterMusic.id,beforeMusic.id);assert.equal(afterMusic.clock.end,beforeMusic.clock.end);assert.equal(afterMusic.phase,beforeMusic.phase);assert.deepEqual(afterMusic.logs,beforeMusic.logs);await resizeAll('work',[...basics,'#pauseWork','#endWork'],true);assert.ok(await page.locator('#next').isHidden());
 await page.clock.fastForward(41000);await page.locator('#quickLog').waitFor({state:'visible'});
 await page.locator('#kg').fill('37.5');await page.locator('#reps').fill('11');await page.locator('#reps').blur();
 const logControls=[...basics,'#kg','#reps','[data-step="kg:-1"]','[data-step="kg:1"]','[data-step="reps:-1"]','[data-step="reps:1"]','#save','#details','#pauseRest'];
 await resizeAll('rest',logControls,true);
 await page.setViewportSize({width:859,height:954});await page.locator('[data-step="kg:1"]').click();await page.locator('[data-step="reps:1"]').click();assert.equal(await page.locator('#kg').inputValue(),'40');assert.equal(await page.locator('#reps').inputValue(),'12');
 await page.locator('#save').click();assert.equal((await session()).logs.length,1);await resizeAll('confirmed',[...basics,'#pauseConfirmed','#nextSeries']);
 await page.clock.fastForward((await session()).items[0].rest*1000+1000);assert.equal((await session()).phase,'work');assert.equal((await session()).logs.length,1);assert.ok(await page.locator('#next').isVisible());
 await page.clock.fastForward(41000);assert.equal((await session()).phase,'transition');assert.equal(await page.locator('#exercise').innerText(),(await session()).items[1].name);assert.ok(await page.locator('#next').isHidden());await resizeAll('transition',[...logControls,'#same'],true);
 await page.clock.fastForward((await session()).items[1].transition*1000+1000);assert.equal((await session()).phase,'wait');await resizeAll('wait',logControls.filter(s=>s!=='#pauseRest').concat('#same'));
 await page.setViewportSize({width:411,height:960});await page.locator('#same').click();assert.equal((await session()).index,1);assert.equal((await session()).phase,'work');assert.equal((await session()).logs.length,2);
 await page.setViewportSize({width:859,height:954});await page.clock.fastForward(41000);await page.locator('#kg').fill('20');await page.locator('#reps').fill('10');await page.locator('#save').click();
 assert.equal((await session()).phase,'review');
 const add=page.locator('#quickAppend'),finish=page.locator('#nextSeries');
 assert.ok(await add.isVisible());assert.ok((await add.boundingBox()).y<(await finish.boundingBox()).y);
 assert.equal(await page.locator('#quickDefer').isVisible(),false);assert.equal(await page.locator('#quickReplace').isVisible(),false);
 await add.click();const exercise=page.locator('#appendCards [data-exercise=ex0]');
 await exercise.scrollIntoViewIfNeeded();assert.match(await exercise.locator('img').getAttribute('src'),/ex0-0\.jpg$/);
 await exercise.click();await page.locator('#appendSets').fill('1');await page.locator('#dialogSave').click();
 assert.equal((await session()).items.length,3);assert.equal((await session()).items.at(-1).id,'ex0');
 assert.equal((await session()).phase,'transition');assert.equal(await page.locator('#exercise').innerText(),'Leg Press');
 await page.locator('#nextSeries').click();await page.locator('#endWork').click();await page.locator('#kg').fill('20');
 await page.locator('#reps').fill('10');await page.locator('#save').click();await page.locator('#nextSeries').click();
 await page.locator('#finishSave').click();await page.locator('#done').waitFor({state:'visible'});
 const finished=await page.evaluate(()=>JSON.parse(localStorage.getItem('gym-account-v2:'+JSON.parse(localStorage.getItem('gym-selected-v2')).id)).state);assert.equal(finished.session,null);assert.equal(finished.history.length,1);assert.equal(finished.history[0].logs.length,4);assert.equal(finished.history[0].logs.reduce((n,l)=>n+l.kg*l.reps,0),1360);
 await page.locator('#doneJournal').click();await noHorizontal('finished journal');await page.screenshot({path:'fold-inner-journal.png',scale:'css',fullPage:true});
 assert.deepEqual(errors,[]);
 console.log('Fold responsive checks passed:',results.length,'viewport-phase combinations; 4 sets preserved, including the photo-selected additional exercise; total 1360 kg.');
}finally{await writeFile('fold-layout-results.json',JSON.stringify({results,errors},null,2));await browser.close()}
