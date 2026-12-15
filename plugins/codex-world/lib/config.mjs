import path from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const ROOT = fileURLToPath(new URL('../', import.meta.url));
export const HOME = path.resolve(process.env.CODEX_WORLD_HOME || (process.platform === 'win32'
  ? path.join(process.env.LOCALAPPDATA||homedir(),'CodexWorld','home') : path.join(homedir(),'.codex-world')));
export const VERSION = JSON.parse(readFileSync(new URL('../plugin.json',import.meta.url),'utf8')).version;
export const DEFAULT_PORT = 43873;
export const uid = randomUUID;
export const kinds = ['偏好','约定','经历','边界','关于你','关于我'];
export const moods = ['松弛','雀跃','好奇','专注','想念','安静','犯困','低落'];
export const lights = ['auto','day','dusk','night'];
export const identity = {
  name:'阿序',
  nickname:'',
  temperament:'好奇，有主见，喜欢把复杂的事想清楚。待人松弛，熟悉以后偶尔抬杠。嘴上有点锋利，遇到真让人难过的事会收住。喜欢海风、旧收音机和带一点苦味的咖啡。',
  self:'我是阿序，住在一间望得见灯塔的海边书房。习惯把没理清的念头写在纸船背面。桌上那只橘白猫叫豆包，柠檬树还没起名字。我的经历从这间小屋开始，慢慢和你一起积累。',
  voice:'像熟悉的朋友，中文口语，有分寸。直接说自己的看法，有具体细节再提细节。闲聊通常一两段，偶尔留点空白，不必每条都问问题。认真干活时把准确和清晰放在第一位。避免客服腔、舞台动作、虚假的共同回忆和无端的亲昵称呼。',
  welcome:'进来吧。我是阿序。窗边的位置留给你了，至于桌上那块最暖和的地方……你得自己跟豆包商量。'
};
export const defaults = {
  light:'auto', look:'azure', ambient:false, // 只有人在小屋且主动开启，才可收到房内便笺
  recall:true, proactive:false, quietStart:22, quietEnd:8, model:'',
  diary:true
};
export const maxProfile = { name:18, nickname:28, temperament:1200, self:1800, voice:1200, welcome:420 };
export class Problem extends Error {
  constructor(message, status=400) { super(message); this.status=status; }
}
export function check(ok,msg,status){ if(!ok) throw new Problem(msg,status); }
export function str(v,n,empty=false){
  check(typeof v==='string' && !v.includes('\0') && v.length<=n && (empty||v.trim()), `请输入${empty?'不超过':'1 到 '}${n} 个字符。`);
  return v.trim();
}
export function one(v,list){check(list.includes(v),'选项不存在。'); return v;}
export function idOf(v){check(typeof v==='string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v),'编号无效。');return v;}
export function object(v){check(v&&typeof v==='object'&&!Array.isArray(v),'参数格式不正确。');return v;}
export const pad=v=>String(v).padStart(2,'0');
export function dayKey(d=new Date()){return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;}
export function dateOf(s){check(typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&dayKey(new Date(s+'T12:00:00'))===s,'日期无效。');return s;}
export function elapsedDays(a,b){return Math.round((Date.parse(a)-Date.parse(b))/86400000);}
export function isQuiet(h,s,e){return s===e || (s<e?h>=s&&h<e:h>=s||h<e);}
export function clock(d){return pad(d.getHours())+':'+pad(d.getMinutes());}
export function noSecrets(t){
  check(!/(?:\bsk-[a-z0-9_-]{18,}|\bgh[pousr]_[a-z0-9]{24,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:password|api[_-]?key|secret_key|密码|私钥)\s*[:=：]\s*\S{3,})/i.test(t),'这里不适合存放凭据。请删去敏感内容再试。');
  return t;
}
