import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHouse,existingUrl} from '../plugins/codex-world/server.mjs';
import {room,bridgeMock} from './fixture.mjs';
import {uid} from '../plugins/codex-world/lib/config.mjs';
import path from 'node:path';

async function openForTest(t){
 let house;
 t.after(()=>house?.close());
 const {root}=room(t), {invoke}=bridgeMock();
 house=createHouse({root,client:invoke,model:async()=>({mood:'松弛',reply:'在呢。'})});
 const origin=await house.listen(0);
 const post=(key,args={},session='',source=origin)=>fetch(origin+'/api/'+key,{
   method:'POST',headers:{'Content-Type':'application/json','X-Island-Session':session,'origin':source},body:JSON.stringify(args)
 });
 const door=house.newUrl().split('=')[1];const {auth}=await (await post('enter',{door})).json();
 const ask=async(key,v)=>{const r=await post(key,v,auth);assert.equal(r.status,200);return (await r.json()).value;};
 return {house,origin,post,door,auth,ask,root};
}
test('本机校验一次性门票，拒绝越站和未登录访问，资料目录从不直接托管',async t=>{
 const {door,post,auth,origin,root}=await openForTest(t);
 assert(auth);
 assert.equal((await post('enter',{door})).status,401);
 assert.equal((await post('state')).status,401);
 assert.equal((await post('state',{},auth,'http://foreign.invalid')).status,403);
 assert.equal((await post('state',{},auth)).status,200);
 for(const p of ['/home/world.sqlite3','/mcp.json','/api/state','/.session','/server.mjs'])assert.equal((await fetch(origin+p)).status,404);
 const route=await existingUrl(root,Number(new URL(origin).port));
 assert.equal((await post('enter',{door:route.split('=')[1]})).status,200);
 assert.equal((await post('leave',{},auth)).status,200);
 assert.equal((await post('state',{},auth)).status,401);
});
test('同一服务中的两个不同会话接续聊天与记忆，可以翻阅并清除',async t=>{
 const {house,ask,post,auth}=await openForTest(t);
 const p=await ask('memory',{body:'一句话'});
 const id=uid();const r=await ask('ask',{id,text:'写一行中文'});
 assert.equal(r.reply,'在呢。');
 const {auth:second}=await (await post('enter',{door:house.newUrl().split('=')[1]})).json();
 const s=(await(await post('state',{},second)).json()).value;
 assert.equal(s.turns[0].user,'写一行中文');assert.equal(s.memories[0].id,p.id);
 assert.equal((await post('remove',{table:'turns',id},auth)).status,400);
 await ask('remove',{table:'turns',id,confirm:true});assert.equal((await ask('state')).turns.length,0);
 for(let i=0;i<37;i++)house.world.saveTurn({id:uid(),user:'序号 '+i,reply:'收到',mood:'好奇'});
 const state=await ask('state');assert.equal(state.turns.length,30);assert(state.more);
 assert.equal((await ask('turns',{before:state.turns[0].cursor})).length,7);
});
test('六套光线、静态资源、内容类型与 CSP',async t=>{
 const {origin}=await openForTest(t);
 for(const p of ['/','/app.js','/island.js','/pages.js','/icons.js','/style.css','/boat.svg','/islet.png','/atlas.js',
  ...['day','night','dusk'].flatMap(n=>['/'+n+'.png','/azure-'+n+'.png'])]){
  const res=await fetch(origin+p);
  assert.equal(res.status,200);assert.match(res.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
  if(p.endsWith('.png')){
    const buf=Buffer.from(await res.arrayBuffer());assert.equal(buf.readUInt32BE(16),1536);assert.equal(buf.readUInt32BE(20),1024);
  }else assert.ok((await res.text()).length>100);
 }
});
test('搜索私聊原文支持中文、日期、大小写与连续翻页，删除同步给另一窗口',async t=>{
 const {house,ask,auth,post}=await openForTest(t);
 const pulse=await ask('pulse');
 for(let i=0;i<42;i++)house.world.saveTurn({id:uid(),user:'旧书页 '+i,reply:i===0?'BlueBoat 100%':'好',mood:'安静'});
 assert.notEqual((await ask('pulse')).versionMark,pulse.versionMark);
 const a=await ask('search',{query:'旧书'}),b=await ask('search',{query:'旧书',before:a.next});
 const c=await ask('search',{query:'旧书',before:b.next});
 assert.equal(c.items.length,2);assert.equal(c.next,null);
 assert.equal(new Set([...a.items,...b.items,...c.items].map(e=>e.id)).size,42);
 assert.equal((await ask('search',{query:'blueBOAT'})).items.length,1);
 assert.equal((await ask('search',{query:'%'})).items.length,1);
 assert.equal((await ask('search',{query:house.world.moment.day})).items.length,20);
 assert.equal((await post('search',{query:'字'.repeat(161)},auth)).status,400);
 const mark=(await ask('state')).historyMark;
 await ask('remove',{table:'turns',id:c.items[1].id,confirm:true});
 assert.notEqual((await ask('state')).historyMark,mark);
 assert.equal((await ask('search',{query:'blueBOAT'})).items.length,0);
});
test('全新 MCP 进程找回独立记忆，忘记时检查修订号和确认字段',t=>{
 const {root}=room(t);
 function call(tool,args={}){
  const req=[{id:1,method:'initialize',params:{protocolVersion:'2025-06-18'}},{method:'notifications/initialized'},
    {id:2,method:'tools/call',params:{name:tool,arguments:args}}].map(q=>JSON.stringify({jsonrpc:'2.0',...q})).join('\n')+'\n';
  const r=spawnSync(process.execPath,[fileURLToPath(new URL('../plugins/codex-world/mcp.mjs',import.meta.url))],{
    env:{...process.env,CODEX_WORLD_HOME:root},windowsHide:true,input:req,encoding:'utf8',timeout:10000});
  assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout.trim().split('\n').pop()).result;
 }
 const val=x=>{assert(!x.isError);return JSON.parse(x.content[0].text);};
 const saved=val(call('island_keep',{body:'暮色里的灯塔',pinned:true}));
 assert.equal(val(call('island_arrive',{topic:'灯塔'})).memories[0].body,saved.body);
 assert(call('island_forget',{id:saved.id,rev:1,confirm:false}).isError);
 assert(val(call('island_forget',{id:saved.id,rev:1,confirm:true})).removed);
 assert.equal(val(call('island_find')).memories.length,0);
 assert.equal(val(call('island_visit',{item:'pool'})).changed,true);
 assert.equal(val(call('island_visit',{item:'pool'})).changed,false);
 assert.match(JSON.stringify(val(call('island_arrive')).today),/月牙潮池/);
 assert(call('island_keep',{body:'新记忆',extra:'不可添加'}).isError);
 val(call('island_postcard',{note:'聊到纸船的名字'}));
 assert.equal(val(call('island_arrive')).recent[0].reply,'聊到纸船的名字');
 const entry=val(call('island_write',{title:'风',body:'纸船还在桌边'}));
 assert(call('island_write',{day:entry.day,title:'新风',body:'不能覆盖'}).isError);
 assert.equal(val(call('island_diary',{day:entry.day})).entry.title,'风');
});
test('恢复后旧窗口、旧门票和发送预览失效，保留本窗口并暂停主动来信',async t=>{
 const {house,ask,post,auth}=await openForTest(t);
 const {auth:other}=await (await post('enter',{door:house.newUrl().split('=')[1]})).json();
 const spare=house.newUrl().split('=')[1];
 const active=await ask('state');
 await ask('settings',{value:{...active.settings,proactive:true},rev:active.settingsRev});
 await ask('walk',{id:'pool'});const snap=await ask('backup');
 const row=(await ask('bridge/list',{side:'dsh'}))[0];
 await ask('bridge/select',{side:'dsh',id:row.id,confirm:true});
 const preview=await ask('bridge/preview',{side:'dsh',id:row.id,message:'不要发送'});
 await ask('walk',{id:'light'});assert.equal((await ask('state')).today.events.length,2);
 const file=path.basename(snap.file);
 assert.equal((await post('restore',{file},auth)).status,400);
 await ask('restore',{file,confirm:true});
 assert.equal((await post('pulse',{},other)).status,401);
 assert.equal((await post('enter',{door:spare})).status,401);
 assert.equal((await post('bridge/send',{ticket:preview.ticket,confirm:true},auth)).status,409);
 const s=await ask('state');assert.equal(s.today.events.length,1);assert.equal(s.settings.proactive,false);
 assert.equal(s.island.places.find(p=>p.id==='pool').notes.length,1);
});
