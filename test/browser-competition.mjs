import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createPool} from '../src/database.js';
import {register} from '../src/repository.js';
import {hashPassword} from '../src/security.js';
import {grantAdmin} from '../src/profiles.js';
import {ownReport,reviewActivity} from '../src/integrity-repository.js';
const origin='http://localhost:3000',browser=await chromium.launch(),pool=createPool();
const users=[],comps=[],errors=[],password='competition-browser-test-2026';
async function account(admin=false){
 const u={id:randomUUID(),email:'contest-'+randomUUID()+'@test.invalid',hash:await hashPassword(password)};await register(pool,u);users.push(u.id);if(admin)await grantAdmin(pool,u.email);
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(origin);await page.locator('#accountEmail').fill(u.email);await page.locator('#accountPassword').fill(password);await page.locator('#accountSubmit').click();await page.locator('#home').waitFor({state:'visible'});return {u,context,page}
}
async function api(context,path){const r=await context.request.get(origin+'/api/'+path);try{assert.equal(r.status(),200,await r.text());return await r.json()}finally{await r.dispose()}}
try{
 const {u:admin,page:ap}=await account(true);
 await ap.locator('#homeAccount').click();await ap.locator('#accountCompetitionsAdmin').waitFor({state:'visible'});await ap.locator('#accountCompetitionsAdmin').click();await ap.locator('#competitionAdminCreate').click();
 await ap.locator('#competitionName').fill('Browser challenge');await ap.locator('#competitionLength').selectOption('7');await ap.locator('#competitionTeams').fill('A\nB');
 const createdResponse=ap.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/competitions'&&r.request().method()==='POST'&&r.status()===201);
 await ap.locator('#competitionCreateSave').click();const created=await (await createdResponse).json();comps.push(created.competition.id);await ap.locator('#competitionInviteCode').waitFor({state:'visible'});const code=await ap.locator('#competitionInviteCode').inputValue();assert.equal(code,created.code);assert.equal(code.length,24);
 const {u,context,page}=await account();
 await page.locator('#homeAccount').click();await page.locator('#accountProfile').waitFor({state:'visible'});assert.equal(await page.locator('#accountCompetitionsAdmin').isVisible(),false);await page.locator('#accountProfile').click();await page.locator('#profileShareStats').waitFor({state:'visible'});await page.locator('#profileShareStats').check();await page.locator('#profileSave').click();await page.waitForFunction(()=>document.querySelector('#profileStatus')?.textContent.length>0);const profile=await api(context,'profile');assert.equal(profile.profile.shareStats,true);await page.locator('#dialog').evaluate(d=>d.close());await page.locator('#accountBack').click();
 await page.locator('#openCompetitions').click();await page.locator('#competitionJoin').click();await page.locator('#competitionJoinCode').fill(code);await page.locator('#competitionPreview').click();await page.locator('#competitionAlias').fill('Participant browser');await page.locator('#competitionTeam').selectOption('A');await page.locator('#competitionAccept').check();await page.getByRole('button',{name:'Confirmă înscrierea',exact:true}).click();
 await page.locator('#competitionList .panel').filter({hasText:'Browser challenge'}).getByRole('button',{name:'Vezi clasamentul'}).click();await page.locator('#competitionRankList .panel').waitFor({state:'visible'});assert.match(await page.locator('#competitionRankList').innerText(),/Participant browser/);
 await page.locator('#competitionBack').click();await page.locator('#openSports').click();await page.waitForFunction(()=>!document.querySelector('#sportStart').disabled);await page.locator('#sportType').selectOption('football');await page.locator('#sportManual').click();
 await page.locator('#sportReviewMinutes').fill('30');
 const saveResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/sports'&&r.request().method()==='POST'&&r.status()===200,{timeout:20000});await page.locator('#sportReviewSave').click();const saved=await (await saveResponse).json();const id=saved.record.id;
 const report=await ownReport(pool,u.id,'sport',id);await reviewActivity(pool,admin.id,{userId:u.id,kind:'sport',id,decision:'approved',note:'Browser competition test',evidenceHash:report.evidenceHash});
 await page.locator('#sportBack').click();await page.locator('#openCompetitions').click();await page.locator('#competitionList .panel').filter({hasText:'Browser challenge'}).getByRole('button',{name:'Vezi clasamentul'}).click();await page.locator('#competitionRankList .panel').waitFor({state:'visible'});
 const b=await api(context,'competitions/'+created.competition.id+'/board');assert.equal(b.own.score.minutes,30);assert.equal(b.own.score.sessions,1);
 await page.locator('#competitionDiscipline').selectOption('football');await page.waitForFunction(()=>!document.querySelector('#competitionMetric').disabled);assert.match(await page.locator('#competitionRankList').innerText(),/30 min/);
 await page.locator('#competitionWindow').selectOption('7');await page.waitForFunction(()=>!document.querySelector('#competitionMetric').disabled);assert.match(await page.locator('#competitionRankList').innerText(),/Participant browser/);await page.screenshot({path:'competition-ranking.png',fullPage:true});
 await page.locator('#competitionBoardBack').click();await page.locator('#competitionList .panel').getByRole('button',{name:'Părăsește concursul'}).click();await page.waitForFunction(()=>document.querySelector('#competitionList')?.textContent.includes('Nu ești înscris'));assert.deepEqual(errors,[]);
 console.log('Competition UI: admin creation, private invitation, consent, real approved sport, discipline ranking and withdrawal passed.');
}finally{await browser.close();for(const id of comps)await pool.execute('DELETE FROM competitions WHERE id=?',[id]);for(const id of users){await pool.execute('DELETE FROM admin_audit_log WHERE actor_id=?',[id]);await pool.execute('DELETE FROM users WHERE id=?',[id])}await pool.end()}
