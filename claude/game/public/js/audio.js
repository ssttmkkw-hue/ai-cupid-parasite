// 声音：音效、对话「哔哔声」和背景音乐全部用 WebAudio 现场合成，不需要任何音频文件。
// 浏览器要求先有一次点击才能出声：unlock() 在第一次点击时调用。音量读 settings.js。
import { SET } from './settings.js';
import { hasTrack, makePlayer } from './music.js';

let ctx = null, master = null, sfxBus = null, bgmBus = null, bgmIn = null;
function ac() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.connect(master);
  bgmBus = ctx.createGain();
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.012; comp.release.value = 0.22;
  bgmIn = ctx.createGain(); bgmIn.connect(comp); comp.connect(bgmBus); bgmBus.connect(master);   // 乐队 → 压缩 → 音量
  applyVolume();
  return ctx;
}
export function unlock() { const c = ac(); if (c && c.state === 'suspended') c.resume(); if (pending) { const m = pending; pending = null; bgm(m); } }
export function applyVolume() {
  if (!ctx) return;
  sfxBus.gain.value = SET.sfx * 0.9;
  bgmBus.gain.setTargetAtTime(SET.bgm * 0.8, ctx.currentTime, 0.2);
}
const live = () => ctx && ctx.state === 'running';

// ───────── 合成小零件 ─────────
// 一个音：type 波形，f 频率（可给 [起, 止] 做滑音），t 起始时间，d 时长，v 音量，a 起音
function tone(bus, { type = 'sine', f = 440, t = 0, d = 0.2, v = 0.2, a = 0.005, detune = 0 }) {
  const c = ctx, o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + t;
  o.type = type; o.detune.value = detune;
  if (Array.isArray(f)) { o.frequency.setValueAtTime(f[0], t0); o.frequency.exponentialRampToValueAtTime(Math.max(1, f[1]), t0 + d); }
  else o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  o.connect(g); g.connect(bus);
  o.start(t0); o.stop(t0 + d + 0.05);
}
let noiseBuf = null;
function noise(bus, { t = 0, d = 0.2, v = 0.2, freq = 2000, q = 1, type = 'bandpass', sweep = null }) {
  const c = ctx;
  if (!noiseBuf) { noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const ch = noiseBuf.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t0 = c.currentTime + t;
  s.buffer = noiseBuf; s.loop = true;
  f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t0 + d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  s.connect(f); f.connect(g); g.connect(bus);
  s.start(t0); s.stop(t0 + d + 0.05);
}
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const bell = (m, t, v = 0.16, d = 0.9) => { tone(sfxBus, { f: hz(m), t, d, v }); tone(sfxBus, { f: hz(m) * 2.01, t, d: d * 0.5, v: v * 0.35 }); tone(sfxBus, { type: 'triangle', f: hz(m) * 3, t, d: d * 0.25, v: v * 0.12 }); };

// ───────── 音效表 ─────────
const SFX = {
  click: () => tone(sfxBus, { type: 'triangle', f: [1250, 900], d: 0.05, v: 0.06 }),
  next: () => tone(sfxBus, { type: 'sine', f: [880, 1100], d: 0.045, v: 0.035 }),
  pop: () => { tone(sfxBus, { f: [420, 980], d: 0.09, v: 0.16 }); },
  select: () => { bell(84, 0, 0.1, 0.25); bell(88, 0.06, 0.1, 0.35); },
  chime: () => { bell(79, 0, 0.11, 0.5); bell(84, 0.09, 0.11, 0.6); bell(88, 0.18, 0.11, 0.8); },
  success: () => [72, 76, 79, 84].forEach((m, i) => bell(m, i * 0.08, 0.12, 0.7)),
  bell: () => { bell(88, 0, 0.2, 1.1); bell(84, 0.32, 0.2, 1.4); },      // 门铃：叮——咚
  door: () => { noise(sfxBus, { d: 0.16, v: 0.25, freq: 300, q: 0.8, type: 'lowpass' }); tone(sfxBus, { f: [140, 80], d: 0.16, v: 0.2 }); },
  phone: () => { bell(91, 0, 0.1, 0.18); bell(96, 0.11, 0.1, 0.28); },
  buzz: () => [0, 0.22].forEach(t => tone(sfxBus, { type: 'square', f: 150, t, d: 0.15, v: 0.05 })),
  heart: () => { tone(sfxBus, { f: [70, 48], d: 0.16, v: 0.5 }); tone(sfxBus, { f: [64, 44], t: 0.2, d: 0.2, v: 0.4 }); },
  magic: () => { for (let i = 0; i < 14; i++) bell(72 + [0, 2, 4, 7, 9][i % 5] + 12 * Math.floor(i / 5), i * 0.045, 0.07, 0.6); noise(sfxBus, { d: 0.9, v: 0.05, freq: 3000, sweep: 9000, q: 3 }); },
  sparkle: () => [96, 100, 103].forEach((m, i) => bell(m, i * 0.05, 0.06, 0.4)),
  shutter: () => { noise(sfxBus, { d: 0.035, v: 0.35, freq: 4500, q: 0.7 }); noise(sfxBus, { t: 0.07, d: 0.05, v: 0.3, freq: 2500, q: 0.7 }); },
  fail: () => { tone(sfxBus, { type: 'triangle', f: [330, 120], d: 0.32, v: 0.16 }); tone(sfxBus, { type: 'sine', f: 82, t: 0.3, d: 0.22, v: 0.3 }); },
  paper: () => noise(sfxBus, { d: 0.16, v: 0.13, freq: 5200, sweep: 2600, q: 0.6 }),
  cheer: () => { [72, 76, 79, 84, 88].forEach((m, i) => bell(m, i * 0.06, 0.1, 0.6)); noise(sfxBus, { t: 0.1, d: 0.7, v: 0.07, freq: 2400, q: 0.5 }); },
  step: () => [0, 0.2].forEach(t => noise(sfxBus, { t, d: 0.06, v: 0.14, freq: 500, q: 1.2, type: 'lowpass' })),
  rain: () => noise(sfxBus, { d: 2.4, v: 0.09, freq: 5200, q: 0.35 }),
  whoosh: () => noise(sfxBus, { d: 0.32, v: 0.14, freq: 500, sweep: 4200, q: 1 }),
  shake: () => tone(sfxBus, { type: 'sine', f: [110, 50], d: 0.22, v: 0.4 }),
  lock: () => { tone(sfxBus, { type: 'square', f: 1900, d: 0.03, v: 0.07 }); tone(sfxBus, { f: [220, 110], t: 0.03, d: 0.18, v: 0.3 }); [79, 84, 91].forEach((m, i) => bell(m, 0.2 + i * 0.1, 0.14, 1.2)); },
  wing: () => { noise(sfxBus, { d: 1.2, v: 0.08, freq: 900, sweep: 5200, q: 0.8 }); [60, 67, 72, 76, 79, 84].forEach((m, i) => bell(m, i * 0.07, 0.08, 1.4)); },
  emote: () => tone(sfxBus, { type: 'triangle', f: [700, 1300], d: 0.07, v: 0.07 }),
  card: () => { noise(sfxBus, { d: 0.12, v: 0.1, freq: 3200, sweep: 1500, q: 0.6 }); bell(81, 0.05, 0.07, 0.35); },
};
export function sfx(name) {
  if (!SET.sfx || !ac() || !live()) return;
  try { (SFX[name] || SFX.pop)(); } catch { /* 合成失败就不出声 */ }
}

// 对话哔哔声：每个角色一个音高（男低女高，小桃最高），打字机每两三个字响一下
const VOICE = { player: 196, taoyin: 587, grandma: 262, chen_mo: 175, gu_yanchuan: 165, lu_yang: 208, xu_zhiyuan: 185, shen_yizhou: 156, su_tang: 494, tang_keke: 523, wen_ning: 392, ruan_li: 466, bai_yingyue: 415 };
export function blip(id) {
  if (!SET.sfx || !SET.blip || !live()) return;
  const f = (VOICE[id] || 330) * (0.97 + Math.random() * 0.06);
  tone(sfxBus, { type: 'triangle', f: [f, f * 0.96], d: 0.045, v: 0.05 });
}

// ───────── 背景音乐：曲子和乐器在 music.js，这里只管「现在放哪首」和提前排好接下来的音 ─────────
let cur = null, player = null, timer = null, step = 0, nextT = 0, pending = null;
const LOOK = 0.5;
function sched() {
  if (!player || !live()) return;
  const now = ctx.currentTime;
  if (nextT < now - 0.05) nextT = now + 0.06;            // 页面切到后台回来：从现在接着排，不补放
  while (nextT < now + LOOK) { player.play(step, nextT); step++; nextT += player.s16; }
}
export function bgm(name) {
  if (name === cur) return;
  if (!name || name === 'off' || !hasTrack(name)) {
    cur = null; pending = null; clearInterval(timer); timer = null;
    if (player && ctx) player.fadeOut(ctx.currentTime, 0.5); player = null; return;
  }
  if (!ac() || !live()) { pending = name; return; }
  const now = ctx.currentTime, was = player;
  if (was) was.fadeOut(now, 0.45);
  cur = name; step = 0;
  player = makePlayer(ctx, bgmIn, name);
  nextT = now + (was ? 0.4 : 0.1);
  player.fadeIn(nextT - 0.02, was ? 0.12 : 0.5);
  if (!timer) timer = setInterval(sched, 90);
  sched();
}
export const bgmNow = () => cur || pending;
