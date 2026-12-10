import {randomUUID} from 'node:crypto';
import {digest,token,equal,hashPassword,verifyPassword,passwordNeedsUpgrade,cookie,cookieHeader,safeMutation} from './security.js';
import {BadInput,validateAccount,validateState,revision} from './validate.js';
import {register,readState,writeState} from './repository.js';
import {transaction} from './database.js';
import {consumeLimit,pruneLimits} from './rate-limit.js';
import {accessFor,getProfile,saveProfile,listUsers,setSuspended,createInvitation,listInvitations,revokeInvitation,parsePage} from './profiles.js';
import {insertSport,listSports,readSport,deleteSport,listComposition,saveComposition,deleteComposition} from './sport-repository.js';
import {recordEvents,saveLocation,clearLocations,ownReport,adminReport,listForAdmin,reviewActivity,bodyReport} from './integrity-repository.js';
import {createCompetition,rotateCompetitionCode,previewCompetition,joinCompetition,leaveCompetition,bodySharing,listCompetitions,finalizeCompetition,competitionBoard} from './competition-repository.js';
const SESSION_SECONDS=30*24*60*60,MAX_BODY=4*1024*1024,AUTH_BODY=16*1024;
function json(res,status,body){if(res.destroyed||res.headersSent)return;res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Pragma':'no-cache'});res.end(JSON.stringify(body))}
async function body(req,max=MAX_BODY){const chunks=[];let total=0;const declared=Number(req.headers['content-length']||0);if(declared>max){req.resume();throw new BadInput('Date prea mari.',413)}for await(const chunk of req.iterator({destroyOnReturn:false})){total+=chunk.length;if(total>max){req.resume();throw new BadInput('Date prea mari.',413)}chunks.push(chunk)}try{const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value}catch{throw new BadInput('JSON invalid.')}}
export function createApi(pool,{origin,signupToken='',secure=origin.startsWith('https:')}){
 async function auth(req){const t=cookie(req);if(!t)return null;const [rows]=await pool.execute("SELECT u.id,u.email,COALESCE(a.access_role,'user') AS role FROM login_sessions s JOIN users u ON u.id=s.user_id LEFT JOIN user_access a ON a.user_id=u.id WHERE s.token_hash=? AND s.expires_at>? AND COALESCE(a.is_suspended,0)=0",[digest(t),Date.now()]);return rows[0]??null}
 async function newSession(req,res,user,expectedHash,upgrade=null){
  const old=cookie(req),t=token(),expiry=Date.now()+SESSION_SECONDS*1000;
  await pool.execute('DELETE FROM login_sessions WHERE expires_at<=?',[Date.now()]);
  await transaction(pool,async c=>{
   const [rows]=await c.execute('SELECT password_hash FROM users WHERE id=? FOR UPDATE',[user.id]);
   if(!rows.length||rows[0].password_hash!==expectedHash||(await accessFor(c,user.id)).suspended)throw new BadInput('Autentificarea s-a schimbat. Reconectează-te.',401);
   if(upgrade)await c.execute('UPDATE users SET password_hash=? WHERE id=?',[upgrade,user.id]);
   if(old)await c.execute('DELETE FROM login_sessions WHERE token_hash=?',[digest(old)]);
   await c.execute('INSERT INTO login_sessions (token_hash,user_id,expires_at) VALUES (?,?,?)',[digest(t),user.id,expiry]);
  });res.setHeader('Set-Cookie',cookieHeader(t,secure,SESSION_SECONDS))
 }
 async function limited(res,key,limit,window){if(await consumeLimit(pool,origin+':'+key,limit,window))return false;res.setHeader('Retry-After',String(Math.ceil(window/1000)));json(res,429,{error:'Prea multe încercări. Încearcă mai târziu.'});return true}
 return async function api(req,res,url){
 try{
  const path=url.pathname,method=req.method;
  if(method!=='GET'&&method!=='HEAD'&&!safeMutation(req,origin))return json(res,403,{error:'Cerere din origine nepermisă.'});
  if(path==='/api/auth/signup'&&method==='POST'){
   if(await limited(res,'signup',12,60*60*1000))return;await pruneLimits(pool);
   const b=await body(req,AUTH_BODY);if(typeof b.invite!=='string'||!b.invite||b.invite.length>512)return json(res,403,{error:'Cod de invitație invalid.'});
   const legacy=!!signupToken&&equal(digest(b.invite),digest(signupToken)),inviteHash=legacy?null:digest(b.invite);
   const {email,password}=validateAccount(b,true);
   if(!legacy){const [valid]=await pool.execute('SELECT id FROM account_invitations WHERE token_hash=? AND email=? AND used_at IS NULL AND revoked_at IS NULL AND expires_at>?',[inviteHash,email,Date.now()]);if(!valid.length)return json(res,403,{error:'Cod de invitație invalid, expirat sau utilizat.'})}
   const user={id:randomUUID(),email,hash:await hashPassword(password)};
   try{await register(pool,user,{inviteHash})}catch(e){if(e.code==='ER_DUP_ENTRY')return json(res,409,{error:'Contul există deja.'});throw e}
   await newSession(req,res,user,user.hash);return json(res,201,{user:{id:user.id,email},...await readState(pool,user.id)})
  }
  if(path==='/api/auth/login'&&method==='POST'){
   if(await limited(res,'login-global',60,15*60*1000))return;await pruneLimits(pool);
   const b=await body(req,AUTH_BODY),{email,password}=validateAccount(b);
   if(await limited(res,'login-email:'+email,10,15*60*1000))return;
   const [rows]=await pool.execute('SELECT id,email,password_hash FROM users WHERE email=?',[email]);const user=rows[0];
   if(!await verifyPassword(password,user?.password_hash)||(await accessFor(pool,user.id)).suspended)return json(res,401,{error:'E-mail sau parolă incorectă.'});
   const upgrade=passwordNeedsUpgrade(user.password_hash)?await hashPassword(password):null;
   await newSession(req,res,user,user.password_hash,upgrade);return json(res,200,{user:{id:user.id,email:user.email},...await readState(pool,user.id)})
  }
  if(path==='/api/auth/logout'&&method==='POST'){const b=await body(req,AUTH_BODY),logged=await auth(req);if(b.userId&&logged&&b.userId!==logged.id)return json(res,403,{error:'Identitatea contului diferă.'});const t=cookie(req);if(t)await pool.execute('DELETE FROM login_sessions WHERE token_hash=?',[digest(t)]);res.setHeader('Set-Cookie',cookieHeader('',secure,0));return json(res,200,{ok:true})}
  const user=await auth(req);if(!user)return json(res,401,{error:'Autentificare necesară.'});
  if(path==='/api/state'&&method==='GET')return json(res,200,{user:{id:user.id,email:user.email},...await readState(pool,user.id)});
  if(path==='/api/state'&&method==='PUT'){const b=await body(req);if(b.userId!==user.id)return json(res,403,{error:'Identitatea contului diferă.'});const state=validateState(b.state),expected=revision(b.revision);const result=await writeState(pool,user.id,expected,state);if(result.conflict)return json(res,409,{error:'Versiunea de pe server s-a schimbat.',revision:result.revision});return json(res,200,result)}
  if(path==='/api/competitions'&&method==='GET')return json(res,200,{userId:user.id,...await listCompetitions(pool,user.id,false,parsePage(url.searchParams.get('page')))});
  if(path==='/api/competitions/preview'&&method==='POST'||path==='/api/competitions/join'&&method==='POST'){if(await limited(res,'competition-join:'+user.id,30,3600000))return;const b=await body(req,AUTH_BODY);if(b.userId!==user.id)return json(res,403,{error:'Identitatea contului diferă.'});return json(res,200,{userId:user.id,...await (path.endsWith('/preview')?previewCompetition(pool,user.id,b.code):joinCompetition(pool,user.id,b.membership))})}
  const compPath=path.match(/^\/api\/competitions\/([^/]+)\/(board|leave|body)$/);
  if(compPath&&compPath[2]==='board'&&method==='GET'){if(await limited(res,'competition-board:'+user.id,30,60000))return;return json(res,200,{userId:user.id,...await competitionBoard(pool,user.id,compPath[1],{window:url.searchParams.get('window')||'all',metric:url.searchParams.get('metric')||'points',discipline:url.searchParams.get('discipline'),includeBody:url.searchParams.get('body')==='1'})})}
  if(compPath&&method==='POST'&&['leave','body'].includes(compPath[2])){const b=await body(req,AUTH_BODY);if(b.userId!==user.id)return json(res,403,{error:'Identitatea contului diferă.'});return json(res,200,{userId:user.id,...await (compPath[2]==='leave'?leaveCompetition(pool,user.id,compPath[1]):bodySharing(pool,user.id,compPath[1],b.shareBody))})}
  if(path==='/api/integrity/body'&&method==='GET')return json(res,200,await bodyReport(pool,user.id));
  if(path==='/api/integrity'&&method==='GET')return json(res,200,await ownReport(pool,user.id,url.searchParams.get('kind'),url.searchParams.get('id')));
  if(path==='/api/integrity/events'&&method==='POST'){if(await limited(res,'integrity:'+user.id,600,3600000))return;const b=await body(req,32*1024);if(b.userId!==user.id)return json(res,403,{error:'Identitatea contului diferă.'});return json(res,200,{userId:user.id,...await recordEvents(pool,user.id,digest('integrity:'+cookie(req)),b.events)})}
  if(path==='/api/integrity/location'&&(method==='POST'||method==='DELETE')){const b=await body(req,AUTH_BODY);if(b.userId!==user.id)return json(res,403,{error:'Identitatea contului diferă.'});if(method==='DELETE')return json(res,200,{userId:user.id,...await clearLocations(pool,user.id)});if(await limited(res,'integrity-location:'+user.id,120,3600000))return;return json(res,200,{userId:user.id,...await saveLocation(pool,user.id,b.location)})}
  if(path==='/api/sports'&&method==='GET')return json(res,200,{userId:user.id,...await listSports(pool,user.id,{page:parsePage(url.searchParams.get('page')),from:url.searchParams.get('from'),to:url.searchParams.get('to')})});
  if(path==='/api/sports'&&method==='POST'){const b=await body(req,512*1024);if(b.userId!==user.id)return json(res,403,{error:'Identitatea contului diferă.'});return json(res,200,{userId:user.id,record:await insertSport(pool,user.id,b.record)})}
  const sportPath=path.match(/^\/api\/sports\/([a-zA-Z0-9_-]{1,80})$/);
  if(sportPath&&method==='GET')return json(res,200,{userId:user.id,record:await readSport(pool,user.id,sportPath[1])});
  if(sportPath&&method==='DELETE'){const b=await body(req,AUTH_BODY);if(b.userId!==user.id)return json(res,403,{error:'Identitatea contului diferă.'});return json(res,200,{userId:user.id,...await deleteSport(pool,user.id,sportPath[1])})}
  if(path==='/api/composition'&&method==='GET')return json(res,200,{userId:user.id,...await listComposition(pool,user.id)});
  if(path==='/api/composition'&&method==='PUT'){const b=await body(req,AUTH_BODY);if(b.userId!==user.id)return json(res,403,{error:'Identitatea contului diferă.'});return json(res,200,{userId:user.id,record:await saveComposition(pool,user.id,b.record)})}
  if(path==='/api/composition'&&method==='DELETE'){const b=await body(req,AUTH_BODY);if(b.userId!==user.id)return json(res,403,{error:'Identitatea contului diferă.'});return json(res,200,{userId:user.id,...await deleteComposition(pool,user.id,b.date)})}
  if(path==='/api/profile'&&method==='GET')return json(res,200,await getProfile(pool,user.id));
  if(path==='/api/profile'&&method==='PUT'){const b=await body(req,AUTH_BODY);if(b.userId!==user.id)return json(res,403,{error:'Identitatea contului diferă.'});if(!b.profile||typeof b.profile!=='object'||Array.isArray(b.profile))throw new BadInput('Profil invalid.');return json(res,200,await saveProfile(pool,user.id,b.profile))}
  if(path.startsWith('/api/admin/')){
   if(user.role!=='admin')return json(res,403,{error:'Acces administrativ necesar.'});
   if(method==='GET'&&path==='/api/admin/competitions')return json(res,200,{userId:user.id,...await listCompetitions(pool,user.id,true,parsePage(url.searchParams.get('page')))});
   const adminComp=path.match(/^\/api\/admin\/competitions\/([^/]+)\/(board|rotate|finalize)$/);
   if(adminComp&&adminComp[2]==='board'&&method==='GET'){if(await limited(res,'competition-board:'+user.id,30,60000))return;return json(res,200,{userId:user.id,...await competitionBoard(pool,user.id,adminComp[1],{admin:true,window:url.searchParams.get('window')||'all',metric:url.searchParams.get('metric')||'points',discipline:url.searchParams.get('discipline')})})}
   if(method==='GET'&&path==='/api/admin/integrity')return json(res,200,{userId:user.id,...await listForAdmin(pool,user.id,parsePage(url.searchParams.get('page')),url.searchParams.get('participant'))});
   if(method==='GET'&&path==='/api/admin/integrity/report')return json(res,200,{actorId:user.id,...await adminReport(pool,user.id,url.searchParams.get('participant'),url.searchParams.get('kind'),url.searchParams.get('id'))});
   if(method==='GET'&&path==='/api/admin/users')return json(res,200,{userId:user.id,...await listUsers(pool,parsePage(url.searchParams.get('page')))});
   if(method==='GET'&&path==='/api/admin/invitations')return json(res,200,{userId:user.id,...await listInvitations(pool,parsePage(url.searchParams.get('page')))});
   if(method==='POST'||method==='PUT'){
    const b=await body(req,AUTH_BODY);if(b.userId!==user.id)return json(res,403,{error:'Identitatea contului diferă.'});
    if(path==='/api/admin/competitions'&&method==='POST')return json(res,201,{userId:user.id,...await createCompetition(pool,user.id,b.competition)});
    if(adminComp&&method==='POST'&&['rotate','finalize'].includes(adminComp[2]))return json(res,200,{userId:user.id,...await (adminComp[2]==='rotate'?rotateCompetitionCode(pool,user.id,adminComp[1]):finalizeCompetition(pool,user.id,adminComp[1]))});
    if(path==='/api/admin/integrity/review'&&method==='POST')return json(res,200,{actorId:user.id,...await reviewActivity(pool,user.id,b.review)});
    if(path==='/api/admin/invitations'&&method==='POST')return json(res,201,{userId:user.id,...await createInvitation(pool,user.id,b)});
    const status=path.match(/^\/api\/admin\/users\/([^/]+)\/status$/);
    if(status&&method==='PUT')return json(res,200,{userId:user.id,...await setSuspended(pool,user.id,status[1],b.suspended)});
    const revoke=path.match(/^\/api\/admin\/invitations\/([^/]+)\/revoke$/);
    if(revoke&&method==='POST')return json(res,200,{userId:user.id,...await revokeInvitation(pool,user.id,revoke[1])});
   }
  }
  return json(res,404,{error:'Rută necunoscută.'});
 }catch(e){if(e instanceof BadInput)return json(res,e.status,{error:e.message});if(e.code==='AUTH_BUSY'){res.setHeader('Retry-After','5');return json(res,503,{error:'Autentificare ocupată. Încearcă din nou.'})}console.error('API error:',e.code||e.name);return json(res,503,{error:'Serverul nu este disponibil momentan.'})}
 }
}
