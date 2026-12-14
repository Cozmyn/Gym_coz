import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createPool} from '../src/database.js';
import {register} from '../src/repository.js';
import {hashPassword} from '../src/security.js';
import {grantAdmin} from '../src/profiles.js';
const origin='http://localhost:3000',browser=await chromium.launch(),pool=createPool();
const users=[],comps=[],errors=[],password='competition-browser-test-2026';
async function account(admin=false){
 const u={id:randomUUID(),email:'contest-'+randomUUID()+'@test.invalid',hash:await hashPassword(password)};await register(pool,u);users.push(u.id);if(admin)await grantAdmin(pool,u.email);
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(origin);await page.locator('#accountEmail').fill(u.email);await page.locator('#accountPassword').fill(password);await page.locator('#accountSubmit').click();await page.locator('#home').waitFor({state:'visible'});return {u,context,page}
}
async function api(context,path){const r=await context.request.get(origin+'/api/'+path);try{assert.equal(r.status(),200,await r.text());return await r.json()}finally{await r.dispose()}}
try{
 const {u:admin}=await account(true);
 const {u,context,page}=await account();
 const {u:other}=await account();
 await page.locator('#homeAccount').click();await page.locator('#accountProfile').waitFor({state:'visible'});
 await page.locator('#accountProfile').click();await page.locator('#profileName').fill('Participant browser');
 await page.locator('#profileSave').click();await page.waitForFunction(()=>document.querySelector('#profileStatus')?.textContent.includes('salvat'));
 await page.locator('#dialog').evaluate(d=>d.close());await page.locator('#accountBack').click();
 await page.locator('#openCompetitions').click();await page.locator('#competitionRankList .panel').first().waitFor({state:'visible'});
 assert.match(await page.locator('#competitionRankList').innerText(),/Participant browser/);
 assert.equal(await page.locator('#competitionJoin,#competitionAdminCreate,#competitionInviteCode').count(),0);
 const initial=await api(context,'competitions/board');assert.ok(initial.participantCount>=3);
 assert.equal(initial.own.score.recorded.sessions,0);assert.ok(initial.rows.some(r=>!r.isMe));
 assert.ok(!JSON.stringify(initial).includes(other.email));assert.ok(initial.rows.some(r=>r.alias.includes('•••@')));
 assert.equal(await page.locator('#competitionCharts .competition-chart').count(),3);
 await page.locator('#competitionBack').click();
 await page.locator('#quickActivity').click();await page.getByRole('button',{name:'Fotbal',exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('#sportManual').disabled);await page.locator('#sportManual').click();
 await page.locator('#sportReviewMinutes').fill('30');
 const saveResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/sports'&&r.request().method()==='POST'&&r.status()===200,{timeout:20000});
 await page.locator('#sportReviewSave').click();const saved=await (await saveResponse).json();const id=saved.record.id;
 await page.locator('#home').waitFor({state:'visible'});
 let board=await api(context,'competitions/board');assert.equal(board.own.score.recorded.sessions,1);assert.equal(board.own.score.sessions,1);assert.equal(board.own.unapproved,0);
 await page.locator('#openCompetitions').click();await page.locator('#competitionRankList .panel').first().waitFor({state:'visible'});
 board=await api(context,'competitions/board');assert.equal(board.own.score.minutes,30);assert.equal(board.own.score.sessions,1);
 await page.locator('#competitionDiscipline').selectOption('football');await page.waitForFunction(()=>!document.querySelector('#competitionMetric').disabled);
 assert.match(await page.locator('#competitionRankList').innerText(),/30 min/);assert.match(await page.locator('#competitionCharts [data-chart=time]').innerText(),/30 min/);
 await page.locator('#competitionWindow').selectOption('7');await page.waitForFunction(()=>!document.querySelector('#competitionMetric').disabled);
 assert.match(await page.locator('#competitionRankList').innerText(),/Participant browser/);
 await page.screenshot({path:'competition-ranking.png',fullPage:true});
 assert.deepEqual(errors,[]);
 console.log('Common board: all active accounts, no join codes, existing journal totals, automatically credited sport and filters passed.');
}finally{await browser.close();for(const id of comps)await pool.execute('DELETE FROM competitions WHERE id=?',[id]);for(const id of users){await pool.execute('DELETE FROM admin_audit_log WHERE actor_id=?',[id]);await pool.execute('DELETE FROM users WHERE id=?',[id])}await pool.end()}
