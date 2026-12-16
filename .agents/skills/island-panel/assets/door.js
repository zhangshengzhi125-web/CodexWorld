'use strict';
const q=s=>document.querySelector(s),button=q('#enter'),statusLine=q('footer'),when=q('time');
const now=new Date(),dark=now.getHours()<6||now.getHours()>=19;
document.documentElement.toggleAttribute('data-night',dark);
q('#house').src=dark?'/night.png':'/day.png';
if(dark)q('#line').textContent='灯还亮着，进来听会儿海吧。';
function clock(){
 const t=new Date();
 when.textContent=t.toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'})+' · '+t.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
 when.dateTime=t.toISOString();
}
clock();setInterval(clock,30000);
const params=new URLSearchParams(location.hash.slice(1));
let key=params.get('entry');
if(key)history.replaceState(null,'','/');
try{
 if(key)sessionStorage.setItem('arrival',key);
 else key=sessionStorage.getItem('arrival');
}catch{}
let timeout,entering=false;
const expire=()=>{
 clearTimeout(timeout);
 key='';
 try{sessionStorage.removeItem('arrival');}catch{}
 button.disabled=true;statusLine.textContent='入口已失效。在聊天里说「在右侧打开小屋」就能重新开门。';
};
if(!/^[a-zA-Z0-9_-]{43}$/.test(key||''))expire();
else{button.disabled=false;timeout=setTimeout(expire,15*60*1000);}
// A queued tab can be hidden or unmounted. Only acknowledge an enabled
// button that is actually in the viewport. No profile or chat data is sent.
let seen=false;
const visible=()=>{
 if(seen||button.disabled||document.visibilityState!=='visible')return;
 const r=button.getBoundingClientRect();
 if(r.width<=0||r.height<=0||r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight)return;
 if(!button.checkVisibility({opacityProperty:true,visibilityProperty:true})||
   !button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))return;
 seen=true;
 fetch('/ready',{headers:{'X-Door':key},cache:'no-store',redirect:'error'})
  .then(res=>{
   if(entering)return;
   if(res.status===403||res.status===410)return expire();
   if(!res.ok){seen=false;return;}
   const deadline=Number(res.headers.get('X-Door-Expires'));
   if(deadline>0){
    clearTimeout(timeout);
    const left=deadline-Date.now();
    if(left<=0)expire();else timeout=setTimeout(expire,left);
   }
  }).catch(()=>{seen=false;});
};
function painted(){if(!seen)requestAnimationFrame(()=>requestAnimationFrame(visible));}
document.addEventListener('visibilitychange',painted);
window.addEventListener('resize',painted);
window.addEventListener('scroll',painted,{passive:true});
painted();
button.addEventListener('click',async()=>{
 if(button.disabled)return;
 entering=true;
 button.disabled=true;button.querySelector('span').textContent='开门中';
 statusLine.textContent='正在连接本机小屋…';
 try{
  const response=await fetch('/enter',{method:'POST',headers:{'X-Door':key},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(24000)});
  if(response.status===503&&key){entering=false;button.disabled=false;statusLine.textContent='小屋暂时没能启动。请稍后再试。';return;}
  if(!response.ok)throw Error();
  const {target}=await response.json();
  if(!/^http:\/\/127\.0\.0\.1:\d{2,5}\/#door=[\w-]{43}$/.test(target))throw Error();
  clearTimeout(timeout);key='';try{sessionStorage.removeItem('arrival');}catch{}
  location.replace(target);
 }catch{expire();}
 finally{button.querySelector('span').textContent='进屋';}
});
