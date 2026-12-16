import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_CORE));
const qa=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../scratch/panel-ui');
fs.mkdirSync(qa,{recursive:true});
const folder=fs.mkdtempSync(path.join(qa,'user-')),home=path.join(folder,'isolated');
process.env.CODEX_WORLD_HOME=home;
const tmp=net.createServer();
await new Promise(ok=>tmp.listen(0,'127.0.0.1',ok));const port=tmp.address().port;
await new Promise(ok=>tmp.close(ok));
process.env.CODEX_WORLD_PORT=String(port);
const {door}=await import(pathToFileURL(path.resolve('.agents/skills/island-panel/scripts/panel.mjs')));
const origin=url=>new URL(url).origin;
const auth=url=>new URL(url).hash.slice(7);
const seen=async url=>(await promisify(execFile)(process.execPath,['.agents/skills/island-panel/scripts/panel.mjs','--displayed',new URL(url).port],{encoding:'utf8',windowsHide:true})).stdout.trim();
const post=(url,key=auth(url),site=origin(url))=>fetch(origin(url)+'/enter',{method:'POST',headers:{origin:site,'X-Door':key}});
const dummy='http://127.0.0.1:'+port+'/#door='+randomBytes(32).toString('base64url');
let activated=0,release,started;
const startedAt=new Promise(ok=>started=ok);
const fake=await door({enter:async()=>{activated++;started();return new Promise(ok=>release=()=>ok(dummy))}});
try{
 assert.equal((await fetch(origin(fake.url)+'/ready')).status,403);
 assert.equal((await fetch(origin(fake.url)+'/displayed')).status,403);
 assert.equal((await post(fake.url,'bad')).status,403);
 assert.equal((await post(fake.url,auth(fake.url),'https://example.invalid')).status,403);
 assert.equal((await fetch(origin(fake.url)+'/enter')).status,404);
 assert.equal((await fetch(origin(fake.url)+'/api/state')).status,404);
 assert.equal(activated,0);const first=post(fake.url);await startedAt;
 assert.equal((await post(fake.url)).status,409);release();assert.equal((await first).status,200);
 assert.equal((await post(fake.url)).status,410);assert.equal(activated,1);
}finally{fake.close();}
const start=await door();
const view=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN,chromiumSandbox:true,args:['--disable-background-networking','--mute-audio']});
const hits=[],errors=[];
try{
 const c=await view.newContext({viewport:{width:480,height:884},locale:'zh-CN',reducedMotion:'reduce'});
 await c.route('**/*',r=>origin(r.request().url()).startsWith('http://127.0.0.1:')?r.continue():r.abort());
 const hidden=await c.newPage();
 hidden.on('pageerror',e=>errors.push(e.message));
 const short=await door({lifetime:2500,enter:async()=>{throw Error('never enter')}});
 try{
  await hidden.setViewportSize({width:365,height:195});
  await hidden.goto(short.url,{waitUntil:'domcontentloaded'});
  await hidden.waitForSelector('#enter:enabled');
  await hidden.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
  assert.equal(await seen(short.url),'pending');
  const ready=hidden.waitForResponse(r=>new URL(r.url()).pathname==='/ready',{timeout:3000});
  await hidden.setViewportSize({width:465,height:850});
  const expires=Number((await ready).headers()['x-door-expires']);
  assert(expires>Date.now());
  assert.equal(await seen(short.url),'visible');
  await hidden.waitForSelector('#enter:disabled',{timeout:3500});
  assert(Date.now()>=expires-70);
  assert.match(await hidden.locator('footer').textContent(),/已失效/);
  assert.equal(await hidden.evaluate(()=>sessionStorage.getItem('arrival')),null);
  assert(!fs.existsSync(home));
 }finally{short.close();await hidden.close();}
 console.log('PASS offscreen button stays pending, resize confirms visibility, expiry follows original launch and clears ticket');
 const page=await c.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>hits.push([r.method(),new URL(r.url()).pathname]));
 assert.equal(await seen(start.url),'pending');
 const receipt=page.waitForResponse(r=>new URL(r.url()).pathname==='/ready');
 await page.goto(start.url);await page.waitForSelector('#enter:enabled');await page.locator('#house').evaluate(el=>el.decode());
 assert.equal((await receipt).status(),204);assert.equal(await seen(start.url),'visible');
 assert.equal(page.url(),origin(start.url)+'/');
 assert(!fs.existsSync(home));assert(!hits.some(x=>x[0]==='POST'));
 await page.reload();await page.waitForSelector('#enter:enabled');await page.locator('#house').evaluate(el=>el.decode());
 for(const [width,height] of [[320,724],[472,832],[843,446],[995,956]]){
  await page.setViewportSize({width,height});
  await page.screenshot({path:path.join(qa,'door-'+width+'.png')});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await page.setViewportSize({width:480,height:864});
 assert(!fs.existsSync(home));
 await page.click('#enter');await page.waitForSelector('#bar button');
 assert(fs.existsSync(path.join(home,'world.sqlite3')));assert.equal(page.url(),'http://127.0.0.1:'+port+'/#home');
 await page.screenshot({path:path.join(qa,'isolated-room.png')});
 const sibling=await door();const extra=await c.newPage();
 try{await extra.goto(sibling.url);await extra.click('#enter');await extra.waitForSelector('#bar button');assert.equal(extra.url(),page.url());}
 finally{sibling.close();}
 assert.deepEqual(errors,[]);assert.equal(hits.filter(x=>x[1]==='/enter').length,1);
 console.log('PASS local welcome, one use, private until click, fresh home, 2nd entry on same server, 4 layouts and no page errors');
}finally{start.close();await view.close();}
process.exit(0);
