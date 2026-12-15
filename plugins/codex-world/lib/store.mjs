import { DatabaseSync } from 'node:sqlite';
import { mkdirSync,existsSync } from 'node:fs';
import path from 'node:path';
import { HOME, check, noSecrets, object, str, one, idOf, uid, identity, maxProfile, defaults, dayKey, dateOf, lights, kinds, moods, clock, isQuiet } from './config.mjs';
import { objects, moment, catLines, recall } from './life.mjs';
import { island, sketch } from './isle.mjs';

const edited=(old,rev)=>check(old && old.rev===rev,'内容已在另一个窗口变化，请刷新后再试。',409);
const existing=x=>{ check(x,'找不到这条记录。',404);return x; };
export function validateProfile(p) {
  object(p);const out={};
  for(const k of Object.keys(maxProfile)) out[k]=noSecrets(str(p[k],maxProfile[k],k==='nickname'));
  return out;
}
export function validateSettings(s) {
  object(s);
  const out={light:one(s.light,lights),look:one(s.look,['azure','ink']),model:str(s.model,64,true)};
  check(!out.model||/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(out.model),'模型名格式有误。');
  for (const k of ['ambient','recall','proactive','diary']) out[k]=one(s[k],[true,false]);
  for (const k of ['quietStart','quietEnd']){
    check(Number.isInteger(s[k])&&s[k]>=0&&s[k]<=23,'请填写 0 到 23 的整点。');
    out[k]=s[k];
  }
  return out;
}

export class World {
 constructor(root=HOME, time=()=>new Date()) {
  this.root=path.resolve(root); this.time=time;
  mkdirSync(root,{recursive:true,mode:0o700});
  this.db=new DatabaseSync(path.join(root,'world.sqlite3'));
  const version=this.row('PRAGMA user_version').user_version;
  if(version!==0&&version!==1){this.close();check(false,'小屋数据来自另一个版本，请先更新程序。',409);}
  this.db.exec(`
   PRAGMA busy_timeout=4500;
   PRAGMA journal_mode=WAL;
   PRAGMA foreign_keys=ON;
   PRAGMA trusted_schema=OFF;
   PRAGMA secure_delete=ON;
   CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v TEXT NOT NULL,rev INTEGER NOT NULL DEFAULT 1);
   CREATE TABLE IF NOT EXISTS memories(id TEXT PRIMARY KEY,kind TEXT NOT NULL,body TEXT NOT NULL,
     pinned INTEGER NOT NULL,at INTEGER NOT NULL,rev INTEGER DEFAULT 1,UNIQUE(body));
   CREATE TABLE IF NOT EXISTS journal(day TEXT PRIMARY KEY,title TEXT NOT NULL,body TEXT NOT NULL,
     author TEXT NOT NULL,mood TEXT NOT NULL,at INTEGER NOT NULL,rev INTEGER DEFAULT 1);
   CREATE TABLE IF NOT EXISTS turns(id TEXT PRIMARY KEY,at INTEGER NOT NULL,day TEXT NOT NULL,
     user TEXT NOT NULL,reply TEXT NOT NULL,mood TEXT NOT NULL,suggestion TEXT NOT NULL,
     source TEXT NOT NULL, growth TEXT NOT NULL DEFAULT '');
   CREATE INDEX IF NOT EXISTS turn_time ON turns(at);
   CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,at INTEGER NOT NULL,day TEXT NOT NULL,
     item TEXT NOT NULL,body TEXT NOT NULL,mood TEXT NOT NULL);
   CREATE INDEX IF NOT EXISTS day_items ON events(day,item);
   CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY,at INTEGER NOT NULL,day TEXT NOT NULL,
     caption TEXT NOT NULL,scene TEXT,mime TEXT,data BLOB,rev INTEGER DEFAULT 1);
   CREATE TABLE IF NOT EXISTS contacts(id TEXT PRIMARY KEY,at INTEGER NOT NULL,
     label TEXT NOT NULL,note TEXT NOT NULL,rev INTEGER DEFAULT 1);
   CREATE TABLE IF NOT EXISTS delivery(id TEXT PRIMARY KEY,at INTEGER NOT NULL,state TEXT NOT NULL);`);
  this.atomic(()=>{
    if(!version)this.db.exec('PRAGMA user_version=1');
    for(const [k,v] of Object.entries({created:dayKey(time()),profile:identity,settings:defaults}))
      this.run('INSERT OR IGNORE INTO kv(k,v) VALUES(?,?)',k,JSON.stringify(v));
  });
 }
 close(){this.db.close();}
 run(q,...a){return this.db.prepare(q).run(...a);}
 all(q,...a){return this.db.prepare(q).all(...a);}
 row(q,...a){return this.db.prepare(q).get(...a);}
 atomic(f){
   this.db.exec('BEGIN IMMEDIATE');
   try{const x=f();this.db.exec('COMMIT');return x;}catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 read(k){const r=this.row('SELECT v,rev FROM kv WHERE k=?',k);return r?{value:JSON.parse(r.v),rev:r.rev}:null;}
 get profile(){return this.read('profile').value;}
 get settings(){return {...defaults,...this.read('settings').value};}
 set(key,value,revision){
  one(key,['profile','settings']);
  const ok=key==='profile'?validateProfile(value):validateSettings(value);
  check(this.run('UPDATE kv SET v=?,rev=rev+1 WHERE k=? AND rev=?',JSON.stringify(ok),key,Number(revision)||0).changes,'设置已被更新，请刷新后重试。',409);
  return this.read(key);
 }
 get memories(){return this.all('SELECT * FROM memories ORDER BY pinned DESC,at DESC');}
 updateProfile({value,rev,look,settingsRev}){
  return this.atomic(()=>{
   const profile=this.set('profile',value,rev);
   if(look!==undefined)this.set('settings',{...this.settings,look},settingsRev);
   return profile;
  });
 }
 remember(args){return this.atomic(()=>this.storeMemory(args));}
 storeMemory({id,kind='经历',body,pinned=false,rev}){
   body=noSecrets(str(body,1200));one(kind,kinds);pinned=Number(one(pinned,[true,false,0,1]));
   const t=+this.time();
    const dup=this.row('SELECT * FROM memories WHERE body=?',body);
    if(!id&&dup)return dup;
    check(!dup||dup.id===id,'这条记忆已经存在。',409);
    if(id){
      edited(this.row('SELECT rev FROM memories WHERE id=?',idOf(id)),rev);
      this.run('UPDATE memories SET kind=?,body=?,pinned=?,at=?,rev=rev+1 WHERE id=?',kind,body,pinned,t,id);
    }else{
      id=uid();this.run('INSERT INTO memories(id,kind,body,pinned,at) VALUES(?,?,?,?,?)',id,kind,body,pinned,t);
    }
    return this.row('SELECT * FROM memories WHERE id=?',id);
 }
 contact({id,label,note='',rev}){
   label=str(label,32);note=noSecrets(str(note,600,true));
   if(id){
    check(this.run('UPDATE contacts SET label=?,note=?,at=?,rev=rev+1 WHERE id=? AND rev=?',label,note,+this.time(),idOf(id),Number(rev)||0).changes,'联系人已变化。',409);
   }else{
    id=uid();this.run('INSERT INTO contacts(id,label,note,at) VALUES(?,?,?,?)',id,label,note,+this.time());
   }
   return id;
 }
 action(item,value=''){
  one(item,Object.keys(objects));const now=this.time(),day=dayKey(now);
  const [desc,line,mood]=objects[item];
  const body=item==='letter'?noSecrets(str(value,380)):desc;
  return this.atomic(()=>{
   const n=this.row('SELECT count(*) AS n,max(at) AS last FROM events WHERE day=? AND item=?',day,item);
   if(n.n&&item==='tree')return {line:'泥土还是湿的，今天不用再浇啦。',changed:false};
   if(n.n&&now-n.last<1400&&item!=='letter')return {line,changed:false};
   this.run('INSERT INTO events VALUES(?,?,?,?,?,?)',uid(),+now,day,item,body,mood);
   return {line:item==='cat'&&n.n?catLines[(n.n-1)%catLines.length]:line,changed:true};
  });
 }
 journal({day=dayKey(this.time()),title,body,mood='安静',rev},author='一起写'){
   dateOf(day);check(day<=dayKey(this.time()),'不能给未来写已经发生的事。');
   title=noSecrets(str(title,60)); body=noSecrets(str(body,7000));one(mood,moods);
   return this.atomic(()=>{
     const old=this.row('SELECT * FROM journal WHERE day=?',day);
     if(old){
       edited(old,rev);
       this.run('UPDATE journal SET title=?,body=?,mood=?,author=?,at=?,rev=rev+1 WHERE day=?',title,body,mood,author,+this.time(),day);
     }else{
       check(!rev,'这页手记已被移除。',409);
       this.run('INSERT INTO journal(day,title,body,mood,author,at) VALUES(?,?,?,?,?,?)',day,title,body,mood,author,+this.time());
     }
     return this.row('SELECT * FROM journal WHERE day=?',day);
   });
 }
 get moment(){
   const last=this.row('SELECT at,mood FROM (SELECT at,mood FROM events UNION ALL SELECT at,mood FROM turns) ORDER BY at DESC LIMIT 1');
   const count=this.row("SELECT count(DISTINCT day) AS n FROM events WHERE item='tree'").n;
   return moment(this.time(),this.settings,this.read('created').value,last,count);
 }
 turn(id){return this.row('SELECT * FROM turns WHERE id=?',idOf(id));}
 turns(limit=30,before=Number.MAX_SAFE_INTEGER){
   check(Number.isSafeInteger(limit)&&limit>0&&limit<=120&&Number.isSafeInteger(before),'分页设置有误。');
   return this.all('SELECT rowid AS cursor,* FROM turns WHERE rowid<? ORDER BY rowid DESC LIMIT ?',before,limit).reverse();
 }
 search({query='',before=Number.MAX_SAFE_INTEGER}={}){
   const q=str(query,160,true);
   check(Number.isSafeInteger(before)&&before>0,'分页设置有误。');
   const rows=this.all(`SELECT rowid AS cursor,id,day,at,user,reply,source FROM turns
     WHERE rowid<? AND (?='' OR instr(lower(user),lower(?)) OR instr(lower(reply),lower(?)) OR instr(day,?))
     ORDER BY rowid DESC LIMIT 21`,before,q,q,q,q);
   const items=rows.slice(0,20);
   return {items,next:rows.length>20?items.at(-1).cursor:null};
 }
 saveTurn({id,user='',reply,mood,suggestion='',growth=''},source='聊天'){
   idOf(id);const at=this.time();
   user=noSecrets(str(user,6000,source!=='聊天'));reply=noSecrets(str(reply,12000));
   suggestion=noSecrets(str(suggestion,500,true));growth=noSecrets(str(growth,500,true));one(mood,moods);
   this.run('INSERT INTO turns(id,at,day,user,reply,mood,suggestion,source,growth) VALUES(?,?,?,?,?,?,?,?,?)',id,+at,dayKey(at),user,reply,mood,suggestion,source,growth);
   return this.turn(id);
 }
 resolve({id,type,save,body}){
   const field=one(type,['suggestion','growth']);
   one(save,[true,false]);
   return this.atomic(()=>{
    const t=existing(this.turn(id));check(t[field],'这条建议已处理。',409);
    if(save)this.storeMemory({kind:field==='growth'?'关于我':'经历',body:body??t[field]});
    this.run(`UPDATE turns SET ${field}='' WHERE id=?`,id);
    this.markHistory();
   });
 }
 photo({id,rev,caption='',image}){
  caption=str(caption,110,true);
  if(id){
   check(this.run('UPDATE photos SET caption=?,rev=rev+1 WHERE id=? AND rev=?',caption,idOf(id),Number(rev)||0).changes,'相片已变化。',409);
   return id;
  }
  let bytes=null,mime=null,scene=null;
  if(image!==undefined){
    const m=/^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/]+=*)$/.exec(str(image,11500000));
    check(m,'只收 PNG、JPEG 或 WebP 图片。');
    bytes=Buffer.from(m[2],'base64');
    check(bytes.length<=8*1024*1024,'一张图片最多 8 MB。');
    const fmt=bytes.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'png':
      bytes.subarray(0,3).toString('hex')==='ffd8ff'?'jpeg':
      bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'?'webp':'';
    check(fmt===m[1],'图片格式和内容不符。');mime='image/'+fmt;
  }else{
   const a=this.moment;
   scene=(this.settings.look==='azure'?'azure-':'')+a.light;
   if(!caption)caption=a.period+' · 海边书房';
  }
  const at=this.time();id=uid();
  this.run('INSERT INTO photos(id,at,day,caption,scene,mime,data) VALUES(?,?,?,?,?,?,?)',id,+at,dayKey(at),caption,scene,mime,bytes);
  return id;
 }
 picture(id){return existing(this.row('SELECT mime,data FROM photos WHERE id=? AND data IS NOT NULL',idOf(id)));}
 remove({table,id,rev,confirm}){
   one(table,['memories','journal','photos','events','turns','contacts']);
   check(confirm===true,'请先确认移除。');
   const key=table==='journal'?'day':'id';
   if(key==='day')dateOf(id);else idOf(id);
   const checkRev=table!=='turns'&&table!=='events';
   return this.atomic(()=>{
    const result=this.run(`DELETE FROM ${table} WHERE ${key}=? ${checkRev?'AND rev=?':''}`,id,...(checkRev?[Number(rev)||0]:[]));
    check(result.changes,'记录已变化，请刷新后重试。',409);
    if(table==='turns')this.markHistory();
    if(table==='journal')this.run('INSERT OR REPLACE INTO kv(k,v) VALUES(?,?)','skip:'+id,'true');
    return true;
   });
 }
 markHistory(){this.run("INSERT OR REPLACE INTO kv(k,v) VALUES('history',?)",JSON.stringify(uid()));}
 get versionMark(){
  return this.row('PRAGMA data_version').data_version+'-'+this.row('SELECT total_changes() AS n').n;
 }
 activity(day){
   dateOf(day);
   return {day, events:this.all('SELECT * FROM events WHERE day=? ORDER BY at',day),
     talks:this.row("SELECT count(*) n FROM turns WHERE day=? AND source='聊天'",day).n,
     photos:this.row('SELECT count(*) n FROM photos WHERE day=?',day).n};
 }
 // A local index of actual activity remains separate from a written diary.
 footprints(){
   return this.all(`SELECT day,sum(t) AS talks,sum(e) AS events,sum(p) AS photos FROM (
     SELECT day,1 t,0 e,0 p FROM turns WHERE source='聊天'
     UNION ALL SELECT day,0,1,0 FROM events
     UNION ALL SELECT day,0,0,1 FROM photos
   ) GROUP BY day ORDER BY day DESC LIMIT 365`);
 }
 autoDiary(){
   if(!this.settings.diary)return;
   const today=dayKey(this.time());
   // User-deleted pages are never recreated, even if a second window opens.
   const mark=this.read('recapped')?.value||'';
   const last=this.read('created').value;
   if(today<=last||mark>=today)return;
   this.atomic(()=>{
    for(const d of this.footprints().filter(d=>d.day>=last&&d.day<today&&(!mark||d.day>=mark))){
     if(this.row('SELECT 1 FROM journal WHERE day=?',d.day)||this.read('skip:'+d.day))continue;
     const a=this.activity(d.day);
     const what=[d.talks?`聊了 ${d.talks} 个来回`:'',d.photos?`留下 ${d.photos} 张照片`:'',...new Set(a.events.filter(e=>e.item!=='letter').map(e=>e.item.startsWith('walk:')?'一起去了'+e.body.split(' · ')[0]:e.body))].filter(Boolean);
     const notes=a.events.filter(e=>e.item==='letter').length;
     if(notes)what.push(`折了 ${notes} 只纸船`);
     if(!what.length)continue;
     const mood=a.events.at(-1)?.mood||this.row('SELECT mood FROM turns WHERE day=? ORDER BY at DESC LIMIT 1',d.day)?.mood||'安静';
     this.run('INSERT OR IGNORE INTO journal(day,title,body,author,mood,at) VALUES(?,?,?,?,?,?)',d.day,'窗边的一天',what.join('，')+'。','小屋纪要',mood,+this.time());
    }
    this.run("INSERT OR REPLACE INTO kv(k,v) VALUES('recapped',?)",JSON.stringify(today));
   });
 }
 context(query='',includeTurns=true){
  const s=this.settings, a=this.moment;
  const all=s.recall?this.memories:[];
  const recent=includeTurns&&s.recall?this.turns(10).map(t=>({day:t.day,user:t.user.slice(0,1100),reply:t.reply.slice(0,1350)})):[];
  const selected=recall(all,query,7);
  const core=all.filter(m=>m.kind==='关于我'||m.pinned||m.kind==='边界').slice(0,5);
  for(const kind of ['关于你','关于我','偏好','约定']){
    const newest=all.find(m=>m.kind===kind);
    if(newest)core.push(newest);
  }
  for(const m of core){
    if(!selected.some(r=>r.id===m.id))selected.push(m);
  }
  const notes=s.recall?this.all('SELECT day,title,substr(body,1,480) AS excerpt FROM journal ORDER BY day DESC LIMIT 2'):[];
  const news=s.recall?this.activity(a.day).events.slice(-7).map(e=>[clock(new Date(e.at)),e.item==='letter'?'纸船留言':e.item.startsWith('walk:')?'岛上散步':'房间互动',e.body]):[];
  const walks=s.recall?this.all("SELECT day,body FROM events WHERE item GLOB 'walk:*' AND day<=? ORDER BY at DESC,rowid DESC LIMIT 8",a.day)
    .filter(e=>!news.some(n=>n[2]===e.body)).slice(0,5):[];
  return {profile:this.profile,appearance:s.look==='azure'?'银白长发，蓝色海龙角，浅蓝衬衫，纸船发夹':'短黑发，圆眼镜，绿色衬衫',room:a,
   memories:selected.map(m=>({kind:m.kind,body:m.body})),recent,journal:notes,today:news,walks,sketchTopic:sketch(this).topic,recall:s.recall};
 }
 initiativeAllowed(){
   const s=this.settings,now=this.time();
   if(!s.proactive||isQuiet(now.getHours(),s.quietStart,s.quietEnd))return false;
   const day=dayKey(now);
   if(this.read('lastLetterDay')?.value===day)return false;
   const last=this.row('SELECT max(at) AS t FROM turns').t;
   return Boolean(last && now-last>30*60000 && this.row("SELECT 1 FROM turns WHERE source='聊天' LIMIT 1") &&
    !this.row("SELECT 1 FROM turns WHERE day=? AND source='来信'",day));
 }
 state(){
  this.autoDiary();
  const m=this.moment;
  const turns=this.turns(30);
  return {versionMark:this.versionMark,historyMark:this.read('history')?.value||'',profile:this.profile,profileRev:this.read('profile').rev,settings:this.settings,settingsRev:this.read('settings').rev,
   created:this.read('created').value, moment:m, turns,more:turns.length>0&&!!this.row('SELECT 1 FROM turns WHERE rowid<? LIMIT 1',turns[0].cursor),
   today:this.activity(m.day),memories:this.memories,island:island(this),
   journal:this.all('SELECT day,mood,title,author,rev,at,substr(body,1,132) AS excerpt FROM journal ORDER BY day DESC'),
   footprints:this.footprints(),
   letters:this.all("SELECT * FROM events WHERE item='letter' ORDER BY at DESC"),
   photos:this.all('SELECT id,day,caption,scene,at,rev FROM photos ORDER BY at DESC'),
   contacts:this.all('SELECT * FROM contacts ORDER BY at DESC'),
   canWrite:this.initiativeAllowed()};
 }
 page(day){return this.row('SELECT * FROM journal WHERE day=?',dateOf(day))??null;}
 backup(){
  const dir=path.join(this.root,'backups');
  mkdirSync(dir,{recursive:true,mode:0o700});
  const out=path.join(dir,'island-'+this.time().toISOString().replace(/[:.]/g,'-')+'-'+uid().slice(0,6)+'.sqlite3');
  check(!existsSync(out),'备份文件已存在。');
  this.run('VACUUM INTO ?',out);
  return out;
 }
}
