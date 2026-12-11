import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {config} from './src/config.js';
import {createPool} from './src/database.js';
import {createApi} from './src/api.js';
const root=fileURLToPath(new URL('./public/',import.meta.url)),cfg=config(),pool=createPool(),api=createApi(pool,{origin:cfg.origin});
import {pruneEvidence} from './src/integrity-repository.js';
const files={'/':'index.html','/index.html':'index.html','/style.css':'style.css','/theme.js':'theme.js','/focus.css':'focus.css','/pages.css':'pages.css','/responsive.css':'responsive.css','/focus-media.css':'focus-media.css','/focus-dual.css':'focus-dual.css','/series.css':'series.css','/app.js':'app.js','/navigation.js':'navigation.js','/pwa.js':'pwa.js','/quick-activity.js':'quick-activity.js','/session-timeout.js':'session-timeout.js','/workout-completion.js':'workout-completion.js','/ui.js':'ui.js','/account-request.js':'account-request.js','/focus-view.js':'focus-view.js','/focus-dialogs.js':'focus-dialogs.js','/workout-device.js':'workout-device.js','/spotify-ui.js':'spotify-ui.js','/account-ui.js':'account-ui.js','/engine.js':'engine.js','/focus-engine.js':'focus-engine.js','/account.js':'account.js','/profile-ui.js':'profile-ui.js','/telemetry.js':'telemetry.js','/location-permission.js':'location-permission.js','/integrity-ui.js':'integrity-ui.js','/competition-ui.js':'competition-ui.js','/activity-met.js':'activity-met.js','/energy.js':'energy.js','/gps.js':'gps.js','/sport-model.js':'sport-model.js','/sport-store.js':'sport-store.js','/sport-ui.js':'sport-ui.js','/sport-history-ui.js':'sport-history-ui.js','/sport-tracker.js':'sport-tracker.js','/body-ui.js':'body-ui.js','/journal.js':'journal.js','/catalog.js':'catalog.js','/programs.js':'programs.js','/library-ui.js':'library-ui.js','/analytics.js':'analytics.js','/analytics-ui.js':'analytics-ui.js','/export.js':'export.js','/manifest.webmanifest':'manifest.webmanifest','/sw.js':'sw.js','/icon.svg':'icon.svg','/icon-192.png':'icon-192.png','/icon-512.png':'icon-512.png','/apple-touch-icon.png':'apple-touch-icon.png','/state-validation.js':'state-validation.js','/backup.js':'backup.js','/spotify.js':'spotify.js'};
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(self), payment=(), usb=()');res.setHeader('Cross-Origin-Resource-Policy','same-origin');res.setHeader('Cache-Control','no-store');if(cfg.production)res.setHeader('Strict-Transport-Security','max-age=31536000');
 res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self' https://accounts.spotify.com https://api.spotify.com; worker-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
 let url;try{if(!req.url?.startsWith('/')||req.url.startsWith('//'))throw Error();url=new URL(req.url,'http://localhost')}catch{res.writeHead(400);return res.end()}
 // Public OAuth application identifier, never user tokens or environment secrets.
 // No service-worker or HTTP caching: server configuration may change independently of Git.
 if(url.pathname==='/api/spotify-config'){
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Allow':'GET, HEAD'});return res.end()}
  res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  return res.end(req.method==='HEAD'?undefined:JSON.stringify(cfg.spotify));
 }
 if(url.pathname.startsWith('/api/'))return api(req,res,url);
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Allow':'GET, HEAD'});return res.end()}
 if(url.pathname==='/health'){try{await pool.query('SELECT 1 FROM account_state LIMIT 1');await pool.query('SELECT 1 FROM body_measurements LIMIT 1');await pool.query('SELECT 1 FROM auth_limits LIMIT 1');await pool.query('SELECT 1 FROM user_profiles LIMIT 1');await pool.query('SELECT 1 FROM user_access LIMIT 1');await pool.query('SELECT 1 FROM account_invitations LIMIT 1');await pool.query('SELECT 1 FROM admin_audit_log LIMIT 1');await pool.query('SELECT 1 FROM sport_activities LIMIT 1');await pool.query('SELECT 1 FROM body_composition LIMIT 1');await pool.query('SELECT 1 FROM integrity_events LIMIT 1');await pool.query('SELECT 1 FROM integrity_locations LIMIT 1');await pool.query('SELECT 1 FROM integrity_reviews LIMIT 1');await pool.query('SELECT 1 FROM integrity_revisions LIMIT 1');await pool.query('SELECT 1 FROM competitions LIMIT 1');await pool.query('SELECT 1 FROM competition_members LIMIT 1');await pool.query('SELECT 1 FROM competition_scores LIMIT 1');res.writeHead(200,{'Content-Type':'application/json'});return res.end(req.method==='HEAD'?undefined:'{"ok":true,"stage":5}')}catch{res.writeHead(503,{'Content-Type':'application/json'});return res.end(req.method==='HEAD'?undefined:'{"ok":false}')}
 }
 const name=Object.hasOwn(files,url.pathname)?files[url.pathname]:/^\/media\/(?:ex(?:[0-9]|[1-4][0-9])-[01]|cardio-(?:bike|treadmill|elliptical))\.jpg$/.test(url.pathname)?url.pathname.slice(1):null;
 if(!name){res.writeHead(404);return res.end('Not found')}
 try{const file=path.join(root,name),info=await stat(file),etag='W/"'+info.size.toString(16)+'-'+Math.trunc(info.mtimeMs).toString(16)+'"';res.setHeader('ETag',etag);res.setHeader('Cache-Control',/\.(jpg|png)$/.test(name)?'public, max-age=3600':'no-cache');res.setHeader('Content-Type',types[path.extname(name)]);if(req.headers['if-none-match']===etag){res.writeHead(304);return res.end()}res.setHeader('Content-Length',info.size);if(req.method==='HEAD'){res.writeHead(200);return res.end()}const content=await readFile(file);res.writeHead(200);res.end(content)}catch{res.removeHeader('Content-Length');res.setHeader('Cache-Control','no-store');res.writeHead(500);res.end('Server error')}
});
server.requestTimeout=30000;server.headersTimeout=15000;server.keepAliveTimeout=5000;
let pruning=false;async function prune(){if(pruning||stopping)return;pruning=true;try{await pruneEvidence(pool)}catch(e){console.error('Integrity retention:',e.code||e.name)}finally{pruning=false}}
server.listen(cfg.port,cfg.host,()=>{console.log('GYM ready');void prune()});
const retentionTimer=setInterval(prune,3600000);retentionTimer.unref();
let stopping=false;function stop(){if(stopping)return;stopping=true;clearInterval(retentionTimer);setTimeout(()=>process.exit(1),10000).unref();server.close(()=>pool.end().finally(()=>process.exit(0)))}process.on('SIGTERM',stop);process.on('SIGINT',stop);
