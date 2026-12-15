// All locations are chosen by the house, never accepted from an HTTP client.
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {ROOT,check,uid,dateOf,dayKey,one,idOf,str,kinds,moods,Problem} from './config.mjs';
import {validateProfile,validateSettings} from './store.mjs';

const allowed=/^island-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d\d\dZ-[0-9a-f]{6}\.sqlite3$/;
const tables=['kv','memories','journal','turns','events','photos','contacts'];
const mime={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'};
function validateRow(table,r){
 if(table==='kv'){
   const value=JSON.parse(r.v);
   if(r.k.startsWith('skip:')){dateOf(r.k.slice(5));check(value===true,'手记记录不完整。');}
   else if(r.k==='history')idOf(value);
   else if(['recapped','created','lastLetterDay'].includes(r.k))dateOf(value);
   else one(r.k,['settings','profile']);
   return;
 }
 check(Number.isSafeInteger(r.at)&&Number.isFinite(+new Date(r.at)),'备份时间格式不正确。');
 if(table!=='journal')idOf(r.id);
 if('day' in r)dateOf(r.day);
 if('mood' in r)one(r.mood,moods);
 switch(table){
  case 'memories':one(r.kind,kinds);one(r.pinned,[0,1]);str(r.body,1200);break;
  case 'journal':str(r.title,60);str(r.body,7000);str(r.author,60);break;
  case 'contacts':str(r.label,32);str(r.note,600,true);break;
  case 'turns':str(r.user,6000,true);str(r.reply,12000);str(r.suggestion,500,true);str(r.growth,500,true);one(r.source,['聊天','来信','Codex 接续']);break;
  case 'events':str(r.body,1024);str(r.item,48);break;
  case 'photos':
   str(r.caption,110,true);
   check((r.scene&&/^(azure-)?(day|night|dusk)$/.test(r.scene)&&r.mime===null&&r.data===null)||
      (Object.hasOwn(mime,r.mime)&&r.scene===null&&r.data instanceof Uint8Array&&r.data.byteLength<=8388608),'相册内容校验失败。');
   break;
 }
}
function trustedFolder(root,dir){
 const base=fs.realpathSync(root),folder=path.join(base,dir);
 fs.mkdirSync(folder,{recursive:true,mode:0o700});
 check(!fs.lstatSync(folder).isSymbolicLink()&&fs.realpathSync(folder)===folder,'请使用小屋自己的数据目录。');
 return folder;
}
export function backups(w){
 const dir=trustedFolder(w.root,'backups');
 return fs.readdirSync(dir,{withFileTypes:true}).filter(f=>f.isFile()&&allowed.test(f.name))
  .map(f=>{const s=fs.statSync(path.join(dir,f.name));return {file:f.name,size:s.size,created:s.mtimeMs};})
  .sort((a,b)=>b.created-a.created);
}
export function restore(w,{file,confirm}){
 check(confirm===true&&typeof file==='string'&&allowed.test(file),'请从本机列表选择一份备份并确认。');
 const dir=trustedFolder(w.root,'backups'),full=path.join(dir,file);
 check(fs.existsSync(full)&&fs.lstatSync(full).isFile()&&path.dirname(fs.realpathSync(full))===dir,'这份备份不存在。');
 let input;
 try{
  input=new DatabaseSync(full,{readOnly:true,allowExtension:false});
  input.exec('PRAGMA trusted_schema=OFF;PRAGMA query_only=ON;BEGIN');
  check(input.prepare('PRAGMA quick_check').get().quick_check==='ok','备份校验失败。');
  check(input.prepare('PRAGMA user_version').get().user_version===1,'不支持该数据版本。');
  for(const t of tables){
   const ddl='SELECT sql FROM sqlite_schema WHERE type=\'table\' AND name=?';
   check(input.prepare(ddl).get(t)?.sql===w.row(ddl,t)?.sql,'这不是本版本的小屋数据。');
  }
  const kv=k=>JSON.parse(input.prepare('SELECT v FROM kv WHERE k=?').get(k).v);
  const p=validateProfile(kv('profile')),settings=validateSettings(kv('settings'));dateOf(kv('created'));
  const prior=w.backup();
  w.atomic(()=>{
    for(const t of tables){
     const fields=w.all(`PRAGMA table_info(${t})`).map(f=>f.name);
     w.run(`DELETE FROM ${t}`);
     const insert=w.db.prepare(`INSERT INTO ${t} (${fields.join(',')}) VALUES (${fields.map(()=>'?').join(',')})`);
     for(const r of input.prepare(`SELECT * FROM ${t} ORDER BY rowid`).iterate()){
      validateRow(t,r);
      if(t==='kv'&&r.k==='profile')r.v=JSON.stringify(p);
      if(t==='kv'&&r.k==='settings')r.v=JSON.stringify({...settings,proactive:false});
      if(Object.hasOwn(r,'rev'))r.rev=Date.now();
      insert.run(...fields.map(k=>r[k]));
     }
    }
    // Delivery receipts belong to this computer. Restoring is never a new delivery request.
  });
  return {prior};
 }catch(e){if(e instanceof Problem)throw e;throw new Problem('无法恢复这份备份，原有数据未改变。');}
 finally{input?.close();}
}
export function exportHouse(w){
 const dir=path.join(trustedFolder(w.root,'exports'),dayKey(w.time())+'-'+uid().slice(0,8));
 fs.mkdirSync(dir,{mode:0o700});
 for(const k of ['persona','memory','diary','room','life','photos','relationships','chat'])fs.mkdirSync(path.join(dir,k));
 function file(name,data){fs.writeFileSync(path.join(dir,name),data,{flag:'wx',mode:0o600});}
 const write=(name,data)=>file(name,JSON.stringify(data,null,2)+'\n');
 w.db.exec('BEGIN');
 try{
   const p=w.profile;
   file('persona/我是谁.txt',[p.name,p.self,p.temperament,p.voice,p.welcome].join('\n\n'));
   write('persona/profile.json',p);
   write('memory/共同记忆.json',w.memories);
   write('relationships/联络簿.json',w.all('SELECT * FROM contacts ORDER BY at'));
   write('room/足迹与纸船.json',w.all('SELECT * FROM events ORDER BY at'));
   write('life/设置.json',w.settings);
   write('life/日历.json',w.footprints());
   for(const j of w.all('SELECT * FROM journal ORDER BY day')){
      file('diary/'+dateOf(j.day)+'.txt',[j.day+'　'+j.author+'　'+j.mood,j.title,j.body].join('\n\n'));
   }
   const photos=w.all('SELECT id,day,caption,at,mime,scene FROM photos ORDER BY at');
   for(const pic of photos){
      const id=idOf(pic.id);
      if(pic.scene){
        check(/^(azure-)?(day|night|dusk)$/.test(pic.scene),'相片场景无效。');
        pic.filename=pic.scene+'.png';
        if(!fs.existsSync(path.join(dir,'photos',pic.filename)))file('photos/'+pic.filename,fs.readFileSync(path.join(ROOT,'public',pic.filename)));
      }else{
        one(pic.mime,Object.keys(mime));pic.filename=id+'.'+mime[pic.mime];
        file('photos/'+pic.filename,w.picture(id).data);
      }
   }
   write('photos/相册.json',photos);
   const fd=fs.openSync(path.join(dir,'chat','私聊.jsonl'),'wx',0o600);
   try{for(const turn of w.db.prepare('SELECT * FROM turns ORDER BY at').iterate())fs.writeFileSync(fd,JSON.stringify(turn)+'\n');}
   finally{fs.closeSync(fd);}
   file('说明.txt','海边小屋 · 本机档案\n\n这些文件便于阅读，包含原始私聊、相册和其他私人资料。请勿公开。完整恢复请使用小屋内的数据库备份。\n');
   w.db.exec('COMMIT');
   return {dir};
 }catch(e){w.db.exec('ROLLBACK');throw new Problem('未能完整导出，请检查磁盘空间。已写入的部分资料在 '+dir+'。');}
}
