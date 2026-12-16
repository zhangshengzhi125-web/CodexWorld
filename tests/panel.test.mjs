import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {door} from '../.agents/skills/island-panel/scripts/panel.mjs';

const ticket=()=>randomBytes(32).toString('base64url');
const target='http://127.0.0.1:42071/#door='+ticket();
const setup=async(t,enter)=>{
 const instance=await door({enter});
 t.after(instance.close);
 const {origin,hash}=new URL(instance.url);
 const request=(path,headers={},method='GET')=>fetch(origin+path,{method,headers});
 const headers={'X-Door':hash.slice(7),origin};
 return {headers,request,enter:()=>request('/enter',headers,'POST'),
  probe:()=>request('/displayed',{'X-Panel-Probe':'1'})};
};

test('an opened tab is not a display acknowledgement and does not load the house',async t=>{
 let count=0;
 const d=await setup(t,async()=>{count++;return target});
 for(const asset of ['/','/door.js','/door.css','/boat.svg','/day.png','/night.png']){
  const r=await d.request(asset);
  assert.equal(r.status,200,asset);
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.ok((await r.arrayBuffer()).byteLength>0);
 }
 assert.equal((await d.request('/api/state')).status,404);
 assert.equal((await d.request('/ready')).status,403);
 assert.equal((await d.request('/ready',{...d.headers,'X-Door':ticket()})).status,403);
 assert.equal((await d.request('/displayed')).status,403);
 assert.equal((await d.request('/displayed',{'X-Panel-Probe':'1',origin:d.headers.origin})).status,403);
 assert.equal(await (await d.probe()).text(),'pending');
 const ready=await d.request('/ready',d.headers);
 assert.equal(ready.status,204);
 assert.ok(Number(ready.headers.get('x-door-expires'))>Date.now());
 assert.equal(await (await d.probe()).text(),'visible');
 assert.equal(count,0);
});
test('the door is bound to its own origin and permits exactly one entry',async t=>{
 let count=0,finish,start;
 const started=new Promise(resolve=>start=resolve);
 const d=await setup(t,()=>{count++;start();return new Promise(resolve=>finish=()=>resolve(target))});
 assert.equal((await d.request('/enter',{...d.headers,origin:'https://example.invalid'},'POST')).status,403);
 assert.equal((await d.request('/enter',d.headers)).status,404);
 assert.equal(count,0);
 const first=d.enter();await started;
 try{assert.equal((await d.enter()).status,409);}finally{finish();}
 assert.equal((await first).status,200);
 assert.equal((await d.enter()).status,410);
 assert.equal((await d.probe()).status,410);
 assert.equal(count,1);
});
test('an unexpected destination cannot redirect the panel or consume the door',async t=>{
 let count=0;
 const d=await setup(t,async()=>++count===1?'https://example.invalid/':target);
 assert.equal((await d.enter()).status,503);
 assert.equal((await d.enter()).status,200);
 assert.equal(count,2);
});
