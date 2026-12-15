import {$,$$,S,esc,btn,fid,api,toast,sync,go,modal} from './app.js';
import {icon} from './icons.js';

const places=()=>S.data.island.places;
const active=()=>places().find(p=>p.id===S.place)||places().find(p=>p.id===S.data.island.sketch.place)||places()[0];
function pin(id,name,x,y,today=false){
 return `<button type="button" data-do="place" ${fid(id)} class="pin" style="left:${x}%;top:${y}%" aria-pressed="${id===S.place}">${id==='home'?icon('home',15):today?icon('check',15):'<i></i>'}${esc(name)}</button>`;
}
function card(){
 const p=active(),t=p.notes.find(n=>n.today),a=t||p.notes.at(-1);
 return `<div class="line"><small>${p.visits?'一起去过 '+p.visits+' 次':'还没一起去过'}</small>
  <span class="sketch-dots" title="已收集 ${p.notes.length} 页，共 ${p.total} 页">${Array.from({length:p.total},(_,i)=>`<i class="${i<p.notes.length?'full':''}"></i>`).join('')}</span></div>
  <h2>${esc(p.name)}</h2><p>${esc(p.hint)}</p>
  <div class="map-note"><small>${icon(a?'book':'edit',16)} ${t?'今天的发现':a?'摘自散步簿':'今日速写题目'}</small>
   <h3>${esc(a?.title||S.data.island.sketch.topic)}</h3>
   <p>${esc(a?.body||'今天我想试着画这个。来挑个地方陪我走一段？')}</p></div>
  <div class="row">${t?btn('talkWalk','聊聊这趟散步','chat','primary',fid(p.id)):btn('walk','一起去','atlas','primary',fid(p.id))}
  ${btn('collection','散步簿','diary','soft')}</div>
  <small class="walk-note">${t?'今天的这页已经收好，明天再来走走。':'去过的地方会记入当天的足迹。'}</small>`;
}
function focusPlace(){
 for(const el of $$('.pin'))el.setAttribute('aria-pressed',String(el.dataset.id===S.place));
 const details=$('#map-details');details.innerHTML=card();
 if(details.getBoundingClientRect().bottom>innerHeight)details.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
export function atlas(view){
 const {island:i,profile}=S.data;
 S.place=active().id;
 const count=i.places.reduce((a,p)=>a+p.notes.length,0),total=i.places.reduce((a,p)=>a+p.total,0);
 view.innerHTML=`<header class="section-title"><div><small>ISLAND ATLAS</small>
  <h1>去岛上走走</h1><p>${esc(profile.name)}今天想画「${esc(i.sketch.topic)}」。点地图选个地方，一起出发。</p></div>
  ${btn('collection','散步簿　'+count+' / '+total,'book','soft')}</header>
  <div class="atlas-body"><div class="isle"><img alt="小岛地图，西边有风车和小屋，北边有白塔，泉水穿过松林流向南边的港口，东边是潮池。" src="/islet.png" width="1536" height="1024">
  ${i.places.map(p=>pin(p.id,p.name,p.x,p.y,p.notes.some(n=>n.today))).join('')}${pin('home','回家',22,64)}</div>
  <aside id="map-details" aria-live="polite">${card()}</aside></div>`;
}
export const atlasActions={
 place(id){
  if(id==='home')return go('home');
  S.place=id;focusPlace();
 },
 async walk(id,button){
  button.disabled=true;
  try{
   const result=await api('walk',{id});await sync(false);
   if(S.page!=='atlas')return;
   atlas($('#view'));
   toast(result.changed?(result.discovery?'散步簿多了一页「'+result.title+'」':'今天又回来看了一眼。'):'今天已经来过这里啦。');
  }finally{button.disabled=false;}
 },
 async talkWalk(id){
  const p=places().find(p=>p.id===id);
  const intro=S.data.settings.recall?'今天在'+p.name+'的那一幕，你最想画下哪一笔？':'如果在'+p.name+'画一幅速写，你最想画什么？';
  if(S.draft.trim())toast('留着你先前写的草稿，可以接着聊。');
  else S.draft=intro;
  await go('home');$('#say')?.focus();
 },
 collection(){
  const all=places().flatMap(p=>p.notes.map(n=>({...n,name:p.name}))).sort((a,b)=>b.first.localeCompare(a.first));
  modal('散步簿',`<p class="hint">每个地方有四页故事，同一个地方每天收一页。集齐之后可以重温旧页。</p>
   <div class="collection">${all.map(n=>`<article class="map-note"><small>${esc(n.first)}　·　${esc(n.name)}</small><h3>${esc(n.title)}</h3><p>${esc(n.body)}</p></article>`).join('')||'<p>挑个地方，去收集第一页吧。</p>'}</div>`);
 }
};
