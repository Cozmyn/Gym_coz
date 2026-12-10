import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>readFileSync(join(root,p),'utf8');
const files=dir=>readdirSync(join(root,dir),{withFileTypes:true}).flatMap(x=>x.isDirectory()?files(dir+'/'+x.name):[dir+'/'+x.name]);
const size=p=>statSync(join(root,p)).size;
const code=[...files('public'),...files('src'),'server.js','app.js'].filter(p=>p.endsWith('.js'));
const css=files('public').filter(p=>p.endsWith('.css'));
const images=files('public').filter(p=>/\.(jpg|png|webp)$/.test(p));
test('architecture budgets: small executable modules, external CSS, no new runtime packages',()=>{
 const pkg=JSON.parse(read('package.json'));assert.deepEqual(Object.keys(pkg.dependencies),['mysql2']);
 for(const p of code){const max=p==='public/catalog.js'?36*1024:25*1024;assert.ok(size(p)<=max,p+' exceeds module budget '+max)}
 for(const p of css)assert.ok(size(p)<=16*1024,p+' exceeds stylesheet budget');
 assert.ok(css.reduce((n,p)=>n+size(p),0)<=55*1024,'CSS budget exceeded');
 assert.ok(size('public/index.html')<=40*1024,'Static view shell exceeds budget');
 const html=read('public/index.html');assert.ok(!/\sstyle\s*=|<style\b|\son[a-z]+\s*=/i.test(html),'Keep visual styling and handlers outside markup');
 const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length,'Duplicate DOM IDs');
 for(const p of images)assert.ok(size(p)<=120*1024,p+' exceeds individual image budget');
 assert.ok(images.reduce((n,p)=>n+size(p),0)<=7.5*1024*1024,'Image budget exceeded');
});
test('all browser modules and styles are explicitly served and precached; API never cached',()=>{
 const server=read('server.js'),sw=read('public/sw.js'),html=read('public/index.html');
 const publicFiles=files('public').filter(p=>/\.(js|css)$/.test(p)&&p!=='public/sw.js');
 for(const p of publicFiles){
  const name=p.slice(7);assert.ok(server.includes("'/"+name+"':'"+name+"'"),p+' missing static allowlist');
  assert.ok(sw.includes("'./"+name+"'"),p+' missing offline asset list');
 }
 for(const p of css)assert.ok(html.includes('href="./'+p.slice(7)+'"'),p+' not loaded');
 assert.ok(!/['"]\.\/api\//.test(sw),'API must never be in cache allowlist');
 for(const p of code){execFileSync(process.execPath,['--check',join(root,p)],{stdio:'pipe'});}
});
