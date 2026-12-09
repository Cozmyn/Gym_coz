import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createPool} from './src/database.js';
import {createApi} from './src/api.js';
const root=fileURLToPath(new URL('./public/',import.meta.url)),origin=new URL(process.env.APP_ORIGIN||'http://localhost:3000').origin;
if(process.env.NODE_ENV==='production'&&!origin.startsWith('https:'))throw Error('APP_ORIGIN must use HTTPS in production');
const pool=createPool(),api=createApi(pool,{origin,signupToken:process.env.SIGNUP_TOKEN||''});
const files={'/':'index.html','/index.html':'index.html','/style.css':'style.css','/app.js':'app.js','/engine.js':'engine.js','/focus-engine.js':'focus-engine.js','/account.js':'account.js','/journal.js':'journal.js','/catalog.js':'catalog.js','/programs.js':'programs.js','/library-ui.js':'library-ui.js','/analytics.js':'analytics.js','/analytics-ui.js':'analytics-ui.js','/export.js':'export.js','/manifest.webmanifest':'manifest.webmanifest','/sw.js':'sw.js','/icon.svg':'icon.svg'};
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.webmanifest':'application/manifest+json'};
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
 let url;try{url=new URL(req.url,'http://localhost')}catch{res.writeHead(400);return res.end()}
 if(url.pathname.startsWith('/api/'))return api(req,res,url);
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end()}
 if(url.pathname==='/health'){try{await pool.query('SELECT 1');res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end('{"ok":true,"stage":4}')}catch{res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end('{"ok":false}')}
 }
 const name=Object.hasOwn(files,url.pathname)?files[url.pathname]:/^\/media\/ex(?:[0-9]|[1-4][0-9])-[01]\.jpg$/.test(url.pathname)?url.pathname.slice(1):null;
 if(!name){res.writeHead(404);return res.end('Not found')}
 try{const content=await readFile(path.join(root,name));res.writeHead(200,{'Content-Type':types[path.extname(name)],'Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:content)}catch{res.writeHead(500);res.end('Server error')}
});
server.requestTimeout=30000;server.headersTimeout=15000;
server.listen(process.env.PORT||3000,process.env.HOST||'0.0.0.0');
function stop(){server.close(()=>pool.end().finally(()=>process.exit(0)))}process.on('SIGTERM',stop);process.on('SIGINT',stop);
