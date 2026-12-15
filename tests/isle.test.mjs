import test from 'node:test';
import assert from 'node:assert/strict';
import {room,configure} from './fixture.mjs';
import {walk,island,landmarks} from '../plugins/codex-world/lib/isle.mjs';
import {Problem} from '../plugins/codex-world/lib/config.mjs';
import {promptFor} from '../plugins/codex-world/lib/mind.mjs';

test('速写随本机日期变化，浏览小岛不会产生共同经历',t=>{
 const r=room(t),w=r.open();
 const d=w.state(),i=d.island;
 assert.equal(i.places.length,5);assert(i.places.every(p=>!p.visits&&!p.notes.length));
 assert.equal(d.today.events.length,0);
 r.advance(1440);assert.notEqual(w.state().island.sketch.topic,i.sketch.topic);
 assert.equal(w.state().journal.length,0);
 assert.throws(()=>walk(w,'elsewhere'),Problem);
 assert.throws(()=>walk(w,'__proto__'),Problem);
});
test('五处散步的二十页图志可接续，重复点击、跨窗和重开均不重复记账',t=>{
 const r=room(t),a=r.open(),b=r.open(),titles=new Set();
 for(let n=1;n<=4;n++){
  for(const place of Object.keys(landmarks)){
    const first=walk(a,place),same=walk(b,place);
    assert(first.changed&&first.discovery);assert(!same.changed);assert.equal(first.note,same.note);
    titles.add(first.title);
  }
  const d=b.state();
  assert.equal(d.today.events.length,5);assert.equal(d.journal.length,n-1);
  assert(d.island.places.every(p=>p.notes.length===n&&p.visits===n&&p.notes.filter(q=>q.today).length===1));
  r.advance(1440);
 }
 assert.equal(titles.size,20);a.close();b.close();
 const c=r.open();assert.equal(island(c).places[0].notes.length,4);
 assert.equal(walk(c,'light').discovery,false);
 assert.match(c.state().journal[0].excerpt,/白塔岬/);
});
test('散步可被回忆，关闭后聊天中不出现已走过的故事，指定日期草稿只用当天素材',t=>{
 const r=room(t),w=r.open(),day=w.moment.day;
 walk(w,'light');assert.match(promptFor(w,'chat','我们去哪里了'),/背面的蓝门/);
 r.advance(1440);walk(w,'spring');
 const next=promptFor(w,'chat','昨天呢');
 assert.match(next,/背面的蓝门/);assert.match(next,/杯底的天空/);
 assert.doesNotMatch(promptFor(w,'diary','',day),/杯底的天空/);
 configure(w,{recall:false});
 assert.doesNotMatch(promptFor(w,'chat','昨天呢'),/背面的蓝门|杯底的天空/);
 assert.deepEqual(w.context().walks,[]);
});
test('冲突时撤销整次人物与外观修改，另一个窗口的新设置保留',t=>{
 const r=room(t),a=r.open(),b=r.open(),profile=a.profile;
 configure(b,{light:'night'});
 const change={value:{...profile,name:'另一个名字'},look:'ink',rev:1,settingsRev:1};
 assert.throws(()=>a.updateProfile(change),Problem);
 assert.deepEqual(b.profile,profile);assert.equal(b.settings.light,'night');assert.equal(b.settings.look,'azure');
 a.updateProfile({...change,settingsRev:2});
 assert.equal(b.profile.name,change.value.name);assert.equal(b.settings.look,'ink');assert.equal(b.settings.light,'night');
});
