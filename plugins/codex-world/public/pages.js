import {$,$$,esc,btn,fid,tag,opt,date,time,empty,avatar,S,api,sync,go,toast,modal,done,remove,closeModal,confirmBox,paint} from './app.js';
import {icon} from './icons.js';

const moods=['松弛','雀跃','好奇','专注','想念','安静','犯困','低落'];
const kinds=['偏好','约定','经历','边界','关于你','关于我'];
function heading(k,h,t,tools=''){
 return `<header class="section-title"><div><small>${k}</small><h1>${esc(h)}</h1><p>${esc(t)}</p></div><div class="row">${tools}</div></header>`;
}
function field(k,label,value,limit,lines=0,optional=false,placeholder=''){
 const attr=`name="${k}" maxlength="${limit}" placeholder="${esc(placeholder)}" ${optional?'':'required'}`;
 return `<label class="field">${esc(label)}${lines?`<textarea ${attr} rows="${lines}">${esc(value)}</textarea>`:`<input ${attr} value="${esc(value)}">`}</label>`;
}
function toggle(k,v,h,msg){
 return `<label class="switch"><span><b>${h}</b><small>${msg}</small></span><input type="checkbox" name="${k}" ${v?'checked':''}><i></i></label>`;
}
function controls(action,x){
 return `<div class="right-tools">${btn(action,'编辑','edit','tiny ic',fid(x.id))}${btn('drop','移除','del','tiny ic',fid(x.id))}</div>`;
}
function profile(){
 const {profile:p,profileRev:rev,settings,settingsRev}=S.data;
 modal('关于'+p.name,`<div class="looks">${[['azure','海龙 · 白发蓝角'],['ink','书生 · 绿衫眼镜']].map(([k,l])=>`<button type="button" class="look ${k===settings.look?'selected':''}" data-do="look" ${fid(k)}><img alt="" src="/${k==='azure'?'azure-':''}day.png"><span>${l} ${k===settings.look?icon('check',16):''}</span></button>`).join('')}</div>
 <p class="hint">切换外观只改变小屋和头像。名字、相处经历与记忆共用。</p>
 <div class="two">${field('name','我的名字',p.name,18)}${field('nickname','我怎么称呼你',p.nickname,28,0,true,'由你决定')}</div>
 ${field('temperament','性格和喜好',p.temperament,1200,3)}
 ${field('self','我是谁',p.self,1800,4)}
 ${field('voice','说话的样子',p.voice,1200,3)}
 ${field('welcome','初见时的招呼',p.welcome,420,2)}`,
 {submitLabel:'保存人物设定',submit:async (v,f)=>{
   const look=$('.look.selected',f).dataset.id;
   const prior=p.name;
   if(v.name.trim()!==prior){
    if(v.self===p.self)v.self=p.self.replaceAll(prior,v.name.trim());
    if(v.welcome===p.welcome)v.welcome=p.welcome.replaceAll(prior,v.name.trim());
   }
   await api('profile',{value:v,rev,...(look!==settings.look?{look,settingsRev}:{})});
   await done('下一次聊天就会用到这些设定。');
 }});
}
function settings(){
 const {profile:p,settings:s,settingsRev:rev}=S.data;
 const hours=Array.from({length:24},(_,i)=>[i,String(i).padStart(2,'0')+':00']);
 modal('小屋设置',`<button class="person-link" type="button" data-do="profile">${avatar()}<span><b>${esc(p.name)}</b><small>外观、名字与性格</small></span>${icon('right')}</button>
 ${toggle('recall',s.recall,'延续记忆','私聊会参考已保存的记忆、最近十轮聊天、今日互动、近期散步和手记。关闭后仍保留记录，仅带入人物与小岛状态。')}
 ${toggle('diary',s.diary,'自动整理小屋纪要','下次进门时，按真实足迹整理过去有活动的日子。不会覆盖手写页，也不调用模型。')}
 ${toggle('proactive',s.proactive,'偶尔主动写一封信','仅在小屋首页打开且可见、闲聊已隔半小时后，'+esc(p.name)+'才可能写来一条消息。每天最多一封，使用 Codex 额度。不会转发给其他窗口。')}
 <div class="two"><label class="field">安静时段开始<select name="quietStart">${opt(hours,s.quietStart)}</select></label>
 <label class="field">安静时段结束<select name="quietEnd">${opt(hours,s.quietEnd)}</select></label></div>
 <p class="hint">两项相同表示全天安静。以电脑本地时间为准。</p>
 <details><summary>存储、模型与隐私</summary>
 <p class="long">小屋的资料保存在本机 SQLite 数据库，未额外加密。私聊、来信与手记草稿通过已登录的 Codex 调用模型，相关文字会发送给模型服务。不会把相册图片、联络簿和桥的消息自动带入。聊天记录与长期记忆各自管理，删除其中一处不会清除另一处。</p>
 ${field('model','Codex 模型',s.model,64,0,true,'留空使用默认模型')}
 <p class="hint">备份包含本机的全部小屋内容，包括照片和聊天。请妥善保管。</p>
 <div class="row">${btn('backup','备份到本机','save','soft')}${btn('backups','恢复备份','history','plain')}</div>
 <div class="row tools-page">${btn('exportHouse','导出可读档案','book','plain')}${btn('leave','退出这个窗口','lock','plain')}</div>
 <p id="backupInfo" class="long"></p>
 <small>Codex World · v${esc(S.data.version)}</small></details>`,{submit:async v=>{
   const value={...s,recall:!!v.recall,diary:!!v.diary,proactive:!!v.proactive,model:v.model,quietStart:+v.quietStart,quietEnd:+v.quietEnd};
   await api('settings',{rev,value});await done('设置已保存');
 }});
}
function memory(view){
 const n=S.data.memories.length;
 view.innerHTML=heading('MEMORIES','共同记忆',n?`已经留下 ${n} 件事。你可以随时修改、置顶或移除。`:'把喜欢的称呼、我们的约定和不想忘的片段留在这里。',btn('remember','记一件事','plus','primary'))+
 `<div class="filters"><div class="row">${['全部',...kinds].map(k=>btn('filter',k,'','chip'+((S.filter||'全部')===k?' selected':''),fid(k))).join('')}</div>
 <label class="search">${icon('search',18)}<input type="search" id="find" value="${esc(S.q)}" placeholder="搜一段往事" aria-label="搜索记忆"></label></div><div id="cards"></div>`;
 $('#find').oninput=e=>{S.q=e.target.value;cards();};
 cards();
}
function cards(){
 const list=S.data.memories.filter(m=>(!S.filter||S.filter===m.kind)&&m.body.toLowerCase().includes(S.q.trim().toLowerCase()));
 $('#cards').innerHTML=list.length?`<div class="cards">${list.map(m=>`<article class="card keepsake"><div class="line">${tag(m.kind)}${btn('pin',m.pinned?'取消置顶':'置顶','pin','ic tiny'+(m.pinned?' pinned':''),fid(m.id))}</div>
 <p>${esc(m.body)}</p><div class="line"><small>${date(m.at)}</small>${controls('remember',m)}</div></article>`).join('')}</div>`:
 empty('memory',S.data.memories.length?'没找到这段记忆':'第一张记忆卡，留给我们','可以在聊天中说「请记住」，也可以自己写。');
}
function remember(id){
 const m=S.data.memories.find(x=>x.id===id);
 modal(m?'修改这条记忆':'记一件事',`<label class="field">放在哪一页<select name="kind">${opt(kinds,m?.kind||'经历')}</select></label>
 ${field('body','内容',m?.body,1200,5,false,'一件希望以后还能记得的小事…')}
 ${toggle('pinned',m?.pinned,'置顶','聊天时优先参考。请勿记录密码、令牌或证件号码。')}`,
 {submit:async v=>{await api('memory',{...v,id,rev:m?.rev,pinned:!!v.pinned});S.filter='';S.q='';await done('记下了');}});
}
function diary(view){
 const {moment:a,journal:pages,letters,footprints}=S.data;
 const days=[...new Set([a.day,...pages.map(j=>j.day),...footprints.map(r=>r.day)])].sort().reverse();
 view.innerHTML=heading('DAYBOOK','岛屿手记','一页留给今天，一只纸船留给以后。',btn('object','折一只纸船','letter','soft',fid('letter'))+btn('write','写今天','edit','primary',fid(a.day)))+
 `<div class="journal-grid"><section class="sheet-list">${days.map(day=>{
   const j=pages.find(x=>x.day===day),f=footprints.find(x=>x.day===day);
   return `<button class="page-link" type="button" data-do="write" ${fid(day)}>
   <span class="stamp"><b>${day.slice(8)}</b><small>${day.slice(0,7).replace('-',' / ')}</small></span>
   <span class="entry"><span class="line"><strong>${esc(j?.title||'还没写下的一天')}</strong>${tag(j?.mood||(day===a.day?'今天':'足迹'))}</span>
   <span class="ex">${esc(j?.excerpt||'留下的足迹会整理在这里。')}</span><small>${esc(j?.author||'待书写')}　·　${f?.talks||0} 次对话　 ${f?.events||0} 次互动　 ${f?.photos||0} 张照片</small></span>${icon('right',18)}</button>`;
 }).join('')}</section>
 <aside class="boats"><h2>${icon('letter',23)}纸船匣</h2>${letters.map(l=>`<article><p>${esc(l.body)}</p><div class="line"><small>${esc(l.day)}　${time(l.at)}</small>${btn('dropBoat','移除纸船','del','tiny ic',fid(l.id))}</div></article>`).join('')||empty('letter','还没有纸船','点小屋桌上的纸船，写一句想留给以后听的话。')}</aside></div>`;
}
async function write(day){
 const {page:p,activity:a}=await api('page',{day});
 const rev=p?.rev;
 const who=S.data.profile.name;
 let drafted=false;
 modal(day+' · 手记',`<details><summary>这一天 · ${a.talks} 次对话，${a.photos} 张照片，${a.events.length} 次互动</summary>
 <div class="timeline">${a.events.map(x=>`<p><time>${time(x.at)}</time> ${esc(x.item==='letter'?'纸船 · '+x.body:x.body)}</p>`).join('')||'还没有房间互动。'}</div></details>
 <div class="row tools-page">${btn('draft','请'+who+'写一版','star','soft tiny')}${p?btn('dropPage','移除手记','del','plain tiny',fid(day)):''}</div>
 <div id="draftText"></div>
 <div class="two title-fields">${field('title','标题',p?.title||'',60,0,false,'给今天起个名字')}<label class="field">心情<select name="mood">${opt(moods,p?.mood||S.data.moment.mood)}</select></label></div>
 ${field('body','正文',p?.body||'',7000,9,false,'想写下什么？')}
 <p class="hint">手记草稿会把选中日期的聊天片段和房间足迹交给 Codex。你可以先看草稿，再决定是否采用。</p>`,
 {wide:true,submit:async v=>{await api('record',{...v,day,rev,draft:drafted});await done('这一页已收好');}});
 const ask=$('button[data-do=draft]'),slot=$('#draftText'),form=$('form',$('#sheet'));
 ask.onclick=async()=>{
  if(S.pending||S.data.busy)return toast('还有一段回复正在写，稍等一会。');
  const id=crypto.randomUUID();
  ask.disabled=true;
  slot.innerHTML=`<p class="hint">正在回看这一天…</p>${btn('stopDraft','停止','','plain tiny')}`;
  $('button',slot).onclick=()=>api('cancel',{id}).catch(e=>toast(e.message));
  try{
   const result=await api('ask',{mode:'diary',day,id});
   slot.innerHTML=`<div class="suggest"><strong>${esc(result.title)}</strong><p>${esc(result.body)}</p>${btn('useDraft','用这版替换下方内容','check','plain tiny')}</div>`;
   $('button',slot).onclick=()=>{
    for(const k of ['title','body','mood'])form.elements.namedItem(k).value=result[k];
    drafted=true;slot.innerHTML='';
   };
  }catch(err){slot.textContent=err.message;}finally{ask.disabled=false;}
 };
}
async function urlFor(p){
 if(p.scene)return '/'+p.scene+'.png';
 if(!S.photoUrls.has(p.id))S.photoUrls.set(p.id,await api('picture',{id:p.id},true));
 return S.photoUrls.get(p.id);
}
function album(view){
 const a=S.data.photos;
 view.innerHTML=heading('PHOTOGRAPHS','相册','收藏窗外的光，也可以把自己的照片带进来。',btn('upload','放入照片','plus','primary'))+
 (a.length?`<div class="photos">${a.map(p=>`<button class="print" type="button" data-do="picture" ${fid(p.id)}><div><img loading="lazy" alt="${esc(p.caption)}"></div><span>${esc(p.caption||'没有标题')}</span><small>${p.day}　${time(p.at)}</small></button>`).join('')}</div>`:empty('camera','相册还空着','点小屋右上方的相机，就能定格当时的房间。'));
 const observer=new IntersectionObserver(items=>{
   items.filter(t=>t.isIntersecting).forEach(async({target})=>{
    observer.unobserve(target);
    const p=a.find(k=>k.id===target.dataset.id);
    try{if(p)$('img',target).src=await urlFor(p);}catch(e){toast(e.message);}
   });
 },{rootMargin:'300px'});
 $$('.print').forEach(el=>observer.observe(el));
}
async function picture(id){
 const p=S.data.photos.find(p=>p.id===id);
 modal(p.day+' · '+time(p.at),`<img class="photo-view" src="${esc(await urlFor(p))}" alt="${esc(p.caption)}">${field('caption','题注',p.caption,110,0,true)}${btn('drop','移除相片','del','plain tiny',fid(id))}`,
 {wide:true,submit:async v=>{await api('photo',{...v,id,rev:p.rev});await done('题注已更新');}});
}
function upload(){
 modal('放入照片',`<label class="field">从电脑选择<input type="file" name="pic" required accept="image/png,image/jpeg,image/webp"></label>
 <p class="hint">只在本机保存原文件，可能包含拍摄位置等信息。支持 JPG、PNG 和 WebP，单张最大 8 MB。</p>${field('caption','题注','',110,0,true)}`,
 {submitLabel:'收进相册',submit:async({pic,caption})=>{
  if(pic.size>8388608)throw Error('每张图片不能超过 8 MB。');
  const image=await new Promise((yes,no)=>{const r=new FileReader();r.onload=()=>yes(r.result);r.onerror=()=>no(Error('图片读取失败。'));r.readAsDataURL(pic);});
  const img=new Image();img.src=image;try{await img.decode();}catch{throw Error('无法打开这张图片。');}
  await api('photo',{image,caption});await done('已放入相册');
 }});
}
let bridge=null,bridgeDrafts=new Map();
export function endContact(){bridge=null;bridgeDrafts.clear();}
function social(view){
 bridge=null;
 view.innerHTML=heading('POST OFFICE','联络','给另一个窗口写信。小屋里的聊天和记忆只留在这里。',btn('contact','新建联系人','plus','soft'))+
 `<div class="journal-grid"><section class="relay card">
 <div class="line"><h2>本机对话桥</h2>${tag(S.data.bridgeInstalled?'已找到程序':'未找到程序')}</div>
 <p class="hint">通过现有 DSH Bridge 联络。选择 DSH 目标会改变对话桥的共享目标，Grok 只使用工作台已授权的会话。来信不会存入小屋。</p>
 <div class="row">${btn('bridgeList','选择 DSH 窗口','chat','primary',fid('dsh'))}${btn('bridgeList','已授权的 Grok','chat','soft',fid('grok'))}${btn('bridgeStatus','检查连接','','plain')}</div>
 <div id="routeInfo" role="status"></div><div id="relayBody"></div></section>
 <aside class="boats"><h2>${icon('user',22)}联络簿</h2><p class="hint">只保存称呼和备注。发送前仍需亲自核对目标。</p>
 ${S.data.contacts.map(x=>`<article><div class="line"><strong>${esc(x.label)}</strong>${controls('contact',x)}</div><p>${esc(x.note)}</p></article>`).join('')||empty('social','还没有联系人')}</aside></div>`;
}
function contact(id){
 const c=S.data.contacts.find(x=>x.id===id);
 modal('本地联系人',field('label','称呼',c?.label,32)+field('note','备注',c?.note,600,4,true),
 {submit:async v=>{await api('contact',{...v,id,rev:c?.rev});await done('已更新联络簿');}});
}
async function bridgeList(side){
 const slot=$('#relayBody'),info=$('#routeInfo');
 const b=bridge={side,items:[]};info.textContent='正在向原桥查询…';slot.innerHTML='';
 try{
  const items=await api('bridge/list',{side});
  if(bridge!==b)return;
  b.items=items;
  if(!items.length){info.textContent='目前没有可用的对话窗口。';return;}
  info.textContent='请按标题、模型和编号选择本次联络的窗口。';
  slot.innerHTML=`<select aria-label="收件窗口" id="target">${opt([['','请选择'],...items.map((t,i)=>[String(i),[t.front?'当前':'',t.title,t.model,t.id.slice(-7)].filter(Boolean).join(' · ')])],'')}</select><div id="destination"></div>`;
  $('#target').onchange=e=>{
    const t=items[e.target.value];b.t=t;
    if(!t){$('#destination').innerHTML='';return;}
    destination(b,t);
  };
 }catch(e){if(bridge===b)info.textContent=e.message;}
}
function destination(b,t){
 const side=b.side==='dsh';
 $('#destination').innerHTML=`<p class="long"><b>${esc(t.title)}</b><br>${esc([t.project,t.provider,t.model].filter(Boolean).join(' · '))}<br><small>${esc(t.id)}</small></p>
 <div class="row">${side&&!t.send?btn('selectBridge','设为原桥目标','check','soft'):tag(t.send?'已选中':'只读')}${t.read?btn('readBridge','读取近期消息','eye','plain'):''}${t.busy?tag('窗口忙碌'):''}</div>
 <div id="incoming"></div>
 <div class="field"><label for="sentText">要发送的原文</label><textarea id="sentText" rows="4" maxlength="5000" placeholder="只发送这里写下的内容。"></textarea></div>
 <p class="hint">切换收件人时分开保留草稿，离开联络页后清空。</p>
 <div class="row">${btn('preview','核对收件人和正文','send','primary',t.send&&!t.busy?'':'disabled')}</div><p id="receipt" class="long"></p>`;
 const field=$('#sentText'),key=b.side+':'+t.id;
 field.value=bridgeDrafts.get(key)||'';
 field.oninput=()=>bridgeDrafts.set(key,field.value);
}
async function selectBridge(){
 const b=bridge,t=b.t;
 confirmBox('更改原桥共享目标？',t.title+'\n'+t.id+'\n这会影响共用本机对话桥的其他窗口，不会发消息。',async()=>{
   await api('bridge/select',{side:b.side,id:t.id,confirm:true});
   closeModal();
   if(bridge===b&&b.t===t){
    for(const target of b.items)target.send=target===t;
    destination(b,t);
   }
 },'确认选择',false);
}
async function readBridge(){
 const {side,t}=bridge,slot=$('#incoming');
 slot.textContent='正在读取选定窗口…';
 try{
  const result=await api('bridge/read',{side,id:t.id});
  slot.innerHTML=`<div class="archive">${result.messages.map(m=>`<article><small>${m.role==='assistant'?'对方':'用户'}${m.partial?' · 未完成':''}</small><p>${esc(m.text)}</p></article>`).join('')||'暂时没有可见文字。'}</div>${result.waiting?'请到原窗口处理确认。':result.busy?'原窗口正在回复。':''}`;
  $('.archive',slot).scrollTop=$('.archive',slot).scrollHeight;
 }catch(e){slot.textContent=e.message;}
}
async function preview(_,button){
 const b=bridge,t=b.t,field=$('#sentText'),receipt=$('#receipt');
 button.disabled=true;
 try{
  const p=await api('bridge/preview',{side:b.side,id:t.id,message:field.value});
  if(b!==bridge||t!==b.t||field.value.trim()!==p.message)throw Error('草稿或目标已变化，请再次核对。');
  modal('发送前最后核对',`<p class="long"><b>${esc(p.side.toUpperCase())} · ${esc(p.target.title)}</b><br>${esc([p.target.model,p.target.id].filter(Boolean).join(' · '))}</p>
   <p class="preview">${esc(p.message)}</p><p class="hint">${p.side==='dsh'?'DSH 原会话可能按原权限调用工具。':'消息会交给已授权的 Grok 会话。'}只发送上面的原文一次。</p>`,
   {submitLabel:'确认发送',submit:async()=>{
     closeModal();button.disabled=true;field.readOnly=true;receipt.textContent='正在提交，请勿重复发送。';
     try{
      const r=await api('bridge/send',{ticket:p.ticket,confirm:true});field.value='';
      if(bridgeDrafts.get(b.side+':'+t.id)?.trim()===p.message)bridgeDrafts.delete(b.side+':'+t.id);
      receipt.textContent=(r.status==='queued'?'已排队。':'原桥已接收。')+r.note;
     }catch(e){receipt.textContent=e.message;}
     finally{button.disabled=false;field.readOnly=false;}
   }});
 }finally{button.disabled=false;}
}
export const pages={memory,diary,album,social};
export const actions={
 profile,settings,remember,write,picture,upload,contact,bridgeList,selectBridge,readBridge,preview,
 look(_,b){$$('.look').forEach(el=>{el.classList.toggle('selected',el===b);$('span',el).innerHTML=esc($('span',el).textContent.trim())+(el===b?icon('check',16):'');});},
 async backup(_,btn){btn.disabled=true;try{const r=await api('backup');$('#backupInfo').textContent='已保存到 '+r.file;}finally{btn.disabled=false;}},
 async backups(){
   const list=await api('backups');
   modal('恢复本机备份',`<p class="hint">恢复前会备份现在的小屋。其他房间窗口将退出，主动来信将关闭。恢复不会重发对话桥消息。</p>
   ${list.map(b=>`<div class="line recovery"><span>${esc(new Date(b.created).toLocaleString('zh-CN'))}<br><small>${esc(b.file)} · ${Math.ceil(b.size/1024)} KB</small></span>${btn('restore','恢复','','soft tiny',fid(b.file))}</div>`).join('')||empty('history','还没有备份','请先在设置中备份到本机。')}`);
 },
 restore(file){
   confirmBox('恢复这份存档？','将恢复人物、记忆、手记、足迹、聊天、相册和联络簿。当前内容会先单独备份。\n\n'+file,async()=>{
     const r=await api('restore',{file,confirm:true});
     S.draft='';if($('#say'))$('#say').value='';S.older=[];S.hasOlder=null;endContact();
     for(const u of S.photoUrls.values())URL.revokeObjectURL(u);S.photoUrls.clear();
     closeModal();await sync();modal('已恢复小屋','<p class="long">当前内容已换成所选版本。恢复前的备份保存在<br>'+esc(r.prior)+'</p>');
   },'确认恢复');
 },
 exportHouse(){
   confirmBox('导出一份可读档案？','将人物设定、记忆、聊天原文、手记、纸船、照片和联络簿写入本机独立目录，导出后不会随小屋记录一起删除。请勿公开。',async()=>{
    const r=await api('export',{confirm:true});modal('本机档案已导出','<p class="long">可以在这里查看<br>'+esc(r.dir)+'</p>');
   },'导出到本机',false);
 },
 async leave(){await api('leave');sessionStorage.removeItem('island');location.replace('/');},
 filter(id){S.filter=id==='全部'?'':id;memory($('#view'));},
 async pin(id){const m=S.data.memories.find(x=>x.id===id);await api('memory',{...m,pinned:!m.pinned});await sync();},
 drop(id){
  const table={memory:'memories',album:'photos',social:'contacts'}[S.page];
  const x=S.data[table].find(r=>r.id===id);
  remove(table,id,x.rev,table==='memories'?'此条将不再作为长期记忆召回。相关聊天、手记或旧备份仍可包含相同内容。':undefined);
 },
 dropBoat(id){remove('events',id);},
 dropPage(day){remove('journal',day,S.data.journal.find(x=>x.day===day).rev,'移除这一页会保留当日的房间足迹与聊天。');},
 async bridgeStatus(){
  const info=$('#routeInfo');info.textContent='正在检查原桥…';
  try{const x=await api('bridge/status');info.textContent='DSH Bridge '+x.version+(x.connected?' · DSH 桌面已连接':' · 请先启动 DSH 桌面程序');}
  catch(e){info.textContent=e.message;}
 }
};
