import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {Problem} from './config.mjs';

// Resolve an absolute path before running from the empty chat directory.
// Explorer sessions may not include the app-bundled executable on PATH.
let previous='';
function installed(file){
 if(!file||!path.isAbsolute(file))return false;
 try{return fs.statSync(file).isFile();}catch{return false;}
}
export function codexCli(){
 if(process.platform!=='win32')return 'codex';
 if(installed(previous))return previous;
 for(const part of (process.env.PATH||'').split(path.delimiter)){
   const dir=part.trim().replace(/^"|"$/g,'');
   if(!path.isAbsolute(dir)||dir.startsWith('\\\\'))continue;
   const exe=path.join(dir,'codex.exe');
   if(installed(exe))return previous=exe;
 }
 const powershell=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
 const query=spawnSync(powershell,['-NoProfile','-NonInteractive','-Command',
   "[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false); (Get-AppxPackage -Name 'OpenAI.Codex' | Select-Object -First 1 -ExpandProperty InstallLocation)"],
   {windowsHide:true,timeout:12000,encoding:'utf8',shell:false});
 if(query.status===0&&query.stdout?.trim()){
  const exe=path.join(query.stdout.trim(),'app','resources','codex.exe');
  if(installed(exe))return previous=exe;
 }
 throw new Problem('未找到 Codex，请确认已安装桌面应用或命令行工具。',503);
}
