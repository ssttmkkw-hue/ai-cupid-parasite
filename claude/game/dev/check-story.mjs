// 剧本自检：node dev/check-story.mjs
// 检查 public/story/*.txt：能否解析、指令名、说话人、背景/音效/表情等取值、@goto 目标、引擎会去找的场景标签。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { parseScript, indexScenes } from '../public/js/dsl.js';
import { SPEAKER_ALIAS, CAST, MEMBER_IDS, MEN, WOMEN } from '../public/js/cast.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const keysOf = (src, re) => new Set([...src.matchAll(re)].map(m => m[1] || m[2]));
const player = read('js/player.js'), ui = read('js/ui.js'), audio = read('js/audio.js'), fx = read('js/fx.js');
const OPS = keysOf(player, /case '(\w+)'/g); ['if', 'choice', 'investigate', 'chat', 'free', 'advise', 'skip'].forEach(k => OPS.add(k));
const BG = keysOf(ui.slice(ui.indexOf('const BG = {'), ui.indexOf('export const bgUrl')), /(?:^|[\s,{])(?:'([^']+)'|([a-z_]+)): /g);
const SFX = keysOf(audio.slice(audio.indexOf('const SFX = {'), audio.indexOf('export function sfx')), /^  (\w+): /gm);
const BGM = new Set(['daily', 'cute', 'tender', 'night', 'festive', 'mystic', 'off', 'taoyin', 'taoyin_work', 'taoyin_night', 'taoyin_tender', 'taoyin_divine', 'taoyin_finale']);
const EMOTE = keysOf(fx.slice(fx.indexOf('const EMOTES = {'), fx.indexOf('export function emote')), /(?:'([^']+)'|(\w+)): \[/g);
const MOTION = new Set(['jump', 'shake', 'nod', 'step', 'back', 'sway']);
const PART = new Set(['petals', 'snow', 'hearts', 'sparkle', 'rain', 'leaves', 'fireflies', 'off']);
const CG = keysOf(ui.slice(ui.indexOf('const CG = {'), ui.indexOf('export const CG_LIST')), /^  '?([^':\s]+)'?: \{/gm);
const VAR = /^\{\w+\}$/;
const who = w => w === '？？？' || SPEAKER_ALIAS[w] || VAR.test(w);

let problems = 0, warns = 0;
const idxOf = {};
for (const file of fs.readdirSync(path.join(root, 'story')).filter(f => f.endsWith('.txt')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
  const f = file.replace('.txt', ''), src = read('story/' + file);
  const P = (n, m) => { problems++; console.log(`  ✗ ${f}:${n?.n ?? '?'} ${m}`); };
  const W = (n, m) => { warns++; console.log(`  ! ${f}:${n?.n ?? '?'} ${m}`); };
  let nodes;
  try { nodes = parseScript(src, f); } catch (e) { problems++; console.log(`✗ ${f} 解析失败：${e.message}`); continue; }
  const idx = idxOf[f] = indexScenes(nodes), gotos = [];
  let says = 0;
  const walk = list => { for (const n of list || []) {
    if (n.op === 'say') { says++; if (!who(n.who)) P(n, `说话人「${n.who}」不在别名表`); }
    else if (!['narr', 'stage', 'scene', 'chapter'].includes(n.op)) {
      if (!OPS.has(n.op)) P(n, `未知指令 @${n.op}`);
      const a = (n.args || '').trim(), t = a.split(/\s+/);
      if (n.op === 'emote' && !VAR.test(t[1]) && !EMOTE.has(t[1])) P(n, `@emote 类型 ${t[1]}`);
      if (n.op === 'motion' && !MOTION.has(t[1])) P(n, `@motion 类型 ${t[1]}`);
      if (['emote', 'motion'].includes(n.op) && !who(t[0])) P(n, `@${n.op} 角色 ${t[0]}`);
      if (n.op === 'particles' && !PART.has(a)) P(n, `@particles ${a}`);
      if (n.op === 'sfx' && !SFX.has(a)) P(n, `@sfx ${a}`);
      if (n.op === 'bgm' && !BGM.has(a)) P(n, `@bgm ${a}`);
      if (n.op === 'bg' && !BG.has(t[0]) && !VAR.test(t[0])) W(n, `@bg ${a}：没有这张背景，会显示占位色块`);
      if (n.op === 'cg' && !CG.has(a.split('|')[0].trim())) W(n, `@cg ${a.split('|')[0]}：没有这张图，会显示占位（见 docs/美术需求_第二期.md）`);
      if (n.op === 'show') { const nm = t[0].split(':')[0]; if (!who(nm)) P(n, `@show 角色 ${nm}`); }
      if (n.op === 'goto') gotos.push([n, a]);
      if (n.op === 'advise') {
        const [nm, oi] = a.split('|')[0].trim().split(/\s+/), id = SPEAKER_ALIAS[nm];
        if (!id || !CAST[id]?.obstacles?.[+oi]) P(n, `@advise ${nm} ${oi}`);
        if ((n.options || []).some(o => !['good', 'half', 'bad'].includes(o.set))) P(n, '@advise 档位只能是 good / half / bad');
      }
      walk(n.then); walk(n.else); walk(n.body); (n.options || []).forEach(o => walk(o.body));
    }
  } };
  walk(nodes);
  for (const [n, g] of gotos) if (idx[g] == null && !VAR.test(g)) P(n, `@goto 目标不存在：${g}`);
  console.log(`${f.padEnd(12)} ${String(src.split('\n').length).padStart(4)} 行  ${String(says).padStart(4)} 句对白  ${Object.keys(idx).length} 个场景`);
}
// 引擎会去找的标签
const need = (f, k, hard = true) => { if (idxOf[f]?.[k] == null) { hard ? problems++ : warns++; console.log(`  ${hard ? '✗' : '!'} ${f}.txt 缺场景 ${k}`); } };
for (const id of MEMBER_IDS) { [2, 3].forEach(i => need('visits', `v_${id}_${i}`)); need('members', 'heart_' + id, false); }
for (let i = 1; i <= 8; i++) { need('groups', 'g0' + i); need('taoyin_talk', 'tt_' + i); }
for (let i = 1; i <= 15; i++) need('chance', 'e' + String(i).padStart(2, '0'));
['sandbox_intro', 'confess', 'lock_full'].forEach(k => need('events', k));
const pairs = []; for (const a of MEN) for (const b of WOMEN) pairs.push([a, b].sort().join('__'));
console.log(`专属告白：${pairs.filter(k => idxOf.pairs?.['confess_' + k] != null).length}/${pairs.length} 对（其余用通用告白）　后日谈：${pairs.filter(k => idxOf.pairs?.['after_' + k] != null).length} 对`);
console.log(problems ? `\n${problems} 个错误，${warns} 个提醒` : `\n没有错误${warns ? `，${warns} 个提醒` : ''}`);
process.exit(problems ? 1 : 0);
