// 界面层：背景、立绘、对话框、选项、卡片、提示、聊天浮层
import { CAST } from './cast.js';
import { G, logLine } from './state.js';
import { eventToday, dayToDate } from './sim.js';

export const $ = s => document.querySelector(s);
export const UI = { fast: false, waiting: null };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export { esc };

// ───────── 背景 ─────────
// 有图的用 Codex 美术，没有的画占位（标签写明待补的背景）
const BG = {
  agency:      { img: 'assets/bg_agency_b.webp' },
  agency_rest: { img: 'assets/bg_agency_a.webp' },
  agency_desk: { img: 'assets/bg_agency_c.webp' },
  room:        { img: 'assets/bg_room.webp' },
  office:      { ph: '原公司办公室', grad: '#8d9bb0,#5d6a80' },
  street:      { ph: '公司楼下・傍晚', grad: '#f3a683,#786fa6' },
  agency_out:  { ph: '婚介所外观', grad: '#ffd3e0,#f7a1c4' },
  konbini:     { ph: '便利店・夜', grad: '#2d3561,#a0e7e5' },
  buffet:      { ph: '自助餐厅', grad: '#f8c291,#e58e26' },
  chen_room:   { ph: '陈默的房间・夜', grad: '#1e272e,#485460' },
  game:        { ph: '游戏画面《星界远征》', grad: '#0c2461,#6a89cc' },
  park:        { ph: '公园', grad: '#b8e994,#78e08f' },
  amusement:   { ph: '游乐园', grad: '#f78fb3,#f3a683' },
  city_night:  { ph: '城市街道・夜', grad: '#2c2c54,#706fd3' },
  festival:    { ph: '节日活动会场', grad: '#ff9ff3,#feca57' },
  arcade:      { ph: '电玩城', grad: '#6c5ce7,#fd79a8' },
  sweets:      { ph: '甜品店・七夕装饰', grad: '#fbc2eb,#a6c1ee' },
  tanabata:    { ph: '七夕夜・灯饰', grad: '#1e1b4b,#c084fc' },
  black:       { grad: '#000,#000' },
  white:       { grad: '#fff,#fff' },
};
export function setBg(key, mod = '') {
  const el = $('#bg'), b = BG[key] || { ph: key, grad: '#888,#555' };
  G.view.bg = key; G.view.bgMod = mod;
  el.className = mod;
  el.innerHTML = '';
  if (b.img) { el.style.background = `url(${b.img}) center/cover`; }
  else {
    el.style.background = `linear-gradient(170deg, ${b.grad})`;
    if (b.ph) { el.classList.add('ph'); el.innerHTML = `<div class="ph-label">背景待补：${esc(b.ph)}</div>`; }
  }
}

// ───────── 立绘 ─────────
const POS = { left: 16, center: 50, right: 84, l2: 34, r2: 66 };
export function showSprite(id, form = '', pos = 'center') {
  const c = CAST[id]; if (!c) return;
  let el = document.querySelector(`.sprite[data-id="${id}"]`);
  if (!el) { el = document.createElement('div'); el.dataset.id = id; $('#sprites').appendChild(el); }
  if (id === 'taoyin' && (!form || form === 'ghost')) form = taoyinOutfit();
  const ghost = id === 'taoyin' && !String(form).startsWith('human');
  const art = id === 'taoyin' ? (c.art[form || 'ghost'] || c.art.ghost) : c.art;
  el.className = 'sprite' + (ghost ? ' ghost' : '') + (id === 'taoyin' && (!ghost || form === 'spirit') ? ' tao-human' : '') + (form === 'spirit' ? ' spirit' : '') + (art ? '' : ' ph');
  el.style.left = (POS[pos] ?? Number(pos) ?? 50) + '%';
  el.style.setProperty('--c', c.color);
  el.innerHTML = art ? `<img src="${art}" alt="${esc(c.name)}">` : `<div class="sil"></div><div class="sil-name">${esc(c.name)}</div><div class="sil-tag">立绘待补</div>`;
}
// 小桃 Q 版（小翅膀版）按场合换衣服：节日章节穿连衣裙、冬天（12–2 月）穿卫衣，其余衬衫。剧本写死形态（ghost_t 等）时不换
const FESTIVE = new Set(['ch6', 'ch8', 'ch9', 'ch10']);
export function taoyinOutfit() {
  const s = G.sim; if (!s) return 'ghost';
  if (FESTIVE.has(eventToday(s)?.id)) return 'ghost_dress';
  const m = dayToDate(s.day).getUTCMonth() + 1;
  return m === 12 || m <= 2 ? 'ghost_hoodie' : 'ghost';
}
export function hideSprite(id) { document.querySelector(`.sprite[data-id="${id}"]`)?.remove(); }
export function clearSprites() { $('#sprites').innerHTML = ''; }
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
const CG = {
  '神圣降临': 'assets/cg/descend.webp',     // 第一章：玩家第一次见到桃音（B 版定稿 06_神圣降临CG/_02）
};
export async function showCg(title, desc) {
  const el = $('#cg'), img = CG[title];
  el.innerHTML = img ? `<img class="cg-img" src="${img}" alt="${esc(title)}">`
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
