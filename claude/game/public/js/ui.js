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
  agency_rest_night: I('agency_rest_night'), agency_night: I('agency_night'),     // 咨询区夜景（12/4 Codex 补缺）
  room_night: I('room_night'), room_dark: I('room_night'), park_dusk: I('park_dusk'),
  // 约会地点（VENUES 的中文名）与剧本里的中文键
  '桌游店': I('boardgame'), '甜品店': I('dessert_shop'), '电玩城': I('arcade'), '公园散步': I('park'),
  '游乐园': I('amusement'), '便利店夜宵': { ...I('konbini'), drawn: ['night'] }, '咖啡馆': I('cafe'),
  '健身房': I('gym'), '展览・写生': I('exhibit'), '高级餐厅': I('fine_dining'),
  // 12/4 Codex 补缺：约会地点、日常甜品店（节日用 sweets）、告白通用底图
  gym: I('gym'), exhibit: I('exhibit'), fine_dining: I('fine_dining'), cafe: I('cafe'), dessert_shop: I('dessert_shop'), confession: I('confession'),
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
// 剧情 CG（codex/美术/剧情CG，941×1672 竖图）。text＝游戏叠在卡片、信纸上的字：at 是字块中心（占原图的百分比），w 是宽度，rot 是倾斜角
const C = k => `assets/cg/${k}.webp`;
const CG = {
  '神圣降临': { img: C('descend') },               // 第一章：玩家第一次见到桃音（B 版定稿 06_神圣降临CG/_02）
  '七夕约定': { img: C('qixi_pact') },
  '命运的相遇': { img: C('fated_meeting') },
  '奶奶的特别企划': { img: C('grandma_plan'), text: '恋爱补习班\n十位会员，七夕之前，\n促成三对。', at: [44, 52.5], w: 50, rot: -7 },
  '首次集体午餐': { img: C('first_lunch') },
  '圣诞贺卡': { img: C('christmas_card'), text: '圣诞快乐，\n我最靠谱的\n搭档！', at: [66, 50], w: 34, rot: -1, cls: 'crayon' },
  '神界代理人': { img: C('arcade_plush') },
  '第一次人形': { img: C('first_human') },           // 第七章・公园
  '第一次人形・便利店': { img: C('first_human_konbini') },   // 小桃羁绊支线
  '最大的布丁，加焦糖': { img: C('pudding') },
  '奶奶的信': { img: C('grandma_letter'), text: '谢谢你照顾这家婚介所，\n也谢谢你照顾\n那个不懂恋爱的小爱神。', at: [57, 52], w: 52, rot: -5 },
  '第零次告白': { img: C('zeroth_confession') },
};
// cg-frame 和原图同比例、贴着舞台高度居中（细长手机上左右裁掉一点），叠字的百分比坐标才对得上
const frame = inner => `<div class="cg-frame">${inner}</div>`;
export async function showCg(title, desc) {
  const el = $('#cg'), c = CG[title];
  el.classList.remove('prop', 'photo');
  el.innerHTML = c ? frame(`<img class="cg-img" src="${c.img}" alt="${esc(title)}">${c.text ? `<div class="cg-text ${c.cls || ''}" style="left:${c.at[0]}%;top:${c.at[1]}%;width:${c.w}%;transform:translate(-50%,-50%) rotate(${c.rot || 0}deg)">${esc(c.text)}</div>` : ''}`)
    : `<div class="cg-ph"><b>CG・${esc(title)}</b>${esc(desc || '')}<br><small>（CG 待补）</small></div>`;
  el.classList.remove('hidden');
}
// 第十章合影：底图＋没脱单的会员（后排）＋三对情侣（前排挨着站）＋男主和小桃，最后盖透明相框。按当前存档的实际配对排
export function showPhoto({ couples = [], singles = [], caption = '', tao = 'ghost' }) {
  const el = $('#cg');
  const art = (id, form) => id === 'player' ? CAST.player.art : id === 'taoyin' ? (CAST.taoyin.art[tao] || CAST.taoyin.art.ghost) : (CAST[id]['art_' + form] || CAST[id].art);
  const row = (ids, cls, form, m) => ids.map((id, i) => `<img class="ph-${cls}" style="left:${ids.length > 1 ? m + (100 - 2 * m) * i / (ids.length - 1) : 50}%;z-index:${(cls === 'front' ? 30 : 10) - Math.round(Math.abs(i - (ids.length - 1) / 2))}" src="${art(id, form)}" alt="">`).join('');
  const front = couples.flatMap(([a, b]) => [a, b]);   // 情侣成对站前排；老板站后排正中，不拆散任何一对
  const back = [...singles]; back.splice(Math.ceil(back.length / 2), 0, 'player');
  el.classList.remove('prop'); el.classList.add('photo');
  el.innerHTML = frame(`<img class="cg-img" src="${C('family_photo_bg')}" alt="">${row(back, 'back', '', back.length > 3 ? 16 : 26)}${row(front, 'front', 'shy', 17)}<img class="ph-tao" src="${art('taoyin')}" alt=""><img class="ph-frame" src="${C('family_photo_frame')}" alt=""><div class="ph-cap">${esc(caption)}</div>`);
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

// ───────── 12/8 营业日界面：底部抽屉、半身像、咨询框、会员登场卡 ─────────
// 抽屉（营业日的所有面板都用它）：cls 决定样式；返回元素。点外面不会关
export function sheet(html, cls = '') {
  closeSheet();
  const el = document.createElement('div');
  el.id = 'sheet'; el.className = 'sheet ' + cls;
  el.innerHTML = html;
  el.addEventListener('click', e => e.stopPropagation());
  $('#stage').appendChild(el);
  return el;
}
export function closeSheet() { document.querySelector('#sheet')?.remove(); }
// 半身像（用立绘裁）：cls＝'bust'（来访卡）/'face'（圆头像，同 avatar）
export function bust(id, form = '') {
  const c = CAST[id]; if (!c) return '';
  const art = id === 'taoyin' ? c.art.q : (c['art_' + form] || c.art);
  return `<div class="bust" style="--c:${c.color};background-image:url(${art})"></div>`;
}
const GRADE_ICON = { good: '💗', half: '💭', bad: '⚡' };
// 咨询框：三个写好的建议（乱序）＋自由输入＋交给他自己；技能（心声、祝福）在框里直接用
// 返回 { kind:'opt', i } / { kind:'free', text } / { kind:'skip' }
export function adviceBox({ title, who, options, blessed }) {
  return new Promise(res => {
    let mind = false;
    const s = G.sim;
    const draw = async () => {
      const S = await import('./sim.js');
      const T = S.TUNING, ok = k => S.skillReady(s, k) && s.power >= T.skill[k];
      const el = sheet(`<div class="sh-head"><span class="sh-kicker">💌 咨询</span><b>${esc(title)}</b></div>
        <div class="adv-opts">${options.map((o, i) => `<button class="adv-opt" data-i="${i}">${mind ? `<i class="g ${o.grade}">${GRADE_ICON[o.grade]}</i>` : ''}<span>${esc(o.text)}</span></button>`).join('')}</div>
        <div class="input-row"><input maxlength="60" placeholder="✏️ 或者，用自己的话说……"><button class="btn primary small adv-send">说</button></div>
        <div class="sh-foot">
          <button class="skill-chip ${mind ? 'on' : ''}" data-k="mind" ${mind || !ok('mind') ? 'disabled' : ''}>💭 心声<small>${S.skillReady(s, 'mind') ? `✦${T.skill.mind}` : `羁绊${T.skillBond.mind}解锁`}</small></button>
          <button class="skill-chip ${blessed() ? 'on' : ''}" data-k="bless" ${blessed() || !ok('bless') ? 'disabled' : ''}>✨ 祝福<small>${blessed() ? '生效中' : `✦${T.skill.bless}`}</small></button>
          <button class="btn small ghost-btn" data-k="skip">交给${esc(CAST[who]?.name || 'ta')}自己 ▶</button>
        </div>`, 'advice');
      const input = el.querySelector('input');
      const send = () => { const t = input.value.trim(); if (t) { closeSheet(); res({ kind: 'free', text: t }); } };
      el.querySelector('.adv-send').onclick = send;
      input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') send(); };
      el.querySelector('.adv-opts').onclick = e => { const b = e.target.closest('[data-i]'); if (b) { closeSheet(); res({ kind: 'opt', i: +b.dataset.i }); } };
      el.querySelector('.sh-foot').onclick = async e => {
        const b = e.target.closest('[data-k]'); if (!b || b.disabled) return;
        const k = b.dataset.k;
        if (k === 'skip') { closeSheet(); return res({ kind: 'skip' }); }
        if (k === 'mind' && S.spend(s, 'mind')) { mind = true; toast('💭 心声：小桃听见了ta心里的回答'); }
        if (k === 'bless' && S.bless(s, who).ok) toast(`✨ 爱神祝福：${CAST[who].name}这次会认真听`);
        const { refreshHud } = await import('./hud.js'); refreshHud();
        draw();
      };
    };
    if (UI.fast) { res({ kind: 'opt', i: 0 }); return; }
    draw();
  });
}
// 会员登场卡：立绘＋档案＋小桃速评（@member 角色|速评）
export function memberCard(id, comment = '') {
  const c = CAST[id];
  if (UI.fast) return sleep(120);
  return new Promise(res => {
    const el = document.createElement('div');
    el.className = 'member-card';
    el.style.setProperty('--c', c.color);
    el.innerHTML = `<div class="mc-art" style="background-image:url(${c.art})"></div>
      <div class="mc-info"><div class="mc-no">MEMBER FILE</div><div class="mc-name">${esc(c.name)}</div>
      <div class="mc-meta">${c.age}岁・${esc(c.job)}</div><div class="mc-type">${esc(c.type)}</div>
      <div class="mc-quote">「${esc(c.quote)}」</div>
      ${comment ? `<div class="mc-tao"><div class="avatar face" style="--c:#ff7aa8;background-image:url(${CAST.taoyin.art.q})"></div><div><b>小桃速评</b>${esc(comment)}</div></div>` : ''}
      <div class="mc-tap">点击继续 ▶</div></div>`;
    $('#stage').appendChild(el);
    el.onclick = e => { e.stopPropagation(); el.classList.add('out'); setTimeout(() => { el.remove(); res(); }, 260); };
  });
}
