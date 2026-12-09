// 剧本播放器：执行 dsl.js 解析出的节点
import { parseScript, indexScenes } from './dsl.js';
import { CAST, SPEAKER_ALIAS, displayName, MEMBER_IDS } from './cast.js';
import { G, save, pushChat } from './state.js';
import * as U from './ui.js';
import * as S from './sim.js';
import { taoyinReply, memberConsult, freeReply } from './ai.js';
import { refreshHud, refreshToolbar } from './hud.js';
import * as FX from './fx.js';
import { sfx, bgm, bgmNow } from './audio.js';
import { icon } from './icons.js';

const cache = {};
export async function loadFile(file) {
  if (!cache[file]) {
    const txt = await (await fetch(`story/${file}.txt?v=${Date.now()}`)).text();
    const nodes = parseScript(txt, file);
    cache[file] = { nodes, idx: indexScenes(nodes), autoSfx: !/^@sfx /m.test(txt) };   // 没写过 @sfx 的旧剧本：按演出说明里的关键词自动配音效
  }
  return cache[file];
}

const sub = t => String(t).replace(/\{(\w+)\}/g, (m, k) => k === 'name' ? G.playerName : (G.flags[k] ?? m));
export function idOf(name) {
  name = name.trim();
  if (CAST[name]) return name;
  return SPEAKER_ALIAS[name] || null;
}

// 运行一个文件，从 label 开始；返回 { jump } / { sandbox } / { event }
export async function runFile(file, label = null) {
  const { nodes, idx, autoSfx } = await loadFile(file);
  G.file = file; RT.autoSfx = autoSfx;
  let k = label && idx[label] != null ? idx[label] : 0;
  for (; k < nodes.length; k++) {
    dmGate(nodes, k);
    const sig = await exec(nodes[k]);
    if (!sig) continue;
    if (sig.goto) {
      if (idx[sig.goto] == null) throw new Error(`${file} 找不到场景 ${sig.goto}`);
      k = idx[sig.goto] - 1; continue;
    }
    U.dmClose();
    return sig;
  }
  U.dmClose();
  return { done: true };
}

const RT = { autoSfx: false };
// 旧剧本的演出说明 → 音效
const STAGE_SFX = [[/门铃|叮咚/, 'bell'], [/手机.*震|震动/, 'buzz'], [/提示音|消息.*弹|收到.*消息|手机.*响/, 'phone'], [/快门|咔嚓|拍照/, 'shutter'], [/开门|推门|门开|关门/, 'door'], [/脚步|跑进|冲进/, 'step'], [/心跳|怦/, 'heart'], [/欢呼|鼓掌|掌声/, 'cheer'], [/光芒|金光|发光|神力/, 'magic']];
async function execList(list) {
  for (let i = 0; i < list.length; i++) { dmGate(list, i); const sig = await exec(list[i]); if (sig) return sig; }
  return null;
}
// ───────── 私信窗口（@phone）什么时候开着 ─────────
// 连着的 @phone、男主和小桃的话、旁白、@free 回复都算「还在聊」；换场景、有人登场、弹卡片就收起来。
const DM_KEEP = new Set(['phone', 'free', 'say', 'narr', 'stage', 'set', 'later', 'sfx', 'bgm', 'emote', 'motion', 'heart', 'fx', 'particles', 'camera', 'if']);
const DM_PASSIVE = new Set(['set', 'later', 'sfx', 'bgm', 'emote', 'motion', 'heart', 'fx', 'particles', 'camera']);
function dmGate(list, i) {
  RT.at = { list, i };
  preloadAhead(list, i);
  const cur = U.dmId(); if (!cur) return;
  const n = list[i];
  let keep = DM_KEEP.has(n.op);
  if (keep && n.op === 'say') { const id = idOf(n.who); keep = id === 'player' || id === 'taoyin'; }
  if (keep && n.op === 'free') keep = !!n.options && freeHead(sub(n.args || '')).ids[0] === cur;
  if (!keep) U.dmClose();
}
// ───────── 预加载：往后看 LOOK 个节点（选项、@if 两边都算），把要用的图先下载 ─────────
const LOOK = 40;
function assetOf(n) {
  const a = sub(n.args || '').trim();
  switch (n.op) {
    case 'bg': { const [k, mod] = a.split(/\s+/); return U.bgImg(k, mod || ''); }
    case 'show': { const [who, pos] = a.split(/\s+/); const [nm, form] = who.split(':'); const sid = idOf(nm); return sid ? U.spriteArt(sid, form || '') : null; }   // {PM} 这类还没填上的先跳过
    case 'cg': return U.cgImg(a.split('|')[0].trim());
    case 'emote': { const [nm, type] = a.split(/\s+/); return U.exprImgs(idOf(nm), type || '!'); }
    case 'paper': { const [st, t] = a.split('|'); return (st || '').trim() === 'photo' ? U.photoImg((t || '').trim()) : null; }
  }
  return null;
}
function preloadAhead(list, i) {
  let budget = LOOK;
  const walk = arr => {
    for (const n of arr) {
      if (budget-- <= 0) return;
      try { [].concat(assetOf(n) || []).forEach(U.preload); } catch {}
      if (n.options) for (const o of n.options) walk(o.body);
      for (const k of ['body', 'then', 'else']) if (Array.isArray(n[k])) walk(n[k]);
    }
  };
  walk(list.slice(i, i + LOOK));
}
// 下一句「有内容」的是不是对方的私信：是的话，男主这句就是打字回过去的，旁白就是聊天里的时间提示
function nextIsPhone() {
  const { list, i } = RT.at || {}; if (!list) return false;
  for (let j = i + 1; j < list.length; j++) if (!DM_PASSIVE.has(list[j].op)) return list[j].op === 'phone';
  return false;
}

// ───────── 条件 ─────────
function val(tok) {
  tok = tok.trim();
  if (/^-?\d+(\.\d+)?$/.test(tok)) return +tok;
  if (/^["'].*["']$/.test(tok)) return tok.slice(1, -1);
  if (tok === 'lock') return S.lockCount(G.sim);
  if (tok === 'couples') return G.sim.couples.length;
  if (tok === 'power') return G.sim.power;
  if (tok === 'bond') return G.sim.bond;
  if (tok === 'ult') return G.sim.ult || 0;
  if (tok.startsWith('joined.')) return G.sim.joined[idOf(tok.slice(7))] ? 1 : 0;
  if (tok.startsWith('met.')) { const id = idOf(tok.slice(4)); return G.flags['met_' + id] || G.sim.joined[id] ? 1 : 0; }
  if (tok.startsWith('couple.')) { const [x, y] = tok.slice(7).split('.').map(idOf); return G.sim.couples.some(c => (c.a === x && c.b === y) || (c.a === y && c.b === x)) ? 1 : 0; }
  if (tok.startsWith('single.')) { const id = idOf(tok.slice(7)); return G.sim.couples.some(c => c.a === id || c.b === id) ? 0 : 1; }
  return G.flags[tok] ?? 0;
}
export function cond(expr) {
  return expr.split('||').some(part => part.split('&&').every(c => {
    c = c.trim();
    if (c.startsWith('!')) return !val(c.slice(1));
    const m = c.match(/^(.+?)(==|!=|>=|<=|>|<)(.+)$/);
    if (!m) return !!val(c);
    const a = val(m[1]), b = val(m[3]);
    return { '==': a == b, '!=': a != b, '>=': a >= b, '<=': a <= b, '>': a > b, '<': a < b }[m[2]];
  }));
}
function applySet(str) {
  for (const p of str.split(/[\s,，]+/).filter(Boolean)) {
    const m = p.match(/^([\w.一-龥]+)(\+=|=)(.+)$/);
    if (!m) { G.flags[p] = 1; continue; }
    const v = /^-?\d+$/.test(m[3]) ? +m[3] : m[3];
    G.flags[m[1]] = m[2] === '+=' ? (G.flags[m[1]] || 0) + v : v;
  }
}

// ───────── 执行一个节点 ─────────
async function exec(n) {
  const a = sub((n.args || '').trim());
  switch (n.op) {
    case 'chapter': G.view.chapter = n.title; if (!bgmNow()) { bgm('daily'); G.view.bgm = 'daily'; } return null;
    case 'scene': G.label = n.label; if (G.mode !== 'sandbox' || /^ch\d/.test(G.file)) save(0); return null;   // 营业日里的小段落（来访、巧合…）不单独存档：检查点在主界面
    case 'say': return sayNode(n);
    case 'narr': if (U.dmId() && nextIsPhone()) { await U.dmNote(sub(n.text)); return null; } await U.say('', sub(n.text), { kind: 'narr' }); return null;
    case 'stage': {
      const t = sub(n.text);
      if (U.dmId() && nextIsPhone()) { await U.dmNote(t); return null; }
      if (RT.autoSfx && !U.UI.fast) { const m = STAGE_SFX.find(([re]) => re.test(t)); if (m) sfx(m[1]); }
      await U.say('', t, { kind: 'stage' }); return null;
    }
    // ── 第二期演出指令 ──
    case 'emote': { const [nm, type] = a.split(/\s+/); if (!U.UI.fast) { U.expr(idOf(nm), type || '!'); FX.emote(idOf(nm), type || '!'); await U.sleep(260); } return null; }
    case 'motion': { const [nm, type] = a.split(/\s+/); if (!U.UI.fast) { FX.motion(idOf(nm), type || 'jump'); await U.sleep(180); } return null; }
    case 'particles': G.view.particles = a === 'off' ? '' : a; FX.particles(a); return null;
    case 'sfx': if (!U.UI.fast) sfx(a); return null;
    case 'bgm': G.view.bgm = a; bgm(a); return null;
    case 'camera': FX.camera(a); return null;
    case 'paper': { const [st, t, ...b] = a.split('|'); U.hideDialog(); await U.paper((st || 'note').trim(), (t || '').trim(), b.join('|').trim()); return null; }
    case 'later': {              // @later 角色：内容 → 下一个营业日早上的后续反馈
      const m = a.match(/^(.+?)[：:](.*)$/); if (!m) return null;
      (G.later ||= []).push({ id: idOf(m[1]) || m[1].trim(), text: m[2].trim() });
      return null;
    }
    case 'after': { const { afterStories } = await import('./sandbox.js'); await afterStories(); return null; }

    case 'bg': { const [k, mod] = a.split(/\s+/); U.setBg(k, mod || ''); return null; }
    case 'show': { const [who, pos] = a.split(/\s+/); const [nm, form] = who.split(':'); U.showSprite(idOf(nm), form || '', pos || 'center'); return null; }
    case 'hide': a.split(/\s+/).forEach(nm => U.hideSprite(idOf(nm))); return null;
    case 'clear': U.clearSprites(); return null;
    case 'fx': await U.fx(a); return null;
    case 'wait': await U.sleep(U.UI.fast ? 30 : +a || 500); return null;
    case 'title': U.hideDialog(); await U.card('', sub(a)); return null;
    case 'card': { U.hideDialog(); const [c1, c2, c3] = a.split('|'); await U.card(c1 || '', sub(c2 || ''), sub(c3 || '')); return null; }
    case 'ui': U.toast(sub(a)); return null;
    case 'unlock': {
      for (const x of a.split(/\s+/)) {
        const fresh = !G.unlocked[x];
        G.unlocked[x] = true;
        if (x === 'chance' || x === 'courage') {
          (G.sim.unlock ||= {})[x] = true;
          if (x === 'courage') G.sim.ult = S.TUNING.ultMax;
          if (fresh) { U.hideDialog(); await FX.skillCutin({ name: x === 'chance' ? '命运巧合' : '爱神勇气', sub: 'NEW SKILL　神术解锁', face: CAST.taoyin.art.q, tone: x === 'chance' ? 'green' : 'violet', fast: U.UI.fast }); }
        }
      }
      refreshToolbar(); refreshHud(); return null;
    }
    case 'set': applySet(a); return null;
    case 'time': G.view.time = a; refreshHud(); return null;
    case 'date': G.sim.day = +a; refreshHud(); return null;
    case 'power': G.sim.power = +a; refreshHud(); return null;
    case 'rel': {               // @rel 许知远>唐可可 affinity 5   或  A<>B
      const [pair, field, num] = a.split(/\s+/);
      const both = pair.includes('<>'); const [x, y] = pair.split(/<>|>/).map(idOf);
      for (const [p, q] of both ? [[x, y], [y, x]] : [[x, y]]) { const r = S.R(G.sim, p, q); if (r) r[field] = Math.max(0, Math.min(100, r[field] + +num)); }
      return null;
    }
    case 'trust': { const [nm, num] = a.split(/\s+/); const m = G.sim.members[idOf(nm)]; m.trust = Math.max(0, Math.min(100, m.trust + +num)); return null; }
    case 'obst': { const [nm, i, num] = a.split(/\s+/); const m = G.sim.members[idOf(nm)]; m.obst[+i] = Math.max(0, Math.min(100, m.obst[+i] + +num)); return null; }
    case 'leave': G.sim.joined[idOf(a)] = false; return null;
    case 'join': {
      const id = idOf(a); if (!id || G.sim.joined[id]) return null;
      S.join(G.sim, id); G.flags['met_' + id] = 1;
      pushChat('group', 'sys', `${CAST[id].name} 加入了群聊`);
      sfx('success'); U.toast(`${CAST[id].name} 正式入会`);
      return null;
    }
    case 'cg': { const [t, d] = a.split('|'); U.showCg(t, d); return null; }
    case 'cgend': U.hideCg(); return null;
    case 'phone': {              // @phone 苏糖：内容   （私聊消息提示）
      const m = a.match(/^(.+?)[：:](.*)$/);
      const who = m[1].trim(), id = idOf(who);
      if (id && id !== 'player') {   // 会员（或小桃）发来的私信：开聊天窗口，一条一个气泡
        const text = sub(m[2].trim());
        pushChat(id, id, text); delete G.unread[id];
        if (!U.dmId() && !U.UI.fast) sfx('phone');
        U.dmOpen(id, displayName(id, G));
        await U.dmSay(id, text);
        return null;
      }
      if (!U.UI.fast) sfx('phone');
      await U.say((id ? displayName(id, G) : who) + '（手机）', sub(m[2].trim()), { kind: 'say', id, color: '#8e7cc3' });
      return null;
    }
    case 'name': await askName(); return null;
    case 'end': { U.hideDialog(); U.clearSprites(); FX.particles('off'); G.view.particles = ''; FX.camera('out'); const [c2, c3] = a.split('|'); await U.card('CHAPTER END', sub(c2 || ''), sub(c3 || '')); return null; }
    case 'goto': return { goto: a };
    case 'jump': { const [f, l] = a.split(/\s+/); return { jump: f, label: l || null }; }
    case 'sandbox': return { sandbox: true };
    case 'return': return { done: true };

    case 'if': return execList(cond(n.cond) ? n.then : n.else);
    case 'choice': return choiceNode(n);
    case 'investigate': return investigateNode(n);
    case 'chat': return chatNode(n);
    case 'aichat': return aiChatNode(a);
    case 'free': return n.options ? freeBlock(n, a) : freeNode(a);
    case 'advise': return adviseNode(n, a);
    case 'consult': return consultNode(a);
    case 'perceive': { const [nm, free] = a.split(/\s+/); U.hideDialog(); await U.sightUse(idOf(nm), { free: !!free }); refreshHud(); return null; }
    case 'milestone': {          // @milestone 2 [soft]：这一章结束时至少几对（章节告白节点）
      const [n, soft] = a.split(/\s+/);
      const { milestone } = await import('./sandbox.js');
      await milestone(+n, soft === 'soft'); refreshHud(); return null;
    }
    case 'pickduo': {            // @pickduo 标题：第七章任选一男一女（写进 PM/PF/duo/g_*/LM/LF，见 sandbox.js pickDuo）
      const { pickDuo } = await import('./sandbox.js');
      await pickDuo(a); refreshHud(); return null;
    }
    case 'action': {             // @action 1 | 标题：章节里的核心撮合行动（可跳过）
      const [n, title] = a.split('|');
      const { chapterAction } = await import('./sandbox.js');
      await chapterAction((title || '').trim() || '核心行动', +n || 1); refreshHud(); return null;
    }
    case 'dyn': {                // @dyn top 2 | 这一段要演什么：按当前关系挑人，AI 补几句（离线有兜底）
      const [head, brief] = a.split('|');
      const [mode, n] = head.trim().split(/\s+/);
      const { dynBeat } = await import('./sandbox.js');
      await dynBeat(mode || 'top', +n || 1, (brief || '').trim()); return null;
    }
    case 'toppair': {            // 「下一对最可能成的」写进 flags：TP（key）、TM/TF（男/女方名字）；同章的 @milestone 会优先成这一对
      const t = S.nextPair(G.sim);
      G.sim.focus = t ? [t.a, t.b] : null;
      G.flags.TP = t ? S.coupleKey(t.a, t.b) : ''; G.flags.TA = G.flags.TM = t ? CAST[t.a].name : ''; G.flags.TB = G.flags.TF = t ? CAST[t.b].name : '';
      return null;
    }
    case 'taoyin_answer': return taoyinAnswerNode(a);
    case 'moment': {             // @moment 标题|台词|人名：剧本里直接弹名场面卡（点一下收起，自动记进相册）
      const [t, line, who] = a.split('|').map(x => sub((x || '').trim()));
      const { addMoment } = await import('./state.js'); const { showMoment } = await import('./share.js');
      const id = idOf(who) || 'taoyin';
      const mo = addMoment({ kind: 'bond', key: 'm_' + t, title: t, line, by: who, a: id });
      if (mo) { U.hideDialog(); await showMoment(mo); }
      return null;
    }
    case 'photo': {              // @photo 说明文字：第十章合影，按当前存档的三对排（ui.js showPhoto）
      const cs = G.sim.couples.map(c => CAST[c.a].gender === 'm' ? [c.a, c.b] : [c.b, c.a]);
      const inC = new Set(cs.flat());
      U.hideDialog(); U.clearSprites();
      U.showPhoto({ couples: cs, singles: MEMBER_IDS.filter(id => !inC.has(id)), caption: sub(a), tao: U.taoyinOutfit() });
      return null;
    }
    case 'activity': { const { runActivity } = await import('./sandbox.js'); await runActivity(a || 'park'); return null; }
    case 'couples': {            // 剧情里列出已成的情侣
      // 只数会员里真正成了的情侣（桃音和男主不算进业绩）
      const cs = G.sim.couples.filter(c => MEMBER_IDS.includes(c.a) && MEMBER_IDS.includes(c.b));
      if (cs.length) await U.say('', `这一年，心动补习班牵起的红线：${cs.length} 对`, { kind: 'stage' });
      for (const c of cs) await U.say('', `♥ ${CAST[c.a].name} × ${CAST[c.b].name}`, { kind: 'stage' });
      return null;
    }
    case 'report': {             // @report open / plus [partner] / off：终章的年度营业报告（ui.js report）
      const [cmd, mode] = a.split(/\s+/);
      const cs = G.sim.couples.filter(c => MEMBER_IDS.includes(c.a) && MEMBER_IDS.includes(c.b));
      if (cmd === 'plus' && mode !== 'partner') { FX.burst('heart', 50, 34, 18); FX.particles('hearts'); }
      await U.report(cmd, { pairs: cs.map(c => [CAST[c.a].name, CAST[c.b].name]), me: G.playerName, partner: mode === 'partner' });
      if (cmd === 'off') FX.particles('off');
      return null;
    }
    case 'heart': {              // 心动事件结算：沙盒在跑事件前把 _hid / _hp 写进 flags
      const id = G.flags._hid, p = G.flags._hp;
      if (id && G.sim.members[id]) {
        S.heartEffect(G.sim, id, p);
        G.flags['heart_' + id] = 1;
        FX.burst('heart', 50, 40, 16); sfx('heart');
        U.toast(`${CAST[id].name}心里的结松动了${p ? `（对${CAST[p].name}更心动了）` : ''}`);
      }
      return null;
    }
    case 'festival': {           // 节日魔法：引擎在 advance 时已经推过最有戏的两对，这里只负责念出来
      const f = G.sim.festival || [];
      if (!f.length) return null;
      await U.say('桃音（手机）', '节日魔法——发动！', { id: 'taoyin' });
      await U.say('桃音（手机）', `${f.map(([x, y]) => CAST[x].name + '和' + CAST[y].name).join('、')}的红线，刚才「叮」地亮了一下！`, { id: 'taoyin' });
      return null;
    }
    case 'bond': { const v = +a || 0; G.sim.bond = Math.max(0, Math.min(100, (G.sim.bond || 0) + v)); refreshHud(); return null; }
    case 'note': case 'quote': case 'skip': return null;
    case 'member': { const id = idOf(a.split('|')[0]); U.hideDialog(); await U.memberCard(id, sub(a.split('|').slice(1).join('|'))); G.flags['met_' + id] = 1; return null; }   // @quote 人名|台词：名场面卡用的金句
    default: console.warn('未知指令', n); return null;
  }
}

async function sayNode(n) {
  n = { ...n, who: n.who.replace(/\{(\w+)\}/g, (m, k) => G.flags[k] ?? m) };
  const id = idOf(n.who);
  let name = n.who;
  if (id === 'player') name = G.playerName;
  else if (id) name = n.who === '桃音' ? '桃音' : CAST[id].name;
  if (n.who === '？？？') name = '？？？';
  const kind = n.tag === '内心' ? 'inner' : 'say';
  if (id === 'player' && !n.tag && U.dmId() && nextIsPhone()) {   // 私信窗口开着、对方接着回：这句是男主发过去的
    const text = sub(n.text);
    pushChat(U.dmId(), 'player', text);
    await U.dmSay('player', text);
    return null;
  }
  if (n.tag && n.tag !== '内心') name += `（${n.tag}）`;
  await U.say(name, sub(n.text), { kind, id: n.who === '？？？' ? 'taoyin' : id });
  return null;
}

async function choiceNode(n) {
  U.hideDialog();
  const i = await U.choose(n.options.map(o => sub(o.text)), { title: n.args || '' });
  const o = n.options[i];
  if (o.set) applySet(o.set);
  return execList(o.body);
}

async function investigateNode(n) {
  const seen = new Set();
  while (seen.size < n.options.length) {
    U.hideDialog();
    const i = await U.choose(n.options.map(o => sub(o.text)), { title: n.args || '调查（全部看完继续）', done: [...seen], kind: 'look' });
    seen.add(i);
    const sig = await execList(n.options[i].body);
    if (sig) return sig;
  }
  return null;
}

// 群聊/私聊回放：一条一条点着看
async function chatNode(n) {
  U.hideDialog();
  const title = sub(n.args || '会员群');
  const wrap = document.createElement('div');
  wrap.className = 'chat-overlay';
  wrap.innerHTML = `<div class="co-head"><span>${icon('chat')} ${U.esc(title)}</span><span class="co-left">点击继续</span></div><div class="co-body"><div class="msgs"></div></div>`;
  document.querySelector('#stage').appendChild(wrap);
  const msgs = wrap.querySelector('.msgs');
  for (const l of n.body) {
    if (l.op === 'say') {
      const id = idOf(l.who) || l.who;
      const me = id === 'player';
      const txt = sub(l.text);
      pushChat('group', id, txt);
      msgs.insertAdjacentHTML('beforeend', `<div class="msg ${me ? 'me' : ''}">${U.avatar(id)}<div><div class="who">${U.esc(me ? G.playerName : CAST[id]?.name || l.who)}</div><div class="bubble">${U.esc(txt)}</div></div></div>`);
    } else if (l.op === 'narr' || l.op === 'stage') {
      msgs.insertAdjacentHTML('beforeend', `<div class="msg sys"><div class="bubble">${U.esc(sub(l.text))}</div></div>`);
    } else { const sig = await exec(l); if (sig) { wrap.remove(); return sig; } continue; }
    wrap.querySelector('.co-body').scrollTop = 1e6;
    if (U.UI.fast) await U.sleep(50);
    else { sfx('phone'); await new Promise(r => { let at = null; const go = () => { clearTimeout(at); wrap.onclick = null; r(); }; wrap.onclick = go; if (U.UI.auto) at = setTimeout(go, 1500); }); }
  }
  wrap.remove();
  delete G.unread.group;
  return null;
}

// @free 桃音 [轮数] 话题 | 快捷句1/快捷句2 | 回应1/回应2
// ChatGPT V0.2 的 F 节点：可选插话，不改剧情和数值；点「跳过」直接继续。
// 12/8：快捷句的下文是写好的（第 i 个快捷句接第 i 条回应），不再每次叫 AI；只有玩家自己打的字才交给 AI。
async function freeNode(a) {
  const [head, chipStr = '', fbStr = ''] = a.split('|');
  const { ids, turns, topic } = freeHead(head);
  const chips = chipStr.split('/').map(x => x.trim()).filter(Boolean);
  const replies = fbStr.split('/').map(x => x.trim()).filter(Boolean);
  const left = [...chips];
  let id = ids[0];
  for (let t = 0; t < turns; t++) {
    const text = await U.freeInput({ title: freeTitle(t, ids), chips: left });
    if (!text) break;
    G.flags.free_count = (G.flags.free_count || 0) + 1;
    const ci = chips.indexOf(text);
    if (ci >= 0) {
      left.splice(left.indexOf(text), 1);
      await U.say(G.playerName, text, { id: 'player' });
      const line = replies[ci] || replies[0];
      if (line) { await U.say(speakerName(id), line, { id }); continue; }
    }
    id = addressed(text, ids) || id;
    await aiFree(id, topic, text, id !== ids[0] ? (CAST[id]?.offline || []) : replies);
  }
  return null;
}
// 块写法：
// @free 桃音 [轮数] 这一刻在聊什么
// * 快捷句
//   桃音（手机）：写好的下文（可以多句、多人、带指令）
// @end
async function freeBlock(n, a) {
  const { ids, turns, topic } = freeHead(a);
  const any = n.options.find(o => o.text === '*');     // 「* *」：玩家自己打字、又接不上 AI 时演的下文
  const left = n.options.map((o, i) => i).filter(i => n.options[i] !== any);
  let id = ids[0];
  const inDm = U.dmId() === id;                         // 私信窗口里：回复选项和气泡都在窗口里
  const mine = text => inDm ? (pushChat(id, 'player', text), U.dmSay('player', text)) : U.say(G.playerName, text, { id: 'player' });
  for (let t = 0; t < turns; t++) {
    const chips = left.map(i => sub(n.options[i].text));
    const text = inDm ? await U.dmReply({ chips }) : await U.freeInput({ title: freeTitle(t, ids), chips });
    if (!text) break;
    G.flags.free_count = (G.flags.free_count || 0) + 1;
    const k = left.find(i => sub(n.options[i].text) === text);
    if (k != null) {
      left.splice(left.indexOf(k), 1);
      const o = n.options[k];
      if (o.set) applySet(o.set);
      await mine(text);
      const sig = await execList(o.body);
      if (sig) return sig;
      continue;
    }
    id = addressed(text, ids) || id;
    const p = mine(text);
    const r = freeReply({ id, topic, text, fallback: id !== ids[0] ? (CAST[id]?.offline || []) : [] });   // 玩家那句播放时并行请求
    await p;
    const res = await r;
    if (res.offline && any) { const sig = await execList(any.body); if (sig) return sig; continue; }
    for (const l of res.lines) { if (inDm) { pushChat(id, id, l); delete G.unread[id]; await U.dmSay(id, l); } else await U.say(speakerName(id), l, { id }); }
  }
  return null;
}
function freeHead(head) {
  const parts = head.trim().split(/\s+/);
  const ids = parts.shift().split('+').map(idOf).filter(Boolean);   // 苏糖+顾言川+…：默认第一个接话，点名谁就谁接
  let turns = 1; if (/^\d+$/.test(parts[0])) turns = +parts.shift();
  return { ids, turns, topic: parts.join(' ') };
}
const freeTitle = (t, ids) => t ? '再说一句？（也可以跳过）' : ids.length > 1 ? '插一句？（点名谁，谁接话）' : `插一句？（${CAST[ids[0]].name}会接话）`;
const speakerName = id => id === 'taoyin' ? taoyinLabel() : id === 'player' ? G.playerName : CAST[id].name;
// 玩家自己打的字：AI 回 1–2 句；失败用兜底
async function aiFree(id, topic, text, fallback) {
  const p = U.say(G.playerName, text, { id: 'player' });
  const r = freeReply({ id, topic, text, fallback });   // 玩家那句播放时并行请求
  await p;
  const { lines } = await r;
  for (const l of lines) await U.say(speakerName(id), l, { id });
}

// @advise 角色 障碍序号 | 这一刻在聊什么          （ChatGPT V0.5：实质咨询节点＝推荐建议／自由输入／跳过）
// * 老板说的话 => good|half|bad                 三个固定建议，下文写好；good 说中这条障碍、half 沾边、bad 跑偏（笑点）
//   角色：写好的下文
// @skip                                          可选：「交给他自己」时演的几句（写在最后一个选项后面也行）
// @end
// 自由输入交给 AI 判断（说中这条＝good，说中别的＝half）；离线按关键词。结果写进 flags.adv（good/half/bad/skip）
async function adviseNode(n, a) {
  const [head, topic = '', clue = ''] = a.split('|');
  const [nm, oi] = head.trim().split(/\s+/);
  const id = idOf(nm), obst = +oi || 0, s = G.sim;
  const opts = n.options.map((o, i) => ({ ...o, i, grade: (o.set || 'half').trim() }));
  const order = opts.map((o, i) => i).sort(() => Math.random() - 0.5);
  let skipBody = null;
  for (const o of opts) { const k = o.body.findIndex(x => x.op === 'skip'); if (k >= 0) { skipBody = o.body.slice(k + 1); o.body = o.body.slice(0, k); } }
  U.hideDialog();
  const pick = await U.adviceBox({
    title: sub(topic.trim()) || `给${CAST[id].name}一点建议`, who: id, obst,
    options: order.map(i => ({ text: sub(opts[i].text), grade: opts[i].grade })),
    blessed: () => s.blessed === id,
    clue: sub(clue.trim()) || `${CAST[id].name}心里卡着的，是「${CAST[id].obstacles[obst].t}」。`,
  });
  let grade, said = '';
  if (pick.kind === 'opt') {
    const o = opts[order[pick.i]];
    grade = o.grade; said = sub(o.text);
    await U.say(G.playerName, sub(o.text), { id: 'player' });
    const sig = await execList(o.body); if (sig) return sig;
  } else if (pick.kind === 'free') {
    said = pick.text;
    const p = U.say(G.playerName, pick.text, { id: 'player' });
    const r = memberConsult(id, [], pick.text);
    await p;
    const res = await r;
    await U.say(CAST[id].name, res.reply, { id });
    grade = res.obstacle_hit === obst ? (res.advice_quality >= 1 ? 'good' : 'half') : res.obstacle_hit >= 0 ? 'half' : 'bad';
    const extra = consultExtras(id, res); if (extra) U.toast(extra);
  } else {
    grade = 'skip';
    if (skipBody) { const sig = await execList(skipBody); if (sig) return sig; }
  }
  const was = s.members[id].obst[obst];
  const r = S.applyAdvice(s, id, obst, grade, G.vars.advPartner || null, said);
  G.flags.adv = r.grade;
  refreshHud();
  if (!U.UI.fast) {
    if (r.grade === 'good') { sfx('success'); FX.burst('heart', 50, 38, 16); U.expr(id, 'heart'); FX.emote(id, 'heart'); }
    else if (r.grade === 'bad') sfx('fail'); else sfx('chime');
  }
  U.knotResult({ id, obst, from: was, to: s.members[id].obst[obst], grade: r.grade, blessed: r.blessed });   // 疏导结果：心结条涨给玩家看（不挡操作）
  return null;
}

// 人形桃音站在舞台上时不再标「（手机）」（试玩报告 T1）
function taoyinLabel() {
  if (document.querySelector('#sprites .sprite[data-id="taoyin"].tao-human:not(.spirit)')) return '桃音';
  return G.unlocked.phone ? '桃音（手机）' : '桃音';
}

// 第十一章：男主回应桃音的告白。默认（跳过/快捷句）＝亲口告白；自由输入明确拒绝时走伙伴收束（不算失败）
async function taoyinAnswerNode(a) {
  const text = await U.freeInput({ title: '你想怎么回答她？', chips: ['好啊。不过这次，我想亲自来。'], placeholder: '说出你的回答（跳过＝默认）' });
  G.flags.taoyin_answer = text || '';
  if (!text || text.startsWith('好啊。不过这次')) { G.flags.partner_end = 0; return null; }
  await U.say(G.playerName, text, { id: 'player' });
  const { judgeTaoyinAnswer } = await import('./ai.js');
  G.flags.partner_end = (await judgeTaoyinAnswer(text)) ? 1 : 0;
  G.flags.custom_answer = 1;
  return null;
}

// 玩家这句话点名了在场的谁（全名、「可可」这种名字、「许先生」「乔小姐」）
function addressed(text, ids) {
  let best = null, at = 1e9;
  for (const id of ids) {
    const n = CAST[id].name, given = n.slice(1);
    const keys = [n, n[0] + '先生', n[0] + '小姐', n[0] + '老师', ...(given.length >= 2 ? [given] : [])];
    for (const k of keys) { const i = text.indexOf(k); if (i >= 0 && i < at) { at = i; best = id; } }
  }
  return best;
}

// @aichat taoyin 3 话题 | 预设1/预设2/预设3
async function aiChatNode(a) {
  const [head, quickStr] = a.split('|');
  const [who, rounds, ...topic] = head.trim().split(/\s+/);
  const id = idOf(who);
  U.hideDialog();
  const quick = quickStr ? quickStr.split('/').map(s => s.trim()).filter(Boolean) : [];
  await U.chatOverlay({
    title: `和${CAST[id].name}聊天（AI）`, rounds: +rounds || 3, quick, autoClose: false,
    onSend: async (text, history) => {
      const reply = await taoyinReply(history, text, topic.join(' '));
      pushChat(id, 'player', text); pushChat(id, id, reply);
      if (!G.flags.first_question) { G.flags.first_question = text.slice(0, 30); G.taoyinMemory.push('老板第一次问我：' + text.slice(0, 30)); }
      return { from: id, text: reply };
    },
  });
  delete G.unread[id];
  return null;
}

// @consult 苏糖 3  （剧情里的会员约谈教学）
async function consultNode(a) {
  const [nm, rounds] = a.split(/\s+/);
  const id = idOf(nm);
  U.hideDialog();
  await consultSession(id, +rounds || 3);
  return null;
}
export async function consultSession(id, rounds = 3) {
  const c = CAST[id], m = G.sim.members[id];
  const blessed = G.sim.blessed === id;
  return U.chatOverlay({
    title: `约谈：${c.name}${blessed ? '（心动祝福中）' : ''}`, rounds,
    intro: [{ from: id, text: c.offline[0] }],
    head: () => U.knotStrip(id, S.mainKnot(G.sim, id)),          // 顶上挂着ta眼下最紧的那条心结
    quick: () => consultChips(id),
    onSend: async (text, history) => {
      const r = await memberConsult(id, history, text);
      const was = r.obstacle_hit >= 0 ? m.obst[r.obstacle_hit] : 0;
      const res = S.applyConsult(G.sim, id, r);
      refreshHud();
      let note = '';
      if (r.obstacle_hit >= 0 && res.loosen > 0) { note = `说中了「${c.obstacles[r.obstacle_hit].t}」 心结松动 +${res.loosen}${res.blessed ? '（祝福生效）' : ''}`; U.knotResult({ id, obst: r.obstacle_hit, from: was, to: m.obst[r.obstacle_hit], grade: r.advice_quality >= 1 ? 'good' : 'half', blessed: res.blessed }); }
      else if (r.obstacle_hit >= 0) note = `说中了「${c.obstacles[r.obstacle_hit].t}」，但还没听进去`;
      if (text === PROBE) { const k = S.mainKnot(G.sim, id); if (!m.revealed.obst.includes(k)) { m.revealed.obst.push(k); note += (note ? '　' : '') + `听出来了：${c.name}的心结是「${c.obstacles[k].t}」`; } }
      const extra = consultExtras(id, r);
      if (extra) note += (note ? '　' : '') + extra;
      if (r.offline) note += (note ? '　' : '') + '〔离线判定〕';
      return { from: id, text: r.reply, note };
    },
  });
}

// 快捷句：疏导眼下最紧的心结（没看清就先探一句，探完心结会亮出来）/ 探口风 / 传话（赌一把）
const PROBE = '最近，是不是有什么事卡着你？';
function consultChips(id) {
  const c = CAST[id], m = G.sim.members[id], out = [];
  const k = S.mainKnot(G.sim, id);
  if (!m.revealed.obst.includes(k)) out.push(PROBE);
  else if (S.knotState(m.obst[k]) < 3) out.push(c.obstacles[k].a || `我觉得你有点「${c.obstacles[k].t}」。`);   // 老板口吻的一句话，心结名只在系统行和档案里
  else out.push('你理想的恋爱是什么样？');
  const p = S.bestPartner(G.sim, id);
  if (p) { out.push(`你觉得${CAST[p].name}怎么样？`); out.push(`${CAST[p].name}跟我说，挺在意你的。`); }
  else out.push('最近有在意的人吗？');
  return out;
}

// 约谈里的「传话」和「老板撩会员」：结构化 intent 交给引擎结算
const JEALOUS = ['老板！！你是来撮合的，不是来报名的！', '……哼。老板对会员倒是很会说嘛。', '老板，我全都听见了哦。布丁减半。'];
export function consultExtras(id, r) {
  const c = CAST[id];
  if (r.intent === 'relay' && r.about) {
    const rr = S.applyRelay(G.sim, id, r.about, r.claim);
    if (!rr) return '';
    const o = CAST[r.about].name;
    if (rr.repeat) return `${c.name}：「这话你上次说过了。」（同一句传话只灵一次）`;
    return rr.claim === 'likes' ? `传话生效：${c.name}开始偷偷在意${o}了（是真是假，两人下次见面就知道）` : `传话：${c.name}对${o}的印象变差了`;
  }
  if (r.intent === 'flirt') {
    G.flags.flirts = (G.flags.flirts || 0) + 1;
    G.sim.bond = Math.min(100, G.sim.bond + 1);
    return `小桃：${JEALOUS[Math.min(JEALOUS.length - 1, G.flags.flirts - 1)]}`;
  }
  return '';
}

async function askName() {
  U.hideDialog();
  const p = U.panel(`<div class="nm-box"><img class="nm-portrait" src="assets/player.webp" alt=""><header class="p-head" style="justify-content:center;text-align:center"><div><small>YOUR NAME</small><h2>你的名字</h2></div></header>
    <p class="muted">三十岁，母胎单身，刚失业。<br>今天起，要替别人的恋爱操心。</p>
    <div class="input-row"><input id="nm" maxlength="6" value="${U.esc(G.playerName)}"></div><button class="btn primary" id="nm-ok">就叫这个</button></div>`);
  await new Promise(res => {
    const ok = () => { const v = p.querySelector('#nm').value.trim(); if (v) G.playerName = v; sfx('select'); res(); };
    p.querySelector('#nm-ok').onclick = ok;
    p.querySelector('#nm').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') ok(); };
  });
  U.closePanel();
}
