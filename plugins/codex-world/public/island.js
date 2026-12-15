import {$,$$,esc,avatar,btn,fid,date,time,tag,S,api,sync,paint,go,toast,modal,done,remove,closeModal} from './app.js';
import {icon} from './icons.js';

const lightNames={day:'晴天',night:'星夜',dusk:'落日',auto:'跟随时间'};
const spots=[
 ['radio',6,56,'收音机'],['sea',46,25,'去岛上走走'],['cat',21,78,'摸摸豆包'],
 ['letter',33,86,'纸船留言'],['book',62,75,'写手记'],['coffee',82,70,'喝杯咖啡'],
 ['tree',90,52,'浇水'],['profile',63,32,'看看我'],['camera',82,29,'拍张照片']
];
let audio=null,lastInput=Date.now(),lastAttempt=0;
export function silence(){if(audio){audio.close().catch(()=>{});audio=null;}}
function playSea(){
 const ctx=new AudioContext();audio=ctx;
 // Locally synthesized surf and a slowly wandering foam band. No microphone or remote audio.
 const buf=ctx.createBuffer(1,ctx.sampleRate*10,ctx.sampleRate),samples=buf.getChannelData(0);
 for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
 for(const [freq,amount,rate,shift] of [[380,.18,.102,0],[1150,.048,.134,3.4],[2850,.014,.087,7.3]]){
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),tide=ctx.createOscillator(),depth=ctx.createGain();
  source.buffer=buf;source.loop=true;filter.type='lowpass';filter.frequency.value=freq;
  gain.gain.value=amount;tide.frequency.value=rate;depth.gain.value=amount*.68;
  tide.connect(depth).connect(gain.gain);source.connect(filter).connect(gain).connect(ctx.destination);
  source.start(0,shift);tide.start();
 }
 ctx.resume();
}
function waterInfo(){
 const w=S.data.today.events.some(x=>x.item==='tree');
 return w?'今天浇过水了':'浇浇柠檬树';
}
function todayNote(){
 const {today:d,moment:a}=S.data,marks=d.events.slice(-3).reverse();
 return `<button type="button" class="ticker" data-do="nav" data-id="diary">
   <span class="line"><b>${icon('diary',19)}今天的足迹</b><small>翻开手记 ${icon('right',14)}</small></span>
   <span class="glimpse"><span>${d.talks} 次聊天</span>·<span>${d.events.length} 次互动</span>·<span>${d.photos} 张照片</span></span>
   ${marks.length?marks.map(x=>`<span class="mark"><time>${time(x.at)}</time><span>${esc(x.item==='letter'?'折了一只纸船':x.item.startsWith('walk:')?x.body.split('　')[0]:x.body)}</span></span>`).join(''):
   `<span class="quote">${esc(a.note)}</span>`}
   <svg class="cove" viewBox="0 0 320 120" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="170" cy="68" r="26" fill="#e4ba72" stroke="none"/>
    <path d="M0 90q31-7 65-1t79-1q27-2 46-8l20-7 22 1 17 4 14-6 18 5 16-3 24-4v51H0Z" fill="#9cc4b9" stroke="none"/>
    <path d="M203 79l14-15h22l25 11 15-13 15 9 31-8v38l-33-3-24-7h-31l-40-9Z" fill="#679b8c"/>
    <path d="M218 65l4-33h11l4 33Z" fill="#fff7df"/><path d="M220 47h15l1 7h-17Z" fill="#bb754d"/>
    <path d="M222 31v-9h11v9m-14-9 9-8 9 8Zm-1 10h19m-9-18v-4m-3 18h5m-1 34v-5"/>
    <path d="m108 77 12-16v16zm16-12 5 12h-5zm-20 15h29l-8 5h-15Z" fill="#f8f5e7"/>
    <path d="M138 37q6-2 10 3 2-6 9-7m-36 16q4-2 8 1 3-4 7-4"/>
    <path d="M80 99l21-1m22 1h16m38-6h32m-66 14h37m-132 1h14m160-4h39" stroke="#fff7e5" stroke-width="2"/>
   </svg></button>`;
}
function art(expand=false){
 const {moment:a,settings:s,profile:p}=S.data;
 return `<div class="art ${S.lights?'reveal':''} ${expand?'big':''}">
 <img class="studio" fetchpriority="high" src="/${s.look==='azure'?'azure-':''}${a.light}.png" alt="${esc(p.name)}在海边书桌写字，窗外是小岛与灯塔，橘猫豆包睡在桌上">
 <div class="shimmer"></div>
 <div class="sky"><button type="button" data-do="light" class="glass" title="选择时段">${icon(a.light==='day'?'sun':a.light,19)}<strong id="clock">${a.time}</strong><span></span>${lightNames[a.light]}</button>
 <div>${btn('hints','显示或隐藏互动位置','eye','glass ic'+(S.lights?' lit':''))}${btn('snap','拍下此刻','camera','glass ic')}${expand?'':btn('expand','大图看房间','expand','glass ic')}</div></div>
 ${spots.map(([k,x,y,t])=>`<button type="button" class="spot loc-${k}" data-do="${k==='profile'?'profile':'object'}" ${fid(k)} style="left:${x}%;top:${y}%" aria-label="${t}"><i></i><span>${t}</span></button>`).join('')}
 </div>`;
}
function activity(){
 const {moment:a,profile:p,today}=S.data;
 return `<div class="now">
 <button type="button" data-do="rhythm" class="now-main">
  <span class="now-emblem">${icon('sea',25)}</span>
  <span class="stack"><strong>${esc(a.period)}<em>·</em>第 ${a.days} 天</strong><span id="task">${esc(a.task)}</span></span>${icon('right',16)}
 </button>
 <div class="things">${[['cat','摸摸豆包'],['tree',waterInfo()],['coffee','喝杯咖啡'],['letter','折纸船'],['radio',audio?'关闭海浪':'听海浪']].map(([k,n])=>`<button type="button" data-do="object" ${fid(k)} class="thing thing-${k} ${k==='radio'&&audio?'playing':''}" title="${n}"><span>${icon(k,21)}</span>${k==='tree'?(n.includes('过')?'已浇水':'浇浇水'):n}</button>`).join('')}</div>
 </div>`;
}
export function updateClock(passive=false){
 if(!S.data)return;
 if($('#clock'))$('#clock').textContent=S.data.moment.time;
 if($('#daily')&&(!passive||!$('#daily').contains(document.activeElement)))$('#daily').innerHTML=activity();
 if($('#foot')&&(!passive||!$('#foot').contains(document.activeElement)))$('#foot').innerHTML=todayNote();
 if($('#feeling'))$('#feeling').textContent=S.data.moment.mood;
}
export function home(view){
 const {profile:p,moment:a,settings:s}=S.data;
 view.innerHTML=`<section class="room">${art()}<div id="daily">${activity()}</div><div id="foot">${todayNote()}</div></section>
 <section class="conversation">
 <div class="chat-head">
  <button type="button" data-do="profile" class="identity">${avatar()}<span class="stack"><strong>${esc(p.name)}</strong><small><i></i>在家 <em>·</em> <span id="feeling">${a.mood}</span></small></span></button>
  <div class="right-tools">${btn('archive','聊天记录','history','ic')}${btn('profile','人物设定','tune','ic')}</div>
 </div>
 <div id="stream" role="log" aria-live="polite"></div>
 <div class="composer">
  <div id="suggestions"></div>
  <form id="compose"><textarea id="say" aria-label="聊天内容" maxlength="6000" rows="2" placeholder="和${esc(p.name)}说点什么…">${esc(S.draft)}</textarea>
  <div class="composer-row">${btn('remember','记一件事','memory','subtle tiny')}<span>Shift + Enter 换行</span>
   <button id="submit" type="submit" class="primary ic" aria-label="发送" title="发送">${icon('send',19)}</button></div></form>
  <div class="byline">${icon('lock',12)}本机保存 · ${s.recall?'用 Codex 回复':'回忆已暂停'}</div>
 </div></section>`;
 const input=$('#say');
 input.oninput=()=>{lastInput=Date.now();S.draft=input.value;};
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){
  e.preventDefault();if(!S.pending&&!S.data.busy)$('#compose').requestSubmit();
 }};
 $('#compose').onsubmit=e=>{
  e.preventDefault();if(S.pending){if(e.submitter?.id==='submit')return cancel();return;}
  const text=input.value.trim();if(!text||S.data.busy)return;
  input.value=S.draft='';lastInput=Date.now();request('chat',text);
 };
 showChat();
}
function chip(t){
 return `<button type="button" class="idea" data-do="idea" ${fid(t)}>${esc(t)}</button>`;
}
function message(t){
 const b=fid(t.id);
 return `<article class="turn">
 ${t.user?`<div class="mine"><div class="bubble">${esc(t.user)}</div></div>`:''}
 <div class="theirs">${avatar('small')}<div class="content">
  ${t.source!=='聊天'?`<div class="from">${icon('social',13)}${esc(t.source)}</div>`:''}
  <div class="bubble">${esc(t.reply)}</div>
  <div class="tools-line"><time>${time(t.at)}</time>${btn('saveMsg','存入记忆','pin','ic tiny',b)}${btn('forgetMsg','删除这一轮','del','ic tiny',b)}</div>
  ${['suggestion','growth'].filter(k=>t[k]).map(k=>`<div class="suggest"><strong>${k==='growth'?'关于我的一点变化':'这件事要记住吗？'}</strong><p>${esc(t[k])}</p><div>${btn('accept','记下来','check','plain tiny',b+' data-kind="'+k+'"')}${btn('skip','跳过','','plain tiny',b+' data-kind="'+k+'"')}</div></div>`).join('')}
 </div></div></article>`;
}
function allTurns(){return [...new Map([...S.older,...S.data.turns].map(t=>[t.id,t])).values()];}
export function showChat(keep=false){
 const list=$('#stream');if(!list)return;
 const {profile:p,more}=S.data,t=allTurns();
 const hold=keep&&list.scrollHeight-list.clientHeight-list.scrollTop>90;
 const pos=list.scrollTop;
 let html=(S.hasOlder??more)?btn('older','更早的对话','history','plain tiny older'):'',day='';
 if(!t.length){
  html+=`<div class="hello"><div class="postmark">${icon('letter',34)}</div><div class="dayline">${date(S.data.created)} · 初次见面</div>
  <div class="theirs">${avatar('small')}<div class="bubble">${esc(p.welcome)}</div></div></div>`;
 }
 for(const r of t){
  if(day!==r.day)html+=`<div class="dayline">${esc(r.day===S.data.moment.day?'今天':r.day)}</div>`;
  day=r.day;html+=message(r);
 }
 if(S.pending||S.data.busy){
  if(S.pending?.text)html+=`<div class="mine"><div class="bubble">${esc(S.pending.text)}</div></div>`;
  html+=`<div class="theirs">${avatar('small')}<span class="bubble writing">${S.data.busy&&!S.pending?'在另一扇窗写字':'正在想'}<i></i><i></i><i></i></span></div>`;
 }
 list.innerHTML=html;
 const send=$('#submit');send.innerHTML=icon(S.pending?'stop':'send',19);
 send.title=S.pending?'停止回复':'发送';send.setAttribute('aria-label',send.title);
 send.disabled=!!S.data.busy&&!S.pending;
 $('#suggestions').innerHTML=t.length||S.pending?'':chip('聊聊你自己吧')+chip('给小船起个名字')+chip('今天过得怎么样？');
 list.scrollTop=hold?pos:(!t.length&&!S.pending?0:list.scrollHeight);
}
async function request(mode,text=''){
 const id=crypto.randomUUID();S.pending={mode,id,text};showChat();
 try{await api('ask',{id,mode,text});}
 catch(err){
  toast(err.message,5200);
  if(text){S.draft=[text,$('#say')?.value||S.draft].filter(Boolean).join('\n');if($('#say'))$('#say').value=S.draft;}
 }
 finally{
  S.pending=null;lastInput=Date.now();
  await sync(false).catch(e=>toast(e.message));
  showChat();updateClock();if(mode==='chat'&&S.page==='home'&&!$('#sheet').open)$('#say')?.focus();
 }
}
async function cancel(){try{if(S.pending)await api('cancel',{id:S.pending.id});}catch(e){toast(e.message);}}
export function checkLetter(){
 if(!S.data?.canWrite||S.pending||S.data.busy||S.draft||S.page!=='home'||document.hidden||$('#sheet').open||Date.now()-lastInput<180000||Date.now()-lastAttempt<3600000)return;
 lastAttempt=Date.now();request('letter');
}
async function snap(){
 const id=await api('photo');
 await sync(false);toast('此刻已收进相册。');return id;
}
function match(id){return allTurns().find(t=>t.id===id);}
async function sceneItem(item){
 if(item==='sea'){S.place='light';return go('atlas');}
 if(item==='camera')return snap();
 if(item==='letter'){
  modal('折一只纸船',`<p class="hint">把想说的话写在纸上。它会留在「手记」里的纸船匣，今天的聊天也能读到。</p><textarea aria-label="纸船留言" name="value" rows="5" maxlength="380" required placeholder="留给下一次见面的我们…"></textarea>`,
   {submit:async({value})=>{await api('action',{item,value});await done('纸船已经放在桌边。');},submitLabel:'折好放下'});
  return;
 }
 if(item==='radio'){
   if(audio){silence();toast('收音机安静下来了。');updateClock();return;}
   playSea();
 }
 const result=await api('action',{item});await sync(false);updateClock();
 if(item==='book')return go('diary');
 toast(result.line);
 document.querySelectorAll('.loc-'+item).forEach(el=>el.animate([{transform:'translate(-50%, -50%) scale(1)'},{transform:'translate(-50%, -50%) scale(1.45)'},{transform:'translate(-50%, -50%) scale(1)'}],{duration:600}));
}
export const houseActions={
 object:sceneItem,snap,
 expand(){modal('窗前的书房',art(true),{wide:true,cls:'scenic'});},
 hints(){S.lights=!S.lights;$$('.art').forEach(a=>a.classList.toggle('reveal',S.lights));$$('[data-do=hints]').forEach(b=>b.classList.toggle('lit',S.lights));},
 light(){
  modal('窗外的光',`<div class="choose light-choose">${['auto','day','dusk','night'].map(v=>btn('chooseLight',lightNames[v],v==='day'?'sun':v,'soft'+(S.data.settings.light===v?' selected':''),fid(v))).join('')}</div><p class="hint">跟随本机时间时，早晚会自动换景。单独选一束光，时钟和作息仍按真实时间走。</p>`);
 },
 async chooseLight(light){
   await api('settings',{value:{...S.data.settings,light},rev:S.data.settingsRev});await done('光线已调整');
 },
 rhythm(){
  const {moment:a,rhythm:r,today:d}=S.data;
  modal('岛上的一天',`<p class="hint">${esc(a.note)}</p><div class="schedule">${r.map(([h,p,t])=>`<div class="${a.start===h?'current':''}"><time>${String(h).padStart(2,'0')}:00</time><strong>${p}</strong><span>${t}</span></div>`).join('')}</div><p class="hint">这是小屋里的模拟作息。柠檬树累计浇水 ${a.water} 天，每满七天收获一篮柠檬。已收获 ${a.weeks} 篮。</p>${btn('nav','查看今天的足迹','diary','soft',fid('diary'))}`);
 },
 idea(id){const input=$('#say'); S.draft=input.value=id;input.focus();lastInput=Date.now();},
 async older(){
  const list=$('#stream'),y=list.scrollHeight-list.scrollTop;
  const older=await api('turns',{before:allTurns()[0].cursor});
  S.hasOlder=older.length===30;
  S.older=[...older,...S.older];showChat();list.scrollTop=list.scrollHeight-y;
 },
 async archive(){
   modal('聊天记录',`<label class="search chats">${icon('search',18)}<input type="search" id="findChats" placeholder="搜索聊天原文或日期，例如 2026-12" aria-label="搜索全部聊天记录" maxlength="160"></label>
    <p class="hint">只在本机查找。长期记忆和手记各自保存。</p>
    <div class="archive" id="matches" aria-live="polite"></div><button type="button" class="plain tiny older" id="moreMatches" hidden>更早的记录</button>`);
   const box=$('#findChats'),results=$('#matches'),more=$('#moreMatches');
   let next,revision=0,timer;
   const load=async(append=false)=>{
    const query=box.value.trim(),seq=++revision;
    more.disabled=true;
    try{
     const {items,next:cursor}=await api('search',{query,before:append?next:undefined});
     if(revision!==seq||!results.isConnected||box.value.trim()!==query)return;
     if(!append)results.innerHTML='';
     results.insertAdjacentHTML('beforeend',items.map(r=>`<article><div class="line"><span>${esc(r.day)} · ${time(r.at)}　${esc(r.source)}</span>${btn('forgetMsg','删除这一轮','del','ic tiny',fid(r.id))}</div>${r.user?`<b>${esc(r.user)}</b>`:''}<p>${esc(r.reply)}</p></article>`).join(''));
     if(!append&&!items.length)results.textContent=query?'没有找到这段对话。':'还没有对话。';
     next=cursor;more.hidden=!next;
    }catch(e){if(results.isConnected)toast(e.message);}
    finally{if(seq===revision)more.disabled=false;}
   };
   box.oninput=()=>{clearTimeout(timer);revision++;more.hidden=true;timer=setTimeout(()=>{if(results.isConnected)load();},180);};
   more.onclick=()=>load(true);
   box.focus();await load();
 },
 forgetMsg(id){remove('turns',id,null,'这轮对话及尚未保存的建议将从聊天中删除。已经单独存进记忆和手记的内容仍会保留。');},
 saveMsg(id){
   const r=match(id);
   modal('这件事怎么记？',`<textarea name="body" rows="5" maxlength="1200" required>${esc((r.user||r.reply).slice(0,1200))}</textarea>`,
    {submit:async v=>{await api('memory',{...v,kind:'经历'});await done('已存入共同记忆');}});
 },
 accept(id,b){
  const type=b.dataset.kind,t=match(id);
  modal('留在记忆里',`<textarea name="body" rows="4" maxlength="1200" required>${esc(t[type])}</textarea>`,
   {submit:async v=>{await api('resolve',{...v,id,type,save:true});t[type]='';await done('这次记住了');}});
 },
 async skip(id,b){
   const type=b.dataset.kind;await api('resolve',{id,type,save:false});match(id)[type]='';showChat(true);
 }
};
