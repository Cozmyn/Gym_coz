import test from 'node:test';
import assert from 'node:assert/strict';
import {routeHash,parseRoute,createNavigation} from '../public/navigation.js';

test('URL routes are allowlisted; signed-out visitors cannot open private screens',()=>{
 const samples=[
  [{screen:'home'},'#/acasa'],
  [{screen:'account'},'#/cont'],
  [{screen:'journal',detail:'workout-123'},'#/jurnal/workout-123'],
  [{screen:'library',picker:true,detail:'ex16'},'#/exercitii/selectare/ex16'],
  [{screen:'programEditor',detail:'p-draft'},'#/programe/editare/p-draft'],
  [{screen:'analytics',detail:'overview'},'#/progres'],
  [{screen:'analytics',detail:'body'},'#/progres/body'],
  [{screen:'competitions',admin:true,detail:'id-42'},'#/administrare/competitii/id-42'],
 ];
 for(const [route,hash] of samples){
  assert.equal(routeHash(route),hash);
  assert.equal(routeHash(parseRoute(hash)),hash);
  assert.deepEqual(parseRoute(hash,false),{screen:'account'});
  assert.equal(routeHash(route,false),'#/autentificare');
 }
 assert.deepEqual(parseRoute('#/invalid'),{screen:'home'});
 assert.equal(routeHash({screen:'journal',detail:'../private'}),'#/jurnal');
 assert.equal(routeHash({screen:'analytics',detail:'invalid'}),'#/progres');
});
test('navigation creates history only for different screens, preserves OAuth query and restores Back/Forward',()=>{
 const place={pathname:'/',search:'?code=oauth',hash:''},entries=[],restored=[],events={handlers:{},addEventListener(key,fn){this.handlers[key]=fn}};
 const stack={pushState(state,title,url){entries.push(['push',url]);place.hash=url.slice(url.indexOf('#'))},replaceState(state,title,url){entries.push(['replace',url]);place.hash=url.slice(url.indexOf('#'))}};
 let nav;
 nav=createNavigation({member:true,place,stack,events,restore(route){restored.push(route.screen);nav.go(route);return route}});
 nav.start({screen:'home'});
 nav.go({screen:'journal'});
 nav.go({screen:'journal'});
 nav.go({screen:'analytics',detail:'overview'});
 nav.go({screen:'analytics'});
 assert.deepEqual(entries,[['replace','/?code=oauth#/acasa'],['push','/?code=oauth#/jurnal'],['push','/?code=oauth#/progres']]);
 place.hash='#/jurnal';events.handlers.popstate();events.handlers.hashchange();
 place.hash='#/progres';events.handlers.popstate();
 assert.deepEqual(restored,['home','journal','analytics']);
 assert.equal(entries.length,3);
});

test('Back dismisses a dialog without leaving its page and closing can defer navigation',()=>{
 const place={pathname:'/',search:'',hash:'#/acasa'},listeners={},states=[{hash:'#/acasa',state:null}];let cursor=0,dismissed=0;
 const set=(state,url,replace)=>{const entry={hash:url.slice(url.indexOf('#')),state};if(replace)states[cursor]=entry;else{states.splice(++cursor);states[cursor]=entry}place.hash=entry.hash};
 const stack={get state(){return states[cursor].state},pushState(s,t,u){set(s,u,false)},replaceState(s,t,u){set(s,u,true)},back(){cursor--;place.hash=states[cursor].hash}};
 const nav=createNavigation({member:true,place,stack,events:{addEventListener(k,f){listeners[k]=f}},restore:r=>r,dismissOverlay:()=>dismissed++});
 nav.start({screen:'home'});nav.openOverlay();assert.equal(cursor,1);assert.equal(stack.state.gymOverlay,true);
 stack.back();listeners.popstate();assert.equal(dismissed,1);assert.equal(place.hash,'#/acasa');
 nav.openOverlay();nav.closeOverlay();nav.go({screen:'journal'});listeners.popstate();assert.equal(place.hash,'#/jurnal');assert.equal(cursor,1);
 stack.back();listeners.popstate();assert.equal(place.hash,'#/acasa');
});
