import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createTestAccount,loginTestAccount} from './fixture-accounts.mjs';
const origin='http://localhost:3000',browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:360,height:640},isMobile:true,hasTouch:true});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
const view=async (hash,id)=>{await page.waitForURL(u=>u.hash===hash);await page.locator('#'+id).waitFor({state:'visible'})};
async function tap(id,hash,screen){
 const target=page.locator('#'+id);
 await target.scrollIntoViewIfNeeded();
 // Use the actual fixed-footer link hit target without a forced click.
 const box=await target.boundingBox();assert.ok(box,id+' has no layout');
 const x=box.x+box.width/2,y=box.y+box.height/2;
 const hit=await page.evaluate(({x,y,id})=>document.elementFromPoint(x,y)?.closest('#'+id)?.id,{x,y,id});
 assert.equal(hit,id,'Shortcut must receive touch input, not the fixed navigation');
 await page.touchscreen.tap(x,y);
 await view(hash,screen);
 await page.waitForFunction(()=>window.scrollY<=2);
}
async function quick(){
 await page.locator('#quickActivity').click();
 await page.getByRole('button',{name:'Alergare',exact:true}).click();
 await view('#/activitate-rapida','sports');
}
try{
 const user=await createTestAccount();await page.goto(origin);await loginTestAccount(page,user);
 assert.equal(await page.locator('#home #openSports,#home #openCompetitions').count(),0);
 assert.equal(await page.locator('nav #openSports').count(),0);assert.equal(await page.locator('nav #openCompetitions').count(),1);
 await quick();assert.equal(await page.locator('#sportType').inputValue(),'run');await page.goBack();await view('#/acasa','home');
 for(const [width,height] of [[320,600],[360,640],[411,960],[859,954],[954,411]]){
  await page.setViewportSize({width,height});
  await quick();
  await page.goBack();await view('#/acasa','home');
  await tap('openCompetitions','#/competitii','competitions');
  await page.goBack();await view('#/acasa','home');
 }
 await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));await page.reload();await view('#/acasa','home');
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await page.setViewportSize({width:360,height:640});
 await quick();
 await page.waitForFunction(()=>!document.querySelector('#sportStart').disabled);
 await page.reload();await view('#/acasa','home');
 // An unavailable API must not make the feature entrypoint inert.
 await page.route('**/api/competitions/board?*',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Server de test indisponibil'})}));
 await tap('openCompetitions','#/competitii','competitions');
 await page.waitForFunction(()=>document.querySelector('#competitionFeedback').textContent.includes('Server de test'));
 await page.unroute('**/api/competitions/board?*');
 await page.goBack();await view('#/acasa','home');
 await context.setOffline(true);await page.locator('#serverConnection').waitFor({state:'visible'});assert.equal(await page.locator('#app').getAttribute('inert'),'');
 await context.setOffline(false);await page.locator('#serverConnection').waitFor({state:'hidden'});await quick();await page.waitForFunction(()=>!document.querySelector('#sportManual').disabled);
 await page.goBack();await view('#/acasa','home');await tap('openCompetitions','#/competitii','competitions');
 assert.deepEqual(errors,[]);
 console.log('Sports and competitions shortcuts: real touch hit targets at 5 viewport sizes, native routes, Back, refresh, cached PWA, offline and API errors passed.');
}finally{await browser.close()}
