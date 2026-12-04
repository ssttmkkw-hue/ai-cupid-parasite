// 界面层：背景、立绘、对话框、选项、卡片、提示、聊天浮层
import { CAST } from './cast.js';
import { G, logLine } from './state.js';
import { eventToday, dayToDate } from './sim.js';

export const $ = s => document.querySelector(s);
export const UI = { fast: false, waiting: null };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export { esc };

// ───────── 背景 ─────────
// Codex 微信竖屏背景（codex/美术/微信竖屏背景，9:16 原生构图，assets/bg/）。没有图的画占位（标签写明待补）
// 「键_滤镜」有专门画好的夜景/黄昏图时直接用那张，不再叠全局滤镜（Codex 要求）；drawn＝这张本身就是该时段
const I = k => ({ img: `assets/bg/${k}.webp` });
const BG = {
  agency: I('agency'), agency_rest: I('agency_rest'), agency_desk: I('agency_desk'), room: I('room'),
  office: I('office'), street: { ...I('street'), drawn: ['dusk'] }, agency_out: I('agency_out'),
  konbini: { ...I('konbini'), drawn: ['night'] }, buffet: I('buffet'), chen_room: { ...I('chen_room'), drawn: ['night'] },
  park: I('park'), amusement: I('amusement'), boardgame: I('boardgame'), arcade: I('arcade'),
  city_night: { ...I('city_night'), drawn: ['night'] }, xmas: { ...I('xmas'), drawn: ['night'] },
  sweets: I('sweets'), tanabata: { ...I('tanabata'), drawn: ['night'] },
  // 时段差分
  agency_rest_night: I('agency_rest_night'), agency_night: I('agency_rest_night'),   // 婚介所夜景只有休息区机位
  room_night: I('room_night'), room_dark: I('room_night'), park_dusk: I('park_dusk'),
  // 约会地点（VENUES 的中文名）与剧本里的中文键
  '桌游店': I('boardgame'), '甜品店': I('sweets'), '电玩城': I('arcade'), '公园散步': I('park'),
  '游乐园': I('amusement'), '便利店夜宵': { ...I('konbini'), drawn: ['night'] }, '咖啡馆': I('buffet'),
  game:        { ph: '游戏画面《星界远征》', grad: '#0c2461,#6a89cc' },
  festival:    { ph: '节日活动会场', grad: '#ff9ff3,#feca57' },
  black:       { grad: '#000,#000' },
  white:       { grad: '#fff,#fff' },
};
export function setBg(key, mod = '') {
  const el = $('#bg');
  let b = BG[key] || { ph: key, grad: '#888,#555' }, cls = mod;
  if (mod && BG[key + '_' + mod]) { b = BG[key + '_' + mod]; cls = ''; }       // 有画好的时段图
  else if (mod && b.drawn?.includes(mod)) cls = '';
  G.view.bg = key; G.view.bgMod = mod;
  el.className = cls;
  el.innerHTML = '';
  if (b.img) { el.style.background = `url(${b.img}) center/cover`; }
  else {
    el.style.background = `linear-gradient(170deg, ${b.grad})`;
    if (b.ph) { el.classList.add('ph'); el.innerHTML = `<div class="ph-label">背景待补：${esc(b.ph)}</div>`; }
  }
}

// ───────── 立绘 ─────────
const POS = { left: 16, center: 50, right: 84, l2: 34, r2: 66 };
// 会员表情差分只有 shy / reaction / confession 三张，剧本里的负向情绪统一落到 reaction
const NEG = new Set(['panic', 'sad', 'angry', 'annoyed', 'confused', 'worried', 'cold', 'pout', 'surprised']);
export function showSprite(id, form = '', pos = 'center') {
  const c = CAST[id]; if (!c) return;
  let el = document.querySelector(`.sprite[data-id="${id}"]`);
  if (!el) { el = document.createElement('div'); el.dataset.id = id; $('#sprites').appendChild(el); }
  if (id === 'taoyin' && (!form || form === 'ghost')) form = taoyinOutfit();
  const ghost = id === 'taoyin' && !String(form).startsWith('human');
  if (id !== 'taoyin' && NEG.has(form)) form = 'reaction';
  const art = id === 'taoyin' ? (c.art[form || 'ghost'] || c.art.ghost) : (c['art_' + form] || c.art);
  el.className = 'sprite' + (ghost ? ' ghost' : '') + (id === 'taoyin' && (!ghost || form === 'spirit') ? ' tao-human' : '') + (form === 'spirit' ? ' spirit' : '') + (art ? '' : ' ph');
  el.style.left = (POS[pos] ?? Number(pos) ?? 50) + '%';
  el.style.setProperty('--c', c.color);
  el.innerHTML = art ? `<img src="${art}" alt="${esc(c.name)}">` : `<div class="sil"></div><div class="sil-name">${esc(c.name)}</div><div class="sil-tag">立绘待补</div>`;
  crowd();
}
// 小桃 Q 版（小翅膀版）按场合换衣服：节日章节穿连衣裙、冬天（12–2 月）穿卫衣，其余衬衫。剧本写死形态（ghost_t 等）时不换
const FESTIVE = new Set(['ch6', 'ch8', 'ch9', 'ch10']);
export function taoyinOutfit() {
  const s = G.sim; if (!s) return 'ghost';
  if (FESTIVE.has(eventToday(s)?.id)) return 'ghost_dress';
  const m = dayToDate(s.day).getUTCMonth() + 1;
  return m === 12 || m <= 2 ? 'ghost_hoodie' : 'ghost';
}
// 三人以上同台时整体缩小（Codex 竖屏测试：四位会员会互相遮挡、挡住中间的小桃）
function crowd() { const n = document.querySelectorAll('#sprites .sprite:not(.ghost)').length; $('#sprites').dataset.n = n; $('#sprites').classList.toggle('crowd', n >= 3); }
export function hideSprite(id) { document.querySelector(`.sprite[data-id="${id}"]`)?.remove(); crowd(); }
export function clearSprites() { $('#sprites').innerHTML = ''; crowd(); }
function highlight(id) {
  document.querySelectorAll('.sprite').forEach(s => s.classList.toggle('speaking', !id || s.dataset.id === id || !document.querySelector(`.sprite[data-id="${id}"]`)));
}

// ───────── 等待点击 ─────────
function waitClick(onSkipTyping) {
  return new Promise(res => {
    UI.waiting = () => { if (onSkipTyping && onSkipTyping()) return; UI.waiting = null; res(); };
  });
}
export function handleAdvance() { if (UI.waiting) UI.waiting(); }

// ───────── 对话 ─────────
// kind: say | inner | narr | stage
export async function say(name, text, { kind = 'say', id = null, color = null } = {}) {
  $('#choices').classList.add('hidden');
  const d = $('#dialog'), t = $('#text'), tag = $('#nametag');
  d.classList.remove('hidden');
  tag.textContent = name || '';
  tag.style.setProperty('--nc', color || (id && CAST[id]?.color) || 'var(--pink)');
  t.className = kind === 'say' ? '' : kind;
  highlight(id);
  logLine(name, text);
  let full = false, k = 0, timer = null;
  const chars = [...text];
  if (UI.fast) { t.textContent = text; await sleep(70); return; }
  t.textContent = '';
  $('#next-ind').style.visibility = 'hidden';
  await new Promise(res => {
    timer = setInterval(() => {
      k += 2; t.textContent = chars.slice(0, k).join('');
      if (k >= chars.length) { clearInterval(timer); full = true; $('#next-ind').style.visibility = 'visible'; res(); }
    }, 28);
    UI.waiting = () => { clearInterval(timer); t.textContent = text; full = true; $('#next-ind').style.visibility = 'visible'; UI.waiting = null; res(); };
  });
  await waitClick();
}
export function hideDialog() { $('#dialog').classList.add('hidden'); }

// ───────── 自由插话（F 节点）：可跳过，不改剧情 ─────────
// 返回玩家输入的文字；点「继续」返回 null。快进时直接跳过。
export function freeInput({ title = '插一句？', chips = [], placeholder = '想说什么都可以（可跳过）' } = {}) {
  if (UI.fast) return Promise.resolve(null);
  return new Promise(res => {
    const box = document.createElement('div');
    box.className = 'free-box';
    box.innerHTML = `<div class="fb-title"><span>💬 ${esc(title)}</span><button class="fb-skip">跳过 ▶</button></div>
      <div class="chips">${chips.map(c => `<button>${esc(c)}</button>`).join('')}</div>
      <div class="input-row"><input maxlength="60" placeholder="${esc(placeholder)}"><button class="btn primary small fb-send">说</button></div>`;
    $('#stage').appendChild(box);
    const input = box.querySelector('input');
    const done = v => { box.remove(); res(v); };
    const send = () => { const t = input.value.trim(); if (t) done(t); };
    box.querySelector('.fb-send').onclick = send;
    input.onkeydown = e => { if (e.key === 'Enter') send(); e.stopPropagation(); };
    box.querySelector('.chips').onclick = e => { const b = e.target.closest('button'); if (b) done(b.textContent); };
    box.querySelector('.fb-skip').onclick = () => done(null);
    box.onclick = e => e.stopPropagation();
  });
}

// ───────── 选项 ─────────
export function choose(options, { title = '', done = [] } = {}) {
  return new Promise(res => {
    const box = $('#choices');
    box.innerHTML = (title ? `<div class="ch-title">${esc(title)}</div>` : '') +
      options.map((o, i) => `<button data-i="${i}" class="${done.includes(i) ? 'done' : ''}">${esc(o)}</button>`).join('');
    box.classList.remove('hidden');
    box.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      e.stopPropagation();
      box.classList.add('hidden'); box.onclick = null;
      logLine('▶', options[+b.dataset.i]);
      res(+b.dataset.i);
    };
  });
}

// ───────── 卡片 / CG / 提示 / 特效 ─────────
export async function card(c1, c2, c3 = '') {
  const el = $('#card');
  el.innerHTML = `<div class="c1">${esc(c1)}</div><div class="c2">${esc(c2)}</div><div class="c3">${esc(c3)}</div>`;
  el.classList.remove('hidden');
  if (UI.fast) await sleep(250); else await new Promise(res => { el.onclick = () => res(); });
  el.classList.add('hidden'); el.onclick = null;
}
// 有图的 CG：标题 → 图（竖版 9:16）。没登记的画占位
// prop：Codex 道具图（缺项补绘 PR01–05），浮在当前背景上方，不是整张 CG
const CG = {
  '神圣降临': 'assets/cg/descend.webp',     // 第一章：玩家第一次见到桃音（B 版定稿 06_神圣降临CG/_02）
  '七夕约定': { prop: 'assets/prop/lock.webp' },
  '命运的相遇': { prop: 'assets/prop/cakebox.webp' },
  '最大的布丁，加焦糖': { prop: 'assets/prop/pudding.webp' },
  '奶奶的信': { prop: 'assets/prop/letter.webp' },
  '神界代理人': { prop: 'assets/prop/plush.webp' },
};
export async function showCg(title, desc) {
  const el = $('#cg'), c = CG[title];
  el.classList.toggle('prop', !!c?.prop);
  el.innerHTML = typeof c === 'string' ? `<img class="cg-img" src="${c}" alt="${esc(title)}">`
    : c?.prop ? `<div class="cg-prop"><img src="${c.prop}" alt="${esc(title)}"><b>${esc(title)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}</div>`
    : `<div class="cg-ph"><b>CG・${esc(title)}</b>${esc(desc || '')}<br><small>（CG 待补）</small></div>`;
  el.classList.remove('hidden');
}
export function hideCg() { $('#cg').classList.add('hidden'); }
export function toast(text) {
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = text;
  $('#toasts').appendChild(el); setTimeout(() => el.remove(), 3000);
}
export async function fx(kind) {
  const st = $('#stage'), f = $('#fx');
  if (kind === 'shake') { st.classList.remove('shake'); void st.offsetWidth; st.classList.add('shake'); return; }
  if (kind === 'flash' || kind === 'white') { f.className = 'white'; await sleep(UI.fast ? 60 : 380); f.className = ''; return; }
  if (kind === 'black') { f.className = 'black'; await sleep(UI.fast ? 60 : 600); f.className = ''; return; }
  if (kind === 'fadeout') { f.className = 'black'; await sleep(UI.fast ? 60 : 500); return; }
  if (kind === 'fadein') { f.className = ''; await sleep(UI.fast ? 30 : 400); }
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// ───────── 头像 ─────────
export function avatar(id, extra = '') {
  if (id === 'player') return `<div class="avatar noart" style="--c:#6b7a8f" data-n="我" ${extra}></div>`;
  const c = CAST[id]; if (!c) return `<div class="avatar noart" style="--c:#aaa" data-n="?"></div>`;
  const art = id === 'taoyin' ? c.art.q : c.art;
  return art
    ? `<div class="avatar${id === 'taoyin' ? ' face' : ''}" style="--c:${c.color};background-image:url(${art})" ${extra}></div>`
    : `<div class="avatar noart" style="--c:${c.color}" data-n="${esc(c.name[0])}" ${extra}></div>`;
}

// ───────── 面板 ─────────
export function panel(html) { const p = $('#panel'); p.innerHTML = html; p.classList.remove('hidden'); p.scrollTop = 0; return p; }
export function closePanel() { $('#panel').classList.add('hidden'); $('#panel').innerHTML = ''; }

// ───────── 聊天浮层（AI 对话用） ─────────
// opts: { title, thread, rounds, quick:[...], onSend(text, history) → Promise<{text, from}> , intro:[{from,text}] }
export function chatOverlay(opts) {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'chat-overlay';
    wrap.innerHTML = `<div class="co-head"><span>${esc(opts.title)}</span><span class="co-left"></span></div>
      <div class="co-body"><div class="msgs"></div></div>
      <div class="co-foot"><div class="input-row"><input maxlength="80" placeholder="输入你想说的话……"><button class="btn primary small">发送</button></div>
      <div class="quick"></div><div class="row spread" style="margin-top:2cqw"><span class="muted co-hint"></span><button class="btn small co-end">结束对话</button></div></div>`;
    $('#stage').appendChild(wrap);
    const msgs = wrap.querySelector('.msgs'), input = wrap.querySelector('input'), send = wrap.querySelector('.btn.primary');
    const history = [];
    let left = opts.rounds ?? 99, busy = false;
    const upd = () => {
      wrap.querySelector('.co-left').textContent = opts.rounds ? `剩余 ${left} 句` : '';
      if (left <= 0) { input.disabled = send.disabled = true; wrap.querySelector('.co-hint').textContent = '对话到这里啦'; }
    };
    const add = (from, text) => {
      history.push({ from, text });
      const me = from === 'player';
      msgs.insertAdjacentHTML('beforeend', `<div class="msg ${me ? 'me' : ''}">${avatar(from)}<div><div class="who">${esc(me ? G.playerName : CAST[from]?.name || from)}</div><div class="bubble">${esc(text)}</div></div></div>`);
      wrap.querySelector('.co-body').scrollTop = 1e6;
      logLine(me ? G.playerName : CAST[from]?.name || from, text);
    };
    (opts.intro || []).forEach(m => add(m.from, m.text));
    const quick = wrap.querySelector('.quick');
    const renderQuick = () => { const q = typeof opts.quick === 'function' ? opts.quick() : opts.quick; quick.innerHTML = (q || []).map(x => `<button>${esc(x)}</button>`).join(''); };
    renderQuick();
    const doSend = async text => {
      text = text.trim(); if (!text || busy || left <= 0) return;
      busy = true; input.value = ''; add('player', text); left--; upd();
      const typing = document.createElement('div'); typing.className = 'typing'; typing.textContent = '对方正在输入…'; msgs.appendChild(typing);
      const r = await opts.onSend(text, history.slice(0, -1));
      typing.remove();
      add(r.from, r.text);
      if (r.note) msgs.insertAdjacentHTML('beforeend', `<div class="msg sys"><div class="bubble">${esc(r.note)}</div></div>`);
      wrap.querySelector('.co-body').scrollTop = 1e6;
      busy = false; upd(); renderQuick();
      if (left <= 0 && opts.autoClose) setTimeout(() => finish(), 900);
    };
    send.onclick = () => doSend(input.value);
    input.onkeydown = e => { if (e.key === 'Enter') doSend(input.value); e.stopPropagation(); };
    quick.onclick = e => { const b = e.target.closest('button'); if (b) doSend(b.textContent); };
    const finish = () => { wrap.remove(); resolve(history); };
    wrap.querySelector('.co-end').onclick = finish;
    wrap.onclick = e => e.stopPropagation();
    upd();
    setTimeout(() => input.focus(), 50);
  });
}
