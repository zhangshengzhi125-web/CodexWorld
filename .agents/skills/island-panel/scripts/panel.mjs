// One local, short-lived front door per requested Codex panel.
// The house and any private records are opened only after a deliberate click.
import http from 'node:http';
import path from 'node:path';
import {readFileSync,existsSync} from 'node:fs';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {fork} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';

const here=fileURLToPath(import.meta.url),root=path.resolve(path.dirname(here),'../../../..');
const program=path.join(root,'plugins','codex-world');
const assets=path.resolve(path.dirname(here),'../assets');
const host='127.0.0.1',ttl=15*60*1000;
const files=new Map([
 ['/',[assets,'door.html','text/html; charset=utf-8']],
 ['/door.css',[assets,'door.css','text/css; charset=utf-8']],
 ['/door.js',[assets,'door.js','text/javascript; charset=utf-8']],
 ['/boat.svg',[program,'public/boat.svg','image/svg+xml']],
 ['/day.png',[program,'public/azure-day.png','image/png']],
 ['/night.png',[program,'public/azure-night.png','image/png']]
]);
async function enterHouse(){
 const mod=name=>import(pathToFileURL(path.join(program,name)).href);
 const {HOME,DEFAULT_PORT}=await mod('lib/config.mjs');
 const {start,existingUrl}=await mod('server.mjs');
 const port=Number(process.env.CODEX_WORLD_PORT||DEFAULT_PORT);
 if(existsSync(path.join(HOME,".session-"+port))){
  try{return await existingUrl(HOME,port);}catch{/* An old process may have exited. */}
 }
 const house=await start(false);
 return house?house.newUrl():existingUrl(HOME,port);
}
export async function door({enter=enterHouse,lifetime=ttl}={}){
 const key=randomBytes(32).toString('base64url');
 const deadline=Date.now()+lifetime;
 let phase='available',origin,alarm,shown=false;
 const server=http.createServer({maxHeaderSize:8192,requestTimeout:6000,headersTimeout:5000},async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  const reply=(code,body='',type='text/plain; charset=utf-8')=>{
   if(!res.destroyed){res.writeHead(code,{'Content-Type':type,'Content-Length':Buffer.byteLength(body)});res.end(body);}
  };
  if(req.headers.host!==origin.slice(7))return reply(403);
  if(req.method==='GET'&&files.has(req.url)){
   const [dir,name,type]=files.get(req.url);
   try{return reply(200,readFileSync(path.join(dir,name)),type);}catch{return reply(404);}
  }
  // One in-memory acknowledgement for this launch, never persisted. Only the
  // ticket-bearing door page can confirm display. The local probe sees a bit.
  if(req.url==='/displayed'&&req.method==='GET'){
   if(req.headers.origin||req.headers['sec-fetch-site']||req.headers['x-panel-probe']!=='1')return reply(403);
   if(phase!=='available'||Date.now()>=deadline)return reply(410);
   return reply(shown?200:202,shown?'visible':'pending');
  }
  const ready=req.url==='/ready'&&req.method==='GET';
  if(!ready&&(req.url!=='/enter'||req.method!=='POST'))return reply(404);
  const auth=req.headers['x-door'];
  if((!ready||req.headers.origin)&&req.headers.origin!==origin||
    (req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')||
    !/^[a-zA-Z0-9_-]{43}$/.test(auth||'')||!timingSafeEqual(Buffer.from(auth),Buffer.from(key)))return reply(403);
  if(Date.now()>=deadline||phase==='used')return reply(410);
  if(phase!=='available')return reply(409);
  if(ready){
   shown=true;
   res.setHeader('X-Door-Expires',String(deadline));
   return reply(204);
  }
  phase='opening';
  try{
   const target=await enter();
   if(!/^http:\/\/127\.0\.0\.1:\d{2,5}\/#door=[\w-]{43}$/.test(target))throw Error('Bad destination');
   phase='used';reply(200,JSON.stringify({target}),'application/json');
   clearTimeout(alarm);alarm=setTimeout(close,1200);
  }catch{phase='available';reply(503);}
 });
 function close(){clearTimeout(alarm);if(server.listening){server.close();server.closeAllConnections();}}
 await new Promise((ok,no)=>{server.once('error',no);server.listen({host,port:0,exclusive:true},ok);});
 origin='http://'+host+':'+server.address().port;
 alarm=setTimeout(close,lifetime);
 return {url:origin+'/#entry='+key,close};
}
function launch(){
 if(!existsSync(path.join(program,'server.mjs')))throw Error('Missing Codex World');
 const child=fork(here,['--serve'],{cwd:root,execArgv:[],detached:true,windowsHide:true,stdio:['ignore','ignore','ignore','ipc']});
 const timeout=setTimeout(()=>{child.kill();process.exitCode=1;},8000);
 child.once('error',()=>{clearTimeout(timeout);process.exitCode=1;});
 child.once('message',msg=>{
  clearTimeout(timeout);
  if(typeof msg!=='string'||!/^http:\/\/127\.0\.0\.1:\d{2,5}\/#entry=[\w-]{43}$/.test(msg)){child.kill();process.exitCode=1;return;}
  process.stdout.write(msg+'\n');child.disconnect();child.unref();
 });
}
if(process.argv[1]&&path.resolve(process.argv[1])===here){
 if(process.argv[2]==='--serve'&&process.send){
  const active=await door();process.send(active.url);
 }else if(process.argv[2]==='--panel')launch();
 else if(process.argv[2]==='--displayed'){
  const port=Number(process.argv[3]);
  if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid local port');
  const response=await fetch('http://'+host+':'+port+'/displayed',{
   headers:{'X-Panel-Probe':'1'},redirect:'error',signal:AbortSignal.timeout(1800)
  }).catch(()=>null);
  if(!response)console.log('closed');
  else{
   const expected=response.status===200?'visible':response.status===202?'pending':null;
   if(!expected||response.headers.get('content-length')!==String(expected.length)){
    await response.body?.cancel();console.log('unavailable');
   }else console.log(await response.text().catch(()=>'')===expected?expected:'unavailable');
  }
 }
 else console.log('在阿序的家里说「在右侧打开小屋」。');
}
