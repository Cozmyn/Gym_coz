import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {createTestAccount,loginTestAccount} from './fixture-accounts.mjs';

const origin='http://localhost:3000';
const machines=['bike','treadmill','elliptical'];
const names=['Bicicletă','Bandă de alergare','Eliptică'];
const cases=[
 {width:320,height:480}, {width:320,height:600}, {width:360,height:640},
 {width:390,height:844}, {width:411,height:960}, {width:859,height:954},
 {width:600,height:360}, {width:800,height:360}, {width:954,height:411},
 {width:768,height:600}, {width:1024,height:600}, {width:1366,height:768},
 {width:1920,height:1080},
];

async function layout(page, label, viewport) {
  await page.waitForFunction(()=>[...document.querySelectorAll('#warmupChoices img')]
    .every(img=>img.complete&&img.naturalWidth>0&&img.naturalHeight>0));
  const result=await page.evaluate(()=>{
    const live=document.querySelector('#live');
    const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
    return {
      viewport:{w:innerWidth,h:innerHeight},
      live:rect(live),width:live.clientWidth,scrollWidth:live.scrollWidth,
      height:live.clientHeight,scrollHeight:live.scrollHeight,
      cards:[...document.querySelectorAll('#warmupChoices button')].map(button=>{
        const img=button.querySelector('img'), b=rect(button), p=rect(img);
        const hit=document.elementFromPoint(p.x+p.w/2,p.y+p.h/2);
        return {id:button.dataset.machine,button:b,photo:p,hit:hit?.closest('button')===button,
          objectFit:getComputedStyle(img).objectFit,natural:[img.naturalWidth,img.naturalHeight]};
      }),
      start:rect(document.querySelector('#warmupStart')),
      skip:rect(document.querySelector('#skipWarmup')),
    };
  });
  const fail=reason=>label+': '+reason+' '+JSON.stringify(result);
  assert.equal(result.cards.length,3,fail('three choices'));
  assert.ok(result.scrollWidth<=result.width+2,fail('horizontal overflow'));
  for(const [index,card] of result.cards.entries()){
    const b=card.button,p=card.photo;
    assert.equal(card.id,machines[index],fail('order'));
    assert.ok(b.w>=44&&b.h>=44&&p.w>=44&&p.h>=44,fail('touch area/photo'));
    assert.equal(card.objectFit,'contain',fail('uncropped photo'));
    assert.deepEqual(card.natural,[850,569],fail('decoded image'));
    assert.ok(b.x>=Math.max(0,result.live.x)-1&&b.right<=Math.min(result.viewport.w,result.live.right)+1&&
      b.y>=0&&b.bottom<=result.viewport.h+1,fail('fully visible card'));
    assert.ok(p.x>=b.x&&p.right<=b.right+1&&p.y>=b.y&&p.bottom<=b.bottom+1,fail('photo inside button'));
    assert.ok(card.hit,fail('image receives pointer/touch'));
    if(index)assert.ok(b.x>=result.cards[index-1].button.right-1&&
      Math.abs(b.y-result.cards[0].button.y)<=1&&Math.abs(b.w-result.cards[0].button.w)<=1,fail('equal columns'));
  }
  // Extremely short portrait and keyboard layouts can scroll vertically.
  // Normal desktop/phone viewports and landscape must keep Start reachable.
  if(viewport.height>=521||viewport.width>=600){
    assert.ok(result.scrollHeight<=result.height+2,fail('vertical overflow'));
    assert.ok(result.start.bottom<=result.viewport.h+1&&result.skip.bottom<=result.viewport.h+1,fail('start and skip visible'));
  }
  console.log(label+' '+JSON.stringify({cards:result.cards.map(c=>[c.id,Math.round(c.button.w),Math.round(c.photo.h)]),scroll:result.scrollHeight-result.height}));
  return result.cards;
}

for(const [engine,browserType] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await browserType.launch();
 try{
  for(const mobile of [false,true]){
   const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1});
   try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const user=await createTestAccount();
    await page.goto(origin);await loginTestAccount(page,user);
    await page.locator('[data-program=A]').click();
    await page.waitForFunction(()=>document.querySelector('#live').dataset.phase==='warmup-ready');
    const sizes=mobile?cases.filter(x=>x.width<=954):cases;
    for(const viewport of sizes){
      await page.setViewportSize(viewport);
      const label=engine+'-'+(mobile?'mobile':'web')+'-'+viewport.width+'x'+viewport.height;
      const cards=await layout(page,label,viewport);
      for(const [i,card] of cards.entries()){
        const x=card.photo.x+card.photo.w/2,y=card.photo.y+card.photo.h/2;
        if(mobile)await page.touchscreen.tap(x,y);
        else await page.mouse.click(x,y);
        assert.equal(await page.locator('#exercise').innerText(),names[i],label);
        assert.equal(await page.locator('[data-machine='+card.id+']').getAttribute('aria-pressed'),'true');
        assert.equal(await page.locator('#warmupChoices [aria-pressed=true]').count(),1);
        assert.equal(await page.locator('#time').innerText(),'00:00','selection must not start workout');
        assert.equal(await page.locator('#live').getAttribute('data-phase'),'warmup-ready');
      }
      if([320,390,859,1366].includes(viewport.width)&&viewport.height!==480)
        await page.screenshot({path:'warmup-picker-'+label+'.png',scale:'css'});
    }
    await page.setViewportSize(mobile?{width:390,height:844}:{width:1366,height:768});
    // Native keyboard activation works, and selected state survives reload.
    if(!mobile){
      await page.locator('[data-machine=bike]').focus();
      await page.keyboard.press('Space');
    }else await page.locator('[data-machine=bike] img').tap();
    assert.equal(await page.locator('[data-machine=bike]').getAttribute('aria-pressed'),'true');
    await page.reload();await page.waitForFunction(()=>document.querySelector('#live').dataset.phase==='warmup-ready');
    assert.equal(await page.locator('[data-machine=bike]').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#time').innerText(),'00:00');
    await page.locator('#warmupStart').click();
    await page.waitForFunction(()=>document.querySelector('#live').dataset.phase==='warmup');
    assert.equal(await page.locator('#warmupChoices').isVisible(),false);
    assert.ok(await page.locator('#exercisePhoto').isVisible());
    assert.match(await page.locator('#exercisePhoto').getAttribute('src'),/cardio-bike\.jpg$/);
    await page.locator('#endWarmup').click();
    await page.waitForFunction(()=>document.querySelector('#live').dataset.phase==='warmup-log');
    assert.ok(await page.locator('#warmupSave').isVisible());
    assert.deepEqual(errors,[]);
   }finally{await context.close()}
  }
 }finally{await browser.close()}
}
console.log('Warmup selector: all three complete photos, real image clicks/taps, keyboard, viewport fit, selection persistence and start passed in Chromium and WebKit.');
