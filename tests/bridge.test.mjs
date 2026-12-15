import test from 'node:test';
import assert from 'node:assert/strict';
import {room,bridgeMock} from './fixture.mjs';
import {Bridge} from '../plugins/codex-world/lib/bridge.mjs';
import {Problem} from '../plugins/codex-world/lib/config.mjs';

function setup(t,side='dsh'){
 const {state,invoke}=bridgeMock(),w=room(t).open();const bridge=new Bridge(w,invoke);
 return {bridge,w,state,dest:{side,id:state.id},text:'只允许发送这句测试文字。'};
}
test('原桥只读动作与主动选择分离，读不到系统角色文字',async t=>{
 const {bridge:b,state:s,dest:d,text}=setup(t);
 assert((await b.status()).connected);
 assert.equal((await b.list(d.side)).length,1);
 assert.equal(s.selected,'');
 assert.deepEqual((await b.read(d)).messages.map(x=>x.text),['仅测试']);
 await assert.rejects(b.preview({...d,message:text}),Problem);
 await assert.rejects(b.select(d),Problem);
 await b.select({...d,confirm:true});
 assert.equal(s.selected,d.id);assert.equal(s.sent.length,0);
});
test('预览绑定准确收信人和完整正文，重复提交只送一次，私聊永不转发',async t=>{
 const {bridge:b,state:s,dest:d,text,w}=setup(t);
 w.remember({body:'禁止转发'});s.selected=d.id;
 const p=await b.preview({...d,message:text});
 await assert.rejects(b.send({ticket:p.ticket}),Problem);
 const send=()=>b.send({...p,message:'替换攻击',id:'另一个',confirm:true});
 const r=await Promise.allSettled([send(),send()]);
 assert.equal(r.filter(q=>q.status==='fulfilled').length,1);
 assert.deepEqual(s.sent,[{window_id:d.id,message:text,wait_seconds:0}]);
 assert.equal(w.turns().length,0);
 assert(!JSON.stringify(w.all('SELECT * FROM delivery')).includes(text));
});
test('预览后目标、模型、标题或忙碌状态变化，原桥停止提交',async t=>{
 for(const change of [{selected:'another'},{busy:true},{model:'another'},{title:'another'},{id:'another'}]){
  const {bridge:b,state:s,dest:d,text}=setup(t);s.selected=d.id;
  const p=await b.preview({...d,message:text});Object.assign(s,change);
  await assert.rejects(b.send({...p,confirm:true}),Problem);
  assert.equal(s.sent.length,0);
 }
});
test('Grok 独立授权与撤回，绝不从只读转为可发',async t=>{
 const {bridge:b,state:s,dest:d,text}=setup(t,'grok');
 await assert.rejects(b.select({...d,confirm:true}),Problem);
 await assert.rejects(b.preview({...d,message:text}),Problem);
 s.send=true;const p=await b.preview({...d,message:text});s.send=false;
 await assert.rejects(b.send({...p,confirm:true}),Problem);
 s.read=false;await assert.rejects(b.read(d),Problem);assert.equal(s.sent.length,0);
});
test('回执丢失、票据过期均不自动重试',async t=>{
 const {bridge:b,state:s,dest:d,text}=setup(t);
 s.selected=d.id;
 const old=await b.preview({...d,message:text});b.pending.get(old.ticket).expires=1;
 await assert.rejects(b.send({...old,confirm:true}),Problem);
 const p=await b.preview({...d,message:text});s.failed=true;
 await assert.rejects(b.send({...p,confirm:true}),/不会自动重发/);
 await assert.rejects(b.send({...p,confirm:true}),/已经提交/);
 assert.equal(s.sent.length,1);
});
test('预览只可从原窗口确认，退出时销毁原文与票据',async t=>{
 const {bridge:b,state:s,dest:d,text}=setup(t);s.selected=d.id;
 const preview=await b.preview({...d,message:text},'one');
 await assert.rejects(b.send({ticket:preview.ticket,confirm:true},'two'),/核对原文/);
 assert.equal(b.pending.size,1);b.discard('one');
 await assert.rejects(b.send({ticket:preview.ticket,confirm:true},'one'),/预览过期/);
 assert.equal(s.sent.length,0);
});
