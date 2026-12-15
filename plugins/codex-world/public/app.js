import {icon} from './icons.js';
import {home,houseActions,showChat,checkLetter,silence,updateClock} from './island.js';
import {pages,actions,endContact} from './pages.js';
import {atlas,atlasActions} from './atlas.js';

export const $=(s,el=document)=>el.querySelector(s);
export const $$=(s,el=document)=>[...el.querySelectorAll(s)];
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const btn=(act,title,symbol='',cl='soft',extra='')=>`<button type="button" class="${cl}" data-do="${act}" title="${esc(title)}" aria-label="${esc(title)}" ${extra}>${symbol?icon(symbol,cl.includes('tiny')?16:19):''}${cl.split(' ').includes('ic')?'':esc(title)}</button>`;
export const opt=(items,current)=>items.map(v=>{const [k,s]=Array.isArray(v)?v:[v,v];return `<option value="${esc(k)}" ${current===k?'selected':''}>${esc(s)}</option>`;}).join('');
export const tag=v=>`<span class="tag">${esc(v)}</span>`;
export const empty=(symbol,msg,hint='')=>`<div class="empty">${icon(symbol,37)}<h3>${esc(msg)}</h3><p>${esc(hint)}</p></div>`;
export const fid=id=>`data-id="${esc(id)}"`;
export const date=v=>new Date(v).toLocaleDateString('zh-CN',{month:'long',day:'numeric'});
export const time=v=>new Date(v).toTimeString().slice(0,5);
export const S={data:null,page:'home',pending:null,draft:'',older:[],hasOlder:null,lights:false,photoUrls:new Map(),filter:'',q:''};
const navs={home:'小屋',atlas:'小岛',memory:'记忆',diary:'手记',album:'相册',social:'联络'};
const dialog=$('#sheet');
let auth='',seq=0,timer,dead=false,lastMinute=-1,refreshLater=false;
export function toast(message,ms=3200){
 let el=$('#toast');
 if(dialog.open){el=$('#modal-toast')||document.createElement('div');el.id='modal-toast';el.setAttribute('role','status');dialog.append(el);}
 $$('#toast,#modal-toast').forEach(x=>x.classList.remove('on'));
 el.textContent=message;el.classList.add('on');clearTimeout(timer);
 timer=setTimeout(()=>el.classList.remove('on'),ms);
}
function lock(msg){
 dead=true;auth='';sessionStorage.removeItem('island');silence();closeModal();$('#bar').innerHTML='';
 for(const u of S.photoUrls.values())URL.revokeObjectURL(u);
 S.photoUrls.clear();S.older=[];S.draft='';S.data=null;endContact();
 $('#view').innerHTML=`<div class="welcome"><img src="/boat.svg" alt=""><h1>海边小屋</h1><p>${esc(msg)}</p></div>`;
}
export async function api(route,v={},image=false){
 let res;
 try{res=await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json','X-Island-Session':auth},body:JSON.stringify(v),cache:'no-store',redirect:'error'});}
 catch{throw new Error('和本机小屋的连接断了，请重新打开小屋。');}
 if(res.ok&&image)return URL.createObjectURL(await res.blob());
 const out=await res.json();
 if(!res.ok){
  if(res.status===401)lock(out.error);
  throw new Error(out.error||'没有完成这一步。');
 }
 return route==='enter'?out:out.value;
}
export function avatar(big=''){
 return `<span class="avatar ${big} ${S.data.settings.look}" aria-hidden="true"></span>`;
}
export function renderNav(){
 const {moment:a,profile:p}=S.data;
 document.title=p.name+'的海边小屋 · Codex World';
 document.documentElement.dataset.light=a.light;
 $('#bar').innerHTML=`<div class="top inner">
  <button type="button" class="logo" data-do="nav" data-id="home"><img src="/boat.svg" alt=""><span>海边小屋<small>CODEX WORLD</small></span></button>
  <nav>${Object.entries(navs).map(([k,v])=>`<button type="button" data-do="nav" data-id="${k}" class="${S.page===k?'here':''}" ${S.page===k?'aria-current="page"':''}>${icon(k)}${v}</button>`).join('')}</nav>
  <div class="tools"><span class="today">${date(a.day)}  周${'日一二三四五六'[new Date(a.day+'T12:00').getDay()]}</span>${btn('settings','小屋设置','settings','ic')}</div></div>`;
}
export async function sync(repaint=true){
 const n=++seq;
 const data=await api('state');if(n!==seq||dead)return false;
 if(S.data?.historyMark!==data.historyMark){S.older=[];S.hasOlder=null;}
 else if(S.older.length&&data.turns.length){
  const first=data.turns[0].cursor;
  if(!S.data.turns.some(t=>t.cursor>=first)){S.older=[];S.hasOlder=null;}
  else S.older.push(...S.data.turns.filter(t=>t.cursor<first));
 }
 S.data=data;
 if(repaint)paint();
 return true;
}
export function paint(){
 if(dead||!S.data)return;
 refreshLater=false;
 if($('#say'))S.draft=$('#say').value;
 renderNav();const view=$('#view');view.className='inner tab-'+S.page;
 if(S.page==='home')home(view);else if(S.page==='atlas')atlas(view);else pages[S.page](view);
}
export async function go(page){
 if(!Object.hasOwn(navs,page))return;
 if(S.page==='social'&&page!=='social')endContact();
 closeModal();S.page=page;
 if(location.hash!=='#'+page)history.pushState(null,'','#'+page);
 S.q='';S.filter='';window.scrollTo({top:0});
 try{await sync(false);}finally{if(S.page===page)paint();}
}
export function closeModal(){if(dialog.open)dialog.close();dialog.innerHTML='';}
export function modal(title,content,{wide=false,submit,submitLabel='保存',danger=false,cls=''}={}){
 dialog.className=(wide?'wide ':'')+cls;
 dialog.innerHTML=`<header><h2 id="dialog-title">${esc(title)}</h2>${btn('close','关闭','close','ic')}</header>
 ${submit?'<form>':''}<div class="modal-body">${content}</div>
 ${submit?`<footer>${btn('close','取消','','plain')}<button type="submit" class="${danger?'danger':'primary'}">${esc(submitLabel)}</button></footer></form>`:''}`;
 if(!dialog.open)dialog.showModal();
 if(submit){
  const form=$('form',dialog);
  form.onsubmit=async e=>{
   e.preventDefault();const send=$('button[type=submit]',form);if(send.disabled)return;
   const data=new FormData(form);send.disabled=true;
   try{await submit(Object.fromEntries(data),form);}catch(x){toast(x.message,5000);}
   finally{send.disabled=false;}
  };
 }
}
export function confirmBox(title,msg,act,label='确认移除',danger=true){
 modal(title,`<p class="long">${esc(msg)}</p>`,{submit:async()=>{await act();},submitLabel:label,danger});
}
export async function done(note='已保存'){
 closeModal();await sync();toast(note);
}
export function remove(table,id,rev,msg='移除后不能直接撤销。已做的备份和其他独立记录会保留。'){
 confirmBox('移除这条记录？',msg,async()=>{
  await api('remove',{table,id,rev,confirm:true});
  if(table==='turns'){S.older=[];S.hasOlder=null;}
  if(table==='photos'&&S.photoUrls.has(id)){URL.revokeObjectURL(S.photoUrls.get(id));S.photoUrls.delete(id);}
  await done('已移除');
 });
}
const commands={...houseActions,...actions,...atlasActions,nav:go,close:closeModal};
document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-do]');if(!b||b.disabled)return;
 const action=commands[b.dataset.do];if(!action)return;
 try{await action(b.dataset.id,b);}
 catch(err){toast(err.message,5200);}
});
window.addEventListener('popstate',()=>{
 const page=location.hash.slice(1);if(Object.hasOwn(navs,page))go(page).catch(e=>toast(e.message));
});
async function tick(){
 if(dead||!S.data||document.hidden)return;
 try{
  const beat=await api('pulse');
  if(dead||document.hidden||dialog.open||S.pending||S.page!=='home')return;
  if(refreshLater&&!$('#say')?.matches(':focus'))paint();
  if(beat.versionMark===S.data.versionMark&&beat.busy===S.data.busy&&lastMinute===beat.minute){checkLetter();return;}
  const prev=S.data;
  if(!await sync(false)||S.page!=='home'||dialog.open||S.pending)return;
  lastMinute=beat.minute;
  if(prev.settingsRev!==S.data.settingsRev || prev.profileRev!==S.data.profileRev || prev.moment.light!==S.data.moment.light||prev.moment.day!==S.data.moment.day){
    if(!$('#say')?.matches(':focus'))paint();else refreshLater=true;
  }else if(S.page==='home'){
    updateClock(true);
    if(S.data.turns.at(-1)?.id!==prev.turns.at(-1)?.id || prev.busy!==S.data.busy||prev.historyMark!==S.data.historyMark)showChat(true);
  }
  if(!S.pending)checkLetter();
 }catch(e){toast(e.message);}
}
async function enter(){
 const hash=location.hash.slice(1);
 const door=new URLSearchParams(hash).get('door');
 if(door)history.replaceState(null,'','/#home');
 else if(Object.hasOwn(navs,hash))S.page=hash;
 auth=sessionStorage.getItem('island')||'';
 if(door){auth=(await api('enter',{door})).auth;sessionStorage.setItem('island',auth);}
 if(!auth)return lock('请从桌面快捷方式或 Codex 的「打开海边小屋」进入。');
 await sync();setInterval(tick,25000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
}
enter().catch(e=>lock(e.message));
