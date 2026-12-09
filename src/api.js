import {randomUUID} from 'node:crypto';
import {digest,token,equal,hashPassword,verifyPassword,cookie,cookieHeader,safeMutation,limiter} from './security.js';
import {BadInput,validateAccount,validateState,revision} from './validate.js';
import {register,readState,writeState} from './repository.js';
const SESSION_SECONDS=30*24*60*60,MAX_BODY=4*1024*1024;
const rate=limiter(20),signupRate=limiter(8,60*60*1000);
function json(res,status,body){if(res.destroyed)return;res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Pragma':'no-cache'});res.end(JSON.stringify(body))}
async function body(req){const chunks=[];let total=0;for await(const chunk of req){total+=chunk.length;if(total>MAX_BODY)throw new BadInput('Date prea mari.',413);chunks.push(chunk)}try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw new BadInput('JSON invalid.')}}
export function createApi(pool,{origin,signupToken='',secure=origin.startsWith('https:')}){
 async function auth(req){const t=cookie(req);if(!t)return null;const [rows]=await pool.execute('SELECT u.id,u.email FROM login_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?',[digest(t),Date.now()]);return rows[0]??null}
 async function newSession(req,res,user){const old=cookie(req);if(old)await pool.execute('DELETE FROM login_sessions WHERE token_hash=?',[digest(old)]);const t=token(),expiry=Date.now()+SESSION_SECONDS*1000;await pool.execute('DELETE FROM login_sessions WHERE expires_at<=?',[Date.now()]);await pool.execute('INSERT INTO login_sessions (token_hash,user_id,expires_at) VALUES (?,?,?)',[digest(t),user.id,expiry]);res.setHeader('Set-Cookie',cookieHeader(t,secure,SESSION_SECONDS))}
 return async function api(req,res,url){
 try{
  const path=url.pathname,method=req.method,ip=req.socket.remoteAddress||'unknown';
  if(method!=='GET'&&method!=='HEAD'&&!safeMutation(req,origin))return json(res,403,{error:'Cerere din origine nepermisă.'});
  if(path==='/api/auth/signup'&&method==='POST'){
   if(!signupToken)return json(res,403,{error:'Crearea conturilor este dezactivată.'});
   if(!signupRate(ip))return json(res,429,{error:'Prea multe încercări.'});
   const b=await body(req);if(!equal(digest(String(b.invite||'')),digest(signupToken)))return json(res,403,{error:'Cod de invitație invalid.'});
   const {email,password}=validateAccount(b,true),user={id:randomUUID(),email,hash:await hashPassword(password)};
   try{await register(pool,user)}catch(e){if(e.code==='ER_DUP_ENTRY')return json(res,409,{error:'Contul există deja.'});throw e}
   await newSession(req,res,user);return json(res,201,{user:{id:user.id,email},...await readState(pool,user.id)})
  }
  if(path==='/api/auth/login'&&method==='POST'){
   if(!rate('ip:'+ip))return json(res,429,{error:'Prea multe încercări. Încearcă mai târziu.'});
   const b=await body(req),{email,password}=validateAccount(b);
   if(!rate('email:'+email))return json(res,429,{error:'Prea multe încercări.'});
   const [rows]=await pool.execute('SELECT id,email,password_hash FROM users WHERE email=?',[email]);const user=rows[0];
   if(!await verifyPassword(password,user?.password_hash))return json(res,401,{error:'E-mail sau parolă incorectă.'});
   await newSession(req,res,user);return json(res,200,{user:{id:user.id,email:user.email},...await readState(pool,user.id)})
  }
  if(path==='/api/auth/logout'&&method==='POST'){const b=await body(req),logged=await auth(req);if(b.userId&&logged&&b.userId!==logged.id)return json(res,403,{error:'Identitatea contului diferă.'});const t=cookie(req);if(t)await pool.execute('DELETE FROM login_sessions WHERE token_hash=?',[digest(t)]);res.setHeader('Set-Cookie',cookieHeader('',secure,0));return json(res,200,{ok:true})}
  const user=await auth(req);if(!user)return json(res,401,{error:'Autentificare necesară.'});
  if(path==='/api/state'&&method==='GET')return json(res,200,{user,...await readState(pool,user.id)});
  if(path==='/api/state'&&method==='PUT'){const b=await body(req);if(b.userId!==user.id)return json(res,403,{error:'Identitatea contului diferă.'});const state=validateState(b.state),expected=revision(b.revision);const result=await writeState(pool,user.id,expected,state);if(result.conflict)return json(res,409,{error:'Versiunea de pe server s-a schimbat.',revision:result.revision});return json(res,200,result)}
  return json(res,404,{error:'Rută necunoscută.'});
 }catch(e){if(e instanceof BadInput)return json(res,e.status,{error:e.message});console.error('API error:',e.code||e.name);return json(res,503,{error:'Serverul nu este disponibil momentan.'})}
 }
}
