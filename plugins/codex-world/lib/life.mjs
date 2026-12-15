import { dayKey, elapsedDays, clock, moods } from './config.mjs';

// These are scenes in the fictional house. No synthetic chat or simulated real-world action.
export const rhythm = [
 [0,'夜深了','把书签夹好，留一盏小灯','犯困'],
 [6,'早潮','打开窗，让海风把房间吹醒','松弛'],
 [8,'晨光','煮咖啡，给今天列一张小清单','好奇'],
 [10,'上午','在桌边画岛上的植物','专注'],
 [12,'午后','陪豆包晒一会儿太阳','松弛'],
 [14,'长下午','把没想通的事记进草图本','专注'],
 [16,'海风正好','给远处的灯塔画一张明信片','好奇'],
 [18,'落日','听潮声，整理今天的照片','松弛'],
 [20,'灯亮了','翻几页旧书，等一段好故事','安静'],
 [22,'晚潮','收拾桌子，写今天的手记','安静'],
 [23,'夜深了','合上笔记本，给窗外留一盏灯','犯困']
];
export const objects = {
 cat:['摸了摸豆包','它先把爪子搭在你手上，然后就不肯挪了。','松弛'],
 tree:['给柠檬树浇了水','土壤润了。明天再来看看它吧。','雀跃'],
 coffee:['一起喝了杯咖啡','给你也留了一杯。杯耳朝着你这边。','专注'],
 letter:['折了一只纸船','这张纸的背面，留给下一次见面。','想念'],
 sea:['去窗边看了海','灯塔在右边的岬角上。看着远一点的地方，眼睛会舒服些。','安静'],
 radio:['打开了收音机','把旋钮拧到海浪那一格。','松弛'],
 book:['一起翻开了手记','看看今天留下了什么。','好奇']
};
export const catLines=['它翻了半个身，露出一小块白肚皮。','耳朵动了一下。看来它一直醒着。','呼噜声变大了，钢笔也被挤到了桌边。','豆包把下巴往你手心里拱了拱。'];
export const tideNotes=[
 '海风把桌上的草稿翻到了最喜欢的一页。',
 '要不要给今天留个颜色？我选杯子上那抹蓝。',
 '窗外那条船看起来很小，其实大概装得下一整个夏天。',
 '如果把今天折成纸船，你想让它漂到哪儿？',
 '适合把一个困扰你的问题，先写到纸上放一放。',
 '今天的灯塔像一小截刚削好的白铅笔。',
 '有时候坐在同一张桌边，各做各的事就很好。'
];
export function moment(now,settings,created,last,daysWatered){
 const day=dayKey(now), h=now.getHours(), n=elapsedDays(day,created)+1;
 const [start,period,task,mood]=rhythm.findLast(r=>r[0]<=h);
 const light=settings.light==='auto'?(h<5||h>=19?'night':h===5||h>=17?'dusk':'day'):settings.light;
 const fresh=last && now.getTime()>=last.at && now-last.at<75*60000 && moods.includes(last.mood);
 return {day,time:clock(now),hour:h,period,light,start,task,days:Math.max(1,n),
   mood:fresh?last.mood:mood,weather:light==='night'?'星夜':light==='dusk'?'晚霞':'晴朗',
   weeks:Math.floor(daysWatered/7),water:daysWatered,
   note:tideNotes[Math.abs(n-1)%tideNotes.length]};
}
export function pieces(s) {
 const chars=String(s||'').normalize('NFKC').toLowerCase().match(/[a-z0-9_]+|\p{Script=Han}/gu)??[];
 const out=new Set(chars);
 for(let i=0;i+1<chars.length;i++)if(chars[i].length===1&&chars[i+1].length===1)out.add(chars[i]+chars[i+1]);
 return out;
}
export function recall(list,query,limit=6,includeDefault=true){
 const q=pieces(query);
 return list.map((m,i)=>{
   const text=pieces(m.body), exact=query&&m.body.toLowerCase().includes(query.toLowerCase());
   let n=0;
   for(const a of q) if(text.has(a))n+=a.length>=2?4:0.35;
   const bonus=includeDefault?Number(m.pinned)*5+(m.kind==='边界'?7:0):0;
   return {m,rank:(exact?10:0)+n/Math.sqrt(1+text.size/60)+bonus, i};
 }).filter(o=>!q.size||o.rank>=(q.size<3?0.25:1)).sort((a,b)=>b.rank-a.rank||a.i-b.i).slice(0,limit).map(o=>o.m);
}
