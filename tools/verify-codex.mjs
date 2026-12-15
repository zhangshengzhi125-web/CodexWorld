import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {strict as assert} from 'node:assert';
import {mkdtempSync,rmSync,realpathSync} from 'node:fs';
import {VERSION} from '../plugins/codex-world/lib/config.mjs';
import {codexCli} from '../plugins/codex-world/lib/cli.mjs';
import {tmpdir} from 'node:os';
import path from 'node:path';

const temp=realpathSync(tmpdir()),isolated=mkdtempSync(path.join(temp,'island-verification-'));
const child=spawn(codexCli(),['app-server','--stdio'],{
 windowsHide:true,stdio:['pipe','pipe','pipe'],env:{...process.env,CODEX_WORLD_HOME:isolated}});
let seq=0;const waiters=new Map();
const send=data=>child.stdin.write(JSON.stringify(data)+'\n');
child.stderr.on('data',d=>{if(/codex-world|island-community/i.test(String(d)))console.error(String(d).slice(0,500));});
createInterface({input:child.stdout}).on('line',line=>{
 try{const m=JSON.parse(line);waiters.get(m.id)?.(m);}catch{}
});
async function request(method,params){
 const id=++seq;
 return await new Promise((yes,no)=>{
  const timer=setTimeout(()=>{waiters.delete(id);no(new Error(method+' timed out'));},45000);
  waiters.set(id,r=>{clearTimeout(timer);waiters.delete(id);if(r.error)no(new Error(r.error.message));else yes(r.result);});
  send({method,params,id});
 });
}
try{
 await request('initialize',{clientInfo:{name:'island-verifier',version:VERSION},capabilities:{experimentalApi:true}});
 send({method:'initialized'});
 const cwd=process.cwd();
 const info=await request('skills/list',{cwds:[cwd],forceReload:true});
 const hits=info.data.flatMap(r=>r.skills).filter(t=>t.name.includes('island-home')&&t.enabled);
 console.log('Skill:',hits.map(t=>t.name));assert(hits.length>0,'island-home missing');
 const result=await request('mcpServerStatus/list',{serverName:'island'});
 const server=result.data.find(r=>r.pluginId?.startsWith('codex-world@')||r.name==='island');
 assert(server,'MCP server missing from registered plugins');
 console.log('Plugin:',server.pluginId,'Server:',server.name,'Tools:',Object.keys(server.tools),'Error:',server.toolsError);
 assert(!server.toolsError);assert.equal(Object.keys(server.tools).length,10);
 const {thread}=await request('thread/start',{cwd,ephemeral:true,sandbox:'read-only',approvalPolicy:'never'});
 const call=async(tool,args={})=>{
  const r=await request('mcpServer/tool/call',{threadId:thread.id,server:server.name,tool,arguments:args});
  assert(!r.isError,r.content?.[0]?.text);return JSON.parse(r.content[0].text);
 };
 const status=await call('island_status');
 assert.equal(status.version,VERSION);
 console.log('Codex read-only local MCP check passed',status.version);
}finally{
 child.stdin.end();child.kill();
 if(realpathSync(isolated)===isolated&&path.dirname(isolated)===temp&&path.basename(isolated).startsWith('island-verification-'))
  rmSync(isolated,{force:true,recursive:true,maxRetries:5});
}
