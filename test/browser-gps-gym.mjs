import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {createTestAccount,loginTestAccount} from './fixture-accounts.mjs';
const origin='http://localhost:3000';
for(const [engine,browserType,mobile] of [['desktop',chromium,false],['mobile',webkit,true]]){
 const browser=await browserType.launch();
 try{
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile});
  await context.addInitScript(()=>{
   window.__gpsFixes=0;window.__gpsWatches=0;window.__deny=false;
   Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
    getCurrentPosition(success,error){window.__gpsFixes++;if(window.__deny)error({code:1});else success({coords:{latitude:50.1234,longitude:8.1234,accuracy:10},timestamp:Date.now()})},
    watchPosition(){window.__gpsWatches++;return 1},clearWatch(){}
   }});
  });
  const page=await context.newPage(),errors=[],prompts=[],alerts=[];let allow=false;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>{
   if(d.message().startsWith('Permiți accesul la GPS')){prompts.push(d.message());return allow?d.accept():d.dismiss()}
   if(d.type()==='alert')alerts.push(d.message());
   return d.accept();
  });
  const user=await createTestAccount();await page.goto(origin);await loginTestAccount(page,user);
  async function begin(){
   await page.locator('[data-program=A]').click();await page.locator('#warmupChoices').waitFor({state:'visible'});
  }
  async function finish(){
   await page.locator('#skipWarmup').click();await page.locator('#mainAction').click();
   await page.locator('#menu').click();await page.locator('#mFinish').click();
   await page.locator('#done').waitFor({state:'visible'});await page.locator('#backHome').click();
   await page.locator('#home').waitFor({state:'visible'});
  }
  await begin();assert.equal(prompts.length,1);assert.equal(await page.evaluate(()=>window.__gpsFixes),0);
  await finish();assert.equal(await page.evaluate(()=>window.__gpsFixes),0);
  allow=true;await page.evaluate(()=>{window.__deny=true});
  await begin();await page.waitForFunction(()=>window.__gpsFixes===1);
  assert.equal(prompts.length,2);assert.ok(alerts.some(s=>s.includes('setările site-ului')));
  await finish();assert.equal(await page.evaluate(()=>window.__gpsFixes),1,'refusal must not prompt again at finish');
  await page.evaluate(()=>{window.__deny=false});
  await begin();await page.waitForFunction(()=>window.__gpsFixes===2);await finish();
  await page.waitForFunction(()=>window.__gpsFixes===3);assert.equal(prompts.length,3);
  assert.equal(await page.evaluate(()=>window.__gpsWatches),0,'gym must never continuously track');
  assert.deepEqual(errors,[]);
  console.log(engine+': gym GPS decline, denial instructions, grant and no continuous tracking passed');
 }finally{await browser.close()}
}
