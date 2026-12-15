import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import path from 'node:path';
import {room,configure} from './fixture.mjs';
import {backups,restore,exportHouse} from '../plugins/codex-world/lib/archive.mjs';
import {uid,Problem} from '../plugins/codex-world/lib/config.mjs';

test('将记忆、照片、手记和聊天恢复到选中版本，原记录能再次恢复',t=>{
 const w=room(t).open();
 w.journal({title:'测试手记',body:'测试段落'});w.saveTurn({id:uid(),user:'第一句',reply:'回答',mood:'松弛'});
 const pic=w.photo({caption:'带灯塔的风景'});const m=w.remember({body:'留存这句话'});
 configure(w,{proactive:true});
 const file=path.basename(w.backup());assert.equal(backups(w)[0].file,file);
 w.remember({body:'变更后'});w.remove({table:'photos',id:pic,rev:1,confirm:true});
 const x=restore(w,{file,confirm:true});
 assert.equal(w.memories.length,1);assert.equal(w.memories[0].id,m.id);
 assert.equal(w.state().photos.length,1);assert.equal(w.settings.proactive,false);
 assert.equal(w.turns()[0].reply,'回答');
 assert.throws(()=>w.remember({...m,body:'旧版本覆盖'}),Problem);
 restore(w,{file:path.basename(x.prior),confirm:true});
 assert.equal(w.memories.length,2);assert.equal(w.state().photos.length,0);
});
test('无效备份、越界路径和未确认的恢复均不改变原数据',t=>{
 const w=room(t).open();w.remember({body:'保持原状'});
 const full=w.backup(),file=path.basename(full);
 assert.throws(()=>restore(w,{file,confirm:false}),Problem);
 assert.throws(()=>restore(w,{file:'../'+file,confirm:true}),Problem);
 writeFileSync(full,'模拟损坏');
 assert.throws(()=>restore(w,{file,confirm:true}),Problem);
 assert.equal(w.memories[0].body,'保持原状');
});
test('可读导出只落在指定本机目录，包含可单独打开的手记、照片和聊天',t=>{
 const r=room(t),w=r.open();w.journal({title:'测试',body:'虚构的日记'});w.photo({});
 w.saveTurn({id:uid(),user:'第一句',reply:'回答',mood:'安静'});
 const {dir}=exportHouse(w);
 assert.equal(path.dirname(dir),path.join(r.root,'exports'));
 assert(existsSync(path.join(dir,'photos','azure-day.png')));
 assert.match(readFileSync(path.join(dir,'diary','2026-08-03.txt'),'utf8'),/虚构/);
 assert.match(readFileSync(path.join(dir,'chat','私聊.jsonl'),'utf8'),/第一句/);
 assert(!existsSync(path.join(dir,'world.sqlite3')));
});
test('结构完整但内容有误的备份会整笔回滚，保留已更新的档案与照片',t=>{
 const w=room(t).open();
 w.remember({body:'备份内容'});w.photo({});
 const full=w.backup(),db=new DatabaseSync(full);
 db.prepare('UPDATE photos SET day=?').run('2026-00-49');db.close();
 w.remember({body:'保存之后追加'});w.photo({});
 assert.throws(()=>restore(w,{file:path.basename(full),confirm:true}),Problem);
 assert.equal(w.state().photos.length,2);assert.equal(w.memories.length,2);
});
