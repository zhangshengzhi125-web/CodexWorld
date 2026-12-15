import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import {homedir} from 'node:os';
import { check, one, idOf, str, noSecrets, uid, Problem, VERSION } from './config.mjs';

// Public stdio entry point of the user's existing local plug-in. Never read bridge credentials.
export const BRIDGE=path.resolve(process.env.CODEX_WORLD_BRIDGE || path.join(process.env.LOCALAPPDATA||homedir(),'DSH-Bridge','DshBridge.exe'));
const approved=new Set(['dsh_status','dsh_windows','dsh_window_select','dsh_window_send','dsh_window_read','grok_contact']);
export function invokeBridge(name,args={}){
 check(approved.has(name),'对话桥没有开放这个操作。');
 check(existsSync(BRIDGE),'找不到本机 DSH 对话桥。小屋私聊仍可用。',503);
 return new Promise((resolve,reject)=>{
   const p=spawn(BRIDGE,['--mcp'],{windowsHide:true,cwd:path.dirname(BRIDGE),stdio:['pipe','pipe','ignore'],shell:false});
   let done=false,buf='';
   const end=(e,data)=>{
     if(done)return;done=true;clearTimeout(timeout);
     p.stdin.end();if(p.exitCode===null)p.kill();
     if(e)reject(new Problem(e,502));else resolve(data);
   };
   const timeout=setTimeout(()=>end('等待对话桥超时，请到原窗口核对状态。'),20000);
   const rpc=(id,method,params)=>p.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method,params})+'\n');
   p.on('error',()=>end('对话桥启动失败。'));p.stdin.on('error',()=>end('对话桥连接中断。'));
   p.on('close',()=>end('对话桥已断开。'));
   p.stdout.setEncoding('utf8');
   p.stdout.on('data',chunk=>{
     buf+=chunk;if(buf.length>2500000)return end('对话桥返回的数据过多。');
     while(!done&&buf.includes('\n')){
       const pos=buf.indexOf('\n'),line=buf.slice(0,pos).trim();buf=buf.slice(pos+1);
       if(!line)continue;
       try {
         const q=JSON.parse(line);
         if(q.error)return end('原桥返回错误，请核对桌面状态。');
         if(q.id===1){
           if(q.result?.serverInfo?.name!=='dsh-bridge')return end('目标并非 DSH 对话桥。');
           rpc(undefined,'notifications/initialized',{});
           rpc(2,'tools/call',{name,arguments:args});
         }else if(q.id===2){
           const t=q.result?.content?.[0]?.text||'';
           if(q.result?.isError)return end(t.slice(0,350)||'原桥拒绝了请求。');
           const obj=JSON.parse(t);
           if(!obj||obj.ok===false)return end('对话桥请求失败。');
           end(null,obj);
         }
       }catch{return end('对话桥返回的数据无法识别。');}
     }
   });
   rpc(1,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'codex-world',version:VERSION}});
 });
}
function legalId(id){check(typeof id==='string'&&id.trim()===id&&id.length>0&&id.length<=250&&!/[\u0000-\u001f]/.test(id),'请从窗口列表选择目标。');return id;}
function target(side,t,selected){
 const full=legalId(t.id);
 return {id:full,title:String(t.title||'未命名').slice(0,130),project:String(t.project||'').slice(0,120),
  model:String(t.route?.model||'').slice(0,96),provider:String(t.route?.provider||'').slice(0,64),
  active:!!t.active,front:!!t.front,busy:!!t.busy,read:side==='dsh'||t.read===true,
  send:side==='dsh'?selected===full:t.send===true};
}
export class Bridge {
 constructor(world,client=invokeBridge){this.world=world;this.client=client;this.pending=new Map();}
 async status(){
  const x=await this.client('dsh_status');
  return {installed:!!x.installed,version:x.bridge_version||'',connected:!!x.desktop_connected};
 }
 async list(side){
  one(side,['dsh','grok']);
  if(side==='grok')return [target(side,await this.client('grok_contact',{action:'target'}))];
  const data=await this.client('dsh_windows');
  return (data.items||[]).map(t=>target(side,t,data.selected));
 }
 async find(side,id){
   legalId(id);
   const t=(await this.list(side)).find(z=>z.id===id);
   check(t,'目标已变化，请重新选择。',409);return t;
 }
 async select({side,id,confirm}){
   check(side==='dsh'&&confirm===true,'请明确选择 DSH 目标。');
   await this.find(side,id);
   const t=await this.client('dsh_window_select',{window_id:id});
   check(t.selected===id,'目标不符，请刷新。',409);
   return true;
 }
 async read({side,id}){
   const t=await this.find(side,id);
   check(t.read,'此目标没有读取权限。',403);
   const x=side==='dsh'?await this.client('dsh_window_read',{window_id:id}):await this.client('grok_contact',{id,action:'read'});
   check(x.id===id,'目标变化，未显示文字。',409);
   return {busy:!!x.busy,waiting:!!x.waiting,messages:(x.messages||[]).filter(m=>['user','assistant'].includes(m.role))
     .slice(-10).map(m=>({role:m.role,text:String(m.text||'').slice(0,5000),partial:!!m.partial}))};
 }
 async preview({side,id,message},owner=''){
   message=noSecrets(str(message,5000));
   const t=await this.find(side,id);
   check(t.send&&!t.busy,'请先确认原桥的目标与发送权限，等待窗口空闲。',409);
   const now=Date.now(),ticket=uid();
   for(const [k,v] of this.pending)if(v.expires<now)this.pending.delete(k);
   check(this.pending.size<50,'待确认草稿过多，请稍后再试。',429);
   this.pending.set(ticket,{side,t,message,owner,expires:now+90000});
   return {ticket,side,target:t,message};
 }
 discard(owner){
  for(const [ticket,item] of this.pending)if(item.owner===owner||item.expires<=Date.now())this.pending.delete(ticket);
 }
 async send({ticket,confirm},owner=''){
   check(confirm===true,'请确认收件人和正文。');
   const item=this.pending.get(idOf(ticket));
   check(!item||item.owner===owner,'请在核对原文的窗口提交。',403);
   this.pending.delete(ticket);
   check(item&&item.expires>Date.now(),'预览过期或已经提交，请核对原窗口。',409);
   const {side,t,message}=item,id=t.id;
   const live=await this.find(side,id);
   check(live.send&&!live.busy&&live.title===t.title&&live.project===t.project&&live.provider===t.provider&&live.model===t.model,
     '收件窗口或模型已变化，未提交。请重新核对。',409);
   const insert=this.world.run("INSERT OR IGNORE INTO delivery VALUES(?,?,'unknown')",ticket,Date.now());
   check(insert.changes,'这封信已经提交，请检查原窗口。',409);
   try{
    const r=side==='dsh'?await this.client('dsh_window_send',{window_id:id,message,wait_seconds:0})
      :await this.client('grok_contact',{id,action:'send',message});
    check(r.accepted===true||r.queued===true||r.ticket,'原桥未能确认送达。',502);
    const status=r.queued?'queued':'accepted';
    this.world.run('UPDATE delivery SET state=? WHERE id=?',status,ticket);
    return {status,note:String(r.note||'已交给原桥，请在原窗口查看。').slice(0,230)};
   }catch(e){
    throw new Problem('请先在原窗口确认是否送达，不会自动重发。'+(e instanceof Problem?e.message:''),502);
   }
 }
}
