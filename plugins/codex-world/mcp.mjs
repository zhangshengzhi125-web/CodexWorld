import {createInterface} from 'node:readline';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {World} from './lib/store.mjs';
import {ROOT,HOME,kinds,moods,uid,check,str,one,dayKey,object,Problem,VERSION} from './lib/config.mjs';
import {BRIDGE} from './lib/bridge.mjs';
import {recall} from './lib/life.mjs';
import {walk,landmarks} from './lib/isle.mjs';

let world;
const spec=(name,description,properties={},required=[],readOnlyHint=true,destructiveHint=false)=>({
 name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},
 annotations:{readOnlyHint,destructiveHint,openWorldHint:false}
});
const text=(maxLength,description)=>({type:'string',maxLength,description});
const question=text(240,'只放要找的主题或关键词，可留空。');
const day=text(10,'本地日期 YYYY-MM-DD。');
const schema=[
 spec('island_status','查看本机小屋日期、昼夜、版本与功能状态，不读取私聊正文。'),
 spec('island_open','用户要求打开海边小屋时，启动本机专用窗口。',{},[],false),
 spec('island_arrive','只在用户进入小屋或要求以小屋人格接续时，载入角色、房内状态、相关记忆和近几轮私聊。',{topic:question}),
 spec('island_find','按用户要求查找小屋长期记忆，返回记录的完整编号与修订号。',{query:question}),
 spec('island_keep','只在用户明确要求保存时记一件事，不保存整段对话或凭据。',{body:text(1200,'简洁的事实'),kind:{type:'string',enum:kinds},pinned:{type:'boolean'}},['body'],false),
 spec('island_forget','仅在用户明确确认具体编号或内容时，移除一条长期记忆。聊天和手记独立保留。',{id:text(36,'由 island_find 返回的完整编号'),rev:{type:'integer'},confirm:{type:'boolean',const:true}},['id','rev','confirm'],false,true),
 spec('island_visit','在虚拟房间互动或应邀在岛上散步。写纸船请使用用户给的原文。散步地点 '+JSON.stringify(landmarks),{item:{type:'string',enum:['tree','cat','sea','coffee','letter',...Object.keys(landmarks)]},value:text(380,'纸船留言')},['item'],false),
 spec('island_diary','阅读用户指定日期的手记与小屋足迹，不返回相册或私聊原文。',{day}),
 spec('island_write','应用户要求给指定日期新增一页手记。不会覆盖已有页面。',{day,title:text(60,'标题'),body:text(7000,'正文'),mood:{type:'string',enum:moods}},['title','body'],false),
 spec('island_postcard','用户明确要求将本次 Codex 话题接回小屋时，仅把用户同意的简短接续语放进小屋聊天。',{note:text(600,'约定好的摘要，不含隐私或其他人的消息')},['note'],false)
];

async function call(name,args){
 const d=schema.find(x=>x.name===name);check(d,'没有这个小屋工具。');object(args);
 const {properties,required}=d.inputSchema;
 check(required.every(k=>Object.hasOwn(args,k))&&Object.keys(args).every(k=>Object.hasOwn(properties,k)),'参数不符合小屋工具定义。');
 world??=new World();
 const w=world;
 switch(name){
  case 'island_status':return {version:VERSION,room:w.moment,bridgeInstalled:existsSync(BRIDGE),memoryEnabled:w.settings.recall};
  case 'island_open':{
   const file=path.join(ROOT,'server.mjs');
   await new Promise((ok,bad)=>{
    const proc=spawn(process.execPath,[file,'--open'],{detached:true,windowsHide:true,stdio:'ignore',cwd:ROOT});
    proc.once('error',bad);proc.once('spawn',()=>{proc.unref();ok();});
   });
   return {launchRequested:true,note:'已请求打开本机小屋。如未出现，请使用桌面快捷方式。'};
  }
  case 'island_arrive':return {...w.context(str(args.topic||'',240,true)),landmarks};
  case 'island_find':return {memories:recall(w.memories,str(args.query||'',240,true),40,false)};
  case 'island_keep':return w.remember(args);
  case 'island_forget':return {removed:w.remove({...args,table:'memories'})};
  case 'island_visit':return Object.hasOwn(landmarks,args.item)?walk(w,args.item):w.action(one(args.item,['tree','cat','sea','coffee','letter']),args.value);
  case 'island_diary':{const k=args.day||dayKey();return {entry:w.page(k),activity:w.activity(k)};}
  case 'island_write':return w.journal(args,w.profile.name);
  case 'island_postcard':return w.saveTurn({id:uid(),reply:str(args.note,600),mood:w.moment.mood},'Codex 接续');
 }
}
const line=x=>process.stdout.write(JSON.stringify(x)+'\n');
const input=createInterface({input:process.stdin,crlfDelay:Infinity});
for await(const raw of input){
 let q;
 try{q=JSON.parse(raw);}catch{line({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid JSON'}});continue;}
 if(q?.id===undefined||q.id===null)continue;
 const out={jsonrpc:'2.0',id:q.id};
 try{
   let result;
   switch(q.method){
    case 'initialize':result={protocolVersion:['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(q.params?.protocolVersion)?q.params.protocolVersion:'2025-06-18',
      capabilities:{tools:{listChanged:false}},serverInfo:{name:'island',version:VERSION}};break;
    case 'ping':result={};break;
    case 'tools/list':result={tools:schema};break;
    case 'tools/call':{
      const value=await call(q.params?.name,q.params?.arguments??{});
      result={content:[{type:'text',text:JSON.stringify(value)}],isError:false};break;
    }
    default:line({...out,error:{code:-32601,message:'Method not found'}});continue;
   }
   line({...out,result});
 }catch(e){
    line({...out,result:{isError:true,content:[{type:'text',text:e instanceof Problem?e.message:'小屋操作未完成，请检查本机目录或稍后再试。'}]}});
 }
}
world?.close();
