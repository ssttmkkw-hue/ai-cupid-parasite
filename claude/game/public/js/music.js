// 桃音主题用的小乐队（主旋律、副旋律、和弦、铺底、贝斯、鼓），全部用 WebAudio 现场合成，不需要音频文件。
// 六首氛围曲不在这里：它们是 audio.js 里安静的八音盒循环。
// 每首曲子写成「段落」：和弦一行、旋律一行（八分音符一格），其余声部用型来描述；form 是段落的演奏顺序，循环播放。
//
// 旋律写法：小节用 | 分开，每小节 8 格。一格可以是：音名（c5、f#5、bb4）、- 延长上一个音、. 休止、a5/b5 两个十六分音符。
// 和弦写法：每小节一个或两个和弦（G、Em、Cmaj7、D7、F#/E …）。
// 贝斯的型（8 格）：r 根音、5 五度、3 三度、8 高八度、- 延长、. 休止。
// 和弦的型（8 格）：x 整个和弦、0 1 2 3 分解（第几个和弦音）、- 延长、. 休止。
// 鼓的型（16 格）：x 打、X 重音、o 轻、. 不打。k 底鼓、s 军鼓、c 拍手、r 边击、h 闭镲、o 开镲、sh 沙锤、j 雪橇铃。

const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
function midiOf(name) {
  const m = /^([a-g])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error('看不懂的音名：' + name);
  return PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12;
}
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], sus4: [0, 5, 7], sus2: [0, 2, 7], add9: [0, 4, 7, 14], dim: [0, 3, 6], 6: [0, 4, 7, 9], '7sus4': [0, 5, 7, 10] };
function chordOf(name) {
  const m = /^([A-G])([#b]?)(maj7|m7|7sus4|sus4|sus2|add9|dim|m|7|6)?(?:\/([A-G])([#b]?))?$/.exec(name);
  if (!m) throw new Error('看不懂的和弦：' + name);
  const pc = (l, acc) => PC[l.toLowerCase()] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0);
  const root = pc(m[1], m[2]), iv = QUAL[m[3] || ''];
  const bassPc = m[4] ? pc(m[4], m[5]) : root;
  // 和弦音收在 g3–f#4 附近（密集排列），听起来不会忽高忽低
  const tones = iv.map(i => { let n = 48 + ((root + i) % 12); while (n < 55) n += 12; while (n > 66) n -= 12; return n; }).sort((a, b) => a - b);
  let bass = 36 + ((bassPc + 12) % 12); if (bass < 40) bass += 12;      // e2–d#3
  const third = bass + ((root + iv[1] - bassPc + 24) % 12), fifth = bass + ((root + iv[2] - bassPc + 24) % 12);
  return { tones, bass, third, fifth };
}

// ───────── 把一段编译成事件表 ─────────
function compileSection(sec, name) {
  const bars = sec.bars || 8, out = { bars, src: sec, notes: { mel: [], ctr: [] } };
  const barsOf = (s, per) => String(s).split('|').map(b => b.trim().split(/\s+/).filter(Boolean)).map((b, i) => { if (b.length !== per) throw new Error(`${name}：第 ${i + 1} 小节有 ${b.length} 格（应该 ${per} 格）：${b.join(' ')}`); return b; });
  // 和弦：每个八分音符位置上是哪个和弦
  const cb = String(sec.chords).split('|').map(b => b.trim().split(/\s+/).filter(Boolean));
  if (cb.length !== bars) throw new Error(`${name}：和弦有 ${cb.length} 小节（应该 ${bars}）`);
  out.chords = []; out.changes = [];
  cb.forEach((b, bi) => b.forEach((nm, k) => {
    const c = chordOf(nm), from = bi * 8 + Math.round(k * 8 / b.length), to = bi * 8 + Math.round((k + 1) * 8 / b.length);
    for (let e = from; e < to; e++) out.chords[e] = c;
    out.changes.push({ e: from, len: to - from, c });
  }));
  // 旋律 / 副旋律
  for (const key of ['mel', 'ctr']) {
    if (!sec[key]) continue;
    const bs = barsOf(sec[key], 8);
    if (bs.length !== bars) throw new Error(`${name}.${key}：有 ${bs.length} 小节（应该 ${bars}）`);
    let last = null;
    const put = (tok, step, len) => {
      if (tok === '-') { if (last) last.len += len; return; }
      if (tok === '.') { last = null; return; }
      last = { step, len, m: midiOf(tok) }; out.notes[key].push(last);
    };
    bs.forEach((b, bi) => b.forEach((tok, k) => {
      const step = bi * 16 + k * 2;
      if (tok.includes('/')) { const [x, y] = tok.split('/'); put(x, step, 1); put(y, step + 1, 1); } else put(tok, step, 2);
    }));
    out[key] = new Map(); for (const n of out.notes[key]) out[key].set(n.step, n);
  }
  // 贝斯、和弦的型：不够长就循环
  const pat = (s, per) => { if (!s) return null; const bs = barsOf(s, per); return i => bs[Math.floor(i / per) % bs.length][i % per]; };
  out.bass = pat(sec.bass, 8); out.comp = pat(sec.comp, 8);
  const holdLen = (fn, e) => { let n = 1; while (e + n < bars * 8 && fn(e + n) === '-') n++; return n; };
  out.bassLen = e => holdLen(out.bass, e); out.compLen = e => holdLen(out.comp, e);
  // 鼓
  out.drums = {};
  const lay = (d, bar) => { for (const [k, s] of Object.entries(d || {})) { const bs = s.split('|').map(x => x.replace(/\s/g, '')); bs.forEach(x => { if (x.length !== 16) throw new Error(`${name}：鼓 ${k} 不是 16 格：${x}`); }); (out.drums[k] ||= []); if (bar == null) for (let b = 0; b < bars; b++) out.drums[k][b] = bs[b % bs.length]; else out.drums[k][bar] = bs[0]; } };
  lay(sec.drums);
  if (sec.fill) { for (const k of Object.keys(out.drums)) if (!(k in sec.fill) && 'ksc'.includes(k)) out.drums[k][bars - 1] = '................'; lay(sec.fill, bars - 1); }
  return out;
}
function compileTrack(t, name) {
  const secs = {};
  for (const [k, s] of Object.entries(t.sections)) secs[k] = compileSection(s, `${name}.${k}`);
  const form = t.form.map(k => { if (!secs[k]) throw new Error(`${name}：form 里没有的段落 ${k}`); return secs[k]; });
  let total = 0; const starts = form.map(s => { const x = total; total += s.bars * 16; return x; });
  return { ...t, name, form, starts, total };
}

// ───────── 合成器 ─────────
const noiseBufs = new WeakMap();
function noiseBuf(c) {
  let b = noiseBufs.get(c);
  if (!b) { b = c.createBuffer(1, c.sampleRate, c.sampleRate); const ch = b.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1; noiseBufs.set(c, b); }
  return b;
}
function reverbBuf(c) {
  const len = Math.floor(c.sampleRate * 1.7), b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  return b;
}
// 一个包络：起音 a，衰减 d 到 s×峰值，按住 hold，放开 r
function adsr(g, t, peak, a, d, s, hold, r) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.setTargetAtTime(Math.max(0.0001, peak * s), t + a, Math.max(0.01, d / 3));
  const off = t + Math.max(a + 0.02, hold);
  g.gain.setTargetAtTime(0.0001, off, Math.max(0.01, r / 3));
  return off + r * 1.6;
}
function osc(c, type, f, t, end, detune = 0) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.start(t); o.stop(end); return o; }
function vibrato(c, targets, t, end, cents = 11, rate = 5.4) {
  const l = c.createOscillator(), g = c.createGain(); l.frequency.value = rate;
  g.gain.setValueAtTime(0, t); g.gain.setValueAtTime(0, t + 0.16); g.gain.linearRampToValueAtTime(cents, t + 0.42);
  l.connect(g); targets.forEach(o => g.connect(o.detune)); l.start(t); l.stop(end);
}

const INST = {
  // 方波小号：元气、带一点八位机的味道
  pulse(c, out, m, t, dur, v) {
    const f = hz(m), g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = Math.min(5200, f * 4.5); lp.Q.value = 0.8;
    const end = adsr(g, t, v * 0.55, 0.012, 0.16, 0.62, dur * 0.92, 0.09);
    const a = osc(c, 'square', f, t, end), b = osc(c, 'triangle', f, t, end, 6), g2 = c.createGain(); g2.gain.value = 1.3;
    a.connect(lp); b.connect(g2); g2.connect(lp); lp.connect(g); g.connect(out);
    if (dur > 0.32) vibrato(c, [a, b], t, end);
  },
  // 笛子／口哨：圆润，长音带颤音
  flute(c, out, m, t, dur, v) {
    const f = hz(m), g = c.createGain();
    const end = adsr(g, t, v * 1.15, 0.035, 0.2, 0.8, dur * 0.95, 0.12);
    const a = osc(c, 'triangle', f, t, end), b = osc(c, 'sine', f * 2, t, end), g2 = c.createGain(); g2.gain.value = 0.22;
    a.connect(g); b.connect(g2); g2.connect(g); g.connect(out);
    const n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain();   // 一点气声
    n.buffer = noiseBuf(c); n.loop = true; nf.type = 'bandpass'; nf.frequency.value = f * 2; nf.Q.value = 2;
    ng.gain.setValueAtTime(v * 0.16, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    n.connect(nf); nf.connect(ng); ng.connect(out); n.start(t); n.stop(t + 0.1);
    if (dur > 0.3) vibrato(c, [a, b], t, end, 13, 5.1);
  },
  // 钟琴／八音盒：清脆，自然衰减
  bell(c, out, m, t, dur, v) {
    const f = hz(m), d = Math.max(0.55, dur * 1.8);
    for (const [k, lv, dd] of [[1, 1, d], [2, 0.32, d * 0.55], [5.4, 0.1, 0.09], [3, 0.12, d * 0.3]]) {
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * lv, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dd);
      const o = osc(c, 'sine', f * k, t, t + dd + 0.03); o.connect(g); g.connect(out);
    }
  },
  // 电钢琴（简单的调频）：温柔的敲击感
  epiano(c, out, m, t, dur, v) {
    const f = hz(m), g = c.createGain();
    const end = adsr(g, t, v * 1.25, 0.006, 0.9, 0.28, dur, 0.22);
    const car = osc(c, 'sine', f, t, end), mod = osc(c, 'sine', f * 2, t, end), mg = c.createGain();
    mg.gain.setValueAtTime(f * 1.5, t); mg.gain.exponentialRampToValueAtTime(f * 0.18, t + 0.35);
    mod.connect(mg); mg.connect(car.frequency); car.connect(g);
    const tine = osc(c, 'sine', f * 4, t, t + 0.12), tg = c.createGain(); tg.gain.setValueAtTime(v * 0.16, t); tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    tine.connect(tg); tg.connect(out); g.connect(out);
  },
  // 拨弦（和弦伴奏用）：短促、明亮
  pluck(c, out, m, t, dur, v) {
    const f = hz(m), g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 1; lp.frequency.setValueAtTime(Math.min(7000, f * 7), t); lp.frequency.exponentialRampToValueAtTime(Math.max(400, f * 1.6), t + 0.16);
    const d = Math.max(0.16, dur * 1.1);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v * 2, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    const a = osc(c, 'sawtooth', f, t, t + d + 0.03), b = osc(c, 'triangle', f, t, t + d + 0.03, -5);
    a.connect(lp); b.connect(lp); lp.connect(g); g.connect(out);
  },
};
function padChord(c, out, tones, t, dur, v) {
  const g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300; lp.Q.value = 0.4;
  const a = Math.min(0.5, dur * 0.3), end = t + dur + 0.6;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + dur - 0.05); g.gain.linearRampToValueAtTime(0.0001, end);
  for (const m of tones) for (const dt of [-7, 7]) osc(c, 'sawtooth', hz(m + 12), t, end + 0.02, dt).connect(lp);
  lp.connect(g); g.connect(out);
}
function bassNote(c, out, m, t, dur, v, kind) {
  const f = hz(m), g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.9;
  lp.frequency.setValueAtTime(kind === 'bounce' ? 1500 : 900, t); lp.frequency.exponentialRampToValueAtTime(kind === 'bounce' ? 420 : 320, t + 0.18);
  const end = adsr(g, t, v, 0.008, 0.25, 0.55, dur * (kind === 'bounce' ? 0.6 : 0.92), 0.07);
  const a = osc(c, kind === 'bounce' ? 'square' : 'sawtooth', f, t, end), b = osc(c, 'sine', f, t, end), ag = c.createGain(); ag.gain.value = kind === 'bounce' ? 0.5 : 0.4;
  a.connect(ag); ag.connect(lp); b.connect(lp); lp.connect(g); g.connect(out);
}
function nz(c, out, t, d, v, type, freq, q = 0.8, a = 0.002) {
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf(c); s.loop = true; s.loopStart = Math.random() * 0.5; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.9); s.stop(t + d + 0.03);
}
const DRUM = {
  k(c, out, t, v) {
    const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.11);
    g.gain.setValueAtTime(v * 1.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.26);
    nz(c, out, t, 0.02, v * 0.25, 'lowpass', 2500);
  },
  s(c, out, t, v) {
    nz(c, out, t, 0.15, v * 0.75, 'bandpass', 2300, 0.6);
    const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(165, t + 0.08);
    g.gain.setValueAtTime(v * 0.55, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.12);
  },
  c(c, out, t, v) { for (const dt of [0, 0.011, 0.023]) nz(c, out, t + dt, dt === 0.023 ? 0.14 : 0.02, v * 0.7, 'bandpass', 1500, 1.1); },
  r(c, out, t, v) {
    for (const f of [830, 1710]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(v * 0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.05); }
  },
  h(c, out, t, v) { nz(c, out, t, 0.04, v * 0.42, 'highpass', 8200); },
  o(c, out, t, v) { nz(c, out, t, 0.2, v * 0.4, 'highpass', 7600); },
  sh(c, out, t, v) { nz(c, out, t, 0.07, v * 0.36, 'bandpass', 6200, 0.9, 0.014); },
  j(c, out, t, v) {
    nz(c, out, t, 0.09, v * 0.3, 'highpass', 9500);
    for (const f of [5270, 6820, 8130]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(v * 0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.14); }
  },
};
const VEL = { x: 0.78, X: 1, o: 0.4 };

// ───────── 曲目：桃音的主题和变奏 ─────────
// 六首氛围曲（日常、可爱、温柔、夜晚、节日、神秘）是 audio.js 里安静的八音盒循环；这里只写「桃音的主题」。
// 同一段旋律（D 大调，f#–f#–a 的小跳是她的招呼）换速度、调、乐器和节奏，贯穿整个故事：
//   taoyin 轻快的本体（标题画面也用它）/ taoyin_work 营业日的散步版 / taoyin_night 睡前的摇篮曲 / taoyin_tender 温柔版 / taoyin_divine 神术版 / taoyin_finale 终章
// tr：整首移调（半音）。
const BACK = '....x.......x...';
// 主题：A（问）A2（答，收在高音 d）B（抒情的中段）
const TH = {
  chA: 'D | D | G | A | Bm | G | Em A7 | D',
  A: `f#5 . f#5 a5 - f#5 d5 . | e5 f#5 e5 d5 - . a4 . | b4 . b4 d5 - b4 g5 . | f#5 e5 - c#5 e5 - . a4 |
      f#5 . f#5 a5 - b5 a5 . | g5 a5 g5 f#5 - . d5 . | e5 . g5 e5 c#5 e5 a5 g5 | f#5 - d5 - . . . a4`,
  A2: `f#5 . f#5 a5 - f#5 d5 . | e5 f#5 e5 d5 - . a4 . | b4 . b4 d5 - b4 g5 . | f#5 e5 - c#5 e5 - . a4 |
       f#5 . f#5 a5 - b5 d6 . | b5 a5 g5 b5 - . a5 . | g5 . e5 g5 a5 c#6 e6 c#6 | d6 - - . a5 . d5 .`,
  chB: 'G | A | F#m | Bm | G | A | D | A7',
  B: `b5 - - g5 d5 - g5 b5 | a5 - - e5 c#5 - e5 a5 | a5 - f#5 - c#5 - f#5 a5 | b5 - - - f#5 - d5 - |
      g5 - b5 - d6 - b5 g5 | a5 - c#6 - e6 - c#6 a5 | f#6 - - d6 a5 - f#5 - | e5 g5 a5 c#6 e6 . . .`,
  // 慢版用的旋律：同一条线，去掉跳音
  slowA: `f#5 - - a5 - f#5 d5 - | e5 - f#5 e5 d5 - a4 - | b4 - - d5 - b4 g5 - | f#5 e5 - c#5 e5 - - . |
          f#5 - - a5 - b5 a5 - | g5 - a5 g5 f#5 - d5 - | e5 - g5 e5 c#5 - e5 - | d5 - - - . . . .`,
  slowA2: `f#5 - - a5 - f#5 d5 - | e5 - f#5 e5 d5 - a4 - | b4 - - d5 - b4 g5 - | f#5 e5 - c#5 e5 - - . |
           f#5 - - a5 - b5 d6 - | b5 - a5 g5 b5 - a5 - | g5 - e5 g5 a5 - c#6 - | d6 - - - . . . .`,
};
const TRACKS = {
  // 本体：轻快。八音盒主旋律，拨弦打后半拍，沙锤轻轻晃；中段换笛子
  taoyin: {
    bpm: 118, swing: 0.1, level: 0.8,
    mix: { lead: 1.9, ctr: 0.45, comp: 0.42, bass: 0.7, pad: 0.4, drum: 0.45 },
    form: ['A', 'A2', 'B', 'A2'],
    sections: (() => {
      const base = { chords: TH.chA, lead: 'bell', bass: 'r . . . 5 . . . | r . . . 5 . 8 .', bassKind: 'bounce', comp: '. x . x . x . x', compInst: 'pluck' };
      return {
        A: { ...base, mel: TH.A, drums: { sh: '..o...o...o...o.' } },
        A2: { ...base, mel: TH.A2, dbl: 'bell', drums: { sh: 'x.o.x.o.x.o.x.o.', r: BACK } },
        B: { chords: TH.chB, mel: TH.B, lead: 'flute', pad: 0.8, bass: 'r - - . 5 - 8 .', bassKind: 'bounce', comp: '0 2 1 2 0 2 1 2', compInst: 'pluck',
          ctr: `. . . . . . . . | . . . . . . . . | . . . . . . . . | . . d6 f#6 . . . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . a5 c#6 e6`,
          drums: { sh: 'x.o.x.o.x.o.x.o.', r: BACK } },
      };
    })(),
  },
  // 营业日：主题的散步版。慢一档，笛子吹主旋律，电钢琴分解和弦，鼓只有沙锤和边击；每个营业日都听得到
  taoyin_work: {
    bpm: 100, swing: 0.13, level: 0.72,
    mix: { lead: 0.85, ctr: 0.45, comp: 0.6, bass: 0.65, pad: 0.5, drum: 0.4 },
    form: ['A', 'A2', 'B', 'A2'],
    sections: (() => {
      const base = { chords: TH.chA, lead: 'flute', pad: 0.5, bass: 'r - - . 5 - . . | r - - . 5 - 8 .', comp: '0 1 2 1 3 1 2 1', compInst: 'epiano' };
      return {
        A: { ...base, mel: TH.A, drums: { sh: '..o...o...o...o.' } },
        A2: { ...base, mel: TH.A2, drums: { sh: 'x.o.x.o.x.o.x.o.', r: BACK },
          ctr: `. . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . a5 c#6 | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . f#5 a5 d6` },
        B: { chords: TH.chB, mel: TH.B, lead: 'bell', pad: 0.8, bass: 'r - - - . . 5 -', comp: 'x - - . . x - .', compInst: 'epiano', drums: { sh: '..o...o...o...o.' } },
      };
    })(),
  },
  // 睡前：摇篮曲。慢下来，降到 C 大调，只剩八音盒、电钢琴和一点铺底
  taoyin_night: {
    bpm: 66, swing: 0, level: 0.75, tr: -2, delay: 0.42,
    mix: { lead: 1.7, ctr: 0.4, comp: 0.75, bass: 0.55, pad: 0.8, drum: 0 },
    form: ['A', 'A2'],
    sections: (() => {
      const base = { chords: 'D | D/F# | G | A7 | Bm | G | Em7 A7 | D', lead: 'bell', pad: 0.8, bass: 'r - - - - - - -', comp: '0 . 2 . 1 . 2 .', compInst: 'epiano' };
      return {
        A: { ...base, mel: TH.slowA },
        A2: { ...base, mel: TH.slowA2, ctrInst: 'flute',
          ctr: `a4 - - - - - - - | a4 - - - - - - - | b4 - - - - - - - | a4 - - - - - - - | f#4 - - - - - - - | g4 - - - - - - - | g4 - - - a4 - - - | f#4 - - - - - - -` },
      };
    })(),
  },
  // 温柔：小桃认真起来的时候。升到 F 大调，笛子主旋律，电钢琴伴奏
  taoyin_tender: {
    bpm: 80, swing: 0, level: 0.7, tr: 3, delay: 0.36,
    mix: { lead: 0.9, ctr: 0.5, comp: 0.7, bass: 0.6, pad: 0.75, drum: 0 },
    form: ['A', 'B', 'A2'],
    sections: (() => {
      const base = { chords: 'D | D/F# | Gmaj7 | A | Bm | G | Em7 A7 | D', lead: 'flute', pad: 0.9, bass: 'r - - - . . r 5', comp: '0 1 2 1 3 1 2 1', compInst: 'epiano' };
      return {
        A: { ...base, mel: TH.slowA },
        A2: { ...base, mel: TH.slowA2,
          ctr: `. . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . . . a5 c#6 | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . f#5 a5 d6 .` },
        B: { chords: TH.chB, mel: TH.B, lead: 'bell', pad: 1, bass: 'r - - - . . 5 -', comp: 'x - - . . x - .', compInst: 'epiano' },
      };
    })(),
  },
  // 神术：爱神的样子。主题拉长，升到 E，#4 音（利底亚）让它悬在半空；没有鼓，回声很长
  taoyin_divine: {
    bpm: 72, swing: 0, level: 0.85, tr: 2, delay: 0.5,
    mix: { lead: 1.9, ctr: 0.5, comp: 0.85, bass: 0.55, pad: 1, drum: 0 },
    form: ['A', 'A2'],
    sections: (() => {
      const A = { chords: 'Dadd9 | E/D | Bm | Gmaj7 | Dadd9 | E/D | G A | Dsus2', lead: 'bell', pad: 1, bass: 'r - - - - - - -', comp: '0 1 2 3 2 1 2 .', compInst: 'bell',
        mel: `. . f#5 - a5 - f#5 - | . . e5 - g#5 - b5 - | . . f#5 - a5 - b5 - | a5 - - - f#5 - - - |
              . . f#5 - a5 - d6 - | . . e6 - b5 - g#5 - | g5 - b5 - a5 - c#6 - | d6 - - - . . . .` };
      return { A, A2: { ...A, ctrInst: 'flute', ctr: `d5 - - - - - - - | e5 - - - - - - - | d5 - - - - - - - | b4 - - - d5 - - - | d5 - - - - - - - | e5 - - - - - - - | d5 - - - e5 - - - | d5 - - - - - - -` } };
    })(),
  },
  // 终章：大家都在。本体的完整编制——笛子和八音盒齐奏，加底鼓、拍手和镲
  taoyin_finale: {
    bpm: 124, swing: 0.1, level: 1.1,
    mix: { lead: 1, ctr: 0.6, comp: 0.5, bass: 0.8, pad: 0.5, drum: 0.7 },
    form: ['A', 'A2', 'B', 'A2'],
    sections: (() => {
      const base = { chords: TH.chA, lead: 'flute', dbl: 'bell', pad: 0.5, bass: 'r . 8 . 5 . 8 . | r . 8 . 5 . 8 5', bassKind: 'bounce', comp: '. x . x . x . x', compInst: 'pluck' };
      return {
        A: { ...base, mel: TH.A, drums: { k: 'x.......x.......', r: BACK, sh: 'x.o.x.o.x.o.x.o.' } },
        A2: { ...base, mel: TH.A2, drums: { k: 'x.......x.x.....', c: BACK, h: 'x.x.x.x.x.x.x.x.', sh: '..o...o...o...o.' }, fill: { k: 'x.......x.......', s: '..........x.x.xX' } },
        B: { chords: TH.chB, mel: TH.B, lead: 'flute', dbl: 'bell', pad: 1, bass: 'r - . r 5 - 8 .', bassKind: 'bounce', comp: '0 2 1 2 0 2 1 2', compInst: 'pluck',
          drums: { k: 'x.......x.x.....', s: BACK, h: 'x.x.x.x.x.x.x.x.', o: '..............x.' }, fill: { k: 'x.......x.......', s: '....x.....x.xxXX' } },
      };
    })(),
  },
};
let compiled = null;
const tracks = () => compiled ||= Object.fromEntries(Object.entries(TRACKS).map(([k, t]) => [k, compileTrack(t, k)]));
export const hasTrack = name => !!TRACKS[name];
export const trackNames = () => Object.keys(TRACKS);

// ───────── 演奏 ─────────
// 给一首曲子搭好声部和效果，返回 { play(step, time), spb, fade(), kill() }
export function makePlayer(c, dest, name, { solo = null } = {}) {
  const T = tracks()[name];
  const out = c.createGain(); out.connect(dest);
  const verb = c.createConvolver(); verb.buffer = reverbBuf(c); const vg = c.createGain(); vg.gain.value = 0.5; verb.connect(vg); vg.connect(out);
  const s16 = 60 / T.bpm / 4;
  const dl = c.createDelay(1.5), fb = c.createGain(), dlp = c.createBiquadFilter(), dg = c.createGain();
  dl.delayTime.value = s16 * 3; fb.gain.value = 0.3; dlp.type = 'lowpass'; dlp.frequency.value = 2600; dg.gain.value = T.delay ?? 0.3;
  dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(dg); dg.connect(out);
  const chan = (k, lv, pan, rv, dly = 0) => {
    const g = c.createGain(); g.gain.value = solo && solo !== k ? 0 : lv * T.mix[k] * T.level;
    let tail = g;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); tail = p; }
    tail.connect(out);
    if (rv) { const s = c.createGain(); s.gain.value = rv; tail.connect(s); s.connect(verb); }
    if (dly) { const s = c.createGain(); s.gain.value = dly; tail.connect(s); s.connect(dl); }
    return g;
  };
  const ch = { lead: chan('lead', 0.2, 0, 0.3, 0.22), ctr: chan('ctr', 0.3, 0.3, 0.4, 0.3), comp: chan('comp', 0.24, -0.28, 0.25), pad: chan('pad', 0.05, 0, 0.5), bass: chan('bass', 0.165, 0, 0), drum: chan('drum', 0.6, 0.08, 0.1) };
  const swing = T.swing * s16 * 2, tr = T.tr || 0;
  const play = (step, t0) => {
    step %= T.total;
    let si = T.starts.length - 1; while (T.starts[si] > step) si--;
    const S = T.form[si], src = S.src, s = step - T.starts[si], bar = Math.floor(s / 16), i = s % 16;
    const t = t0 + (i % 4 >= 2 ? swing : 0);
    const mel = S.mel?.get(s);
    if (mel) {
      const d = mel.len * s16, acc = i % 8 === 0 ? 1 : i % 4 === 0 ? 0.92 : 0.84;
      INST[src.lead || 'bell'](c, ch.lead, mel.m + tr, t, d, acc);
      if (src.dbl) INST[src.dbl](c, ch.ctr, mel.m + 12 + tr, t, d, 0.5);
    }
    const ctr = S.ctr?.get(s);
    if (ctr) INST[src.ctrInst || 'bell'](c, ch.ctr, ctr.m + tr, t, ctr.len * s16, 0.9);
    if (i % 2 === 0) {
      const e = s / 2, cd = S.chords[e];
      const b = S.bass?.(e);
      if (b && b !== '.' && b !== '-') bassNote(c, ch.bass, (b === '5' ? cd.fifth : b === '3' ? cd.third : b === '8' ? cd.bass + 12 : cd.bass) + tr, t, S.bassLen(e) * s16 * 2, i === 0 ? 1 : 0.85, src.bassKind);
      const k = S.comp?.(e);
      if (k && k !== '.' && k !== '-') {
        const d = S.compLen(e) * s16 * 2, inst = INST[src.compInst || 'pluck'];
        if (k === 'x') cd.tones.forEach((m, n) => inst(c, ch.comp, m + 12 + tr, t + n * 0.006, d, 0.7));
        else { const n = +k, m = cd.tones[n % cd.tones.length] + 12 * Math.floor(n / cd.tones.length); inst(c, ch.comp, m + 12 + tr, t, Math.max(d, s16 * 3), n === 0 ? 1 : 0.8); }
      }
      if (src.pad) { const cg = S.changes.find(x => x.e === e); if (cg) padChord(c, ch.pad, cg.c.tones.map(m => m + tr), t0, cg.len * s16 * 2, src.pad); }
    }
    for (const k in S.drums) { const v = VEL[S.drums[k][bar]?.[i]]; if (v) DRUM[k](c, ch.drum, t, v); }
  };
  return {
    play, s16, total: T.total, out,
    fadeIn(t, d = 0.25) { out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(1, t + d); },
    fadeOut(t, d = 0.35) { out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0.0001, t, d / 3); setTimeout(() => { try { out.disconnect(); fb.disconnect(); } catch { /* 已经断开 */ } }, (d + 2.5) * 1000); },
  };
}
// 调试：离线渲染一段，返回每个声道的采样（dev 用来量音量）
export async function renderTrack(name, seconds = 20, opts = {}) {
  const sr = 44100, c = new OfflineAudioContext(2, Math.floor(sr * seconds), sr);
  const p = makePlayer(c, c.destination, name, opts);
  for (let step = 0, t = 0.05; t < seconds; step++, t += p.s16) p.play(step, t);
  const buf = await c.startRendering();
  return [buf.getChannelData(0), buf.getChannelData(1)];
}
