// 无头模拟：用几种策略的机器人跑完 10/10 → 七夕（营业日＋ChatGPT 章节日交替），看各章节点成几对。
// node dev/sim.js [局数]
import * as S from '../public/js/sim.js';
import { CAST, MEN, WOMEN, VENUES } from '../public/js/cast.js';

const RUNS = Number(process.argv[2] || 200);
const WHISPER = !process.argv.includes('nowhisper');
let stat;

function bestVenue(a, b) {
  let best = 'cafe', sc = -1;
  for (const [id, v] of Object.entries(VENUES)) {
    let n = 0;
    for (const x of [a, b]) {
      if (v.tags.some(t => CAST[x].like.includes(t))) n += 2;
      for (const r of CAST[x].rules) if (r.when?.tag && v.tags.includes(r.when.tag)) n += (r.self?.affinity || 0) + (r.self?.spark || 0) / 2 > 0 ? 1 : -2;
    }
    if (n > sc) { sc = n; best = id; }
  }
  return best;
}

// 策略：skill=玩家水平（0.3 乱聊，0.7 普通，1 高手）；focus=专注几对
function play(seed, skill, focus) {
  const s = S.newSimState(seed);
  S.enterSchedule(s);
  let actions = 0, nights = 0, scenes = 0;
  const targets = [];
  for (const a of MEN) for (const b of WOMEN) if (CAST[a].potential.includes(b) || CAST[b].potential.includes(a)) targets.push([a, b]);
  targets.sort(() => S.rng(s) - 0.5);
  const firsts = [], flags = {};
  let asks = 0, answered = 0;
  const at = {}, pushes = { natural: 0, push: 0 };
  while (true) {
    const ev = S.eventToday(s);
    // 章节日：演 ChatGPT 章节（不花行动点、没有夜晚），只结算告白节点
    if (ev) {
      if (ev.id === S.END_ID) break;
      S.groupActivity(s, Object.keys(s.joined).filter(id => S.available(s, id)), ['amusement', 'boardgame', 'park', 'cafe'][Math.floor(S.rng(s) * 4)]);
      if (ev.id === 'ch6' || ev.id === 'ch8') {           // @action 1：章节里的一次核心行动（约最有戏的一对）
        const tp = S.topPairs(s, 1)[0]; if (tp) { S.simulateDate(s, tp.a, tp.b, bestVenue(tp.a, tp.b)); actions++; }
      }
      if (ev.goal) for (const [a2, b2, kind] of S.milestonePairs(s, ev.goal, ev.soft)) { S.confess(s, a2, b2); firsts.push(ev.id + (kind === 'push' ? '推' : '')); pushes[kind]++; scenes++; }
      at[ev.id] = s.couples.length;
      scenes++;
      S.advance(s);
      continue;
    }
    const active = targets.filter(([a, b]) => S.available(s, a) && S.available(s, b)).slice(0, focus);
    while (s.ap > 0 && active.length) {
      const [a, b] = active[Math.floor(S.rng(s) * active.length)];
      const needA = S.keyGrowth(s, a) < 56, needB = S.keyGrowth(s, b) < 56;
      if ((needA || needB) && S.rng(s) < 0.6) {
        const id = needA && (!needB || S.rng(s) < 0.5) ? a : b;
        if (s.power >= 4 && S.rng(s) < 0.4) S.bless(s, id);
        const keys = CAST[id].obstacles.map((o, i) => o.key ? i : -1).filter(i => i >= 0);
        const hit = S.rng(s) < skill ? keys.sort((x, y) => s.members[id].obst[x] - s.members[id].obst[y])[0] : (S.rng(s) < 0.4 ? Math.floor(S.rng(s) * 5) : -1);
        S.applyConsult(s, id, { obstacle_hit: hit, advice_quality: S.rng(s) < skill ? 2 : 1, trust_delta: 1 });
        // 传话：乱聊的老板更爱「她说她喜欢你」
        if (WHISPER && S.rng(s) < (1 - skill) * 0.3) { const o = id === a ? b : a; const rr = S.applyRelay(s, id, o, 'likes'); if (rr && !rr.repeat) stat.relay[rr.truth ? 'true' : 'false']++; }
      } else {
        S.simulateDate(s, a, b, bestVenue(a, b));
        // 约会耳麦：知道对方心动点就更容易说中
        if (WHISPER) {
          const coached = S.rng(s) < 0.5 ? a : b, listener = coached === a ? b : a;
          const knows = (s.members[listener].revealed.charm || []).includes('heart');
          const ph = knows ? 0.5 + 0.4 * skill : 0.2 + 0.3 * skill, pm = 0.35 * (1 - skill);
          const x = S.rng(s), landed = x < ph ? 1 : x < ph + pm ? -1 : 0;
          const f = S.whisperRoll(s, coached);
          const r = S.applyWhisper(s, coached, listener, f, f === 0 ? (S.rng(s) < 0.3 ? 1 : 0) : landed);
          stat.whisper[r.landed + 1]++;
        }
        for (const l of S.settleLies(s, a, b)) stat.lies[l.kind]++;
      }
      s.ap--; actions++;
    }
    if (s.power >= 7 && active.length) { const [a, b] = active[0]; S.boost(s, a, b); }
    const evs = S.nightDirector(s);
    if (evs.some(e => e.type === 'ask')) asks++;
    // 回复会员私信（八成会回；说中率随水平）
    if (s.pending && S.rng(s) < 0.8) {
      const id = s.pending.id;
      const keys = CAST[id].obstacles.map((o, i) => o.key ? i : -1).filter(i => i >= 0);
      const hit = S.rng(s) < skill ? keys[Math.floor(S.rng(s) * keys.length)] : -1;
      S.answerDm(s, { obstacle_hit: hit, advice_quality: S.rng(s) < skill ? 2 : 1, trust_delta: 1 });
      answered++;
    }
    nights++;
    let budget = 2;
    const c = s.day >= S.keyToDay(S.FIRST_CONFESS_DAY) ? S.nightConfession(s) : null;
    if (c) { S.confess(s, c.a, c.b); firsts.push(S.dateLabel(s.day)); scenes++; budget--; }
    const h = S.heartEventCandidate(s, flags);
    if (h && budget > 0) { S.heartEffect(s, h.id, h.partner); flags['heart_' + h.id] = S.dateLabel(s.day); scenes++; budget--; }
    const b = S.bondEventCandidate(s, flags);
    if (b && budget > 0) { flags[b.id] = S.dateLabel(s.day); scenes++; budget--; }
    if (S.rng(s) < 0.7) s.bond = Math.min(100, s.bond + S.TUNING.bond.nightChat);
    S.advance(s);
  }
  return { couples: s.couples.length, firsts, s, flags, asks, answered, actions, nights, scenes, at, pushes };
}

for (const [label, skill, focus] of [['乱聊', 0.3, 5], ['普通', 0.65, 3], ['高手', 0.95, 3]]) {
  const res = [];
  stat = { whisper: [0, 0, 0], lies: { true: 0, exposed: 0 }, relay: { true: 0, false: 0 } };
  for (let i = 0; i < RUNS; i++) res.push(play(1000 + i, skill, focus));
  if (WHISPER) console.log(`[${label}] 耳麦 踩雷/一般/心动 ${stat.whisper.map(n => (n / RUNS).toFixed(1)).join('/')} 次每局　传话 真${(stat.relay.true / RUNS).toFixed(1)} 假${(stat.relay.false / RUNS).toFixed(1)}　谎话结局 弄假成真${(stat.lies.true / RUNS).toFixed(1)} 露馅${(stat.lies.exposed / RUNS).toFixed(1)}`);
  const dist = [0, 0, 0, 0, 0, 0];
  res.forEach(r => dist[Math.min(5, r.couples)]++);
  const ok = res.filter(r => r.couples >= 3).length;
  const first = res.filter(r => r.firsts[0]).map(r => r.firsts[0]);
  const hearts = res.reduce((n, r) => n + Object.keys(r.flags).filter(k => k.startsWith('heart_')).length, 0) / RUNS;
  const bonds = ['tb_dark'].map(k => k + ' ' + (res.filter(r => r.flags[k]).length / RUNS * 100).toFixed(0) + '%').join(' ');
  const asks = res.reduce((n, r) => n + r.asks, 0) / RUNS;
  const avg = k => (res.reduce((n, r) => n + r[k], 0) / RUNS).toFixed(1);
  const atAvg = id => (res.reduce((n, r) => n + (r.at[id] ?? 0), 0) / RUNS).toFixed(2);
  const pAvg = k => (res.reduce((n, r) => n + r.pushes[k], 0) / RUNS).toFixed(2);
  console.log(`[${label}] 营业日 ${avg('nights')}　行动 ${avg('actions')}　作者场景 ${avg('scenes')}　章节节点推过线 平均 ${pAvg('push')} 对（自然够格 ${pAvg('natural')}）`);
  console.log(`[${label}] 双十一 ${atAvg('ch5')} 对　圣诞 ${atAvg('ch6')}　情人节 ${atAvg('ch8')}　520 ${atAvg('ch9')}　（目标 0 / ≥1 / 2 / 3）　双十一非 0 的局 ${res.filter(r => r.at.ch5 > 0).length}`);
  console.log(`[${label}] 心动事件 平均 ${hearts.toFixed(1)}/10 人　羁绊 ${bonds}　私信求助 平均 ${asks.toFixed(1)} 次`);
  console.log(`[${label}] 达成三对 ${(ok / RUNS * 100).toFixed(0)}%  对数分布 ${dist.map((n, i) => i + ':' + n).join(' ')}  首对样例 ${first.slice(0, 5).join(' ')}`);
}
const one = play(7, 0.65, 3);
console.log('样例一局：', one.s.couples.map(c => `${CAST[c.a].name}×${CAST[c.b].name}@${S.dateLabel(c.day)}(${CAST[c.by].name}先开口)`).join('，'));
console.log('样例一局作者场景：', Object.entries(one.flags).map(([k, v]) => `${k.replace('heart_', '💗')}@${v}`).join('，'));

// 诊断：普通玩家一局结束时，潜在对的数值
if (process.argv[3] === 'diag') {
  const r = play(11, 0.65, 3).s;
  for (const a of MEN) for (const b of WOMEN) {
    if (!(CAST[a].potential.includes(b) || CAST[b].potential.includes(a))) continue;
    const x = S.R(r, a, b), y = S.R(r, b, a);
    console.log(CAST[a].name, CAST[b].name, `aff ${x.affinity}/${y.affinity} spark ${x.spark}/${y.spark} growth ${S.keyGrowth(r, a)}/${S.keyGrowth(r, b)}`);
  }
}
