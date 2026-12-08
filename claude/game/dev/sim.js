// 无头模拟（第二期规则）：用三种水平的机器人跑完 10/6 → 七夕，看节奏和各节点成几对。
// node dev/sim.js [局数] [diag]
//   营业日：来访（不花行动）→ 会员联络（鼓励邀约，敢不敢/去不去由本人定）/ 约谈 / 集体活动 / 陪小桃 / 命运巧合 / 爱神勇气
//   章节日：登场章节的两次咨询＋入会；圣诞、情人节（soft）、520 三个节点点亮心之锁
import * as S from '../public/js/sim.js';
import { CAST, MEN, WOMEN, MEMBER_IDS, VENUES } from '../public/js/cast.js';
import { TACTIC_IDS } from '../public/js/tactics.js';

const RUNS = Number(process.argv[2] || 200);
const T = S.TUNING;
let stat;

// 章节里对数值有影响的指令（和 story/chN.txt 对应）
const CH = {
  ch2: { join: [['tang_keke', 3], ['xu_zhiyuan', 1]] },
  ch3: { join: [['lu_yang', 0], ['wen_ning', 0]], rel: s => { S.applyDelta(s, 'xu_zhiyuan', 'tang_keke', { affinity: 6 }); S.applyDelta(s, 'tang_keke', 'xu_zhiyuan', { affinity: 6, spark: 4 }); }, unlock: 'chance' },
  ch4: { join: [['shen_yizhou', 0], ['bai_yingyue', 0]] },
  ch5: { join: [['gu_yanchuan', 2], ['su_tang', 1]] },
  ch6: { join: [['chen_mo', 1], ['ruan_li', 0]] },
  ch7: { unlock: 'courage' },
  ch8: { action: 1 }, ch10: { action: 1 },
};
const grade = (s, skill) => { const x = S.rng(s); return x < skill * 0.85 ? 'good' : x < 0.85 ? 'half' : x < 0.95 ? 'bad' : 'skip'; };
function chapter(s, id, skill) {
  const c = CH[id] || {};
  for (const [m, ob] of c.join || []) { S.join(s, m); const g = grade(s, skill); S.applyAdvice(s, m, ob, g); stat.debut[g]++; }
  c.rel?.(s);
  if (c.unlock) { s.unlock[c.unlock] = true; if (c.unlock === 'courage') s.ult = T.ultMax; }
  for (let i = 0; i < (c.action || 0); i++) { const t = S.topPairs(s, 1)[0]; if (t) { S.applyDelta(s, t.a, t.b, { affinity: 3, spark: 3 }); S.applyDelta(s, t.b, t.a, { affinity: 3, spark: 3 }); } }
  S.gainEvent(s, 2);
}
function bestVenue(s, a, b, skill) {
  if (S.rng(s) > skill) return Object.keys(VENUES)[Math.floor(S.rng(s) * Object.keys(VENUES).length)];
  let best = 'cafe', sc = -1;
  for (const [id, v] of Object.entries(VENUES)) { const n = [a, b].reduce((k, x) => k + (v.tags.some(t => CAST[x].like.includes(t)) ? 2 : 0), 0); if (n > sc) { sc = n; best = id; } }
  return best;
}
function date(s, a, b, skill, sure = false) {
  S.simulateDate(s, a, b, bestVenue(s, a, b, skill));
  const coached = S.rng(s) < 0.5 ? a : b, listener = coached === a ? b : a;
  const hand = [...TACTIC_IDS].sort(() => S.rng(s) - 0.5).slice(0, 3);
  const known = hand.map(k => S.knownTaste(s, listener, k) ? S.tacticLanded(listener, k) : null);
  let pick = hand.findIndex((k, i) => known[i] === 1 && S.rng(s) < skill + 0.1);
  if (pick < 0) { const safe = hand.map((k, i) => i).filter(i => known[i] !== -1); pick = safe.length && S.rng(s) < skill ? safe[Math.floor(S.rng(s) * safe.length)] : Math.floor(S.rng(s) * 3); }
  const k = hand[pick], f = sure ? 1 : S.whisperRoll(s, coached);
  const landed = f === 0 ? (S.rng(s) < 0.25 ? 1 : 0) : f === 2 ? Math.min(0, S.tacticLanded(listener, k)) : S.tacticLanded(listener, k);
  if (f !== 0) S.learnTaste(s, listener, k);
  stat.whisper[S.applyWhisper(s, coached, listener, f, landed, sure ? 1.5 : 1).landed + 1]++;
  S.settleLies(s, a, b);
  stat.dates++;
}
function visit(s, id, skill) {
  const m = s.members[id], partner = S.arcPartner(s, id);
  if (s.power >= T.skill.bless + 2 && S.rng(s) < skill * 0.4) S.bless(s, id);
  const g = grade(s, skill);
  S.applyAdvice(s, id, S.arcObstacle(id, m.arc), g, partner);
  S.finishArc(s, id); S.gainEvent(s);
  stat.visit[g]++;
}

// skill＝玩家水平（0.3 乱点，0.65 普通，0.95 高手）
function play(seed, skill) {
  const s = S.newSimState(seed);
  chapter(s, 'ch2', skill); s.power = 6;
  S.enterSchedule(s);
  const at = {}, pushes = { natural: 0, push: 0 }, flags = {}, firsts = [];
  let nights = 0;
  // 这一局机器人想帮的人：高手盯着「有戏」的，乱点的随便挑
  const want = () => {
    const top = S.topPairs(s, 3).map(p => [p.a, p.b]);
    const all = []; for (const a of MEN) for (const b of WOMEN) if (S.available(s, a) && S.available(s, b)) all.push([a, b]);
    if (!all.length) return null;
    return top.length && S.rng(s) < skill ? top[Math.floor(S.rng(s) * top.length)] : all[Math.floor(S.rng(s) * all.length)];
  };
  while (true) {
    const ev = S.eventToday(s);
    if (ev) {
      if (ev.id === S.END_ID) break;
      chapter(s, ev.id, skill);
      if (ev.goal) for (const [a, b, kind] of S.milestonePairs(s, ev.goal, ev.soft)) { S.confess(s, a, b); firsts.push(ev.id + (kind === 'push' ? '推' : '')); pushes[kind]++; }
      at[ev.id] = s.couples.length;
      S.advance(s); continue;
    }
    for (const id of S.visitors(s)) if (S.rng(s) < 0.6 + skill * 0.4) visit(s, id, skill);
    let guard = 0;
    while (s.ap > 0 && guard++ < 12) {
      const pair = want(), x = S.rng(s);
      if (S.ultReady(s) && pair && S.rng(s) < 0.4 + skill * 0.5) {
        const t = S.topPairs(s, 1)[0] || { a: pair[0], b: pair[1] };
        const plan = S.ultUse(s, t.a, t.b);
        if (plan) {
          stat.ult[plan.kind]++;
          if (plan.kind === 'invite') { S.invite(s, plan.who, plan.who === t.a ? t.b : t.a, true); date(s, t.a, t.b, skill, true); }
          if (plan.kind === 'confess') { S.confess(s, t.a, t.b); firsts.push(S.dateLabel(s.day) + '勇气'); }
          continue;
        }
      }
      if (!S.chanceWhy(s) && pair && x < 0.25 + skill * 0.15) { const r = S.chance(s, pair[0], pair[1]); if (r.ok) { stat.chance[r.outcome]++; S.gainEvent(s); } continue; }
      const nAvail = MEMBER_IDS.filter(id => S.available(s, id)).length;
      if (s.ap >= 2 && nAvail >= 4 && x < 0.34) { S.groupActivity(s, MEMBER_IDS.filter(id => S.available(s, id)), bestVenue(s, pair[0], pair[1], 0)); s.ap -= 2; S.gainEvent(s, 2); stat.group++; continue; }
      if (x > 0.86) { s.ap--; s.bond = Math.min(100, s.bond + T.bond.taoyin); S.gainEvent(s); s.power = Math.min(T.powerMax, s.power + 1); stat.tao++; continue; }
      if (x > 0.7) {                    // 约谈：有心事的人优先
        const c = MEMBER_IDS.filter(id => S.arcReady(s, id));
        if (c.length) { s.ap--; visit(s, c[Math.floor(S.rng(s) * c.length)], skill); stat.consult++; continue; }
      }
      if (!pair) { s.ap--; continue; }
      s.ap--; S.gainEvent(s);           // 会员联络：鼓励邀约
      const from = S.rng(s) < 0.5 ? pair[0] : pair[1], to = from === pair[0] ? pair[1] : pair[0];
      const r = S.invite(s, from, to);
      stat.invite[!r.dared ? 0 : r.accepted ? 2 : 1]++;
      if (r.accepted) date(s, pair[0], pair[1], skill);
    }
    S.nightDirector(s);
    if (s.pending && S.rng(s) < 0.8) {
      const keys = CAST[s.pending.id].obstacles.map((o, i) => o.key ? i : -1).filter(i => i >= 0);
      S.answerDm(s, { obstacle_hit: S.rng(s) < skill ? keys[Math.floor(S.rng(s) * keys.length)] : -1, advice_quality: S.rng(s) < skill ? 2 : 1, trust_delta: 1 });
    }
    nights++;
    let budget = 2;
    for (let c; budget > 0 && (c = S.nightConfession(s));) { S.confess(s, c.a, c.b); firsts.push(S.dateLabel(s.day)); pushes.natural++; budget--; }
    const h = budget > 0 && S.heartEventCandidate(s, flags);
    if (h) { S.heartEffect(s, h.id, h.partner); flags['heart_' + h.id] = S.dateLabel(s.day); budget--; }
    const b = budget > 0 && S.bondEventCandidate(s, flags);
    if (b) flags[b.id] = S.dateLabel(s.day);
    if (S.rng(s) < 0.6) s.bond = Math.min(100, s.bond + T.bond.nightChat);
    S.advance(s);
  }
  const stage = [0, 0, 0, 0, 0, 0];
  for (const a of MEN) for (const b of WOMEN) stage[S.pairStage(s, a, b)]++;
  return { couples: s.couples.length, firsts, s, flags, nights, at, pushes, stage };
}

for (const [label, skill] of [['乱点', 0.3], ['普通', 0.65], ['高手', 0.95]]) {
  stat = { whisper: [0, 0, 0], visit: { good: 0, half: 0, bad: 0, skip: 0 }, debut: { good: 0, half: 0, bad: 0, skip: 0 }, invite: [0, 0, 0], chance: { click: 0, ok: 0, leave: 0 }, ult: { invite: 0, break: 0, confess: 0, promise: 0 }, tao: 0, group: 0, consult: 0, dates: 0 };
  const res = [];
  for (let i = 0; i < RUNS; i++) res.push(play(1000 + i, skill));
  const pr = n => (n / RUNS).toFixed(1), obj = o => Object.values(o).map(pr).join('/');
  const atAvg = id => (res.reduce((n, r) => n + (r.at[id] ?? 0), 0) / RUNS).toFixed(2);
  const pAvg = k => (res.reduce((n, r) => n + r.pushes[k], 0) / RUNS).toFixed(2);
  const dist = [0, 0, 0, 0]; res.forEach(r => dist[Math.min(3, r.couples)]++);
  const hearts = res.reduce((n, r) => n + Object.keys(r.flags).filter(k => k.startsWith('heart_')).length, 0) / RUNS;
  const stage = res.reduce((m, r) => m.map((v, i) => v + r.stage[i]), [0, 0, 0, 0, 0, 0]).map(pr);
  console.log(`[${label}] 每局：来访 好/半/坏/跳 ${obj(stat.visit)}　约谈 ${pr(stat.consult)}　邀约 没敢/改天/成行 ${stat.invite.map(pr).join('/')}　约会 ${pr(stat.dates)}（求助 踩雷/一般/心动 ${stat.whisper.map(pr).join('/')}）`);
  console.log(`[${label}] 　　　巧合 聊开/搭手/走开 ${obj(stat.chance)}　勇气 邀约/破障/告白/约定 ${obj(stat.ult)}　集体 ${pr(stat.group)}　陪小桃 ${pr(stat.tao)}　心动事件 ${hearts.toFixed(1)}/10`);
  console.log(`[${label}] 心之锁：圣诞 ${atAvg('ch8')}　情人节 ${atAvg('ch10')}　520 ${atAvg('ch11')}（目标 1 / 1～2 / 3）　自己走到 ${pAvg('natural')} 对・节日推一把 ${pAvg('push')} 对　三把全亮 ${(dist[3] / RUNS * 100).toFixed(0)}%`);
  console.log(`[${label}] 结局时 25 组关系的阶段分布（${S.STAGES.join('/')}）：${stage.join('/')}\n`);
}
const one = play(7, 0.65);
console.log('样例一局：', one.s.couples.map(c => `${CAST[c.a].name}×${CAST[c.b].name}@${S.dateLabel(c.day)}(${CAST[c.by].name}先开口)`).join('，'));
if (process.argv[3] === 'diag') {
  for (const a of MEN) for (const b of WOMEN) {
    const x = S.R(one.s, a, b), y = S.R(one.s, b, a);
    if (x.affinity + y.affinity < 40) continue;
    console.log(CAST[a].name, CAST[b].name, S.STAGES[S.pairStage(one.s, a, b)], `好感 ${x.affinity}/${y.affinity} 心动 ${x.spark}/${y.spark} 心结 ${S.keyGrowth(one.s, a)}/${S.keyGrowth(one.s, b)}`);
  }
}
