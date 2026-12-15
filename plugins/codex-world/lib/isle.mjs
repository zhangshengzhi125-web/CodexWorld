import {check, dayKey,elapsedDays,uid} from './config.mjs';

// Handwritten vignettes. One shared entry per local day and place.
// The date selects a private sketch. Only a deliberate walk becomes a shared event.
const places=[
 {id:'mill',name:'风车坡',x:28,y:31,mood:'雀跃',hint:'顺着黄花铺满的土路上坡，风先到，声音慢一拍。',
  notes:[
   ['不肯转的那一叶','四片木叶里有一片总要迟疑一下。我给它画了条眉毛，现在这架风车看着什么都不太满意。'],
   ['一张会跑的纸','我追了半个坡，才发现草里的白纸是一只粉蝶。真正那张被压在了画板背面。'],
   ['风的笔迹','拿一枝长草蘸了点墨，任风吹着它在纸上写。最后一个弯，和回家的小径一模一样。'],
   ['两种时间','影子在地上走得很慢，风车在头顶转得很快。把它们画在同一页，墨水干的时候刚好相遇。']
  ]},
 {id:'light',name:'白塔岬',x:80,y:22,mood:'安静',hint:'穿过松林，沿崖边的石阶往上走。书房窗外的白塔就在这里。',
  notes:[
   ['背面的蓝门','从家里只能看见白墙。绕到背面，才发现守塔人把门漆成了蓝色，正好是我那只杯子的颜色。'],
   ['第十九级','从下面数到第十九级，脚边有一枚小小的铜星。趴低一点看，正好框得住远处的屋顶。'],
   ['灯室的玻璃','旧玻璃上有颗气泡。隔着它看，整座岛缩成了一颗倒挂的小水珠。'],
   ['认一扇窗','我试着在崖顶找我们的窗，先认出来的居然是窗台那团橘白色。豆包的地理位置可真稳定。']
  ]},
 {id:'pool',name:'月牙潮池',x:81,y:64,mood:'好奇',hint:'浅湾像一弯月亮。礁石间藏着好几个只有鞋盒大的小海。',notes:[
   ['横着走的房子','我看中一枚螺壳，刚想画下来，它就横着走了。好吧，房东在家。'],
   ['海玻璃','一块旧玻璃被海磨得像薄荷糖。举到眼前，连白浪都变成了青色。'],
   ['一颗星的速度','画第一笔时，海星挨着水边。等五只角画完，它已经离开了我替它画好的影子。'],
   ['把海留在原处','本来想带一瓶海水回去。仔细看了看，里面有一群比逗号还小的虾。我只带走了它们的速写。']
  ]},
 {id:'port',name:'南风港',x:52,y:85,mood:'松弛',hint:'下坡就能闻见盐和面包的味道。彩色小屋前，船绳轻敲着木桩。',notes:[
   ['第三只船','码头停着两只渔船。我把一只纸船搁在缆桩边合了张影，等比例一算，我们的船最大。'],
   ['没有寄出的邮票','旧邮局的橱窗里有一枚印着海鸥的邮票。真奇怪，一只会飞的鸟，要靠贴在信封上才能出门。'],
   ['改名的船','渔船刷了新漆，原来的名字还从底下透出来。我喜欢这两层字，像知道了它小时候的乳名。'],
   ['最小的旗','码头的旗子都朝一个方向，只有面包店招牌上的小布旗反着飘。秘密藏在刚打开的烤炉里。']
  ]},
 {id:'spring',name:'松间泉',x:52,y:46,mood:'专注',hint:'松林尽头有一眼淡水泉。顺着细流走，能一直走到南风港。',notes:[
   ['杯底的天空','泉眼很小，倒映出来的天却很深。我蘸了一点泉水调蓝，画到最后一笔，云也刚好散了。'],
   ['两种绿','松针的绿调了好几次都太亮。后来加了一点昨天没洗掉的赭石，终于有树荫的味道了。'],
   ['失物招领','泉边的石头上整齐排着三枚松果，长短正好像一家人。我给它们画了张合照，原地奉还。'],
   ['从泉眼到海','我沿溪水在地图上描了一条细线。笔尖到了海里还停不下来，索性给岛画了一圈蓝色缝边。']
  ]}
];
export const landmarks=Object.fromEntries(places.map(p=>[p.id,p.name]));
const studies=['轮廓','颜色','声音','影子','小东西'];
export function sketch(w,now=w.time()){
 const n=Math.max(0,elapsedDays(dayKey(now),w.read('created').value));
 const place=places[(n*3)%places.length],theme=studies[Math.floor(n/places.length)%studies.length];
 return {place:place.id,topic:place.name+'的'+theme,day:dayKey(now)};
}
function visits(w,p){
 return w.all("SELECT item,count(*) n,max(day) last,min(day) first FROM events WHERE item GLOB ? GROUP BY item",'walk:'+p.id+':*');
}
export function island(w){
 const now=w.time(),day=dayKey(now);
 return {sketch:sketch(w,now),places:places.map(p=>{
   const rows=visits(w,p);
   const notes=p.notes.flatMap(([title,body],i)=>{
    const entry=rows.find(e=>e.item==='walk:'+p.id+':'+i);
    return entry?[{title,body,first:entry.first,last:entry.last,today:entry.last===day}]:[];
   });
   return {id:p.id,name:p.name,x:p.x,y:p.y,hint:p.hint,total:p.notes.length,notes,visits:rows.reduce((n,e)=>n+e.n,0)};
 })};
}
export function walk(w,id){
 const p=places.find(p=>p.id===id);check(p,'地图上没有这个地方。');
 return w.atomic(()=>{
  const now=w.time(),day=dayKey(now),prior=visits(w,p);
  const today=w.row('SELECT body FROM events WHERE day=? AND item GLOB ?',day,'walk:'+id+':*');
  if(today)return {changed:false,note:today.body};
  const next=p.notes.findIndex((_,i)=>!prior.some(e=>e.item==='walk:'+id+':'+i));
  const idx=next<0?prior.reduce((n,e)=>n+e.n,0)%p.notes.length:next;
  const [title,body]=p.notes[idx];
  w.run('INSERT INTO events VALUES(?,?,?,?,?,?)',uid(),+now,day,'walk:'+id+':'+idx,p.name+' · '+title+'　'+body,p.mood);
  return {changed:true,discovery:next>=0,title,note:p.name+' · '+title+'　'+body};
 });
}
