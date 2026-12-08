// 演出层：全屏粒子、漫画符号、立绘小动作、镜头、点亮心之锁的仪式、神术过场、翻日历。
// 全部用 canvas / CSS / 内联 SVG 现画，不需要额外图片。样式在 css/fx.css。
import { SET } from './settings.js';
import { sfx } from './audio.js';

const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);

// ───────── 粒子 ─────────
let cv = null, cx = null, W = 0, H = 0, kind = null, parts = [], bursts = [], raf = 0, last = 0;
function canvas() {
  if (cv) return cv;
  cv = $('#particles'); if (!cv) return null;
  cx = cv.getContext('2d');
  const fit = () => { const r = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); };
  fit(); window.addEventListener('resize', fit);
  return cv;
}
const heartPath = (c, s) => { c.beginPath(); c.moveTo(0, s * .35); c.bezierCurveTo(-s * 1.1, -s * .35, -s * .45, -s * 1.05, 0, -s * .4); c.bezierCurveTo(s * .45, -s * 1.05, s * 1.1, -s * .35, 0, s * .35); };
const starPath = (c, s) => { c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? s * .32 : s, a = i * Math.PI / 4; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); };
const petalPath = (c, s) => { c.beginPath(); c.moveTo(0, -s); c.quadraticCurveTo(s * .9, -s * .1, 0, s); c.quadraticCurveTo(-s * .9, -s * .1, 0, -s); };
// 每种粒子：n 数量；init 出生；step 每帧；draw 画
const KINDS = {
  petals: { n: 24, init: (p, first) => Object.assign(p, { x: rnd(-.1, 1.1) * W, y: first ? rnd(0, H) : -20, vx: rnd(-14, 26), vy: rnd(28, 62), r: rnd(5, 10), rot: rnd(0, 6.3), vr: rnd(-1.6, 1.6), ph: rnd(0, 6.3), col: Math.random() < .3 ? '255,214,226' : '255,170,198' }),
    draw: p => { cx.rotate(p.rot); cx.scale(1, .45 + .55 * Math.abs(Math.sin(p.ph))); petalPath(cx, p.r); cx.fillStyle = `rgba(${p.col},.85)`; cx.fill(); } },
  leaves: { n: 16, init: (p, first) => Object.assign(p, { x: rnd(-.1, 1.1) * W, y: first ? rnd(0, H) : -20, vx: rnd(-30, 40), vy: rnd(40, 80), r: rnd(6, 11), rot: rnd(0, 6.3), vr: rnd(-2.4, 2.4), ph: rnd(0, 6.3), col: ['226,140,60', '200,96,48', '236,180,84'][Math.floor(rnd(0, 3))] }),
    draw: p => { cx.rotate(p.rot); cx.scale(1, .4 + .6 * Math.abs(Math.sin(p.ph))); petalPath(cx, p.r); cx.fillStyle = `rgba(${p.col},.88)`; cx.fill(); } },
  snow: { n: 54, init: (p, first) => Object.assign(p, { x: rnd(0, 1) * W, y: first ? rnd(0, H) : -8, vx: rnd(-10, 10), vy: rnd(22, 58), r: rnd(1.2, 3.6), ph: rnd(0, 6.3), a: rnd(.5, .95) }),
    draw: p => { cx.beginPath(); cx.arc(0, 0, p.r, 0, 6.3); cx.fillStyle = `rgba(255,255,255,${p.a})`; cx.shadowColor = 'rgba(255,255,255,.8)'; cx.shadowBlur = 4; cx.fill(); } },
  rain: { n: 70, init: (p, first) => Object.assign(p, { x: rnd(-.1, 1.1) * W, y: first ? rnd(0, H) : -30, vx: -60, vy: rnd(620, 860), r: rnd(9, 18), a: rnd(.18, .42) }),
    draw: p => { cx.strokeStyle = `rgba(220,235,255,${p.a})`; cx.lineWidth = 1.1; cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(-p.r * .09, p.r); cx.stroke(); } },
  hearts: { n: 16, up: true, init: (p, first) => Object.assign(p, { x: rnd(0, 1) * W, y: first ? rnd(.2, 1) * H : H + 16, vx: rnd(-8, 8), vy: -rnd(24, 52), r: rnd(5, 11), ph: rnd(0, 6.3), a: rnd(.45, .85), rot: rnd(-.3, .3) }),
    draw: p => { cx.rotate(p.rot + Math.sin(p.ph) * .15); heartPath(cx, p.r); cx.fillStyle = `rgba(255,112,160,${p.a * Math.min(1, p.y / (H * .25))})`; cx.fill(); } },
  sparkle: { n: 30, up: true, init: (p, first) => Object.assign(p, { x: rnd(0, 1) * W, y: first ? rnd(0, H) : H + 8, vx: rnd(-6, 6), vy: -rnd(8, 26), r: rnd(1.6, 4.4), ph: rnd(0, 6.3), sp: rnd(2, 5) }),
    draw: p => { const a = .35 + .65 * Math.abs(Math.sin(p.ph * p.sp * .3)); starPath(cx, p.r * (0.7 + a * .5)); cx.fillStyle = `rgba(255,226,150,${a})`; cx.shadowColor = 'rgba(255,210,120,.9)'; cx.shadowBlur = 6; cx.fill(); } },
  fireflies: { n: 18, wander: true, init: p => Object.assign(p, { x: rnd(0, 1) * W, y: rnd(.25, .9) * H, vx: 0, vy: 0, r: rnd(1.6, 3), ph: rnd(0, 6.3), sp: rnd(.4, 1.1) }),
    draw: p => { const a = .25 + .75 * Math.abs(Math.sin(p.ph * p.sp)); const g = cx.createRadialGradient(0, 0, 0, 0, 0, p.r * 5); g.addColorStop(0, `rgba(240,255,170,${a})`); g.addColorStop(.3, `rgba(210,250,130,${a * .45})`); g.addColorStop(1, 'rgba(200,250,120,0)'); cx.fillStyle = g; cx.beginPath(); cx.arc(0, 0, p.r * 5, 0, 6.3); cx.fill(); } },
};
function tick(t) {
  raf = 0;
  if (!cx) return;
  const dt = Math.min(.05, (t - last) / 1000 || .016); last = t;
  cx.clearRect(0, 0, W, H);
  const K = KINDS[kind];
  if (K) for (const p of parts) {
    p.ph += dt * 2;
    if (K.wander) { p.x += Math.cos(p.ph * .7 + p.sp * 9) * 14 * dt; p.y += Math.sin(p.ph * .5 + p.sp * 5) * 10 * dt; }
    else { p.x += (p.vx + Math.sin(p.ph) * 12) * dt; p.y += p.vy * dt; if (p.vr) p.rot += p.vr * dt; }
    if (K.up ? p.y < -24 : p.y > H + 34) K.init(p, false);
    cx.save(); cx.translate(p.x, p.y); K.draw(p); cx.restore();
  }
  for (const b of bursts) {
    b.t += dt; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt;
    const a = Math.max(0, 1 - b.t / b.life);
    cx.save(); cx.translate(b.x, b.y); cx.rotate(b.rot); cx.globalAlpha = a;
    if (b.shape === 'heart') { heartPath(cx, b.r); cx.fillStyle = b.col; cx.fill(); }
    else if (b.shape === 'star') { starPath(cx, b.r); cx.fillStyle = b.col; cx.shadowColor = b.col; cx.shadowBlur = 8; cx.fill(); }
    else { petalPath(cx, b.r); cx.fillStyle = b.col; cx.fill(); }
    cx.restore();
  }
  bursts = bursts.filter(b => b.t < b.life);
  if (kind || bursts.length) raf = requestAnimationFrame(tick);
}
const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
export function particles(name) {
  if (!canvas()) return;
  if (!name || name === 'off' || !KINDS[name] || !SET.particles) { kind = null; parts = []; if (!bursts.length) cx.clearRect(0, 0, W, H); return; }
  if (name === kind) return;
  kind = name;
  const K = KINDS[name], n = Math.round(K.n * (SET.reduce ? .4 : 1));
  parts = Array.from({ length: n }, () => K.init({}, true));
  run();
}
export const particlesNow = () => kind;
// 一次性迸发：shape＝heart / star / petal；x、y 是舞台里的百分比
export function burst(shape = 'heart', x = 50, y = 50, n = 14, col = null) {
  if (!canvas() || !SET.particles) return;
  if (SET.reduce) n = Math.ceil(n / 3);
  const cols = { heart: ['#ff6fa3', '#ff9cc0', '#ffd0e0'], star: ['#ffe08a', '#fff3c4', '#ffc95c'], petal: ['#ffffff', '#ffe6f0', '#fff3c4'] }[shape] || ['#ff6fa3'];
  for (let i = 0; i < n; i++) {
    const a = rnd(0, 6.3), v = rnd(60, 260);
    bursts.push({ shape, x: x / 100 * W, y: y / 100 * H, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, g: shape === 'petal' ? 120 : 260, r: rnd(4, 10), rot: rnd(0, 6.3), vr: rnd(-4, 4), t: 0, life: rnd(.7, 1.5), col: col || cols[i % cols.length] });
  }
  run();
}

// ───────── 漫画符号 ─────────
const svg = (d, fill) => `<svg viewBox="0 0 24 24"><path d="${d}" fill="${fill}"/></svg>`;
const EMOTES = {
  '!': ['ex', '<b>!</b>'], '?': ['q', '<b>?</b>'],
  heart: ['heart', svg('M12 21s-7.5-4.6-9.6-9.3C.9 8.300 2.800 4.500 6.500 4.500c2 0 3.600 1.100 5.500 3.200 1.900-2.100 3.500-3.200 5.500-3.200 3.700 0 5.600 3.800 4.100 7.200C19.500 16.400 12 21 12 21z', '#ff5f95')],
  sweat: ['sweat', svg('M12 3c3.200 4.600 6 7.800 6 11.200A6 6 0 0 1 6 14.200C6 10.800 8.800 7.600 12 3z', '#69b7f0')],
  anger: ['anger', '<svg viewBox="0 0 24 24" fill="none" stroke="#f0483e" stroke-width="2.6" stroke-linecap="round"><path d="M5 9.500C8 9.500 9.500 8 9.500 5M19 9.500C16 9.500 14.500 8 14.500 5M5 14.500C8 14.500 9.500 16 9.500 19M19 14.500C16 14.500 14.500 16 14.500 19"/></svg>'],
  dots: ['dots', '<i></i><i></i><i></i>'],
  note: ['note', svg('M9 17.500a3 3 0 1 1-2-2.830V5.500l11-2.500v11.500a3 3 0 1 1-2-2.830V7.100L9 8.700z', '#ff8a5c')],
  spark: ['spark', svg('M12 2l1.900 6.300L20 10l-6.100 1.700L12 18l-1.900-6.300L4 10l6.100-1.700zM19 15l.9 2.600L22.500 18.500l-2.600.9L19 22l-.9-2.600-2.600-.9 2.600-.9z', '#ffc233')],
  blush: ['blush', '<svg viewBox="0 0 24 24" fill="none" stroke="#ff7aa8" stroke-width="2.4" stroke-linecap="round"><path d="M5 17l3-10M10.500 17l3-10M16 17l3-10"/></svg>'],
  idea: ['idea', svg('M12 2.500a6.500 6.500 0 0 0-3.800 11.800c.5.4.8 1 .8 1.700h6c0-.7.3-1.300.8-1.700A6.500 6.500 0 0 0 12 2.500zM9.500 18h5v1.500h-5zM10.500 20.500h3V22h-3z', '#ffc233')],
  zzz: ['zzz', '<b>Z<small>z</small><small>z</small></b>'],
  gloom: ['gloom', '<svg viewBox="0 0 24 24" fill="none" stroke="#6d6f9c" stroke-width="2.2" stroke-linecap="round"><path d="M6 4v13M10 4v16M14 4v11M18 4v15"/></svg>'],
};
export function emote(id, type) {
  const e = EMOTES[type] || EMOTES['!'];
  const host = document.querySelector(`.sprite[data-id="${id}"]`);
  if (!host) return;
  host.querySelectorAll('.emote').forEach(x => x.remove());
  const el = document.createElement('div');
  el.className = 'emote e-' + e[0]; el.innerHTML = e[1];
  host.appendChild(el);
  sfx(type === 'heart' ? 'heart' : type === 'idea' || type === 'spark' ? 'sparkle' : 'emote');
  setTimeout(() => el.remove(), 1700);
}
// 立绘小动作：加一个动画 class，播完拿掉
export function motion(id, type) {
  const el = document.querySelector(`.sprite[data-id="${id}"] .sp-in`);
  if (!el || SET.reduce) return;
  el.classList.remove(...[...el.classList].filter(c => c.startsWith('m-')));
  void el.offsetWidth;
  el.classList.add('m-' + type);
  if (type === 'jump' || type === 'step') sfx('step');
  el.addEventListener('animationend', () => el.classList.remove('m-' + type), { once: true });
}
export function camera(type) {
  const w = $('#world'); if (!w) return;
  w.classList.remove('cam-in', 'cam-left', 'cam-right');
  if (type && type !== 'out' && !SET.reduce) w.classList.add('cam-' + type);
}

// ───────── 覆盖层小工具 ─────────
// 建一个盖在舞台上的层；点击（或 ms 毫秒后）消失。返回 Promise
function overlay(cls, html, { ms = 0, minMs = 350, fast = false } = {}) {
  return new Promise(res => {
    const el = document.createElement('div');
    el.className = 'ov ' + cls; el.innerHTML = html;
    $('#stage').appendChild(el);
    let done = false; const t0 = performance.now();
    const close = () => { if (done) return; done = true; el.classList.add('out'); setTimeout(() => { el.remove(); res(); }, fast ? 60 : 260); };
    el.addEventListener('click', e => { e.stopPropagation(); if (performance.now() - t0 > minMs) close(); });
    if (fast) setTimeout(close, 160); else if (ms) setTimeout(close, ms);
  });
}
const HEART_D = 'M12 21s-7.500-4.600-9.600-9.300C.900 8.300 2.800 4.500 6.500 4.500c2 0 3.600 1.100 5.500 3.200 1.900-2.100 3.500-3.200 5.500-3.200 3.700 0 5.600 3.800 4.100 7.200C19.500 16.400 12 21 12 21z';
export const lockSvg = on => `<svg class="lk ${on ? 'on' : ''}" viewBox="0 0 24 24"><path d="${HEART_D}"/><circle cx="12" cy="11.300" r="1.700"/><path d="M11.300 12.300h1.400l.5 3.200h-2.400z"/></svg>`;

// 点亮心之锁：n＝现在一共几把亮着（刚亮的是第 n 把）；left/right＝两人的头像 HTML；names＝「许知远 × 唐可可」
const ORD = ['', '第一把', '第二把', '第三把'];
export async function lockCeremony({ n, total = 3, left = '', right = '', names = '', fast = false }) {
  sfx('lock');
  setTimeout(() => { burst('heart', 50, 44, 22); burst('star', 50, 44, 16); }, fast ? 0 : 900);
  await overlay('lock-cer', `
    <div class="lc-rays"></div>
    <div class="lc-pair">${left}<svg viewBox="0 0 100 30" preserveAspectRatio="none"><path d="M0 15 C 25 -8, 40 34, 50 15 S 80 -6, 100 15"/></svg>${right}</div>
    <div class="lc-hearts">${Array.from({ length: total }, (_, i) => `<span class="${i < n ? 'on' : ''} ${i === n - 1 ? 'new' : ''}">${lockSvg(i < n)}<i></i></span>`).join('')}</div>
    <div class="lc-kicker">HEART LOCK ${n} / ${total}</div>
    <div class="lc-title">${ORD[n] || ''}心之锁<em>点亮</em></div>
    <div class="lc-names">${names}</div>
    <div class="ov-tap">点击继续</div>`, { minMs: 1300, fast });
}

// 小神术的切入横条（透视、祝福、巧合）：一秒，不挡操作
export async function skillCutin({ icon = '', name = '', sub = '', face = '', tone = 'pink', fast = false }) {
  if (fast) return;
  sfx('magic'); burst('star', 50, 46, 14);
  await overlay('cutin c-' + tone, `<div class="ci-band"><div class="ci-face" style="background-image:url(${face})"></div><div class="ci-txt"><small>${sub}</small><b>${icon}${name}</b></div></div>`, { ms: SET.reduce ? 600 : 1050, minMs: 200 });
}

// 大招「爱神勇气」过场：变暗 → 魔法阵 → 桃音人形＋光翼＋光环 → 技能名 → 白光。第一次完整（约 3.4 秒），之后短版；随时点击跳过
const WING = '<svg class="wing" viewBox="0 0 120 150"><path d="M118 96C92 92 64 74 44 46 30 26 18 12 2 4c2 22 8 42 20 58-8-2-14-6-20-12 2 22 12 40 30 52-6 0-12-2-18-6 6 18 22 32 44 36 22 4 44-8 60-36z"/><path class="w2" d="M112 100C88 96 66 84 50 62M104 110C84 110 62 100 44 84M98 122C80 124 62 118 46 106"/></svg>';
export async function ultCutscene({ art = '', name = '爱神勇气', en = "CUPID'S COURAGE", short = false, fast = false, bust = false }) {
  if (fast) return;
  short = short || SET.reduce;
  sfx('wing');
  const t = short ? 1500 : 3400;
  setTimeout(() => { burst('petal', 50, 40, 26); burst('star', 50, 40, 18); }, short ? 250 : 1000);
  setTimeout(() => sfx('magic'), short ? 500 : 1700);
  await overlay('ult' + (short ? ' short' : '') + (bust ? ' bust' : ''), `
    <div class="u-veil"></div>
    <svg class="u-circle" viewBox="0 0 200 200"><circle cx="100" cy="100" r="92"/><circle cx="100" cy="100" r="78"/><circle cx="100" cy="100" r="52"/><path d="M100 8l79.700 138H20.300zM100 192L20.300 54h159.400z"/><path class="thread" d="M8 100c30-40 62 40 92 0s62 40 92 0"/></svg>
    <div class="u-wings">${WING}${WING}</div>
    <div class="u-halo"></div>
    <div class="u-art" style="background-image:url(${art})"></div>
    <div class="u-band"><small>${en}</small><b>${[...name].map((c, i) => `<i style="--i:${i}">${c}</i>`).join('')}</b></div>
    <div class="u-flash"></div>
    <div class="ov-tap">点击跳过</div>`, { ms: t, minMs: 250 });
}

// 翻日历：新的一天。from/to＝{ m, d, w }；label＝「营业日」或章节名
export async function dayCard({ from = null, to, label = '', sub = '', fast = false }) {
  if (fast) return;
  sfx('paper');
  const page = (x, cls) => `<div class="dc-page ${cls}"><em>${x.m}月</em><b>${x.d}</b><span>星期${x.w}</span></div>`;
  await overlay('daycard', `<div class="dc-cal">${page(to, 'new')}${from ? page(from, 'old') : ''}<i class="dc-ring"></i><i class="dc-ring r2"></i></div>
    <div class="dc-label">${label}</div><div class="dc-sub">${sub}</div>`, { ms: SET.reduce ? 900 : 1900, minMs: 300 });
}
export { overlay, sleep };
