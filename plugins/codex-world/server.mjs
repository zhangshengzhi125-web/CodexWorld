import http from 'node:http';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {existsSync, readFileSync, writeFileSync, unlinkSync} from 'node:fs';
import {randomBytes,createHmac, timingSafeEqual} from 'node:crypto';
import {spawn} from 'node:child_process';
import {HOME, ROOT, VERSION, DEFAULT_PORT, Problem,check,object,idOf,dayKey} from './lib/config.mjs';
import {World} from './lib/store.mjs';
import {Mind} from './lib/mind.mjs';
import {Bridge,BRIDGE} from './lib/bridge.mjs';
import {rhythm} from './lib/life.mjs';
import {walk} from './lib/isle.mjs';
import {backups,restore,exportHouse} from './lib/archive.mjs';

const host='127.0.0.1';
const key=()=>randomBytes(32).toString('base64url');
const signature=(auth,value)=>createHmac('sha256',auth).update(value).digest('hex');
const privatePath=(root,port)=>path.join(root,'.session-'+port);
const publicTypes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};
const publicFiles=new Set(['index.html','style.css','app.js','icons.js','island.js','pages.js','atlas.js','islet.png','boat.svg','day.png','night.png','dusk.png','azure-day.png','azure-night.png','azure-dusk.png']);
function reply(res,data,type='application/json; charset=utf-8',status=200){
 if(res.destroyed)return;
 const content=typeof data==='string'||ArrayBuffer.isView(data)?data:JSON.stringify(data??{ok:true});
 res.writeHead(status,{'Content-Type':type,'Content-Length':Buffer.byteLength(content)});res.end(content);
}
async function jsonBody(req,max) {
 check(req.headers['content-type']?.split(';')[0]==='application/json','只接受 JSON。',415);
 check(Number(req.headers['content-length']||0)<=max,'内容过长。',413);
 const buf=[];let n=0;
 for await(const chunk of req){
   n+=chunk.length;check(n<=max,'内容过长。',413);buf.push(chunk);
 }
 try{return object(JSON.parse(Buffer.concat(buf).toString('utf8')));}
 catch{throw new Problem('请求格式有误。');}
}
export function createHouse({root=HOME, model, client, time, idle=75*60*1000}={}){
 const world=new World(root,time);
 const mind=new Mind(world,model),bridge=new Bridge(world,client);
 let origin='',port=0,touched=Date.now(),closed=false,secret=key();
 const tickets=new Map(),sessions=new Map(),nonces=new Map();
 function newUrl(){
  const code=key();tickets.set(code,Date.now()+120000);
  return origin+'/#door='+code;
 }
 const map={
   pulse:()=>({versionMark:world.versionMark,busy:mind.busy?.mode||null,minute:Math.floor(+world.time()/60000)}),
   state:()=>({...world.state(),rhythm,version:VERSION,bridgeInstalled:existsSync(BRIDGE),busy:mind.busy?.mode||null}),
   turns:v=>world.turns(30,v.before),search:v=>world.search(v),page:v=>({page:world.page(v.day),activity:world.activity(v.day)}),
   profile:v=>world.updateProfile(v),settings:v=>world.set('settings',v.value,v.rev),walk:v=>walk(world,v.id),
   memory:v=>world.remember(v),contact:v=>world.contact(v),record:v=>world.journal(v,v.draft===true?world.profile.name:'一起写'),
   action:v=>world.action(v.item,v.value),photo:v=>world.photo(v),remove:v=>world.remove(v),
   resolve:v=>world.resolve(v),ask:v=>mind.request(v),cancel:v=>mind.cancel(v.id),
   backup:()=>({file:world.backup()}),
   backups:()=>backups(world),
   export:v=>{check(v.confirm===true,'需要确认导出内容。');return exportHouse(world);},
   'bridge/status':()=>bridge.status(),'bridge/list':v=>bridge.list(v.side),'bridge/select':v=>bridge.select(v),
   'bridge/read':v=>bridge.read(v),'bridge/preview':(v,s)=>bridge.preview(v,s),'bridge/send':(v,s)=>bridge.send(v,s)
 };
 const server=http.createServer(async(req,res)=>{
   try{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Permissions-Policy','microphone=(),camera=(),geolocation=()');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    check(req.headers.host===host+':'+port,'仅限本机访问。',403);
    const url=req.url;
    if(req.method==='GET'){
      const file=url==='/'?'index.html':url.slice(1);
      check(publicFiles.has(file),'未找到。',404);
      if(file.endsWith('.png')||file.endsWith('.svg'))res.setHeader('Cache-Control','private, max-age=3600');
      return reply(res,readFileSync(path.join(ROOT,'public',file)),publicTypes[path.extname(file)]);
    }
    check(req.method==='POST' && url.startsWith('/api/'),'未找到。',404);
    check(!req.headers.origin||req.headers.origin===origin,'不接受其他来源。',403);
    check(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin','不接受跨站请求。',403);
    const route=url.slice(5);
    if(route==='mint'){
     const {nonce,at,proof}=await jsonBody(req,1024);
     const expected=signature(secret,nonce+':'+at);
     check(typeof proof==='string'&&/^[a-f0-9]{64}$/.test(proof)&&timingSafeEqual(Buffer.from(expected),Buffer.from(proof))
       &&Number.isSafeInteger(at)&&Math.abs(Date.now()-at)<20000&&!nonces.has(nonce),'请重新启动小屋。',401);
     nonces.set(nonce,Date.now()+41000);
     return reply(res,{url:newUrl(),ack:signature(secret,'door:'+nonce)});
    }
    if(route==='enter'){
      const {door}=await jsonBody(req,512);
      check(tickets.get(door)>Date.now(),'门票已失效。请双击桌面「海边小屋」重新进入。',401);
      tickets.delete(door);
      const auth=key();sessions.set(auth,Date.now()+idle);touched=Date.now();return reply(res,{auth});
    }
    const auth=req.headers['x-island-session'];
    check(sessions.get(auth)>Date.now(),'请双击桌面「海边小屋」重新进入。',401);
    sessions.set(auth,Date.now()+idle);touched=Date.now();
    const v=await jsonBody(req,route==='photo'?11600000:60000);
    if(route==='picture'){
      const x=world.picture(v.id);return reply(res,x.data,x.mime);
    }
    if(route==='leave'){sessions.delete(auth);bridge.discard(auth);return reply(res,{closed:true});}
    if(route==='restore'){
      check(!mind.busy,'请在本次回复结束后再恢复。',409);
      const result=restore(world,v);
      sessions.clear();sessions.set(auth,Date.now()+idle);bridge.pending.clear();tickets.clear();
      return reply(res,{value:result});
    }
    check(Object.hasOwn(map,route),'接口不存在。',404);
    const data=await map[route](v,auth);
    reply(res,{value:data??true});
   }catch(e){
    const status=e instanceof Problem?e.status:500;
    if(status===500)console.error('House error',e.code||e.name);
    reply(res,{error:status===500?'这一步没有完成，检查小屋数据目录或稍后再试。':e.message},undefined,status);
   }
 });
 server.headersTimeout=12000;server.requestTimeout=30000;server.keepAliveTimeout=4000;
 const sweep=setInterval(()=>{
  for(const m of [tickets,sessions,nonces])for(const [id,end]of m)if(end<Date.now())m.delete(id);
  bridge.discard();
  if(!mind.busy && Date.now()-touched>idle)close();
 },60000).unref();
 async function listen(p=DEFAULT_PORT) {
  await new Promise((yes,no)=>{
   const err=e=>{server.removeListener('error',err);no(e);};
   server.once('error',err);
   server.listen({host,port:p,exclusive:true},()=>{server.removeListener('error',err);yes();});
  });
  port=server.address().port;origin='http://'+host+':'+port;
  writeFileSync(privatePath(root,port),secret,{mode:0o600});
  return origin;
 }
 function close(){
  if(closed)return;closed=true;clearInterval(sweep);mind.busy?.controller.abort();
  try{if(port&&readFileSync(privatePath(root,port),'utf8')===secret)unlinkSync(privatePath(root,port));}catch{}
  server.close();server.closeAllConnections();world.close();
 }
 return {listen,newUrl,close,world,mind};
}
export async function existingUrl(root=HOME,port=DEFAULT_PORT){
 const secret=readFileSync(privatePath(root,port),'utf8');
 const nonce=key(),at=Date.now(),proof=signature(secret,nonce+':'+at);
 const base='http://'+host+':'+port;
 const req=await fetch(base+'/api/mint',{method:'POST',redirect:'error',headers:{'content-type':'application/json'},
   body:JSON.stringify({at,nonce,proof}),signal:AbortSignal.timeout(3500)});
 const {url,ack}=await req.json();
 check(ack===signature(secret,'door:'+nonce)&&url.startsWith(base+'/#door=')&&/^[\w-]{43}$/.test(url.split('=')[1]),'此端口由其他程序占用。');
 return url;
}
export function openDoor(url){
 const win=process.platform==='win32';
 const edge=win&&[process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA].filter(Boolean)
   .map(base=>path.join(base,'Microsoft','Edge','Application','msedge.exe')).find(existsSync);
 const file=edge||(win?'rundll32.exe':process.platform==='darwin'?'open':'xdg-open');
 const args=edge?['--app='+url,'--window-size=1410,922','--no-first-run']:win?['url.dll,FileProtocolHandler',url]:[url];
 const ui=spawn(file,args,{detached:true,stdio:'ignore',windowsHide:false,shell:false});
 ui.unref();
}
export async function start(open=false){
 const port=Number(process.env.CODEX_WORLD_PORT||DEFAULT_PORT);
 check(Number.isSafeInteger(port)&&port>1024&&port<=65535,'端口无效。');
 const house=createHouse();
 try{
   await house.listen(port);
   process.once('SIGINT',house.close);process.once('SIGTERM',house.close);
   if(open)openDoor(house.newUrl());
   return house;
 }catch(e){
   house.close();
   if(e.code!=='EADDRINUSE')throw e;
   const url=await existingUrl(HOME,port);
   if(open)openDoor(url);
 }
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 start(process.argv.includes('--open')).catch(e=>{
  console.error(e instanceof Problem?e.message:'无法启动小屋，请检查本机端口和目录。',e.code||'');
  process.exitCode=1;
 });
}
