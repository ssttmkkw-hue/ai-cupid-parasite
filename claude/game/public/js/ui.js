// 界面层：背景、立绘、对话框、选项、卡片、提示、聊天浮层、抽屉
// 第二期重做：背景淡入淡出、立绘进出场、打字机（标点停顿＋角色音）、AUTO / SKIP / 隐藏界面、文字卡、CG 鉴赏记录
import { CAST } from './cast.js';
import { G, logLine } from './state.js';
import { eventToday, dayToDate, KNOT, knotState, TUNING, spend, bless as blessOn, perceive, bestPartner, feelingLevel, mainKnot, coupleKey } from './sim.js';
import { TACTICS, TASTE_WHY, likedVenues } from './tactics.js';
import { VENUES } from './cast.js';
import { SET, markSeen } from './settings.js';
import { sfx, blip, bgm } from './audio.js';
import { particles } from './fx.js';
import { icon } from './icons.js';

export const $ = s => document.querySelector(s);
// fast＝快进（SKIP）；auto＝自动播放；hidden＝界面隐藏中（看立绘、CG）
export const UI = { fast: false, auto: false, hidden: false, waiting: null, rearm: null };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export { esc };
export const sleep = ms => new Promise(r => setTimeout(r, ms));

// ───────── 背景 ─────────
// Codex 微信竖屏背景（9:16，assets/bg/）。「键_滤镜」有专门画好的夜景/黄昏图时直接用那张，不再叠全局滤镜；drawn＝这张本身就是该时段
const I = k => ({ img: `assets/bg/${k}.webp` });
const BG = {
  agency: I('agency'), agency_rest: I('agency_rest'), agency_desk: I('agency_desk'), room: I('room'),
  office: I('office'), street: { ...I('street'), drawn: ['dusk'] }, agency_out: I('agency_out'),
  konbini: { ...I('konbini'), drawn: ['night'] }, buffet: I('buffet'), chen_room: { ...I('chen_room'), drawn: ['night'] },
  park: I('park'), amusement: I('amusement'), boardgame: I('boardgame'), arcade: I('arcade'),
  city_night: { ...I('city_night'), drawn: ['night'] }, xmas: { ...I('xmas'), drawn: ['night'] },
  sweets: I('sweets'), tanabata: { ...I('tanabata'), drawn: ['night'] },
  agency_rest_night: I('agency_rest_night'), agency_night: I('agency_night'),
  room_night: I('room_night'), room_dark: I('room_night'), park_dusk: I('park_dusk'),
  '桌游店': I('boardgame'), '甜品店': I('dessert_shop'), '电玩城': I('arcade'), '公园散步': I('park'),
  '游乐园': I('amusement'), '便利店夜宵': { ...I('konbini'), drawn: ['night'] }, '咖啡馆': I('cafe'),
  '健身房': I('gym'), '展览・写生': I('exhibit'), '高级餐厅': I('fine_dining'),
  // 第二期补的六张：图书馆门口（雨后黄昏）、河边（黄昏）、书店兼文具、运动用品店、屋檐外的雨街、超市门口（傍晚）
  library_gate: { ...I('library_gate'), drawn: ['dusk'] }, riverside: { ...I('riverside'), drawn: ['dusk'] }, bookstore: I('bookstore'),
  sports_shop: I('sports_shop'), street_rain: I('street_rain'), supermarket: { ...I('supermarket'), drawn: ['dusk'] },
  act1: { img: 'assets/cg/act1_autumn.webp' }, act2: { img: 'assets/cg/act2_winter.webp' }, act3: { img: 'assets/cg/act3_spring.webp' },   // 幕间：婚介所门口的三季
  gym: I('gym'), exhibit: I('exhibit'), fine_dining: I('fine_dining'), cafe: I('cafe'), dessert_shop: I('dessert_shop'), confession: I('confession'),
  game: { ph: '游戏画面《星界远征》', grad: '#0c2461,#6a89cc' },
  festival: { ph: '节日活动会场', grad: '#ff9ff3,#feca57' },
  black: { grad: '#000,#000' }, white: { grad: '#fff,#fff' },
};
export const bgUrl = key => BG[key]?.img || '';
export function setBg(key, mod = '') {
  const el = $('#bg');
  let b = BG[key] || { ph: key, grad: '#8a7f88,#4f4650' }, cls = mod;
  if (mod && BG[key + '_' + mod]) { b = BG[key + '_' + mod]; cls = ''; }
  else if (mod && b.drawn?.includes(mod)) cls = '';
  G.view.bg = key; G.view.bgMod = mod;
  const sig = key + '|' + mod;
  if (el.dataset.k === sig && el.lastElementChild) return;
  el.dataset.k = sig;
  const layer = document.createElement('div');
  layer.className = 'bg-layer ' + cls + (b.img ? '' : ' flat');
  if (b.img) layer.style.backgroundImage = `url(${b.img})`;
  else {
    layer.style.background = `linear-gradient(170deg, ${b.grad})`;
    if (b.ph) layer.innerHTML = `<div class="ph-label">背景待补：${esc(b.ph)}</div>`;
  }
  const old = [...el.children];
  el.appendChild(layer);
  if (UI.fast || !old.length) { layer.classList.add('now'); old.forEach(o => o.remove()); }
  else setTimeout(() => old.forEach(o => o.remove()), 750);
}
// ───────── 预加载 ─────────
// 播放器读剧本时往后看几十行，把接下来要用的背景 / 立绘 / CG / 照片先下载，换场景时不用等图
const pre = new Set();
export function preload(url) {
  if (!url || pre.has(url)) return;
  pre.add(url);
  const im = new Image(); im.decoding = 'async'; im.src = url;
}
export function bgImg(key, mod = '') { return (mod && BG[key + '_' + mod] || BG[key])?.img; }
export function spriteArt(id, form = '') {
  const c = CAST[id]; if (!c) return null;
  if (id === 'taoyin') { if (!form || form === 'ghost') form = taoyinOutfit(); return c.art?.[form] || c.art?.ghost; }
  if (NEG.has(form)) form = 'reaction';
  return c['art_' + form] || c.art;
}
// @emote 会临时换表情差分（expr），表情结束再换回原图：两张都要
export function exprImgs(id, type) {
  const c = CAST[id]; if (!c) return [];
  return id === 'taoyin' ? [exprArt(id, 'ghost', type), c.art?.ghost] : [exprArt(id, '', type)];
}
export const cgImg = title => CG[title]?.img;
export const photoImg = title => PHOTO[title] && `assets/paper/${PHOTO[title]}.webp`;

// 读档后把画面恢复成存档时的样子（背景、粒子、音乐）
export function restoreView() {
  setBg(G.view.bg || 'agency', G.view.bgMod || '');
  particles(G.view.particles || 'off');
  bgm(G.view.bgm || 'daily');
}

// ───────── 立绘 ─────────
const POS = { left: 16, center: 50, right: 84, l2: 34, r2: 66 };
// 会员表情差分只有 shy / reaction / confession 三张，剧本里的负向情绪统一落到 reaction
const NEG = new Set(['panic', 'sad', 'angry', 'annoyed', 'confused', 'worried', 'cold', 'pout', 'surprised']);
const find = id => document.querySelector(`.sprite[data-id="${id}"]:not(.leave)`);
export function showSprite(id, form = '', pos = 'center') {
  const c = CAST[id]; if (!c) return;
  let el = find(id);
  const fresh = !el;
  if (!el) { el = document.createElement('div'); el.dataset.id = id; el.innerHTML = '<div class="sp-in"></div>'; $('#sprites').appendChild(el); }
  if (id === 'taoyin' && (!form || form === 'ghost')) form = taoyinOutfit();
  const ghost = id === 'taoyin' && !String(form).startsWith('human');
  if (id !== 'taoyin' && NEG.has(form)) form = 'reaction';
  const art = spriteArt(id, form);
  el.dataset.form = form || ''; delete el.dataset.expr;
  const x = POS[pos] ?? (Number(pos) || 50);
  const speaking = el.classList.contains('speaking');
  el.className = 'sprite' + (ghost ? ' ghost' : '') + (id === 'taoyin' && (!ghost || form === 'spirit') ? ' tao-human' : '') + (form === 'spirit' ? ' spirit' : '') + (art ? '' : ' ph') + (speaking || fresh ? ' speaking' : '');
  el.dataset.x = x; el.style.left = x + '%';
  el.style.setProperty('--c', c.color);
  const inn = el.querySelector('.sp-in');
  if (!art) inn.innerHTML = `<div class="sil"></div><div class="sil-name">${esc(c.name)}</div><div class="sil-tag">立绘待补</div>`;
  else {
    let img = inn.querySelector('img');
    if (!img) { inn.innerHTML = ''; img = document.createElement('img'); img.alt = c.name; img.draggable = false; inn.appendChild(img); }
    if (img.getAttribute('src') !== art) {
      img.src = art;
      if (!fresh && !UI.fast) { el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap'); }
    }
  }
  if (fresh && !UI.fast) {
    el.style.setProperty('--ex', x < 40 ? '-7cqw' : x > 60 ? '7cqw' : '0cqw');
    el.classList.add('enter');
    setTimeout(() => el.classList.remove('enter'), 520);
  }
  crowd();
}
// 小桃 Q 版按场合换衣服：节日章节穿连衣裙、冬天（12–2 月）穿卫衣，其余衬衫。剧本写死形态（ghost_t 等）时不换
const FESTIVE = new Set(['ch8', 'ch10', 'ch11', 'ch13']);
export function taoyinOutfit() {
  const s = G.sim; if (!s) return 'ghost';
  if (FESTIVE.has(eventToday(s)?.id)) return 'ghost_dress';
  const m = dayToDate(s.day).getUTCMonth() + 1;
  return m === 12 || m <= 2 ? 'ghost_hoodie' : 'ghost';
}
// 三人以上同台时整体缩小（四位会员会互相遮挡、挡住中间的小桃）
function crowd() { const n = document.querySelectorAll('#sprites .sprite:not(.ghost):not(.leave)').length; $('#sprites').dataset.n = n; $('#sprites').classList.toggle('crowd', n >= 3); dodge(); }
// 小桃和别人站到同一个位置时自动让开：找离大家最远的空位，优先往右。别人走了就回到剧本写的位置
function dodge() {
  const t = find('taoyin'); if (!t) return;
  const want = +t.dataset.x || 50, GAP = 22;
  const xs = [...document.querySelectorAll('#sprites .sprite:not(.leave)')].filter(e => e !== t).map(e => +e.dataset.x || parseFloat(e.style.left) || 50);
  const near = x => Math.min(...xs.map(o => Math.abs(o - x)));
  let x = want;
  if (xs.length && near(want) < GAP) {
    let best = -1;
    for (let c = 18; c <= 82; c += 2) {
      const sc = Math.min(near(c), GAP + 8) * 10 + (c > want ? 3 : 0) - Math.abs(c - want) / 10;     // 先看离人远不远，再偏向右边、偏向近处
      if (sc > best) { best = sc; x = c; }
    }
  }
  t.classList.toggle('tuck', xs.length > 0 && near(x) < GAP);      // 实在没空位：缩小一号，浮在大家前面
  t.style.left = x + '%';
}
function leave(el) {
  if (UI.fast) return el.remove();
  el.classList.add('leave'); setTimeout(() => el.remove(), 300);
}
export function hideSprite(id) { const el = find(id); if (el) leave(el); crowd(); }
export function clearSprites() { document.querySelectorAll('#sprites .sprite:not(.leave)').forEach(leave); crowd(); }
// ───────── 表情差分 ─────────
// @emote 的漫画符号会顺手把立绘换成对应的表情；说过三句话自动变回平常的样子。
// 只在「平常的样子」上换：剧本已经指定了 shy / confession 这些姿势时不动它。
const EXPR = {
  ghost: { heart: 'happy', note: 'happy', spark: 'happy', idea: 'smug', anger: 'angry', blush: 'shy', sweat: 'cry', gloom: 'cry', zzz: 'sleepy' },
  human: { heart: 'smile', note: 'smile', spark: 'smile', idea: 'smile', blush: 'shy', sweat: 'shy', anger: 'pout', gloom: 'pout' },
  member: { heart: 'smile', note: 'smile', spark: 'smile', idea: 'smile', blush: 'shy', sweat: 'troubled', gloom: 'troubled', dots: 'troubled', anger: 'troubled' },
};
function exprArt(id, form, type) {
  const c = CAST[id]; if (!c) return null;
  if (id === 'taoyin') {
    if (form === 'ghost') return c.art['ghost_' + EXPR.ghost[type]];
    if (['human', 'human_t', 'human_dress'].includes(form)) return c.art[form + '_' + EXPR.human[type]];
    return null;
  }
  return form ? null : c['art_' + EXPR.member[type]];
}
export function expr(id, type) {
  const el = find(id); if (!el) return;
  const img = el.querySelector('.sp-in img'), art = exprArt(id, el.dataset.form || '', type);
  if (!img || !art) return;
  if (img.getAttribute('src') !== art) { img.src = art; if (!UI.fast) { el.classList.remove('swap'); void el.offsetWidth; el.classList.add('swap'); } }
  el.dataset.expr = 3;
}
function exprTick() {
  document.querySelectorAll('#sprites .sprite[data-expr]').forEach(el => {
    const n = +el.dataset.expr - 1;
    if (n > 0) { el.dataset.expr = n; return; }
    delete el.dataset.expr;
    const id = el.dataset.id, c = CAST[id], form = el.dataset.form || '', img = el.querySelector('.sp-in img');
    const base = id === 'taoyin' ? (c.art[form || 'ghost'] || c.art.ghost) : (c['art_' + form] || c.art);
    if (img && base && img.getAttribute('src') !== base) img.src = base;
  });
}
function highlight(id) {
  const on = id && find(id);
  document.querySelectorAll('.sprite:not(.leave)').forEach(s => s.classList.toggle('speaking', !on || s.dataset.id === id));
  if (on && !UI.fast && !SET.reduce) { const inn = on.querySelector('.sp-in'); if (inn && !/\bm-/.test(inn.className)) { inn.classList.remove('talk'); void inn.offsetWidth; inn.classList.add('talk'); } }
}

// ───────── 等待点击 ─────────
export function handleAdvance() { if (UI.waiting) UI.waiting(); }
export function setAuto(v) { UI.auto = v; if (v) UI.fast = false; syncModes(); UI.rearm?.(); }
export function setSkip(v) { UI.fast = v; if (v) UI.auto = false; syncModes(); if (v) handleAdvance(); UI.rearm?.(); }
function syncModes() { $('#btn-auto')?.classList.toggle('on', UI.auto); $('#btn-fast')?.classList.toggle('on', UI.fast); $('#stage').classList.toggle('skipping', UI.fast); }
export function hideUi(v) { UI.hidden = v; $('#stage').classList.toggle('ui-hidden', v); }

// ───────── 对话 ─────────
// kind: say | inner | narr | stage
const PAUSE = c => /[。！？!?…—]/.test(c) ? 7 : /[，、；：,]/.test(c) ? 3.500 : 1;
export async function say(name, text, { kind = 'say', id = null, color = null } = {}) {
  $('#choices').classList.add('hidden');
  const d = $('#dialog'), t = $('#text'), tag = $('#nametag'), ind = $('#next-ind');
  if (d.classList.contains('hidden')) { d.classList.remove('hidden'); d.classList.remove('pop'); void d.offsetWidth; d.classList.add('pop'); }
  d.dataset.kind = kind;
  d.style.setProperty('--nc', color || (id && CAST[id]?.color) || '#ff7aa8');
  if (tag.dataset.n !== (name || '')) { tag.dataset.n = name || ''; tag.querySelector('span').textContent = name || ''; tag.classList.toggle('empty', !name); if (name) { tag.classList.remove('flip'); void tag.offsetWidth; tag.classList.add('flip'); } }
  exprTick();
  highlight(id);
  logLine(name, text, id);
  ind.classList.remove('on');
  if (UI.fast) { t.textContent = text; await sleep(45); return; }
  const chars = [...text];
  t.innerHTML = '<span class="shown"></span><span class="rest"></span>';
  const a = t.firstChild, b = t.lastChild;
  b.textContent = text;
  await new Promise(res => {
    let k = 0, timer = null, done = false;
    const finish = () => { if (done) return; done = true; clearTimeout(timer); a.textContent = text; b.textContent = ''; UI.waiting = null; res(); };
    const step = () => {
      if (done) return;
      if (SET.textSpeed <= 0 || UI.fast) return finish();
      k++;
      a.textContent = chars.slice(0, k).join(''); b.textContent = chars.slice(k).join('');
      if (k % 3 === 1 && (kind === 'say' || kind === 'inner')) blip(id);
      if (k >= chars.length) return finish();
      const c = chars[k - 1], nx = chars[k];
      timer = setTimeout(step, SET.textSpeed * (PAUSE(nx) > 1 || /[」』）]/.test(nx) ? 1 : PAUSE(c)));   // 连着的标点只在最后一个后面停
    };
    UI.waiting = finish;
    step();
  });
  ind.classList.add('on');
  await waitAdvance(chars.length);
}
// 等玩家点一下（自动模式按字数等一会儿，快进几乎不等）
export function waitAdvance(len = 8) {
  return new Promise(res => {
    let at = null;
    const go = () => { clearTimeout(at); UI.waiting = null; UI.rearm = null; res(); };
    UI.waiting = go;
    UI.rearm = () => { clearTimeout(at); if (UI.fast) at = setTimeout(go, 50); else if (UI.auto) at = setTimeout(go, SET.autoDelay + len * 55); };
    UI.rearm();
  });
}
export function hideDialog() { $('#dialog').classList.add('hidden'); }

// ───────── 私信窗口：会员发来的私信演成一来一回的聊天气泡，回复选项也在窗口里 ─────────
let dm = null;
export const dmId = () => dm?.id || null;
export function dmOpen(id, name) {
  if (dm?.id === id) return;
  dmClose(true);
  const el = document.createElement('div');
  el.className = 'dm-win';
  el.innerHTML = `<div class="dm-head">${avatar(id)}<div class="dm-who"><b>${esc(name)}</b><span>私信・刚刚</span></div><i class="dm-ic">${icon('chat')}</i></div>
    <div class="dm-body"><div class="msgs"></div></div><div class="dm-foot hidden"></div>`;
  $('#stage').appendChild(el);
  dm = { id, el, name };
  if (!UI.fast) sfx('pop');
}
export function dmClose(now = false) {
  if (!dm) return;
  const el = dm.el; dm = null;
  if (now) return el.remove();
  el.classList.add('out'); setTimeout(() => el.remove(), 240);
}
const dmScroll = () => { const b = dm?.el.querySelector('.dm-body'); if (b) b.scrollTop = 1e6; };
// from：会员 id 或 'player'
export async function dmSay(from, text) {
  if (!dm) return;
  hideDialog();
  const me = from === 'player', msgs = dm.el.querySelector('.msgs');
  if (!me && !UI.fast) {
    const ty = document.createElement('div'); ty.className = 'typing'; ty.innerHTML = '<i></i><i></i><i></i>';
    msgs.appendChild(ty); dmScroll();
    await sleep(Math.min(820, 320 + text.length * 22));
    ty.remove();
  }
  if (!dm) return;
  msgs.insertAdjacentHTML('beforeend', `<div class="msg ${me ? 'me' : ''}">${me ? '' : avatar(from)}<div class="bubble">${esc(text)}</div></div>`);
  dmScroll();
  if (!UI.fast) sfx(me ? 'select' : 'pop');
  logLine(me ? G.playerName : dm.name + '（私信）', text, from);
  const win = dm.el; win.classList.add('wait');
  await waitAdvance([...text].length);
  win.classList.remove('wait');
}
export async function dmNote(text) {
  if (!dm) return;
  hideDialog();
  dm.el.querySelector('.msgs').insertAdjacentHTML('beforeend', `<div class="msg sys"><div class="bubble">${esc(text.replace(/^【|】$/g, ''))}</div></div>`);
  dmScroll(); logLine('', text, null);
  await waitAdvance([...text].length);
}
// 在私信窗口里选一句回复（或自己打字／先不回）
export function dmReply({ chips = [], placeholder = '自己写一句……' } = {}) {
  if (UI.fast || !dm) return Promise.resolve(null);
  hideDialog();
  const autoWas = UI.auto; if (autoWas) setAuto(false);
  return new Promise(res => {
    const win = dm.el, foot = win.querySelector('.dm-foot');
    foot.innerHTML = `<div class="dm-hint"><span>${icon('chat')}回复${esc(dm.name)}</span><button class="dm-skip">先不回${icon('next')}</button></div>
      ${chips.map((c, i) => `<button class="dm-opt" style="--i:${i}">${esc(c)}</button>`).join('')}
      <div class="input-row"><input maxlength="60" placeholder="${esc(placeholder)}"><button class="btn primary small dm-send">发送</button></div>`;
    foot.classList.remove('hidden'); win.classList.add('replying'); dmScroll();
    const input = foot.querySelector('input');
    const done = v => { foot.classList.add('hidden'); foot.innerHTML = ''; win.classList.remove('replying'); sfx(v ? 'select' : 'click'); if (autoWas) setAuto(true); res(v); };
    const send = () => { const t = input.value.trim(); if (t) done(t); };
    foot.querySelector('.dm-send').onclick = send;
    input.onkeydown = e => { if (e.key === 'Enter') send(); e.stopPropagation(); };
    foot.onclick = e => { e.stopPropagation(); const b = e.target.closest('.dm-opt'); if (b) done(b.textContent); else if (e.target.closest('.dm-skip')) done(null); };
  });
}

// ───────── 自由插话（F 节点）：可跳过，不改剧情 ─────────
// 返回玩家输入的文字；点「继续」返回 null。快进时直接跳过。
export function freeInput({ title = '插一句？', chips = [], placeholder = '想说什么都可以（可跳过）' } = {}) {
  if (UI.fast) return Promise.resolve(null);
  const autoWas = UI.auto; if (autoWas) setAuto(false);
  return new Promise(res => {
    const box = document.createElement('div');
    box.className = 'free-box';
    box.innerHTML = `<div class="fb-title"><span>${icon('chat')}${esc(title)}</span><button class="fb-skip">跳过${icon('next')}</button></div>
      <div class="chips">${chips.map(c => `<button>${esc(c)}</button>`).join('')}</div>
      <div class="input-row"><input maxlength="60" placeholder="${esc(placeholder)}"><button class="btn primary small fb-send">说</button></div>`;
    $('#stage').appendChild(box);
    const input = box.querySelector('input');
    const done = v => { box.remove(); sfx(v ? 'select' : 'click'); if (autoWas) setAuto(true); res(v); };
    const send = () => { const t = input.value.trim(); if (t) done(t); };
    box.querySelector('.fb-send').onclick = send;
    input.onkeydown = e => { if (e.key === 'Enter') send(); e.stopPropagation(); };
    box.querySelector('.chips').onclick = e => { const b = e.target.closest('button'); if (b) done(b.textContent); };
    box.querySelector('.fb-skip').onclick = () => done(null);
    box.onclick = e => e.stopPropagation();
  });
}

// ───────── 选项 ─────────
// kind: ''（剧情选项）/ 'look'（调查）/ 'menu'（系统小菜单，如深夜、幕间）
export function choose(options, { title = '', done = [], kind = '' } = {}) {
  return new Promise(res => {
    const box = $('#choices');
    box.className = kind ? 'k-' + kind : '';
    box.innerHTML = (title ? `<div class="ch-title"><span>${esc(title)}</span></div>` : '') +
      options.map((o, i) => `<button data-i="${i}" class="${done.includes(i) ? 'done' : ''}" style="--i:${i}"><i class="ch-mark">${kind === 'look' ? icon(done.includes(i) ? 'check' : 'search') : ''}</i><span>${esc(o)}</span></button>`).join('');
    sfx('pop');
    box.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      e.stopPropagation();
      box.onclick = null;
      const i = +b.dataset.i;
      logLine('▶', options[i]);
      sfx('select');
      b.classList.add('pick'); box.classList.add('picked');
      setTimeout(() => { box.classList.add('hidden'); res(i); }, UI.fast ? 0 : 340);
    };
  });
}

// ───────── 标题卡 / CG / 提示 / 特效 ─────────
export async function card(c1, c2, c3 = '') {
  const el = $('#card');
  el.innerHTML = `<div class="card-in"><div class="c-orn"><i></i>${icon('heart')}<i></i></div><div class="c1">${esc(c1)}</div><div class="c2">${[...String(c2)].map((ch, i) => `<span style="--i:${i}">${esc(ch)}</span>`).join('')}</div><div class="c3">${esc(c3)}</div><div class="c-orn b"><i></i>${icon('heart')}<i></i></div></div>`;
  el.classList.remove('hidden', 'out');
  sfx('chime');
  if (UI.fast) await sleep(220);
  else await new Promise(res => { let at = null; const go = () => { clearTimeout(at); el.onclick = null; res(); }; el.onclick = go; if (UI.auto) at = setTimeout(go, 2600); });
  el.classList.add('out');
  await sleep(UI.fast ? 30 : 320);
  el.classList.add('hidden'); el.onclick = null;
}
// 终章的「年度营业报告」（ch14 结尾）：@report open 报告出现、三对算完、「正在结束营业」；
// @report plus 小桃把结算改掉（多一对：老板 × 桃音）；@report plus partner＝搭档结局的版本；@report off 收起。
// 报告浮在对话框上面那一块，中间的对白照常走对话框。
export async function report(cmd, { pairs = [], me = '', partner = false } = {}) {
  let el = $('#report');
  if (cmd === 'off') { if (el) { el.classList.add('out'); await sleep(UI.fast ? 20 : 320); el.remove(); } return; }
  const tap = ms => UI.fast ? sleep(30) : new Promise(res => {
    let at = null;
    const go = e => { e?.stopPropagation(); clearTimeout(at); el.onclick = null; el.classList.remove('wait'); res(); };
    el.classList.add('wait'); el.onclick = go; if (UI.auto) at = setTimeout(go, ms);
  });
  if (cmd === 'open' || !el) {
    el?.remove();
    el = document.createElement('div'); el.id = 'report';
    el.innerHTML = `<div class="rp-paper">
      <div class="rp-k">心动补习班</div><h2>年度营业报告</h2><div class="rp-rule"><i></i>${icon('heart')}<i></i></div>
      <div class="rp-lab">成功结缘</div>
      <div class="rp-num"><b class="n0">${pairs.length}</b><b class="n1"></b><span>对</span></div>
      <div class="rp-hearts">${pairs.map((_, i) => `<i style="--i:${i}">${icon('heart')}</i>`).join('')}</div>
      <ul class="rp-list">${pairs.map(([a, b], i) => `<li style="--i:${i}">${esc(a)} × ${esc(b)}</li>`).join('')}</ul>
      <div class="rp-extra"></div>
      <div class="rp-status"><span>正在结束营业</span><em><i>.</i><i>.</i><i>.</i></em></div>
    </div>`;
    $('#stage').appendChild(el);
    hideDialog();
    if (cmd === 'open') {
      sfx('paper');
      if (!UI.fast) for (let i = 0; i < pairs.length; i++) { await sleep(520); sfx('pop'); }
      await sleep(UI.fast ? 20 : 700);
      el.classList.add('closing');
      await tap(3200);
      return;
    }
  }
  // plus：结算被改
  const paper = el.querySelector('.rp-paper');
  el.classList.add('closing', 'fixed');
  if (!partner) {
    el.querySelector('.n0').classList.add('cut');
    el.querySelector('.n1').textContent = pairs.length + 1;
    el.querySelector('.rp-hearts').insertAdjacentHTML('beforeend', `<i class="plus">${icon('heart')}</i>`);
  }
  el.querySelector('.rp-extra').innerHTML = `<div class="rp-me">${partner ? '<small>最佳搭档</small>' : ''}<b>${esc(me)}</b>${partner ? '<span>&amp;</span>' : icon('heart')}<b>桃音</b></div>
    <div class="rp-stamp"><small>特殊成就</small>${partner ? '搭档合同自动续约' : '爱神也脱单啦！'}</div>`;
  el.querySelector('.rp-status').innerHTML = '<span>结算已修改　经办人：桃音</span>';
  paper.insertAdjacentHTML('beforeend', `<div class="rp-tao">${avatar('taoyin')}</div>`);
  sfx('heart');
  await sleep(UI.fast ? 20 : 1500);
}
// 剧情 CG（codex/美术/剧情CG，941×1672 竖图）。text＝游戏叠在卡片、信纸上的字：at 是字块中心（占原图的百分比），w 是宽度，rot 是倾斜角
const C = k => `assets/cg/${k}.webp`;
const CG = {
  '神圣降临': { img: C('descend') },
  '七夕约定': { img: C('qixi_pact') },
  '命运的相遇': { img: C('fated_meeting') },
  '奶奶的特别企划': { img: C('grandma_plan'), text: '恋爱补习班\n十位会员，七夕之前，\n促成三对。', at: [44, 52.500], w: 50, rot: -7 },
  '首次集体午餐': { img: C('first_lunch') },
  '圣诞贺卡': { img: C('christmas_card'), text: '圣诞快乐，\n我最靠谱的\n搭档！', at: [66, 50], w: 34, rot: -1, cls: 'crayon' },
  '神界代理人': { img: C('arcade_plush') },
  '第一次人形': { img: C('first_human') },
  '第一次人形・便利店': { img: C('first_human_konbini') },
  '最大的布丁，加焦糖': { img: C('pudding') },
  '奶奶的信': { img: C('grandma_letter'), text: '谢谢你照顾这家小店，\n也谢谢你照顾\n那个不懂恋爱的小爱神。', at: [57, 52], w: 52, rot: -5 },
  '第零次告白': { img: C('zeroth_confession') },
  // 第二期
  '不用变回去了': { img: C('stay_human') },
  '击掌': { img: C('highfive') },
  '橱窗里的合照': { img: C('window_photo') },
  '这一页，我想自己画': { img: C('confess_keke_xu') },
  '头发不影响对话': { img: C('confess_lu_wen') },
  '半个人的距离': { img: C('confess_shen_bai') },
  '档案照大会': { img: C('group_portraits') },
  '桌游大会': { img: C('group_boardgame') },
};
export const CG_LIST = Object.entries(CG).map(([title, c]) => ({ title, img: c.img }));
// cg-frame 和原图同比例、贴着舞台高度居中，叠字的百分比坐标才对得上
const frame = inner => `<div class="cg-frame">${inner}</div>`;
export async function showCg(title, desc) {
  const el = $('#cg'), c = CG[title];
  el.classList.remove('prop', 'photo', 'out');
  el.innerHTML = c ? frame(`<img class="cg-img" src="${c.img}" alt="${esc(title)}">${c.text ? `<div class="cg-text ${c.cls || ''}" style="left:${c.at[0]}%;top:${c.at[1]}%;width:${c.w}%;transform:translate(-50%,-50%) rotate(${c.rot || 0}deg)">${esc(c.text)}</div>` : ''}`)
    : `<div class="cg-ph"><b>CG・${esc(title)}</b>${esc(desc || '')}<br><small>（CG 待补，见 docs/美术需求_第二期.md）</small></div>`;
  el.classList.remove('hidden');
  if (c) markSeen('cg', title);
  G.view.cg = title;
}
// 合影：底图＋没脱单的会员（后排）＋情侣（前排挨着站）＋男主和小桃，最后盖透明相框。按当前存档的实际配对排
export function showPhoto({ couples = [], singles = [], caption = '', tao = 'ghost' }) {
  const el = $('#cg');
  const art = (id, form) => id === 'player' ? CAST.player.art : id === 'taoyin' ? (CAST.taoyin.art[tao] || CAST.taoyin.art.ghost) : (CAST[id]['art_' + form] || CAST[id].art);
  const row = (ids, cls, form, m) => ids.map((id, i) => `<img class="ph-${cls}" style="left:${ids.length > 1 ? m + (100 - 2 * m) * i / (ids.length - 1) : 50}%;z-index:${(cls === 'front' ? 30 : 10) - Math.round(Math.abs(i - (ids.length - 1) / 2))};--i:${i}" src="${art(id, form)}" alt="">`).join('');
  const front = couples.flatMap(([a, b]) => [a, b]);
  const back = [...singles]; back.splice(Math.ceil(back.length / 2), 0, 'player');
  el.classList.remove('prop', 'out'); el.classList.add('photo');
  el.innerHTML = frame(`<img class="cg-img" src="${C('family_photo_bg')}" alt="">${row(back, 'back', '', back.length > 3 ? 16 : 26)}${row(front, 'front', 'shy', 17)}<img class="ph-tao" src="${art('taoyin')}" alt=""><img class="ph-frame" src="${C('family_photo_frame')}" alt=""><div class="ph-cap">${esc(caption)}</div>`);
  el.classList.remove('hidden');
  sfx('shutter');
}
export function hideCg() {
  const el = $('#cg'); G.view.cg = '';
  if (el.classList.contains('hidden')) return;
  if (UI.fast) return el.classList.add('hidden');
  el.classList.add('out'); setTimeout(() => { el.classList.add('hidden'); el.classList.remove('out'); }, 420);
}
// 文字卡（@paper）：便签、手机草稿、表格、拍立得、菜单。点击收起
// 拍立得里的小照片：标题 → 图片（assets/paper/）。没有登记的仍然是「相机图标＋文字」
const PHOTO = { '刚才那张': 'lu_yang_box', '雨天・咖啡馆': 'rain_cafe', '速写・旧街': 'old_street_sketch' };
// @paper phone：一张聊天截图。对方的话在左（白气泡），手机主人的话在右（绿气泡），时间和「未读」居中。
// 写法不变：标题|第一条/第二条…。标题带「聊天记录」时每条可以写「名字：内容」，标题里的那个人在左边；
// 其余按标题判断整屏是收到的（「X的回复」「陆阳 14:02」「…通知」）还是发出去的（「发给X」「草稿」「A → B」）。
const idOfName = n => Object.keys(CAST).find(k => CAST[k].name === n) || null;
const wxAvatar = name => { const id = idOfName(name), c = id && CAST[id]; return c && c.art ? `<i class="wx-av" style="background-image:url(${thumbOf(id)});--c:${c.color}"></i>` : `<i class="wx-av no">${esc((name || '')[0] || '')}</i>`; };
function phoneShot(title, body) {
  const rows = String(body || '').split('/').map(x => x.trim()).filter(Boolean);
  const chat = /聊天记录/.test(title), other = (/和(.+?)的聊天记录/.exec(title) || [])[1] || '';
  const tm = /^((?:凌晨|早上|上午|中午|下午|傍晚|晚上|深夜)?\s*\d{1,2}[:：]\d{2})[\s　]+(.+)$/;
  const from = (/^(.+?)\s*→/.exec(title) || /^(.+?)的草稿/.exec(title) || [])[1] || G.flags.M || '';     // 发出去的：谁的手机
  const head = (/^(.+?)[・·]/.exec(title) || [])[1];   // 「许知远・后续」这种：点前面是会员名，就是对方发来的
  const got = (/^(.+?)的回复/.exec(title) || /^(\S+?)\s+\d{1,2}[:：]\d{2}$/.exec(title) || [])[1] || (idOfName(title) ? title : '') || (idOfName(head) ? head : '');   // 收到的：谁发来的
  const inbound = !chat && (!!got || /通知|列表|链接|公告/.test(title));
  let first = null;
  const html = rows.map(r => {
    let out = '';
    const t = tm.exec(r); if (t) { out += `<div class="wx-sys">${esc(t[1])}</div>`; r = t[2]; }
    if (/^（.*）$/.test(r)) return out + `<div class="wx-sys">${esc(r.replace(/^[（(]|[）)]$/g, ''))}</div>`;
    let who = '', left = inbound;
    if (chat) { const m = /^([^：:，。！？\s]{1,8})[：:]\s*(.+)$/.exec(r); if (m) { who = m[1]; r = m[2]; first ??= who; left = other ? who === other : who === first; } }
    else who = left ? got : from;
    return out + `<div class="wx-row ${left ? 'l' : 'r'}">${wxAvatar(who)}<div class="wx-b">${esc(r)}</div></div>`;
  }).join('');
  return `<div class="pp-bar"><i></i><b>${esc(title)}</b><u>···</u></div><div class="pp-body">${html}</div><div class="pp-input"><em></em><span></span><em></em><em></em></div>`;
}
export function paper(style, title, body) {
  if (UI.fast) return sleep(60);
  return new Promise(res => {
    const el = document.createElement('div');
    el.className = 'paper-ov';
    const lines = esc(body || '').split('/').map(s => s.trim()).join('<br>');
    const inner = {
      phone: phoneShot(title, body),
      photo: PHOTO[title] ? `<div class="pp-pic has-img"><img src="assets/paper/${PHOTO[title]}.webp" alt=""></div><div class="pp-cap">${esc(title)}</div><div class="pp-desc">${lines}</div>`
        : `<div class="pp-pic">${icon('camera')}<span>${lines}</span></div><div class="pp-cap">${esc(title)}</div>`,
      form: `<div class="pp-head">${esc(title)}</div><div class="pp-lines">${lines}</div><div class="pp-stamp">心动<br>补习班</div>`,
      menu: `<div class="pp-head">${icon('heart')}<span>${esc(title)}</span>${icon('heart')}</div><div class="pp-lines">${lines}</div>`,
    }[style] || `<div class="pp-tape"></div><div class="pp-head">${esc(title)}</div><div class="pp-lines">${lines}</div>`;
    el.innerHTML = `<div class="paper p-${['phone', 'photo', 'form', 'menu'].includes(style) ? style : 'note'}">${inner}</div><div class="ov-tap">点击收起</div>`;
    $('#stage').appendChild(el);
    sfx(style === 'photo' ? 'shutter' : style === 'phone' ? 'phone' : 'paper');
    logLine(title ? `〔${title}〕` : '', String(body || '').replace(/\s*\/\s*/g, ' '));
    const t0 = performance.now(); let at = null;
    const close = e => { e?.stopPropagation(); if (performance.now() - t0 < 350) return; clearTimeout(at); el.classList.add('out'); setTimeout(() => { el.remove(); res(); }, 240); };
    el.onclick = close;
    if (UI.auto) at = setTimeout(close, 2600 + [...String(body)].length * 60);
  });
}
export function toast(text, kind = '') {
  const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = text;
  $('#toasts').appendChild(el); setTimeout(() => el.remove(), 3200);
  while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
}
export async function fx(kind) {
  const w = $('#world'), f = $('#fx');
  const ms = n => UI.fast ? 50 : n;
  if (kind === 'shake') { sfx('shake'); if (SET.reduce) return; w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake'); return; }
  if (kind === 'flash' || kind === 'white') { f.className = 'white'; await sleep(ms(380)); f.className = ''; return; }
  if (kind === 'black') { f.className = 'black'; await sleep(ms(620)); f.className = ''; return; }
  if (kind === 'fadeout') { f.className = 'black'; await sleep(ms(520)); return; }
  if (kind === 'fadein') { f.className = ''; await sleep(ms(420)); return; }
  if (kind === 'pulse' || kind === 'heartbeat') { sfx('heart'); f.className = 'pulse'; await sleep(ms(700)); f.className = ''; return; }
  if (kind === 'pink') { f.className = 'pink'; await sleep(ms(520)); f.className = ''; return; }
}

// ───────── 头像 ─────────
// 头像和半身卡用小图（assets/thumb，320 宽，每张 20–40KB），不用等整张立绘；开场就预加载好
export const thumbOf = id => `assets/thumb/${id}.webp`;
export function preloadThumbs() { for (const id of Object.keys(CAST)) if (id !== 'grandma') { const im = new Image(); im.src = id === 'taoyin' ? CAST.taoyin.art.q : thumbOf(id); } }
export function avatar(id, extra = '') {
  if (id === 'player') return `<div class="avatar face" style="--c:#6b7a8f;background-image:url(${thumbOf('player')});background-size:230%;background-position:50% 9%" ${extra}></div>`;
  const c = CAST[id]; if (!c) return `<div class="avatar noart" style="--c:#aaa" data-n="?"></div>`;
  const art = id === 'taoyin' ? c.art.q : c.art && thumbOf(id);
  return art
    ? `<div class="avatar${id === 'taoyin' ? ' face' : ''}" style="--c:${c.color};background-image:url(${art})" ${extra}></div>`
    : `<div class="avatar noart" style="--c:${c.color}" data-n="${esc(c.name[0])}" ${extra}></div>`;
}

// ───────── 面板（系统菜单、存读档、设置、记录、鉴赏都用它） ─────────
export function panel(html, cls = '') { const p = $('#panel'); p.className = cls; p.innerHTML = html; p.scrollTop = 0; return p; }
export function closePanel() { $('#panel').className = 'hidden'; $('#panel').innerHTML = ''; }
export const phead = (title, en = '') => `<header class="p-head"><div><small>${esc(en)}</small><h2>${esc(title)}</h2></div><button class="p-close" data-close>${icon('close')}</button></header>`;

// ───────── 聊天浮层（AI 对话用） ─────────
// opts: { title, rounds, quick:[...] | () => [...], onSend(text, history) → Promise<{text, from, note}>, intro:[{from,text}] }
// 会员联络：微信式的聊天窗口（左白右绿）。say＝气泡（数组＝连发）；sys＝灰字提示；note＝小桃的批注；
// ask＝轮到老板说（快捷话题／自己打字／收起）；choose＝底部选项；drafts＝会员贴过来的三条草稿；shot＝ta 转过来的、和别人的聊天截图
export function wxChat(id) {
  const autoWas = UI.auto; if (autoWas) setAuto(false);
  const wrap = document.createElement('div');
  wrap.className = 'wxc';
  wrap.innerHTML = `<div class="wxc-in"><div class="pp-bar"><i></i><b>${esc(CAST[id].name)}</b><u class="wxc-left"></u></div><div class="pp-body"></div><div class="wxc-foot"></div></div>`;
  $('#stage').appendChild(wrap);
  const history = [];
  const body = wrap.querySelector('.pp-body'), foot = wrap.querySelector('.wxc-foot');
  const av = who => `<i class="wx-av" style="background-image:url(${thumbOf(who)});--c:${CAST[who].color}"></i>`;
  const down = () => { body.scrollTop = 1e6; };
  const wait = ms => sleep(UI.fast ? 15 : ms);
  const put = html => { body.insertAdjacentHTML('beforeend', html); down(); };
  const nameOf = who => who === 'player' ? G.playerName : CAST[who].name;
  const api = {
    async say(text, { me = false, from = id } = {}) {
      const who = me ? 'player' : from;
      for (const t of [].concat(text)) {
        if (!me && !UI.fast) { put(`<div class="wx-row l wxc-typing">${av(who)}<div class="wx-b"><i></i><i></i><i></i></div></div>`); await wait(360 + Math.min(700, t.length * 26)); body.querySelector('.wxc-typing')?.remove(); }
        put(`<div class="wx-row ${me ? 'r' : 'l'} in">${av(who)}<div class="wx-b">${esc(t)}</div></div>`);
        history.push({ from: who, text: t });
        logLine(nameOf(who), t, who);
        if (!UI.fast) sfx(me ? 'select' : 'pop');
        await wait(me ? 300 : 420);
      }
    },
    sys(text) { put(`<div class="wx-sys in">${esc(text)}</div>`); },
    async note(text) { await wait(260); put(`<div class="wxc-note in">${avatar('taoyin')}<span><b>小桃</b>${esc(text)}</span></div>`); logLine('小桃', text, 'taoyin'); if (!UI.fast) sfx('chime'); await wait(300); },
    async shot(title, rows) {
      if (!UI.fast) { put(`<div class="wx-row l wxc-typing">${av(id)}<div class="wx-b"><i></i><i></i><i></i></div></div>`); await wait(900); body.querySelector('.wxc-typing')?.remove(); }
      put(`<div class="wx-row l in">${av(id)}<div class="wx-b wxc-shot"><em>${esc(title)}</em>${rows.map(r => `<div class="wx-row ${r.me ? 'r' : 'l'}">${av(r.from)}<div class="wx-b">${esc(r.text)}</div></div>`).join('')}</div></div>`);
      rows.forEach(r => logLine(nameOf(r.from), r.text, r.from));
      if (!UI.fast) sfx('phone');
      await wait(700);
    },
    choose(list, { fast = 0, title = '' } = {}) {
      return new Promise(res => {
        if (UI.fast) return res(Math.min(fast, list.length - 1));
        foot.innerHTML = (title ? `<small>${esc(title)}</small>` : '') + list.map((o, i) => `<button class="wxc-opt" data-i="${i}" style="--i:${i}">${esc(o)}</button>`).join('');
        down();
        foot.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; foot.onclick = null; foot.innerHTML = ''; sfx('select'); res(+b.dataset.i); };
      });
    },
    // list：[{ name, icon, text, mark }]，mark＝1 心动 / 0 一般 / -1 踩雷（已经知道对方口味时才有）
    drafts(list, { fast = 0, title = '' } = {}) {
      return new Promise(res => {
        if (UI.fast) return res(Math.min(fast, list.length - 1));
        const MARK = { 1: '对方吃这套', 0: '对方一般', '-1': '对方的雷点' };
        foot.innerHTML = (title ? `<small>${esc(title)}</small>` : '') + list.map((d, i) => `<button class="wxc-draft ${d.mark != null ? 'm' + d.mark : ''}" data-i="${i}" style="--i:${i}"><span class="wd-tag">${d.icon} ${esc(d.name)}${d.mark != null ? `<em>${MARK[d.mark]}</em>` : ''}</span><span class="wd-text">${esc(d.text)}</span></button>`).join('');
        down();
        foot.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; foot.onclick = null; foot.innerHTML = ''; sfx('select'); res(+b.dataset.i); };
      });
    },
    history,
    typing(on) { body.querySelector('.wxc-typing')?.remove(); if (on && !UI.fast) put(`<div class="wx-row l wxc-typing">${av(id)}<div class="wx-b"><i></i><i></i><i></i></div></div>`); },
    // 轮到老板说话：快捷话题（chips）、自己打字，或者收起手机。返回 { chip: i } / { text } / { end: true }
    ask({ chips = [], left = 0, fast = null, hint = '' } = {}) {
      wrap.querySelector('.wxc-left').textContent = left > 0 ? `还能说 ${left} 句` : '';
      return new Promise(res => {
        if (UI.fast) return res(fast != null && chips.length ? { chip: Math.min(fast, chips.length - 1) } : { end: true });
        foot.innerHTML = `${hint ? `<small>${esc(hint)}</small>` : ''}<div class="wxc-chips">${chips.map((o, i) => `<button data-i="${i}" style="--i:${i}">${esc(o)}</button>`).join('')}</div>
          <div class="wxc-input"><input maxlength="60" placeholder="自己说一句……"><button class="wxc-send">发送</button></div><button class="wxc-end">收起手机</button>`;
        down();
        const input = foot.querySelector('input');
        const done = r => { foot.onclick = null; foot.innerHTML = ''; res(r); };
        const send = () => { const t = input.value.trim(); if (t) { sfx('select'); done({ text: t }); } };
        input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') send(); };
        foot.onclick = e => {
          const b = e.target.closest('[data-i]');
          if (b) { sfx('select'); return done({ chip: +b.dataset.i }); }
          if (e.target.closest('.wxc-send')) return send();
          if (e.target.closest('.wxc-end')) return done({ end: true });
        };
      });
    },
    async close(label = '收起手机') {
      wrap.querySelector('.wxc-left').textContent = '';
      if (label && !UI.fast) await new Promise(res => { foot.innerHTML = `<button class="wxc-opt end">${esc(label)}</button>`; down(); foot.onclick = e => { if (e.target.closest('button')) res(); }; });
      wrap.classList.add('out'); await wait(220); wrap.remove();
      if (autoWas) setAuto(true);
    },
  };
  return api;
}

export function chatOverlay(opts) {
  const autoWas = UI.auto; if (autoWas) setAuto(false);
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'chat-overlay';
    wrap.innerHTML = `<div class="co-head"><span>${esc(opts.title)}</span><span class="co-left"></span></div>
      <div class="co-knot"></div>
      <div class="co-body"><div class="msgs"></div></div>
      <div class="co-foot"><div class="quick"></div><div class="input-row"><input maxlength="80" placeholder="输入你想说的话……"><button class="btn primary small">发送</button></div>
      <div class="row spread co-end-row"><span class="muted co-hint"></span><button class="btn small co-end">结束对话</button></div></div>`;
    $('#stage').appendChild(wrap);
    const msgs = wrap.querySelector('.msgs'), input = wrap.querySelector('input'), send = wrap.querySelector('.btn.primary');
    const history = [];
    let left = opts.rounds ?? 99, busy = false;
    const upd = () => {
      wrap.querySelector('.co-left').textContent = opts.rounds ? `还能说 ${left} 句` : '';
      wrap.querySelector('.co-knot').innerHTML = opts.head ? opts.head() : '';
      if (left <= 0) { input.disabled = send.disabled = true; wrap.querySelector('.co-hint').textContent = '对话到这里啦'; }
    };
    const add = (from, text) => {
      history.push({ from, text });
      const me = from === 'player';
      msgs.insertAdjacentHTML('beforeend', `<div class="msg ${me ? 'me' : ''}">${avatar(from)}<div><div class="who">${esc(me ? G.playerName : CAST[from]?.name || from)}</div><div class="bubble">${esc(text)}</div></div></div>`);
      wrap.querySelector('.co-body').scrollTop = 1e6;
      logLine(me ? G.playerName : CAST[from]?.name || from, text, from);
      if (!me) sfx('phone');
    };
    (opts.intro || []).forEach(m => add(m.from, m.text));
    const quick = wrap.querySelector('.quick');
    const renderQuick = () => { const q = typeof opts.quick === 'function' ? opts.quick() : opts.quick; quick.innerHTML = left > 0 ? (q || []).map(x => `<button>${esc(x)}</button>`).join('') : ''; };
    renderQuick();
    const doSend = async text => {
      text = text.trim(); if (!text || busy || left <= 0) return;
      busy = true; input.value = ''; add('player', text); left--; upd();
      const typing = document.createElement('div'); typing.className = 'typing'; typing.innerHTML = '<i></i><i></i><i></i>'; msgs.appendChild(typing);
      wrap.querySelector('.co-body').scrollTop = 1e6;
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
    const finish = () => { wrap.remove(); if (autoWas) setAuto(true); resolve(history); };
    wrap.querySelector('.co-end').onclick = finish;
    wrap.onclick = e => e.stopPropagation();
    upd();
  });
}

// ───────── 营业日界面：底部抽屉、半身像、咨询框、会员登场卡 ─────────
// 抽屉（营业日的所有面板都用它）：cls 决定样式；返回元素。点外面不会关
// 教学引导：steps = [[选择器, 说明(可含 <b>)], …]。依次把亮光打在 root 里的元素上，小桃在旁边讲；没找到的元素跳过
export function coach(root, steps) {
  steps = steps.filter(([sel]) => root.querySelector(sel));
  if (!steps.length) return Promise.resolve();
  return new Promise(done => {
    const stage = $('#stage');
    const ov = document.createElement('div');
    ov.className = 'coach';
    ov.innerHTML = `<div class="coach-hole"></div><div class="coach-tip">${avatar('taoyin')}<div class="ct-body"><p></p><div class="ct-foot"><button class="ct-skip">跳过</button><button class="btn primary small ct-next"></button></div></div></div>`;
    stage.appendChild(ov);
    const hole = ov.querySelector('.coach-hole'), tip = ov.querySelector('.coach-tip');
    let i = -1, busy = false, shownAt = 0;
    const end = () => { ov.classList.add('out'); setTimeout(() => ov.remove(), 220); done(); };
    const show = async () => {
      i++; if (i >= steps.length) return end();
      busy = true;
      const [sel, text] = steps[i], t = root.querySelector(sel);
      t.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await sleep(380);
      const sr = stage.getBoundingClientRect(), r = t.getBoundingClientRect(), pad = 6;
      const box = { x: r.left - sr.left - pad, y: r.top - sr.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
      Object.assign(hole.style, { left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px' });
      tip.querySelector('p').innerHTML = text;
      tip.querySelector('.ct-next').textContent = i === steps.length - 1 ? '知道了！' : `下一步 ${i + 1}/${steps.length}`;
      tip.querySelector('.ct-skip').style.visibility = i === steps.length - 1 ? 'hidden' : '';
      const below = box.y + box.h / 2 < sr.height / 2;
      tip.classList.toggle('below', below);
      tip.style.top = below ? (box.y + box.h + 12) + 'px' : '';
      tip.style.bottom = below ? '' : (sr.height - box.y + 12) + 'px';
      tip.classList.remove('pop'); void tip.offsetWidth; tip.classList.add('pop');
      busy = false; shownAt = Date.now();
    };
    ov.onclick = e => {
      e.stopPropagation();
      if (e.target.closest('.ct-skip')) { sfx('click'); return end(); }
      if (busy || Date.now() - shownAt < 500) return;   // 刚出来的半秒内不算：防止连点直接跳过
      sfx('click'); show();
    };
    show();
  });
}
export function sheet(html, cls = '') {
  const old = document.querySelector('#sheet');
  const el = document.createElement('div');
  el.id = 'sheet'; el.className = 'sheet ' + cls + (old && old.className.includes(cls.split(' ')[0] || '~') ? ' still' : '');
  el.innerHTML = html;
  el.addEventListener('click', e => { e.stopPropagation(); if (e.target.closest('button:not(:disabled)')) sfx('click'); });
  if (old) { const y = old.scrollTop; old.remove(); $('#stage').appendChild(el); el.scrollTop = y; } else $('#stage').appendChild(el);
  return el;
}
export function closeSheet() { document.querySelector('#sheet')?.remove(); }
// 半身像（用立绘裁）
export function bust(id, form = '') {
  const c = CAST[id]; if (!c) return '';
  const art = id === 'taoyin' ? c.art.q : (c['art_' + form] || thumbOf(id));
  return `<div class="bust" style="--c:${c.color};background-image:url(${art})"></div>`;
}
// ───────── 心结（障碍）的可视化 ─────────
// 心结条：绳结＋名字（没看清＝？？？）＋松动进度（告白线有一道刻度）＋状态。name:true＝强制显示名字；from＝进度条从旧值起（给动画用）
export function knotStrip(id, i, { name = null, from = null, who = true } = {}) {
  const m = G.sim.members[id], c = CAST[id], o = c.obstacles[i], v = m.obst[i], st = knotState(v);
  const known = name ?? m.revealed.obst.includes(i);
  return `<div class="knot s${st}" style="--c:${c.color}"><i class="kn-ic">${icon('knot')}</i>
    <div class="kn-main"><div class="kn-name"><small>${who ? esc(c.name) + '的' : ''}心结${o.key ? '・关键' : ''}</small><b>${known ? esc(o.t) : '？？？<u>还没看清</u>'}</b></div>
    <div class="kn-bar"><i style="width:${from ?? v}%"></i><u style="left:${TUNING.confess.growth}%"></u></div></div><em>${KNOT[st]}</em></div>`;
}
// 疏导结果：心结条从旧值涨到新值。不挡操作、自己收；松过告白线的那一下多停一会儿
export function knotResult({ id, obst, from, to, grade, blessed = false }) {
  if (UI.fast) return;
  const s0 = knotState(from), s1 = knotState(to), up = s1 > s0 && s1 >= 2;
  const head = { good: '说中了', half: '沾到边了', bad: '没说到点上', skip: '交给ta自己想' }[grade] || '';
  document.querySelector('.knot-fx')?.remove();
  const el = document.createElement('div');
  el.className = `knot-fx g-${grade}${up ? ' up' : ''}`;
  el.innerHTML = `<div class="kf-head"><b>${icon(grade === 'bad' ? 'close' : grade === 'skip' ? 'next' : 'check')}${head}</b>${to > from ? `<span>心结松动 <em>+${to - from}</em>${blessed ? '・心动祝福' : ''}</span>` : '<span>心结没动。不过，记住了ta的反应</span>'}</div>
    ${knotStrip(id, obst, { name: true, from })}
    ${up ? `<div class="kf-up">${icon('bless')}${s1 === 3 ? '这个结，解开了' : '这个结松开了。够ta自己迈出一步'}</div>` : ''}`;
  $('#stage').appendChild(el);
  setTimeout(() => { const b = el.querySelector('.kn-bar i'); if (b) b.style.width = to + '%'; }, 380);
  if (up) setTimeout(() => sfx('success'), 700);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 340); }, up ? 3600 : 2700);
}
// 红线透视的子画面：会员半身＋胸口一条打着结的红线，下面一条条列出「看见的东西」。点「看清了」收起
// thread：红线朝向；knots：要亮出来的心结序号；clue：小桃的解读；finds：[{ icon, label, text }]；cut：会让红线绷紧的那句话
export function sightPanel({ id, thread = '', knots = [], clue = '', finds = [], cut = '' }) {
  if (UI.fast) return Promise.resolve();
  const autoWas = UI.auto; if (autoWas) setAuto(false);
  const c = CAST[id];
  return new Promise(res => {
    const el = document.createElement('div');
    el.className = 'sight'; el.style.setProperty('--c', c.color);
    let k = 0; const d = () => `style="--d:${(0.55 + 0.22 * k++).toFixed(2)}s"`;
    el.innerHTML = `<div class="sg-top"><small>RED THREAD SIGHT</small><b>${icon('eye')}红线透视</b></div>
      <div class="sg-view"><div class="sg-art" style="background-image:url(${c.art})"></div>
        <svg class="sg-thread" viewBox="0 0 100 40" preserveAspectRatio="none"><path d="M-2 24C12 15 26 29 40 21c4-2.500 8-9 13-5.500 4.500 3.200-.500 10-5 6.500-4-3.200 3-9.500 9-4.500 11 9 26-6 45 2"/></svg>
        <i class="sg-knot"></i><div class="sg-scan"></div><div class="sg-name">${esc(c.name)}<small>${esc(c.type || '')}</small></div></div>
      <div class="sg-panel">
        ${thread ? `<div class="sg-row" ${d()}><i>${icon('thread')}</i><div><small>红线</small>${esc(thread)}</div></div>` : ''}
        ${knots.map(i => `<div class="sg-k" ${d()}>${knotStrip(id, i, { name: true, who: false })}</div>`).join('')}
        ${clue ? `<div class="tao-say sg-tao" ${d()}><div class="avatar face" style="background-image:url(${CAST.taoyin.art.q})"></div><div class="bubble">${esc(clue)}</div></div>` : ''}
        ${finds.map(f => `<div class="sg-row new" ${d()}><i>${icon(f.icon || 'star')}</i><div><small>${esc(f.label)}</small>${esc(f.text)}</div></div>`).join('')}
        ${cut ? `<div class="sg-row cut" ${d()}><i>${icon('close')}</i><div><small>这句话，会让红线绷紧</small>${esc(cut)}</div></div>` : ''}
        <button class="btn primary sg-ok" ${d()}>看清了</button>
      </div>`;
    $('#stage').appendChild(el);
    sfx('magic');
    const t0 = performance.now();
    el.onclick = e => {
      e.stopPropagation();
      if (!e.target.closest('.sg-ok') && performance.now() - t0 < 1600) return;
      if (!e.target.closest('.sg-ok') && e.target.closest('.sg-panel')) return;
      sfx('click'); el.classList.add('out'); setTimeout(() => { el.remove(); if (autoWas) setAuto(true); res(); }, 260);
    };
  });
}

// 用一次红线透视（营业画面的神术／红线图／剧本 @perceive 共用）：扣神力 → 过场 → 透视子画面。
// 每次都能看见三样：红线朝向、ta 眼下最紧的心结（顺便记进档案）、一条新的喜好
export async function sightUse(id, { free = false } = {}) {
  const s = G.sim, m = s.members[id], c = CAST[id];
  const r = perceive(s, id, free);
  if (!r.ok) { toast('神力不够了'); return r; }
  const p = bestPartner(s, id), lv = p ? feelingLevel(s, id, p) : 'low';
  if (p && lv !== 'low') { const k = coupleKey(id, p), l = (G.flags.known_pairs || '').split(',').filter(Boolean); if (!l.includes(k)) { l.push(k); G.flags.known_pairs = l.join(','); } }
  const thread = p && lv !== 'low' ? `${lv === 'high' ? '明显朝着' : '有一点点偏向'}${CAST[p].name}。${lv === 'high' ? '这不是猜的，是看见的。' : '还只是「在意」，别当成定论。'}` : '还垂着，没有朝向谁。';
  const k = mainKnot(s, id);
  if (!m.revealed.obst.includes(k)) m.revealed.obst.push(k);
  const T = r.tactic && TACTICS[r.tactic], finds = [];
  if (r.kind === 'love') finds.push({ icon: 'heart', label: `新看见・吃这一套「${T.name}」`, text: TASTE_WHY[id].love });
  else if (r.kind === 'mine') finds.push({ icon: 'bolt', label: `新看见・别这样「${T.name}」`, text: TASTE_WHY[id].mine });
  else if (r.kind === 'like') finds.push({ icon: 'home', label: '新看见・喜欢去的地方', text: likedVenues(id).map(v => VENUES[v].name).join('、') });
  else if (r.kind === 'rule') finds.push({ icon: 'star', label: '新看见・小脾气', text: r.text });
  else if (r.kind === 'obst') finds.push({ icon: 'knot', label: '新看见・另一个心结', text: r.text });
  const st = knotState(m.obst[k]);
  const clue = st >= 2 ? `这个结已经${KNOT[st]}啦。剩下的，看ta自己敢不敢。` : `这个结还${KNOT[st]}。约谈的时候往这儿说，比如：「${c.obstacles[k].a}」`;
  const { skillCutin } = await import('./fx.js');
  const { refreshHud } = await import('./hud.js'); refreshHud();
  await skillCutin({ name: '红线透视', sub: 'RED THREAD SIGHT', face: CAST.taoyin.art.q, tone: 'pink', fast: UI.fast });
  await sightPanel({ id, thread, knots: [k], clue, finds });
  return r;
}

// 咨询框（V0.9）：三个写好的建议（乱序）＋自由输入＋交给他自己。顶上是这次要疏导的心结。
// 日常神术嵌在框里：红线透视（✦1：打开透视子画面，看清心结、听小桃解读，并排掉最糟的一句）、心动祝福（✦2，这次咨询更听得进去）
// 返回 { kind:'opt', i } / { kind:'free', text } / { kind:'skip' }
export function adviceBox({ title, who, obst = null, options, blessed, clue = '' }) {
  const autoWas = UI.auto; if (autoWas) setAuto(false);
  const fin = (res, v) => { closeSheet(); if (autoWas) setAuto(true); res(v); };
  return new Promise(res => {
    let seen = false;
    const s = G.sim, m = s.members[who], T = TUNING;
    const worst = options.findIndex(o => o.grade === 'bad');
    const can = k => s.power >= T.skill[k];
    const draw = () => {
      const el = sheet(`<div class="sh-head"><span class="sh-kicker">${icon('cup')}咨询・疏导心结</span><b>${esc(title)}</b></div>
        ${obst != null ? knotStrip(who, obst) : ''}
        ${seen ? `<div class="tao-say clue"><div class="avatar face" style="background-image:url(${CAST.taoyin.art.q})"></div><div class="bubble"><small>${icon('eye')}红线透视</small>${esc(clue)}</div></div>` : ''}
        <div class="adv-opts">${options.map((o, i) => `<button class="adv-opt ${seen && i === worst ? 'cut' : ''}" data-i="${i}" style="--i:${i}"><i>${'ABC'[i] || ''}</i><span>${esc(o.text)}${seen && i === worst ? '<small>红线会绷紧</small>' : ''}</span></button>`).join('')}</div>
        <div class="input-row"><input maxlength="60" placeholder="或者，用自己的话说……"><button class="btn primary small adv-send">说</button></div>
        <div class="sh-foot">
          <button class="skill-chip k-perceive ${seen ? 'on' : ''}" data-k="perceive" ${seen || !can('perceive') || !clue ? 'disabled' : ''}>${icon('eye')}<span>红线透视<small>${seen ? '已看清' : `神力 ${T.skill.perceive}`}</small></span></button>
          <button class="skill-chip k-bless ${blessed() ? 'on' : ''}" data-k="bless" ${blessed() || !can('bless') ? 'disabled' : ''}>${icon('bless')}<span>心动祝福<small>${blessed() ? '生效中' : `神力 ${T.skill.bless}`}</small></span></button>
          <button class="btn small ghost-btn" data-k="skip">交给${esc(CAST[who]?.name || 'ta')}自己${icon('next')}</button>
        </div>`, 'advice');
      const input = el.querySelector('input');
      const send = () => { const t = input.value.trim(); if (t) fin(res, { kind: 'free', text: t }); };
      el.querySelector('.adv-send').onclick = send;
      input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') send(); };
      el.querySelector('.adv-opts').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { sfx('select'); fin(res, { kind: 'opt', i: +b.dataset.i }); } };
      el.querySelector('.sh-foot').onclick = async e => {
        const b = e.target.closest('[data-k]'); if (!b || b.disabled) return;
        const k = b.dataset.k;
        if (k === 'skip') return fin(res, { kind: 'skip' });
        const { skillCutin } = await import('./fx.js');
        const { refreshHud } = await import('./hud.js');
        if (k === 'perceive' && spend(s, 'perceive')) {
          seen = true; m.perceived = (m.perceived || 0) + 1;
          if (obst != null && !m.revealed.obst.includes(obst)) m.revealed.obst.push(obst);
          refreshHud();
          el.classList.add('hold');
          await skillCutin({ name: '红线透视', sub: 'RED THREAD SIGHT', face: CAST.taoyin.art.q, tone: 'pink' });
          await sightPanel({ id: who, knots: obst != null ? [obst] : [], clue, cut: worst >= 0 ? options[worst].text : '' });
        }
        if (k === 'bless' && blessOn(s, who).ok) { await skillCutin({ name: '心动祝福', sub: 'HEART BLESSING', face: CAST.taoyin.art.q, tone: 'gold' }); toast(`心动祝福：${CAST[who].name}这次会认真听`); }
        refreshHud();
        draw();
      };
    };
    if (UI.fast) { if (autoWas) setAuto(true); res({ kind: 'opt', i: 0 }); return; }
    draw();
  });
}
// 会员登场卡：立绘＋档案＋小桃速评（@member 角色|速评）
export function memberCard(id, comment = '') {
  const c = CAST[id];
  if (UI.fast) return sleep(100);
  sfx('card');
  return new Promise(res => {
    const el = document.createElement('div');
    el.className = 'member-card';
    el.style.setProperty('--c', c.color);
    el.innerHTML = `<div class="mc-stripe"></div><div class="mc-big">${esc(c.name)}</div><div class="mc-art" style="background-image:url(${c.art})"></div>
      <div class="mc-info"><div class="mc-no">MEMBER FILE</div><div class="mc-name">${esc(c.name)}</div>
      <div class="mc-meta">${c.age}岁・${esc(c.job)}</div><div class="mc-type">${esc(c.type)}</div>
      <div class="mc-quote">「${esc(c.quote)}」</div>
      ${comment ? `<div class="mc-tao"><div class="avatar face" style="--c:#ff7aa8;background-image:url(${CAST.taoyin.art.q})"></div><div><b>小桃速评</b>${esc(comment)}</div></div>` : ''}
      <div class="mc-tap">点击继续</div></div>`;
    $('#stage').appendChild(el);
    const t0 = performance.now(); let at = null;
    const close = e => { e?.stopPropagation(); if (performance.now() - t0 < 500) return; clearTimeout(at); el.classList.add('out'); setTimeout(() => { el.remove(); res(); }, 260); };
    el.onclick = close;
    if (UI.auto) at = setTimeout(close, 4200);
  });
}
// 确认框：返回 true / false
export function confirmBox(text, yes = '确定', no = '取消') {
  return new Promise(res => {
    const el = document.createElement('div');
    el.className = 'confirm-ov';
    el.innerHTML = `<div class="confirm"><p>${esc(text)}</p><div class="row"><button class="btn small" data-v="0">${esc(no)}</button><button class="btn primary small" data-v="1">${esc(yes)}</button></div></div>`;
    $('#stage').appendChild(el);
    el.onclick = e => { e.stopPropagation(); const b = e.target.closest('[data-v]'); if (!b) return; sfx('click'); el.remove(); res(b.dataset.v === '1'); };
  });
}
