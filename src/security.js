import {randomBytes,createHash,scrypt as rawScrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(rawScrypt),v1={N:32768,r:8,p:1,maxmem:64*1024*1024},v2={...v1,p:3};
let inFlight=0;
async function derive(password,salt,opts){if(inFlight>=2){const error=Error('Authentication busy');error.code='AUTH_BUSY';throw error}inFlight++;try{return await scrypt(password,salt,64,opts)}finally{inFlight--}}
export const digest=value=>createHash('sha256').update(value).digest('hex');
export const token=()=>randomBytes(32).toString('base64url');
export function equal(a,b){const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&timingSafeEqual(x,y)}
export async function hashPassword(password){const salt=randomBytes(16).toString('hex');const key=await derive(password,salt,v2);return 'scrypt-v2:'+salt+':'+key.toString('hex')}
export const passwordNeedsUpgrade=hash=>typeof hash==='string'&&hash.startsWith('scrypt-v1:');
const dummy='scrypt-v2:'+('0'.repeat(32))+':'+('0'.repeat(128));
export async function verifyPassword(password,encoded){try{const [version,salt,expected]=(encoded||dummy).split(':');if(!['scrypt-v1','scrypt-v2'].includes(version)||!(/^[a-f0-9]{32}$/).test(salt)||!(/^[a-f0-9]{128}$/).test(expected))return false;const key=await derive(password,salt,version==='scrypt-v1'?v1:v2);const match=equal(key.toString('hex'),expected);return !!encoded&&match}catch(e){if(e.code==='AUTH_BUSY')throw e;return false}}
export function cookie(req){const match=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('gym_session='));const value=match?.slice(12);return value&&/^[A-Za-z0-9_-]{43}$/.test(value)?value:null}
export function cookieHeader(value,secure,maxAge){return 'gym_session='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(secure?'; Secure':'')}
export function safeMutation(req,origin){return req.headers.origin===origin&&req.headers['x-gym-request']==='1'&&/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')}
export function limiter(limit=10,windowMs=15*60*1000){const map=new Map();return key=>{const now=Date.now();if(map.size>3000)for(const [k,v] of map)if(v.until<=now)map.delete(k);if(map.size>=10000&&!map.has(key))return false;let v=map.get(key);if(!v||v.until<=now){v={count:0,until:now+windowMs};map.set(key,v)}v.count++;return v.count<=limit}}
