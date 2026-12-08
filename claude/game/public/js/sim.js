// 《心动补习班》中后期试验沙盒：纯逻辑（无 DOM），浏览器和 dev/sim.js 共用。
// 数值全是试验值，调参看 TUNING。
import { CAST, MEMBER_IDS, MEN, WOMEN, VENUES } from './cast.js';
import { TASTE } from './tactics.js';

export const TUNING = {
  apPerDay: 3,
  powerMax: 10, powerRegen: 3, powerOnCouple: 3,
  confess: { affinity: 48, spark: 38, growth: 40 },     // 12/4 新流程只有 8 个营业日，门槛从 60/50/50 下调
  date: { affinity: 7, spark: 6, trust: 4, like: { affinity: 4, spark: 3 }, potentialSparkMul: 1.3 },
  consult: { loosen: [3, 13, 22], blessedCap: 32, trustCap: 3 },
  // 小桃技能（12/8 重做）：透视＝看清一个人；祝福＝这一次一定被认真听、效果加倍；巧合＝不花行动点让两个人偶遇；心声＝选之前先看到每个选项的结果
  skill: { perceive: 1, bless: 2, chance: 3, mind: 2 },
  skillBond: { perceive: 0, bless: 0, chance: 25, mind: 45 },     // 羁绊到了才会用（陪小桃、深夜聊天、羁绊事件涨羁绊）
  chance: { affinity: 7, spark: 5, trust: 3 },
  // 咨询（来访／约谈）：三个固定建议 good/half/bad，或者自由输入、或者交给他自己（skip）
  advice: { loosen: { good: 24, half: 12, bad: 2, skip: 7 }, trust: { good: 6, half: 3, bad: 0, skip: 1 }, blessMul: 1.5, sparkGood: 6 },
  visitors: 2, arcPartnerMin: 28,
  goal: 3,
  diminish: 125,               // 边际递减分母
  sparkDecay: 0,               // 轻松向：不见面也不会淡
  dm: { trust: 22, chance: 0.35, replyMul: 0.8 },                   // 会员私信老板（错过不扣分）
  heart: { growth: 30, affinity: 35, loosen: 12, spark: 8 },       // 心动事件
  bond: { taoyin: 10, nightChat: 5 },                                 // 小桃羁绊
  // 约会耳麦：老板在约会现场给一方出主意，另一方的真实喜好决定效果
  whisper: { followBase: 0.35, followCap: 0.95, hit: { spark: 9, affinity: 4 }, ok: { affinity: 2, spark: 2 }, miss: { affinity: -1, spark: -1 }, trustHit: 3, trustMiss: 0, improvMul: 0.6 },
  // 传话：「她说她喜欢你」——真的就是助攻，假的会在下次两人见面时露馅
  relay: { spark: 6, affinity: 3, likeTrue: 40, exposeTrust: -3, exposeAff: -1, truthBonus: 6, dislike: -2 },
  // 节日魔法与七夕保底
  festival: { pairs: 2, affinity: 6, spark: 8, loosen: 8, rescueMin: 35 },
};

export const START = new Date(Date.UTC(2026, 9, 1));   // 2026-10-01
// ChatGPT V0.3–V0.5 全流程：第一～四章之后，「营业日」和「章节」交替。
// 有 id 的是章节日（演 ChatGPT 的章节剧本）；没有 id 的是营业日（3 行动点的撮合沙盒）。
// goal：这一章结束时至少几对（圣诞保底 1，情人节争取 2，520 凑满 3）；soft＝只在两人互相有好感时才推。
export const END_ID = 'ch11';
export const SCHEDULE = [
  { date: '2026-10-10', act: 1 }, { date: '2026-10-24', act: 1 },
  { date: '2026-11-11', act: 1, id: 'ch5', name: '单身的人也要过节！', actEnd: true },
  { date: '2026-11-25', act: 2 }, { date: '2026-12-10', act: 2 },
  { date: '2026-12-24', act: 2, id: 'ch6', name: '圣诞节之前，一定要脱单吗？', goal: 1 },
  { date: '2027-01-09', act: 2, id: 'ch7', name: '爱神小姐的休息日', actEnd: true },
  { date: '2027-01-23', act: 3 }, { date: '2027-02-06', act: 3 },
  { date: '2027-02-14', act: 3, id: 'ch8', name: '情人节的巧克力，究竟该送给谁？', goal: 2, soft: true },
  { date: '2027-03-20', act: 3 }, { date: '2027-04-24', act: 3 },
  { date: '2027-05-20', act: 3, id: 'ch9', name: '喜欢一个人，原来会变成这样', goal: 3 },
  { date: '2027-08-07', act: 3, id: 'ch10', name: '夏天结束之前' },
  { date: '2027-08-08', act: 3, id: 'ch11', name: '第零次告白' },
];
// 圣诞之前不会自然告白（双十一 0/3、圣诞第一对是剧本节点）
export const FIRST_CONFESS_DAY = '2026-12-24';
export const FIXED_EVENTS = SCHEDULE.filter(e => e.id);

// ───────── 工具 ─────────
export function rng(state) {        // mulberry32，种子存在 state 里，保证可复现
  let t = (state.seed = (state.seed + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(v)));
export const dayToDate = d => new Date(START.getTime() + d * 864e5);
export const dateKey = d => dayToDate(d).toISOString().slice(0, 10);
export const dateLabel = d => { const x = dayToDate(d); return `${x.getUTCMonth() + 1}月${x.getUTCDate()}日`; };
export const keyToDay = k => Math.round((new Date(k + 'T00:00:00Z') - START) / 864e5);
const week = d => Math.floor(d / 7);
const pk = (a, b) => a + '>' + b;
export const isCross = (a, b) => CAST[a].gender !== CAST[b].gender;
export const coupleKey = (a, b) => [a, b].sort().join('+');

// ───────── 初始化 ─────────
export function newSimState(seed = 20261001) {
  const s = {
    seed, day: 0, ap: TUNING.apPerDay, power: 6, bond: 10,
    members: {}, rel: {}, couples: [], log: [], inbox: [], blessed: null, joined: {}, lies: [],
  };
  for (const id of MEMBER_IDS) {
    s.members[id] = { trust: 15, obst: CAST[id].obstacles.map(() => 0), revealed: { rules: [], obst: [], charm: [], taste: [], like: false }, wk: -1, wkDates: 0, memories: [], arc: 0 };
    s.joined[id] = true;
  }
  for (const a of MEMBER_IDS) for (const b of MEMBER_IDS) {
    if (a === b || !isCross(a, b)) continue;
    const pot = CAST[a].potential.includes(b);
    s.rel[pk(a, b)] = { affinity: 12 + (pot ? 8 : 0), spark: 4 + (pot ? 4 : 0), trust: 10, fake: 0 };
  }
  return s;
}

export const R = (s, a, b) => s.rel[pk(a, b)];
export function keyGrowth(s, id) {
  const ob = CAST[id].obstacles, m = s.members[id];
  const keys = ob.map((o, i) => o.key ? i : -1).filter(i => i >= 0);
  return Math.round(keys.reduce((t, i) => t + m.obst[i], 0) / keys.length);
}
export const inCouple = (s, id) => s.couples.some(c => c.a === id || c.b === id);
export const available = (s, id) => s.joined[id] && !inCouple(s, id);

// ───────── 隐藏判定 ─────────
function ruleMatches(s, rule, self, partner, venue) {
  const w = rule.when;
  if (!w) return false;
  if (w.tag && !(venue && VENUES[venue].tags.includes(w.tag))) return false;
  if (w.partnerIn && !w.partnerIn.includes(partner)) return false;
  if (w.freqOver != null && s.members[self].wkDates <= w.freqOver) return false;
  return true;
}

export function applyDelta(s, a, b, d, notes, fakeSpark = false) {
  const r = R(s, a, b);
  if (!r) return;
  // 边际递减：越高越难涨（负值不递减）
  const g = (cur, v) => v > 0 ? v * (1 - cur / TUNING.diminish) : v;
  if (d.affinity) r.affinity = clamp(r.affinity + g(r.affinity, d.affinity));
  if (d.trust) r.trust = clamp(r.trust + g(r.trust, d.trust));
  if (d.spark) {
    if (fakeSpark && d.spark > 0) r.fake = clamp(r.fake + d.spark);
    else r.spark = clamp(r.spark + g(r.spark, d.spark));
  }
}

// ───────── 安排见面 ─────────
// 返回结果报告（引擎先算好，AI 只负责演出）
export function simulateDate(s, a, b, venue, opts = {}) {
  if (!isCross(a, b)) throw new Error('试验版只撮合异性会员');
  const T = TUNING.date, v = VENUES[venue], notes = [], totals = {};
  for (const id of [a, b]) {                          // 每周约会计数
    const m = s.members[id];
    if (m.wk !== week(s.day)) { m.wk = week(s.day); m.wkDates = 0; }
    m.wkDates++;
  }
  for (const [x, y] of [[a, b], [b, a]]) {
    const before = { ...R(s, x, y) };
    const pot = CAST[x].potential.includes(y);
    const rnd = () => Math.floor(rng(s) * 3);
    const base = { affinity: T.affinity + rnd(), spark: Math.round((T.spark + rnd()) * (pot ? T.potentialSparkMul : 1)), trust: T.trust };
    if (v.tags.some(t => CAST[x].like.includes(t))) { base.affinity += T.like.affinity; base.spark += T.like.spark; }
    applyDelta(s, x, y, base);
    for (const rule of CAST[x].rules) {
      if (rule.noFirstConfess) continue;
      const hit = rule.when && (Object.keys(rule.when).length === 0 || ruleMatches(s, rule, x, y, venue));
      if (!hit) continue;
      if (rule.self) applyDelta(s, x, y, rule.self, notes, !!rule.fake);
      if (rule.obst) for (const [i, n] of Object.entries(rule.obst)) s.members[x].obst[i] = clamp(s.members[x].obst[i] + n);
      notes.push({ who: x, rule: rule.id, text: rule.text, revealed: s.members[x].revealed.rules.includes(rule.id) });
    }
    const after = R(s, x, y);
    totals[x] = { affinity: after.affinity - before.affinity, spark: after.spark - before.spark, trust: after.trust - before.trust, fake: after.fake - before.fake };
  }
  // 小意外：一起狼狈一次反而更亲近
  let mishap = null;
  if (rng(s) < 0.18) {
    mishap = ['突然下雨，两人挤在一把伞下', '点错了单，只好分着吃', '迷路走到了一条没去过的街', '排队排了一个小时'][Math.floor(rng(s) * 4)];
    for (const [x, y] of [[a, b], [b, a]]) applyDelta(s, x, y, { trust: 4, spark: 2 });
  }
  const ra = R(s, a, b), rb = R(s, b, a);
  const mood = (ra.spark + rb.spark) / 2 > 45 ? 'spark' : (ra.affinity + rb.affinity) / 2 > 45 ? 'warm' : totals[a].affinity < 2 || totals[b].affinity < 2 ? 'awkward' : 'normal';
  const report = { day: s.day, a, b, venue, totals, notes, mishap, mood };
  s.log.push({ type: 'date', ...report });
  return report;
}

// ───────── 约会耳麦 ─────────
// 照不照做由引擎掷骰（AI 天生太配合，测试里信任 15 也照做），AI 只演出和判断「对方吃不吃这一套」
export function whisperRoll(s, coached) {
  const W = TUNING.whisper;
  const p = Math.min(W.followCap, W.followBase + s.members[coached].trust / 100);
  if (rng(s) < p) return 1;
  return rng(s) < 0.5 ? 2 : 0;      // 2＝照做但走样，0＝没照做、自由发挥
}
// landed: -1 尴尬 / 0 一般 / 1 心动
export function applyWhisper(s, coached, listener, followed, landed, boost = 1) {
  const W = TUNING.whisper;
  landed = Math.max(-1, Math.min(1, Math.round(+landed || 0)));
  const mul = (followed === 0 ? W.improvMul : 1) * (landed > 0 ? boost : 1);   // 没照做：结果是会员自由发挥的，老板只担一半；祝福：心动加倍
  const d = landed > 0 ? W.hit : landed < 0 ? W.miss : W.ok;
  const before = { ...R(s, listener, coached) };
  const scaled = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Math.round(v * mul)]));
  applyDelta(s, listener, coached, scaled);
  applyDelta(s, coached, listener, { affinity: landed > 0 ? 2 : 0 });
  const m = s.members[coached];
  if (followed !== 0) m.trust = clamp(m.trust + (landed > 0 ? W.trustHit : landed < 0 ? W.trustMiss : 0));
  const rv = (s.members[listener].revealed.charm ||= []);
  const learned = landed > 0 ? 'heart' : landed < 0 ? 'mine' : null;
  const fresh = learned && !rv.includes(learned);
  if (fresh) rv.push(learned);
  const after = R(s, listener, coached);
  s.log.push({ type: 'whisper', day: s.day, coached, listener, followed, landed });
  return { landed, followed, learned: fresh ? learned : null, delta: { affinity: after.affinity - before.affinity, spark: after.spark - before.spark } };
}
// 离线判定：耳语里有没有对方的心动点/雷点关键词
export function offlineWhisper(listener, text) {
  const c = CAST[listener].charm;
  const h = c.hk.some(k => text.includes(k)), m = c.mk.some(k => text.includes(k));
  return h && !m ? 1 : m && !h ? -1 : 0;
}

// ───────── 传话 ─────────
export function applyRelay(s, to, about, claim) {
  const C = TUNING.relay;
  if (!about || !isCross(to, about) || !available(s, about)) return null;
  (s.lies ||= []);
  if (claim === 'dislikes') { applyDelta(s, to, about, { affinity: C.dislike }); s.log.push({ type: 'relay', day: s.day, to, about, claim }); return { claim, truth: null }; }
  if (claim !== 'likes') return null;
  const key = to + '>' + about;
  if ((s.relayed ||= []).includes(key)) return { claim, repeat: true };   // 同一句话说第二遍就不灵了
  s.relayed.push(key);
  const r = R(s, about, to);
  const truth = r.affinity >= C.likeTrue || r.spark >= 40;
  applyDelta(s, to, about, { spark: C.spark, affinity: C.affinity });     // 被人喜欢，总会多看两眼
  if (!truth && !s.lies.some(l => l.to === to && l.about === about)) s.lies.push({ to, about, day: s.day });
  s.log.push({ type: 'relay', day: s.day, to, about, claim, truth });
  return { claim, truth };
}
// 两人见面后核对谎话：对方那时已经真的有好感＝弄假成真，否则露馅
export function settleLies(s, a, b) {
  const C = TUNING.relay, out = [];
  s.lies = (s.lies || []).filter(l => {
    if (!((l.to === a && l.about === b) || (l.to === b && l.about === a))) return true;
    const r = R(s, l.about, l.to);
    if (r.affinity >= C.likeTrue || r.spark >= 40) {
      applyDelta(s, l.to, l.about, { spark: C.truthBonus }); applyDelta(s, l.about, l.to, { spark: C.truthBonus });
      out.push({ kind: 'true', ...l });
    } else {
      s.members[l.to].trust = clamp(s.members[l.to].trust + C.exposeTrust);
      applyDelta(s, l.to, l.about, { affinity: C.exposeAff });
      out.push({ kind: 'exposed', ...l });
    }
    s.log.push({ type: 'lie_' + out[out.length - 1].kind, day: s.day, ...l });
    return false;
  });
  return out;
}

// 会员对某人的真实感觉档位（给 AI 的「心声」用：档位由引擎定，AI 只负责演）
export function feelingLevel(s, id, other) {
  const r = R(s, id, other); if (!r) return null;
  const v = Math.max(r.affinity, r.spark + 10);
  return v >= 60 ? 'high' : v >= 38 ? 'mid' : 'low';
}

// ───────── 集体活动 ─────────
export function groupActivity(s, ids, venue) {
  const reports = [];
  const pool = ids.filter(id => available(s, id));
  for (const a of pool) for (const b of pool) {
    if (a >= b || !isCross(a, b)) continue;
    if (rng(s) < 0.55) continue;                     // 不是每对都会说上话
    const snap = JSON.parse(JSON.stringify({ ra: R(s, a, b), rb: R(s, b, a), ma: s.members[a], mb: s.members[b] }));
    const rep = simulateDate(s, a, b, venue);
    // 集体活动效果减半（同时恢复每周约会计数：集体活动不算约会）
    for (const [x, y, k] of [[a, b, 'ra'], [b, a, 'rb']]) {
      const r = R(s, x, y), o = snap[k];
      for (const f of ['affinity', 'spark', 'trust', 'fake']) r[f] = clamp(o[f] + (r[f] - o[f]) / 2);
    }
    s.members[a].wkDates = snap.ma.wkDates; s.members[a].wk = snap.ma.wk;
    s.members[b].wkDates = snap.mb.wkDates; s.members[b].wk = snap.mb.wk;
    s.log.pop();
    reports.push(rep);
  }
  reports.sort((x, y) => (y.totals[y.a].spark + y.totals[y.b].spark) - (x.totals[x.a].spark + x.totals[x.b].spark));
  s.log.push({ type: 'group', day: s.day, venue, ids: pool, top: reports.slice(0, 3).map(r => [r.a, r.b]) });
  return reports;
}

// ───────── 约谈会员（AI 或离线判定后调用） ─────────
export function applyConsult(s, id, res, mul = 1) {
  const C = TUNING.consult, m = s.members[id];
  const blessed = s.blessed === id;
  if (blessed) s.blessed = null;
  let q = Math.max(0, Math.min(2, res.advice_quality | 0));
  if (blessed && res.obstacle_hit >= 0) q = Math.max(q, 1);
  const td = Math.max(-C.trustCap, Math.min(C.trustCap, res.trust_delta | 0)) + 1;
  m.trust = clamp(m.trust + td);
  let loosen = 0;
  const hit = res.obstacle_hit;
  if (hit >= 0 && hit < m.obst.length) {
    loosen = Math.round(C.loosen[q] * (0.6 + m.trust / 250) * (blessed ? 1.6 : 1) * mul);
    loosen = Math.min(loosen, blessed ? C.blessedCap : C.loosen[2]);
    m.obst[hit] = clamp(m.obst[hit] + loosen);
    if (!m.revealed.obst.includes(hit)) m.revealed.obst.push(hit);
  }
  if (res.memory) { m.memories.push(String(res.memory).slice(0, 40)); if (m.memories.length > 6) m.memories.shift(); }
  s.log.push({ type: 'consult', day: s.day, id, hit, q, loosen, blessed });
  return { loosen, trust: m.trust, blessed };
}

// 回复会员的深夜私信：不花行动点，效果打折；回了就不算「已读不回」
export function answerDm(s, res) {
  const p = s.pending; if (!p) return null;
  s.pending = null;
  s.members[p.id].trust = clamp(s.members[p.id].trust + 2);
  const r = applyConsult(s, p.id, res, TUNING.dm.replyMul);
  s.log.push({ type: 'dm_answer', day: s.day, id: p.id });
  return { ...r, id: p.id };
}

// 离线判定：按关键词找说中的障碍
export function offlineJudge(id, text) {
  const ob = CAST[id].obstacles;
  let best = -1, score = 0;
  ob.forEach((o, i) => { const n = o.kw.filter(k => text.includes(k)).length; if (n > score) { score = n; best = i; } });
  const advice = /(试试|可以|不如|要不要|其实|别|不用|应该|为什么不|勇敢|直接|告诉)/.test(text);
  return { obstacle_hit: best, advice_quality: best >= 0 ? (advice ? (score >= 2 ? 2 : 1) : 1) : 0, trust_delta: advice ? 1 : 0 };
}

// ───────── 小桃技能（12/8 重做） ─────────
export const skillReady = (s, k) => (s.bond || 0) >= TUNING.skillBond[k];
export function spend(s, k) {
  const c = TUNING.skill[k];
  if (!skillReady(s, k) || s.power < c) return false;
  s.power -= c; s.log.push({ type: 'skill', day: s.day, k }); return true;
}
// 招式的结果：被撩的一方吃不吃这一套
export function tacticLanded(listener, tactic) {
  const t = TASTE[listener]; if (!t) return 0;
  return t.love.includes(tactic) ? 1 : t.mine.includes(tactic) ? -1 : 0;
}
// 红线透视：按顺序揭开——心动招式 → 喜欢的地方 → 雷点招式 → 第二个心动招式 → 隐藏判定 → 障碍
export function perceive(s, id, free = false) {
  if (!free && !spend(s, 'perceive')) return { ok: false, why: '神力不足' };
  const m = s.members[id], rv = m.revealed, t = TASTE[id];
  rv.taste ||= []; rv.charm ||= [];
  const learn = k => { if (!rv.taste.includes(k)) rv.taste.push(k); };
  if (!rv.taste.includes(t.love[0])) { learn(t.love[0]); if (!rv.charm.includes('heart')) rv.charm.push('heart'); return { ok: true, kind: 'love', tactic: t.love[0] }; }
  if (!rv.like) { rv.like = true; return { ok: true, kind: 'like' }; }
  if (!rv.taste.includes(t.mine[0])) { learn(t.mine[0]); if (!rv.charm.includes('mine')) rv.charm.push('mine'); return { ok: true, kind: 'mine', tactic: t.mine[0] }; }
  for (const k of [...t.love, ...t.mine]) if (!rv.taste.includes(k)) { learn(k); return { ok: true, kind: t.love.includes(k) ? 'love' : 'mine', tactic: k }; }
  const r = CAST[id].rules.find(r => !rv.rules.includes(r.id));
  if (r) { rv.rules.push(r.id); return { ok: true, kind: 'rule', text: r.text }; }
  const oi = CAST[id].obstacles.findIndex((o, i) => !rv.obst.includes(i));
  if (oi >= 0) { rv.obst.push(oi); return { ok: true, kind: 'obst', text: CAST[id].obstacles[oi].t }; }
  return { ok: true, kind: 'none' };
}
// 招式卡上要不要显示「已知」：透视过，或者在约会里试出来过
export const knownTaste = (s, id, tactic) => (s.members[id].revealed.taste || []).includes(tactic);
export function learnTaste(s, id, tactic) { const rv = s.members[id].revealed; (rv.taste ||= []); if (!rv.taste.includes(tactic)) { rv.taste.push(tactic); return true; } return false; }

export function bless(s, id) {
  if (!spend(s, 'bless')) return { ok: false, why: '神力不足' };
  s.blessed = id; return { ok: true };
}
// 命运的巧合：不花行动点，两个人「刚好」遇见
export function chance(s, a, b) {
  if (!spend(s, 'chance')) return { ok: false, why: '神力不足' };
  for (const [x, y] of [[a, b], [b, a]]) applyDelta(s, x, y, TUNING.chance);
  s.log.push({ type: 'chance', day: s.day, a, b });
  return { ok: true };
}

// 咨询结算：grade＝good / half / bad / skip。祝福中：half 升成 good，good 效果 ×1.5
export function applyAdvice(s, id, obst, grade, partner = null) {
  const A = TUNING.advice, m = s.members[id];
  const blessed = s.blessed === id && grade !== 'skip';
  if (blessed) { s.blessed = null; if (grade === 'half') grade = 'good'; }
  let loosen = Math.round(A.loosen[grade] * (blessed && grade === 'good' ? A.blessMul : 1) * (0.8 + m.trust / 250));
  m.obst[obst] = clamp(m.obst[obst] + loosen);
  m.trust = clamp(m.trust + A.trust[grade]);
  if (!m.revealed.obst.includes(obst)) m.revealed.obst.push(obst);
  if (partner && grade === 'good') applyDelta(s, id, partner, { spark: A.sparkGood, affinity: 3 });
  s.log.push({ type: 'consult', day: s.day, id, hit: grade === 'good' || grade === 'half' ? obst : -1, q: { good: 2, half: 1, bad: 0, skip: 0 }[grade], loosen, blessed, grade, skip: grade === 'skip' });
  return { grade, loosen, blessed, trust: m.trust };
}

// ───────── 来访：每个营业日有两位会员带着自己的烦恼上门（障碍事件，story/visits.txt） ─────────
// arc：0＝还没来过（第一个事件：暴露障碍）；1＝来过一次（第二个事件：和在意的人有关）；2＝讲完了（之后靠心动事件）
export function arcPartner(s, id) {
  const p = bestPartner(s, id);
  return p && Math.min(R(s, id, p).affinity, R(s, p, id).affinity) >= TUNING.arcPartnerMin ? p : null;
}
export function arcReady(s, id) {
  const m = s.members[id];
  if (!available(s, id) || m.arc >= 2) return false;
  return m.arc === 0 || !!arcPartner(s, id);
}
export function visitors(s) {
  if (s.visit && s.visit.day === s.day) return s.visit.ids;
  const top = new Set(topPairs(s, 3).flatMap(p => [p.a, p.b]));
  const cands = MEMBER_IDS.filter(id => arcReady(s, id))
    .map(id => ({ id, sc: (top.has(id) ? 2 : 0) + (s.members[id].arc === 1 ? 1.5 : 0) + rng(s) * 2.5 }))
    .sort((x, y) => y.sc - x.sc).map(c => c.id);
  // 两位来访尽量一男一女
  const ids = cands.slice(0, 1);
  const other = cands.slice(1).find(id => !ids.length || CAST[id].gender !== CAST[ids[0]].gender) || cands[1];
  if (other && ids.length < TUNING.visitors) ids.push(other);
  s.visit = { day: s.day, ids, done: [] };
  return ids;
}
// 这位会员下一个事件要用的障碍序号（关键障碍里，arc 0 用第一个，arc 1 用第二个）
export function arcObstacle(id, arc) { const keys = CAST[id].obstacles.map((o, i) => o.key ? i : -1).filter(i => i >= 0); return keys[Math.min(arc, keys.length - 1)]; }
export function finishArc(s, id, grade) {
  const m = s.members[id];
  if (grade !== 'bad') m.arc = Math.min(2, m.arc + 1);
  if (s.visit && s.visit.day === s.day) s.visit.done.push(id);
}

// ───────── 告白判定 ─────────
export function confessionCandidates(s) {
  const C = TUNING.confess, out = [];
  for (const a of MEN) for (const b of WOMEN) {
    if (!available(s, a) || !available(s, b)) continue;
    const ra = R(s, a, b), rb = R(s, b, a);
    if (ra.affinity < C.affinity || rb.affinity < C.affinity) continue;
    if (ra.spark < C.spark || rb.spark < C.spark) continue;
    if (keyGrowth(s, a) < C.growth || keyGrowth(s, b) < C.growth) continue;
    out.push({ a, b, score: ra.affinity + rb.affinity + ra.spark + rb.spark });
  }
  return out.sort((x, y) => y.score - x.score);
}
// 谁先开口：心动高的一方；有「先表白就输了」的一方不会先开口
// 一晚最多一对告白
export function nightConfession(s) { return confessionCandidates(s)[0] || null; }

export function initiator(s, a, b) {
  const nf = id => CAST[id].rules.some(r => r.noFirstConfess);
  if (nf(a) && !nf(b)) return b;
  if (nf(b) && !nf(a)) return a;
  return R(s, a, b).spark >= R(s, b, a).spark ? a : b;
}
export function confess(s, a, b) {
  const by = initiator(s, a, b);
  s.couples.push({ a, b, day: s.day, by });
  s.power = Math.min(TUNING.powerMax, s.power + TUNING.powerOnCouple);
  s.log.push({ type: 'couple', day: s.day, a, b, by });
  return { by, count: s.couples.length };
}

// ───────── 夜间导演（NPC 自主互动，不碰核心障碍） ─────────
export function nightDirector(s) {
  const events = [];
  const pairs = [];
  for (const a of MEN) for (const b of WOMEN) if (available(s, a) && available(s, b)) pairs.push([a, b]);
  // 1) 私下联系：双方都有点好感 → 一方主动发消息
  const warm = pairs.filter(([a, b]) => R(s, a, b).affinity >= 35 && R(s, b, a).affinity >= 35);
  if (warm.length && rng(s) < 0.6) {
    const [a, b] = warm[Math.floor(rng(s) * warm.length)];
    const from = rng(s) < 0.5 ? a : b, to = from === a ? b : a;
    applyDelta(s, from, to, { affinity: 2 }); applyDelta(s, to, from, { affinity: 2, spark: 1 });
    events.push({ type: 'dm', from, to });
  }
  // 2) 小误会：心动起来了，但「吃醋/读消息」的障碍还没松
  const tense = pairs.filter(([a, b]) => R(s, a, b).spark >= 40 || R(s, b, a).spark >= 40);
  if (tense.length && rng(s) < 0.3) {
    const [a, b] = tense[Math.floor(rng(s) * tense.length)];
    const who = [a, b].find(id => CAST[id].obstacles.some((o, i) => /吃醋|消息|推演/.test(o.t) && s.members[id].obst[i] < 40));
    if (who) {
      const other = who === a ? b : a;
      applyDelta(s, who, other, { trust: -2 });
      events.push({ type: 'misunderstand', who, other });
    }
  }
  // 3) 会员私信老板求助：信任够了才会来问；没回复的话下个营业日信任下降（「已读不回」）
  if (!s.pending) {
    const askers = MEMBER_IDS.filter(id => available(s, id) && s.members[id].trust >= TUNING.dm.trust);
    if (askers.length && rng(s) < TUNING.dm.chance) {
      const id = askers[Math.floor(rng(s) * askers.length)];
      const partner = bestPartner(s, id);
      s.pending = { id, day: s.day, about: partner };
      events.push({ type: 'ask', who: id, about: partner });
    }
  }
  // 4) 群聊闲聊：随机一位会员冒泡
  if (rng(s) < 0.7) {
    const pool = MEMBER_IDS.filter(id => s.joined[id]);
    events.push({ type: 'group', who: pool[Math.floor(rng(s) * pool.length)] });
  }
  for (const e of events) s.log.push({ day: s.day, ...e, type: 'night_' + e.type });
  return events;
}

// ───────── 作者场景的触发（心动事件 / 小桃羁绊） ─────────
// 对某会员来说，双向好感最高的异性
export function bestPartner(s, id) {
  let best = null, sc = -1;
  for (const o of MEMBER_IDS) {
    if (o === id || !isCross(id, o) || !available(s, o)) continue;
    const v = Math.min(R(s, id, o).affinity, R(s, o, id).affinity);
    if (v > sc) { sc = v; best = o; }
  }
  return best;
}
// 心动事件：关键障碍松到一半、且有一个双向好感不错的对象 → 触发该会员的专属场景（每人一次）
export function heartEventCandidate(s, flags) {
  const C = TUNING.heart;
  let pick = null, sc = -1;
  for (const id of MEMBER_IDS) {
    if (!available(s, id) || flags['heart_' + id]) continue;
    const g = keyGrowth(s, id);
    if (g < C.growth) continue;
    const p = bestPartner(s, id);
    if (!p || Math.min(R(s, id, p).affinity, R(s, p, id).affinity) < C.affinity) continue;
    if (g > sc) { sc = g; pick = { id, partner: p }; }
  }
  return pick;
}
// 心动事件的效果：关键障碍各 +loosen，对那个人的心动 +spark
export function heartEffect(s, id, partner) {
  const C = TUNING.heart;
  CAST[id].obstacles.forEach((o, i) => { if (o.key) s.members[id].obst[i] = clamp(s.members[id].obst[i] + C.loosen); });
  if (partner) applyDelta(s, id, partner, { spark: C.spark, affinity: 4 });
  s.log.push({ type: 'heart', day: s.day, id, partner });
}
// 休息日、人形、布丁已由 ChatGPT 第七章承担；这里只剩 Claude 队提案的「停电」
export const BOND_EVENTS = [
  { bond: 25, after: '2026-11-20', id: 'tb_dark', name: '停电的晚上' },
];
// 按顺序触发：前一个没看过，后一个不会来
export function bondEventCandidate(s, flags) {
  const e = BOND_EVENTS.find(x => !flags[x.id]);
  return e && s.bond >= e.bond && s.day >= keyToDay(e.after) ? e : null;
}

// 小桃的早间播报：不给数字，只给方向
export function briefing(s) {
  const out = [];
  if (s.pending) out.push({ k: 'dm', id: s.pending.id });
  let best = null;
  for (const a of MEN) for (const b of WOMEN) {
    if (!available(s, a) || !available(s, b)) continue;
    const ra = R(s, a, b), rb = R(s, b, a);
    const sc = ra.affinity + rb.affinity + ra.spark + rb.spark;
    if (sc > 120 && (!best || sc > best.sc)) best = { a, b, sc };
  }
  if (best) {
    const { a, b } = best, C = TUNING.confess;
    const ga = keyGrowth(s, a), gb = keyGrowth(s, b);
    const ra = R(s, a, b), rb = R(s, b, a);
    let need;
    if (Math.min(ra.affinity, rb.affinity) < C.affinity) need = 'affinity';
    else if (Math.min(ra.spark, rb.spark) < C.spark) need = (ra.fake > 10 || rb.fake > 10) ? 'fake' : 'spark';
    else need = ga <= gb ? 'growth_a' : 'growth_b';
    if (need.startsWith('growth') && Math.min(ga, gb) >= C.growth) need = 'ready';
    out.push({ k: 'pair', a, b, need });
  }
  return out;
}

// ───────── 推进日期 ─────────
export function nextFixedEvent(s) { return FIXED_EVENTS.find(e => keyToDay(e.date) > s.day); }
export function eventToday(s) { return FIXED_EVENTS.find(e => keyToDay(e.date) === s.day); }
export const scheduleToday = s => SCHEDULE.find(e => keyToDay(e.date) === s.day) || null;
export const actOf = s => (SCHEDULE.find(e => keyToDay(e.date) >= s.day) || SCHEDULE[SCHEDULE.length - 1]).act;
// 剩余营业日（给 HUD / 小桃用）
export const daysLeft = s => SCHEDULE.filter(e => keyToDay(e.date) > s.day && !e.id).length;
// 进入沙盒时对齐到第一个营业日
export function enterSchedule(s) {
  const first = keyToDay(SCHEDULE[0].date);
  if (s.day < first) s.day = first;
}
export function advance(s) {
  const nx = SCHEDULE.find(e => keyToDay(e.date) > s.day);
  s.pending = null;                       // 私信过夜就算错过，不扣分（轻松向）
  s.day = nx ? keyToDay(nx.date) : s.day + 1;
  s.ap = TUNING.apPerDay;
  for (const r of Object.values(s.rel)) { r.spark = clamp(r.spark - TUNING.sparkDecay); r.fake = clamp(r.fake - 3); }
  s.power = Math.min(TUNING.powerMax, s.power + TUNING.powerRegen);
  const ev = eventToday(s);
  if (ev && ev.id !== END_ID && ev.id !== 'ch10') s.festival = festivalBoost(s); else s.festival = null;
  return ev;
}
// 节日魔法：每个节日给最有戏的两对一点推力（保底：普通玩下去都能成三对）
export function festivalBoost(s) {
  const F = TUNING.festival, pairs = [];
  for (const a of MEN) for (const b of WOMEN) {
    if (!available(s, a) || !available(s, b)) continue;
    pairs.push({ a, b, sc: R(s, a, b).affinity + R(s, b, a).affinity + R(s, a, b).spark + R(s, b, a).spark });
  }
  pairs.sort((x, y) => y.sc - x.sc);
  const used = new Set(), out = [];
  for (const p of pairs) {
    if (out.length >= F.pairs || used.has(p.a) || used.has(p.b)) continue;
    used.add(p.a); used.add(p.b); out.push([p.a, p.b]);
    for (const [x, y] of [[p.a, p.b], [p.b, p.a]]) {
      applyDelta(s, x, y, { affinity: F.affinity, spark: F.spark });
      CAST[x].obstacles.forEach((o, i) => { if (o.key) s.members[x].obst[i] = clamp(s.members[x].obst[i] + F.loosen); });
    }
  }
  s.log.push({ type: 'festival', day: s.day, pairs: out });
  return out;
}
// 章节告白节点：先看谁已经自然够格（真心话），不够再把最有戏的几对推过线。
// soft＝只推互相好感 ≥ rescueMin 的；否则（圣诞、520）一定凑够。
export function milestonePairs(s, goal, soft = false) {
  const out = [], used = new Set();
  for (const c of confessionCandidates(s)) {
    if (s.couples.length + out.length >= goal) break;
    if (used.has(c.a) || used.has(c.b)) continue;
    used.add(c.a); used.add(c.b); out.push([c.a, c.b, 'natural']);
  }
  const need = goal - s.couples.length - out.length;
  if (need > 0) for (const [a, b] of rescuePairs(s, need, soft ? TUNING.festival.rescueMin : 0, used)) out.push([a, b, 'push']);
  return out;
}
export function qixiRescue(s, goal = TUNING.goal) { return rescuePairs(s, goal - s.couples.length, TUNING.festival.rescueMin, new Set()); }
function rescuePairs(s, need, min, used) {
  const out = [];
  if (need <= 0) return out;
  const C = TUNING.confess, pairs = [];
  for (const a of MEN) for (const b of WOMEN) {
    if (!available(s, a) || !available(s, b)) continue;
    const m = Math.min(R(s, a, b).affinity, R(s, b, a).affinity);
    if (m >= min) pairs.push({ a, b, m: m * 2 + R(s, a, b).spark + R(s, b, a).spark });
  }
  pairs.sort((x, y) => y.m - x.m);
  for (const p of pairs) {
    if (out.length >= need || used.has(p.a) || used.has(p.b)) continue;
    used.add(p.a); used.add(p.b);
    for (const [x, y] of [[p.a, p.b], [p.b, p.a]]) {
      const r = R(s, x, y); r.affinity = Math.max(r.affinity, C.affinity); r.spark = Math.max(r.spark, C.spark);
      CAST[x].obstacles.forEach((o, i) => { if (o.key) s.members[x].obst[i] = Math.max(s.members[x].obst[i], C.growth); });
    }
    out.push([p.a, p.b]);
  }
  return out;
}
// 最有戏的几对（还没成的）：给章节里的动态桥段挑人
export function topPairs(s, n = 2) {
  const pairs = [];
  for (const a of MEN) for (const b of WOMEN) {
    if (!available(s, a) || !available(s, b)) continue;
    pairs.push({ a, b, sc: R(s, a, b).affinity + R(s, b, a).affinity + R(s, a, b).spark + R(s, b, a).spark });
  }
  pairs.sort((x, y) => y.sc - x.sc);
  const used = new Set(), out = [];
  for (const p of pairs) { if (out.length >= n || used.has(p.a) || used.has(p.b)) continue; used.add(p.a); used.add(p.b); out.push(p); }
  return out;
}
export const lockCount = s => Math.min(TUNING.goal, s.couples.length);
