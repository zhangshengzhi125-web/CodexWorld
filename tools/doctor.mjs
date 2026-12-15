// Read-only diagnostics. Never opens a diary, a photo, or a chat.
import {spawnSync} from 'node:child_process';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {homedir} from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {VERSION,ROOT,HOME} from '../plugins/codex-world/lib/config.mjs';
import {codexCli} from '../plugins/codex-world/lib/cli.mjs';
import {Bridge,BRIDGE} from '../plugins/codex-world/lib/bridge.mjs';
const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
let failures=0;
function report(ok,msg,optional=false){
 if(!ok&&!optional)failures++;
 console.log((ok?'[通过] ':optional?'[可选] ':'[检查] ')+msg);
}
console.log('海边小屋 v'+VERSION+'　·　本机环境检查');
console.log('数据目录 '+HOME);
report(VERSION===pkg.version,'程序和插件版本'+(VERSION===pkg.version?'一致':'需要同步'));
const db=new DatabaseSync(':memory:');const info=db.prepare('SELECT sqlite_version() AS version').get();db.close();
report(Number(process.versions.node.split('.')[0])>=24,'Node.js '+process.version+'，SQLite '+info.version);
const assets=['islet','day','night','dusk','azure-day','azure-night','azure-dusk'];
const ok=assets.every(a=>{
 const f=path.join(ROOT,'public',a+'.png');
 if(!existsSync(f))return false;
 const b=readFileSync(f);return b.length>32&&b.readUInt32BE(16)===1536&&b.readUInt32BE(20)===1024;
});
report(ok,ok?'两套人物、三种光线和小岛地图齐全':'请检查安装包中的插画');
try{
 const cli=codexCli();
 const run=(...args)=>spawnSync(cli,args,{windowsHide:true,timeout:20000,encoding:'utf8',shell:false});
 const v=run('--version');report(v.status===0,v.status===0?v.stdout.trim():'无法启动 Codex');
 const auth=run('login','status');
 report(auth.status===0,auth.status===0?'Codex 已登录':'请先在 Codex 完成登录');
 const listing=run('plugin','list','--marketplace','island-community','--json');
 let plugin;
 try{plugin=JSON.parse(listing.stdout)?.installed?.find(i=>i.pluginId==='codex-world@island-community');}catch{}
 const current=plugin?.enabled&&plugin.version===VERSION;
 report(current,current?'本机插件已启用 '+plugin.version:plugin?'本机插件 '+plugin.version+'，请核对版本和启用状态':'没有注册插件，仍可使用桌面入口',true);
 if(current){
  const cache=path.join(process.env.CODEX_HOME||path.join(homedir(),'.codex'),'plugins','cache','island-community','codex-world',VERSION);
  const files=readdirSync(ROOT,{recursive:true,withFileTypes:true}).filter(f=>f.isFile());
  const valid=files.every(f=>{
    const src=path.join(f.parentPath,f.name),dst=path.join(cache,path.relative(ROOT,src));
    return existsSync(dst)&&readFileSync(dst).equals(readFileSync(src));
  });
  report(valid,valid?'已安装插件与源文件一致':'插件缓存缺失或内容不一致，请重新安装当前版本');
 }
}catch{report(false,'无法定位 Codex，请检查本机安装');}
if(!existsSync(BRIDGE))report(false,'未发现 DSH Bridge，不影响小屋对话',true);
else{
 try{
  const b=await new Bridge().status();
  report(b.connected,'DSH Bridge '+b.version+(b.connected?'，DSH 桌面已连接':'，DSH 桌面未连接'),true);
 }catch{report(false,'无法取得 DSH Bridge 状态，不影响小屋对话',true);}
}
process.exitCode=failures?1:0;
