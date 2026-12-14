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
   await page.locator('#menu').click();await page.locator('#mFinish').click();await page.locator('#finishSave').click();
   await page.locator('#done').waitFor({state:'visible'});await page.locator('#backHome').click();
   await page.locator('#home').waitFor({state:'visible'});
  }
  for(let i=0;i<2;i++){await begin();await finish();}
  assert.equal(prompts.length,0);assert.equal(await page.evaluate(()=>window.__gpsFixes),0);
  assert.equal(await page.evaluate(()=>window.__gpsWatches),0);assert.deepEqual(alerts,[]);
  assert.deepEqual(errors,[]);
  console.log(engine+': gym works without location prompts or collection');
 }finally{await browser.close()}
}
