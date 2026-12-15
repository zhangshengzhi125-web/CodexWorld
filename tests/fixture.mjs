import {mkdtempSync, rmSync,realpathSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {World} from '../plugins/codex-world/lib/store.mjs';
export function room(t){
 const parent=realpathSync(tmpdir()), root=mkdtempSync(path.join(parent,'island-test-'));
 const list=new Set();let at=new Date('2026-08-03T16:00:00');
 function open(){
  const w=new World(root,()=>new Date(at));list.add(w);return w;
 }
 t.after(()=>{
   for(const w of list)if(w.db.isOpen)w.close();
   const resolved=realpathSync(root);
   if(path.dirname(resolved)===parent&&path.basename(resolved).startsWith('island-test-'))
      rmSync(resolved,{recursive:true,force:true,maxRetries:3});
 });
 return {root,open,now:()=>new Date(at),advance:m=>at=new Date(+at+60000*m),set:v=>at=new Date(v)};
}
export function configure(w,patch){
 return w.set('settings',{...w.settings,...patch},w.read('settings').rev);
}
export function bridgeMock(){
 const state={busy:false,read:true,send:false,selected:'',id:'island-test',title:'模拟窗口',model:'model-test',sent:[],calls:[]};
 const invoke=async(name,a={})=>{
   state.calls.push(name);
   const {id,title,selected,busy,read,send,model}=state;
   const messages=[{role:'system',text:'do not expose'},{role:'assistant',text:'仅测试'}];
   if(name==='dsh_windows')return {selected,items:[{id,title,busy,route:{model}}]};
   if(name==='dsh_status')return {installed:true,desktop_connected:true,bridge_version:'mock'};
   if(name==='dsh_window_select'){state.selected=a.window_id;return {selected:state.selected};}
   if(name==='grok_contact'&&a.action==='target')return {id,title,read,send};
   if(name==='dsh_window_read'||a.action==='read')return {id,messages};
   if(name==='dsh_window_send'||a.action==='send'){
     state.sent.push(a);if(state.failed)throw Error('connection lost');
     return {accepted:true};
   }
   throw Error('unexpected operation');
 };
 return {state,invoke};
}
