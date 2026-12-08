// 营业日（12/8 重做）：晨报 → 今日来访（障碍事件）／安排约会（心动时刻）／集体活动／陪小桃 → 夜晚
// 设计依据：chatgpt/11_恋爱障碍与动态突破（一半撮合、一半解决障碍）、10_短篇高甜（低难度、每 1–2 分钟一个笑点）。
// 「3 个固定选项＋自由输入」的地方：固定选项的下文全部写好（visits.txt、tactics.js、taoyin_talk.txt），只有玩家自己打字才叫 AI。
import { CAST, MEMBER_IDS, MEN, WOMEN, VENUES } from './cast.js';
import { G, save, pushChat, addMoment } from './state.js';
import * as U from './ui.js';
import * as S from './sim.js';
import { dateScene, dateTail, nightText, taoyinReply, whisperScene, dynScene } from './ai.js';
import { idOf, runFile, loadFile } from './player.js';
import { quip } from './quips.js';
import { showMoment } from './share.js';
import { refreshHud, refreshToolbar } from './hud.js';
import { openPhone, openThread } from './phone.js';
import { TACTICS, TACTIC_IDS, TASTE, TASTE_WHY, DO_LINES, FUMBLE, REACT2, MOMENTS_EXTRA, OPENINGS, CHANCE, perceiveText, likedVenues } from './tactics.js';
import { FEEL_HIGH, FEEL_MID, FEEL_LOW, pick } from './offline.js';

const T = S.TUNING;
const N = id => CAST[id].name;
const esc = U.esc;

export async function sandboxLoop() {
  G.mode = 'sandbox'; G.view.time = '';
  S.enterSchedule(G.sim);
  G.unlocked.lock = G.unlocked.power = G.unlocked.members = G.unlocked.phone = G.unlocked.group = true;
  refreshHud(); refreshToolbar();
  if (!G.flags.sandbox_intro) { G.flags.sandbox_intro = 1; await runFile('events', 'sandbox_intro'); }
  while (true) {
    const end = await playChapterDays();
    if (end) return end;
    const r = await dayScreen();
    if (r === 'night') { await night(); S.advance(G.sim); refreshHud(); }
  }
}

// 章节日：演章节剧本；演完自动推进到下一天，直到遇到营业日
async function playChapterDays() {
  const s = G.sim;
  for (let ev = S.eventToday(s); ev; ev = S.eventToday(s)) {
    if (!G.flags['done_' + ev.id]) {
      const resume = G.file === ev.id && G.label ? G.label : null;
      G.view.time = '';
      await runFile(ev.id, resume);
      G.flags['done_' + ev.id] = 1;
      G.file = ''; G.label = null;
    }
    if (ev.id === S.END_ID) return 'ending';
    S.advance(s); refreshHud();
    if (ev.actEnd) {
      save(0);
      U.hideDialog(); U.clearSprites();
      const i = await U.choose([`继续玩第${ev.act === 1 ? '二' : '三'}幕`, '先到这里（已自动存档）'], { title: `第${ev.act === 1 ? '一' : '二'}幕 完` });
      if (i === 1) return 'pause';
    }
  }
  return null;
}

// ───────── 白天：营业日主界面 ─────────
const WEEK = '日一二三四五六';
const BIZ_DAYS = S.SCHEDULE.filter(e => !e.id);
function bizIndex(s) { return BIZ_DAYS.findIndex(e => S.keyToDay(e.date) === s.day) + 1; }
// 小桃晨报：不报数字，只给方向
const NEED_TEXT = {
  affinity: (a, b) => `${a}和${b}互相有好感了，但还没到「非你不可」。多让他们见见面吧！`,
  spark: (a, b) => `${a}和${b}聊得挺好，就是差一点心跳。约会的时候，用对招式！`,
  fake: (a, b) => `${a}和${b}之间的心动……有一部分是错觉哦！吓一跳不等于喜欢。`,
  growth_a: (a, b) => `${a}自己心里那道锁还没松。光见面没用，等${a}来找你的时候，好好听听。`,
  growth_b: (a, b) => `${b}自己心里那道锁还没松。光见面没用，等${b}来找你的时候，好好听听。`,
  ready: (a, b) => `${a}和${b}……我有预感，就快了！`,
};
const MORNING = ['老板早！今天也是撮合的好天气！', '早上好！本爱神已经充好电了！', '老板，你的领带歪了。……骗你的，你没系领带。', '今天也要努力营业！为了七夕！为了布丁！', '早！我昨晚梦见红线了。全是粉色的！'];
function briefing(s) {
  const out = [pick(MORNING)];
  for (const x of S.briefing(s)) out.push(x.k === 'dm' ? `${N(x.id)}昨晚给你发了私信，还没回呢！` : NEED_TEXT[x.need](N(x.a), N(x.b)));
  return out;
}

async function visitTitle(id) {
  const { nodes, idx } = await loadFile('visits');
  const k = idx[`v_${id}_${G.sim.members[id].arc + 1}`];
  return k != null ? nodes[k].title : '想和老板聊聊';
}

async function dayScreen() {
  const s = G.sim;
  G.view.time = ''; U.clearSprites(); U.setBg('agency'); U.hideDialog(); refreshHud(); refreshToolbar();
  save(0);
  const vis = S.visitors(s);
  const titles = {}; for (const id of vis) titles[id] = await visitTitle(id);
  const brief = briefing(s);
  return new Promise(resolve => {
    const draw = () => {
      const d = S.dayToDate(s.day), nx = S.nextFixedEvent(s), act = S.actOf(s);
      const toNext = nx ? BIZ_DAYS.filter(e => S.keyToDay(e.date) >= s.day && S.keyToDay(e.date) < S.keyToDay(nx.date)).length : 0;
      const vcard = id => {
        const done = (s.visit?.done || []).includes(id);
        return `<button class="visit ${done ? 'done' : ''}" data-a="visit" data-id="${id}" ${done || s.ap < 1 ? 'disabled' : ''}>
          ${U.bust(id)}<div class="v-body"><div class="v-name">${N(id)}<small>${s.members[id].arc ? '又来了' : '来访'}</small></div>
          <div class="v-title">「${esc(titles[id])}」</div><div class="v-cost">${done ? '✓ 聊过了' : '倾听 ・ 1 行动'}</div></div></button>`;
      };
      const skill = (k, icon, name, cost, hint) => {
        const ready = S.skillReady(s, k);
        return `<button class="skill-chip ${ready ? '' : 'locked'}" data-a="skill" data-k="${k}">${icon} ${name}<small>${ready ? `✦${cost}・${hint}` : `羁绊 ${T.skillBond[k]} 解锁`}</small></button>`;
      };
      const el = U.sheet(`
        <header class="biz-top">
          <div class="biz-date"><b>${d.getUTCMonth() + 1}</b>月<b>${d.getUTCDate()}</b>日<em>周${WEEK[d.getUTCDay()]}</em></div>
          <div class="biz-sub">${['', '第一幕・秋', '第二幕・冬', '第三幕・春夏'][act]}　营业日 ${bizIndex(s)}/${BIZ_DAYS.length}${nx ? `<br>距「${esc(nx.name)}」还有 ${toNext} 个营业日` : ''}</div>
          <div class="biz-stats">
            <span class="ap" title="行动点">${[0, 1, 2].map(i => `<i class="${i < s.ap ? 'on' : ''}"></i>`).join('')}</span>
            <span class="pw">✦ ${s.power}</span><span class="lk">${'♥'.repeat(S.lockCount(s))}${'♡'.repeat(T.goal - S.lockCount(s))}</span>
          </div>
        </header>
        <div class="tao-say">${U.avatar('taoyin')}<div class="bubble">${brief.map(esc).join('<br>')}</div></div>
        ${vis.length ? `<h4 class="biz-h">今日来访<small>有人带着心事来了</small></h4><div class="visits">${vis.map(vcard).join('')}</div>` : ''}
        <h4 class="biz-h">营业<small>还剩 ${s.ap} 次行动</small></h4>
        <div class="acts">
          <button class="act a-date" data-a="date" ${s.ap < 1 ? 'disabled' : ''}><i>💌</i><b>安排约会</b><small>一男一女・耳麦出主意</small></button>
          <button class="act a-consult" data-a="consult" ${s.ap < 1 ? 'disabled' : ''}><i>☕</i><b>约谈会员</b><small>听心事・探口风</small></button>
          <button class="act a-group" data-a="group" ${s.ap < 2 ? 'disabled' : ''}><i>🎡</i><b>集体活动</b><small>2 行动・全员参加</small></button>
          <button class="act a-tao" data-a="taoyin" ${s.ap < 1 ? 'disabled' : ''}><i>🍮</i><b>陪小桃</b><small>羁绊 ${s.bond}・神力 +1</small></button>
        </div>
        <h4 class="biz-h">小桃技能<small>✦ 神力 ${s.power}/${T.powerMax}</small></h4>
        <div class="skills">
          ${skill('perceive', '🔍', '红线透视', T.skill.perceive, '看清一个人')}
          ${skill('chance', '🍀', '命运的巧合', T.skill.chance, '让两人偶遇')}
          ${skill('bless', '✨', '爱神祝福', T.skill.bless, '咨询/约会时用')}
          ${skill('mind', '💭', '心声', T.skill.mind, '咨询/约会时用')}
        </div>
        <footer class="biz-foot">
          <button class="btn small" data-a="map">🧶 红线图</button>
          <button class="btn small" data-a="phone">📱 档案</button>
          <button class="btn primary end" data-a="end">${s.ap ? `提前打烊（剩 ${s.ap}）` : '打烊・进入夜晚'} 🌙</button>
        </footer>`, 'biz');
      el.onclick = async e => {
        e.stopPropagation();
        const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
        const a = b.dataset.a;
        if (a === 'skill') { const k = b.dataset.k; U.closeSheet(); await useSkill(k); return draw(); }
        U.closeSheet();
        if (a === 'end') return resolve('night');
        if (a === 'phone') { openPhone('members'); await waitPhoneClosed(); return draw(); }
        if (a === 'map') { await redLineMap(); return draw(); }
        if (a === 'visit') await doVisit(b.dataset.id);
        else await ({ date: doDate, consult: doConsult, group: doGroup, taoyin: doTaoyin })[a]();
        U.setBg('agency'); U.clearSprites(); U.hideDialog(); refreshHud(); save(0);
        draw();
      };
    };
    draw();
  });
}
function waitPhoneClosed() { return new Promise(r => { const t = setInterval(() => { if (U.$('#phone').classList.contains('hidden')) { clearInterval(t); r(); } }, 200); }); }

// ───────── 选人、选地点 ─────────
function memberBadge(id) {
  const s = G.sim;
  if (!s.joined[id]) return '<em class="b gray">退会</em>';
  if (S.inCouple(s, id)) return '<em class="b gold">♥ 交往中</em>';
  if (s.visit?.day === s.day && s.visit.ids.includes(id) && !s.visit.done.includes(id)) return '<em class="b pink">今日来访</em>';
  if (s.members[id].arc === 1 && S.arcReady(s, id)) return '<em class="b pink">有心事</em>';
  return '';
}
// 选人：max＝最多几个；mode 'pair' 一男一女
function pickMembers({ title, sub = '', max = 1, filter = () => true, pair = false }) {
  return new Promise(resolve => {
    const sel = [];
    const draw = () => {
      const cell = id => {
        const ok = S.available(G.sim, id) && filter(id);
        return `<button class="pick2 ${sel.includes(id) ? 'sel' : ''}" data-id="${id}" ${ok ? '' : 'disabled'}>${U.bust(id)}<span>${N(id)}</span>${memberBadge(id)}</button>`;
      };
      const ready = pair ? sel.length === 2 : sel.length >= 1;
      const el = U.sheet(`<div class="sh-head"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>
        ${pair && sel.length ? `<div class="pair-preview">${sel.map(id => U.bust(id)).join('<span class="x">×</span>')}</div>` : ''}
        <div class="pick-row">${MEN.map(cell).join('')}</div><div class="pick-row">${WOMEN.map(cell).join('')}</div>
        <footer class="sh-foot"><button class="btn small" data-x="cancel">返回</button><button class="btn primary" data-x="ok" ${ready ? '' : 'disabled'}>确定</button></footer>`, 'picker');
      el.onclick = e => {
        const c = e.target.closest('[data-id]');
        if (c && !c.disabled) {
          const id = c.dataset.id, i = sel.indexOf(id);
          if (i >= 0) sel.splice(i, 1);
          else if (pair) { const same = sel.findIndex(x => CAST[x].gender === CAST[id].gender); if (same >= 0) sel.splice(same, 1); sel.push(id); }
          else if (max === 1) { sel.length = 0; sel.push(id); }
          else if (sel.length < max) sel.push(id);
          return draw();
        }
        const x = e.target.closest('[data-x]'); if (!x || x.disabled) return;
        U.closeSheet(); resolve(x.dataset.x === 'ok' ? [...sel] : null);
      };
    };
    draw();
  });
}
const BG_OF = { cafe: 'cafe', dessert: 'dessert_shop', gym: 'gym', arcade: 'arcade', boardgame: 'boardgame', park: 'park', gallery: 'exhibit', amusement: 'amusement', fancy: 'fine_dining', konbini: 'konbini' };
function pickVenue(ids = [], title = '去哪里？') {
  return new Promise(resolve => {
    const s = G.sim;
    const el = U.sheet(`<div class="sh-head"><b>${esc(title)}</b><small>透视过「喜欢的地方」的会员，会在这里标出来</small></div>
      <div class="venues">${Object.entries(VENUES).map(([k, v]) => {
        const fans = ids.filter(id => s.members[id].revealed.like && likedVenues(id).includes(k)).map(N);
        return `<button class="venue" data-v="${k}" style="background-image:url(assets/bg/${BG_OF[k]}.webp)"><span>${v.name}</span>${fans.length ? `<em>💗 ${fans.join('、')}</em>` : ''}</button>`;
      }).join('')}</div>
      <footer class="sh-foot"><button class="btn small" data-v="">返回</button></footer>`, 'picker');
    el.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; U.closeSheet(); resolve(b.dataset.v || null); };
  });
}

// ───────── 来访：障碍事件（story/visits.txt） ─────────
async function doVisit(id) {
  const s = G.sim, m = s.members[id];
  s.ap -= 1; refreshHud();
  const partner = m.arc === 1 ? S.arcPartner(s, id) : null;
  G.flags.M = N(id); G.flags.P = partner ? N(partner) : '';
  G.vars.advPartner = partner;
  G.flags.adv = '';
  U.setBg('agency_desk'); U.clearSprites();
  await runFile('visits', `v_${id}_${m.arc + 1}`);
  G.vars.advPartner = null;
  const grade = G.flags.adv || 'skip';
  S.finishArc(s, id, grade);
  U.clearSprites(); U.showSprite('taoyin', 'ghost', 'center');
  await U.say('小桃', quip({ good: 'consult_hit', half: 'consult_half', bad: 'consult_miss', skip: 'consult_skip' }[grade], { A: N(id) }), { id: 'taoyin' });
  U.hideDialog(); U.clearSprites();
}

// 约谈：有心事的人＝演障碍事件；没有＝聊近况、探口风（问ta觉得某人怎么样）
async function doConsult() {
  const ids = await pickMembers({ title: '约谈哪位会员？', sub: '标着「今日来访」「有心事」的人，正好有话想说' });
  if (!ids) return;
  const id = ids[0], s = G.sim;
  if (S.arcReady(s, id)) return doVisit(id);
  s.ap -= 1; refreshHud();
  U.setBg('agency_desk'); U.clearSprites(); U.showSprite(id, '', 'center');
  await U.say(N(id), pick(CAST[id].offline), { id });
  const others = (CAST[id].gender === 'm' ? WOMEN : MEN).filter(o => S.available(s, o));
  if (!others.length) { U.hideDialog(); return; }
  const who = await pickMembers({ title: `问问${N(id)}：你觉得……怎么样？`, sub: '探口风：不会被当成传话', filter: o => others.includes(o) });
  if (!who) { U.hideDialog(); U.clearSprites(); return; }
  const o = who[0];
  await U.say(G.playerName, `你觉得${N(o)}怎么样？`, { id: 'player' });
  const lv = S.feelingLevel(s, id, o);
  const line = (lv === 'high' ? FEEL_HIGH[id] : pick(lv === 'mid' ? FEEL_MID : FEEL_LOW)).replace(/\{O\}/g, N(o));
  U.showSprite(id, lv === 'high' ? 'shy' : '', 'center');
  await U.say(N(id), line, { id });
  s.members[id].trust = Math.min(100, s.members[id].trust + 2);
  U.showSprite('taoyin', 'ghost', 'r2');
  await U.say('小桃', { high: `老板！${N(id)}说起${N(o)}的时候，记得好多小事！`, mid: `嗯……${N(id)}对${N(o)}印象不坏，但还没到那一步。`, low: `${N(id)}对${N(o)}……好像还没什么感觉呢。` }[lv], { id: 'taoyin' });
  U.hideDialog(); U.clearSprites();
}

// ───────── 约会：开场 → 心动时刻（耳麦）→ 收尾 → 报告 ─────────
async function doDate() {
  const ids = await pickMembers({ title: '安排约会：选一男一女', sub: '先听完心事再约会，会顺利得多', pair: true });
  if (!ids) return;
  const [m, f] = CAST[ids[0]].gender === 'm' ? ids : [ids[1], ids[0]];
  const v = await pickVenue([m, f], `${N(m)} × ${N(f)}，去哪里？`);
  if (!v) return;
  G.sim.ap -= 1; refreshHud();
  const rep = S.simulateDate(G.sim, m, f, v);
  await playDate(rep, { tail: false });
  rep.whisper = await heartMoment(rep);
  await playTail(rep, rep.whisper ? rep.whisper.landed : null);
  rep.lies = S.settleLies(G.sim, rep.a, rep.b);
  await dateReport(rep);
}

async function playLines(lines) {
  for (const l of lines) {
    const id = idOf(l.who);
    if (!l.who) { await U.say('', l.text, { kind: 'stage' }); continue; }
    await U.say(id ? (id === 'taoyin' ? '小桃' : CAST[id].name) : l.who, l.text, { id });
  }
}
async function playDate(rep, { tail = true } = {}) {
  U.setBg(VENUES[rep.venue].name);
  U.clearSprites(); U.showSprite(rep.a, '', 'l2'); U.showSprite(rep.b, '', 'r2');
  const ai = await dateScene(rep);
  // 离线：按地点的写好的开场＋各自一句
  const lines = ai[0]?.offline || !ai.length ? [] : ai;
  if (!lines.length) {
    const op = pick(OPENINGS[rep.venue] || [[`【${N(rep.a)}和${N(rep.b)}在${VENUES[rep.venue].name}见面了】`]]);
    for (const t of op) lines.push(fmtLine(t.replace(/\{A\}/g, N(rep.a)).replace(/\{B\}/g, N(rep.b))));
    if (rep.mishap) lines.push({ who: '', text: `（${rep.mishap}。）` });
  } else lines.unshift({ who: '', text: `${N(rep.a)}和${N(rep.b)}在${VENUES[rep.venue].name}见面了。` });
  await playLines(lines);
  if (tail) await playLines(dateTail(rep));
  U.hideDialog();
}
function fmtLine(t) {
  if (t.startsWith('【')) return { who: '', text: t.slice(1, -1) };
  const [w, ...x] = t.split('：'); return { who: w, text: x.join('：') };
}
async function playTail(rep, landed) {
  U.setBg(VENUES[rep.venue].name);
  U.clearSprites(); U.showSprite(rep.a, '', 'l2'); U.showSprite(rep.b, '', 'r2');
  await playLines(dateTail(rep, landed));
  U.hideDialog(); U.clearSprites();
}

// 三张招式卡：尽量各放一张两个人的心动招式，第三张随机
function drawCards(a, b) {
  const out = [];
  const add = k => { if (k && !out.includes(k)) out.push(k); };
  add(pick(TASTE[b].love)); add(pick(TASTE[a].love));
  while (out.length < 3) add(pick(TACTIC_IDS));
  return out.sort(() => Math.random() - 0.5);
}
const LAND_ICON = { 1: '💗', 0: '·', '-1': '⚡' };
async function heartMoment(rep) {
  const s = G.sim, v = VENUES[rep.venue];
  const all = [...v.moments, MOMENTS_EXTRA[rep.venue]].filter(Boolean);
  const raw = pick(all);
  const focus = Math.random() < 0.5 ? rep.a : rep.b, other = focus === rep.a ? rep.b : rep.a;
  const moment = raw.replace(/\{A\}/g, N(other)).replace(/\{B\}/g, N(focus));
  const cards = drawCards(rep.a, rep.b);
  let coached = rep.a, mind = false;
  U.hideDialog();
  const choice = await new Promise(res => {
    const draw = () => {
      const listener = coached === rep.a ? rep.b : rep.a;
      const ok = k => S.skillReady(s, k) && s.power >= T.skill[k];
      const badge = k => {
        const l = S.tacticLanded(listener, k);
        return mind || S.knownTaste(s, listener, k) ? `<i class="lb l${l}">${LAND_ICON[l]}</i>` : '';
      };
      const el = U.sheet(`<div class="sh-head"><span class="sh-kicker">🎧 心动时刻</span><b>${esc(moment)}</b></div>
        <div class="coach">给谁出主意？${[rep.a, rep.b].map(id => `<button class="cz ${id === coached ? 'on' : ''}" data-c="${id}">${U.avatar(id)}<span>${N(id)}<small>信任 ${s.members[id].trust}${s.blessed === id ? '・✨' : ''}</small></span></button>`).join('')}</div>
        <div class="tcards">${cards.map(k => `<button class="tcard" data-t="${k}">${badge(k)}<span class="ti">${TACTICS[k].icon}</span><b>${TACTICS[k].name}</b><small>${TACTICS[k].desc}</small></button>`).join('')}</div>
        <div class="input-row"><input maxlength="40" placeholder="✏️ 或者，自己想一句悄悄话……"><button class="btn primary small wh-send">说</button></div>
        <div class="sh-foot">
          <button class="skill-chip ${mind ? 'on' : ''}" data-k="mind" ${mind || !ok('mind') ? 'disabled' : ''}>💭 心声<small>${S.skillReady(s, 'mind') ? `✦${T.skill.mind}・看${N(listener)}的反应` : `羁绊${T.skillBond.mind}解锁`}</small></button>
          <button class="skill-chip ${s.blessed === coached ? 'on' : ''}" data-k="bless" ${s.blessed === coached || !ok('bless') ? 'disabled' : ''}>✨ 祝福<small>✦${T.skill.bless}・${N(coached)}一定照做</small></button>
          <button class="btn small ghost-btn" data-k="quiet">不出声 ▶</button>
        </div>`, 'whisper');
      const input = el.querySelector('input');
      const send = () => { const t = input.value.trim(); if (t) { U.closeSheet(); res({ text: t }); } };
      el.querySelector('.wh-send').onclick = send;
      input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') send(); };
      el.onclick = e => {
        const c = e.target.closest('[data-c]'); if (c) { coached = c.dataset.c; return draw(); }
        const t = e.target.closest('[data-t]'); if (t) { U.closeSheet(); return res({ tactic: t.dataset.t }); }
        const k = e.target.closest('[data-k]'); if (!k || k.disabled) return;
        if (k.dataset.k === 'quiet') { U.closeSheet(); return res(null); }
        if (k.dataset.k === 'mind' && S.spend(s, 'mind')) mind = true;
        if (k.dataset.k === 'bless') S.bless(s, coached);
        refreshHud(); draw();
      };
    };
    if (U.UI.fast) return res({ tactic: cards[0] });
    draw();
  });
  if (!choice) {
    U.setBg(v.name); U.clearSprites(); U.showSprite(rep.a, '', 'l2'); U.showSprite(rep.b, '', 'r2');
    await U.say('', moment, { kind: 'stage' });
    await U.say('', '（你没有出声。两个人自己慢慢聊了下去。）', { kind: 'stage' });
    return null;
  }
  const listener = coached === rep.a ? rep.b : rep.a;
  const blessed = s.blessed === coached;
  if (blessed) s.blessed = null;
  const followed = blessed ? 1 : S.whisperRoll(s, coached);
  U.setBg(v.name); U.clearSprites(); U.showSprite(rep.a, '', 'l2'); U.showSprite(rep.b, '', 'r2');
  await U.say('', moment, { kind: 'stage' });
  let landed, offline = false, why = '', learned = null;
  if (choice.tactic) {
    const k = choice.tactic, tl = S.tacticLanded(listener, k);
    await U.say('', `（耳麦里，你对${N(coached)}说：「${TACTICS[k].icon}${TACTICS[k].name}——${TACTICS[k].desc}」）`, { kind: 'stage' });
    if (followed === 1) {
      const line = DO_LINES[coached][k].replace(/\{B\}/g, N(listener));
      if (line.startsWith('【')) await U.say('', line.slice(1, -1), { kind: 'stage' }); else await U.say(N(coached), line, { id: coached });
      landed = tl;
    } else if (followed === 2) { await U.say(N(coached), FUMBLE[coached], { id: coached }); landed = tl > 0 ? 0 : tl; }
    else { await U.say(N(coached), pick(CAST[coached].offline), { id: coached }); landed = Math.random() < 0.25 ? 1 : 0; }
    U.showSprite(listener, landed > 0 ? 'shy' : landed < 0 ? 'reaction' : '', listener === rep.a ? 'l2' : 'r2');
    await U.say(N(listener), pick(REACT2[listener][landed]), { id: listener });
    if (followed !== 0 && S.learnTaste(s, listener, k) && landed !== 0) { learned = { k, landed }; U.toast(`记下了：${N(listener)} ${landed > 0 ? '💗' : '⚡'} ${TACTICS[k].name}`); }
    why = followed === 0 ? `${N(coached)}没听你的，自由发挥了！` : landed > 0 ? `正中红心！${N(listener)}最吃这一套：${TASTE_WHY[listener].love}。` : landed < 0 ? `踩雷了……${TASTE_WHY[listener].mine}。` : followed === 2 ? `${N(coached)}太紧张，说走样了……信任再高一点就好了。` : `嗯……${N(listener)}觉得还行，不好不坏。`;
  } else {
    await U.say('', `（耳麦里，你对${N(coached)}说：「${choice.text}」）`, { kind: 'stage' });
    U.toast('……');
    const sc = await whisperScene({ a: coached, b: listener, venue: rep.venue, moment, text: choice.text, followed });
    await playLines(sc.lines);
    landed = sc.landed; offline = sc.offline; why = sc.why || '';
  }
  const res = S.applyWhisper(s, coached, listener, followed, landed, blessed ? 1.6 : 1);
  U.showSprite('taoyin', 'ghost', 'center');
  await U.say('小桃', why || quip(landed > 0 ? 'whisper_hit' : landed < 0 ? 'whisper_miss' : 'date_warm', { A: N(coached), B: N(listener) }), { id: 'taoyin' });
  U.hideDialog(); U.clearSprites();
  if (res.landed > 0) {
    const mo = addMoment({ kind: 'whisper', title: `${N(coached)} × ${N(listener)}・${v.name}`, line: choice.tactic ? DO_LINES[coached][choice.tactic].replace(/\{B\}/g, N(listener)).replace(/^【|】$/g, '') : choice.text, by: N(coached), a: coached, b: listener });
    if (mo) await showMoment(mo);
  }
  return { coached, listener, tactic: choice.tactic, text: choice.text || TACTICS[choice.tactic]?.name, followed, ...res, offline, blessed, learnedTaste: learned };
}

const heartRow = (n, icon = '♥') => n > 0 ? icon.repeat(Math.min(5, Math.ceil(n / 3))) : n < 0 ? '↓' : '—';
async function dateReport(rep) {
  const s = G.sim, w = rep.whisper;
  const side = (x, y) => { const t = rep.totals[x]; return `<div class="rp-side">${U.avatar(x)}<div><b>${N(x)} → ${N(y)}</b><div class="rp-row"><span>好感</span><em>${heartRow(t.affinity + (w && w.listener === x ? w.delta.affinity : 0))}</em></div><div class="rp-row"><span>心动</span><em class="sp">${heartRow(t.spark + (w && w.listener === x ? w.delta.spark : 0), '💗')}</em></div>${t.fake ? '<div class="rp-row"><span>错觉</span><em class="fk">有一点</em></div>' : ''}</div></div>`; };
  const known = rep.notes.filter(n => s.members[n.who].revealed.rules.includes(n.rule));
  const unknown = [...new Set(rep.notes.filter(n => !s.members[n.who].revealed.rules.includes(n.rule)).map(n => N(n.who)))];
  const el = U.sheet(`<div class="sh-head"><span class="sh-kicker">约会报告</span><b>${N(rep.a)} × ${N(rep.b)}・${VENUES[rep.venue].name}</b></div>
    <div class="report">${side(rep.a, rep.b)}${side(rep.b, rep.a)}</div>
    ${rep.mishap ? `<p class="rp-note">🌧 小意外：${esc(rep.mishap)}（一起狼狈，反而更亲近）</p>` : ''}
    ${w ? `<p class="rp-note">🎧 ${N(w.coached)}${w.tactic ? `用了「${TACTICS[w.tactic].icon}${TACTICS[w.tactic].name}」` : `照你说的「${esc(w.text)}」`}${{ 1: '', 2: '（走样了）', 0: '（没照做）' }[w.followed]} → ${N(w.listener)} ${{ 1: '💗 心动', 0: '还行', '-1': '⚡ 踩雷' }[w.landed]}${w.blessed ? '・✨祝福' : ''}</p>` : ''}
    ${w && w.learnedTaste ? `<p class="rp-note learn">📒 记下了：${N(w.listener)}${w.learnedTaste.landed > 0 ? '<b>吃</b>' : '<b>怕</b>'}「${TACTICS[w.learnedTaste.k].icon}${TACTICS[w.learnedTaste.k].name}」这一招<small>（以后的招式卡上会直接标出来）</small></p>` : ''}
    ${(rep.lies || []).map(l => l.kind === 'true' ? `<p class="rp-note">💌 弄假成真：你传的那句「${N(l.about)}喜欢你」，现在是真的了！</p>` : `<p class="rp-note gray">💦 露馅了：${N(l.to)}发现${N(l.about)}根本没那个意思……</p>`).join('')}
    ${known.length ? `<p class="rp-note">🔍 ${known.map(n => `${N(n.who)}：${esc(n.text)}`).join('<br>🔍 ')}</p>` : ''}
    ${unknown.length ? `<p class="rp-note gray">${unknown.join('、')}好像还有什么特别的反应……用「红线透视」能看清。</p>` : ''}
    <footer class="sh-foot"><button class="btn primary" data-ok>好</button></footer>`, 'report-sheet');
  await new Promise(r => { el.querySelector('[data-ok]').onclick = r; if (U.UI.fast) r(); });
  U.closeSheet();
}

// ───────── 集体活动（2 行动，在的人都来） ─────────
async function doGroup() {
  const v = await pickVenue(MEMBER_IDS.filter(id => S.available(G.sim, id)), '集体活动去哪里？');
  if (!v) return;
  G.sim.ap -= 2; refreshHud();
  await runActivity(v);
}
export async function runActivity(venue, ids) {
  ids = ids || MEMBER_IDS.filter(id => S.available(G.sim, id));
  const reps = S.groupActivity(G.sim, ids, venue);
  U.setBg(VENUES[venue].name);
  await U.say('', `大家在${VENUES[venue].name}玩了一整天。`, { kind: 'stage' });
  if (reps[0]) await playDate(reps[0]);
  const el = U.sheet(`<div class="sh-head"><span class="sh-kicker">活动报告</span><b>${VENUES[venue].name}</b><small>参加：${ids.map(N).join('、')}</small></div>
    ${reps.slice(0, 4).map(r => `<div class="rp-pair">${U.avatar(r.a)}<span>${N(r.a)} × ${N(r.b)}</span>${U.avatar(r.b)}<em>${heartRow(r.totals[r.a].spark + r.totals[r.b].spark, '💗')}</em></div>`).join('') || '<p class="rp-note">大家各玩各的，没什么火花。</p>'}
    <footer class="sh-foot"><button class="btn primary" data-ok>好</button></footer>`, 'report-sheet');
  await new Promise(r => { el.querySelector('[data-ok]').onclick = r; if (U.UI.fast) r(); });
  U.closeSheet(); U.clearSprites();
}

// ───────── 陪小桃：写好的小话题（story/taoyin_talk.txt，按顺序），羁绊到了解锁技能 ─────────
const TALKS = ['tt_1', 'tt_2', 'tt_3', 'tt_4', 'tt_5', 'tt_6', 'tt_7', 'tt_8'];
async function doTaoyin() {
  const s = G.sim;
  s.ap -= 1; refreshHud();
  const before = s.bond;
  const n = G.flags.talk_n || 0;
  G.flags.talk_n = n + 1;
  U.setBg('agency'); U.clearSprites();
  await runFile('taoyin_talk', TALKS[n % TALKS.length]);
  s.bond = Math.min(100, s.bond + T.bond.taoyin); s.power = Math.min(T.powerMax, s.power + 1);
  refreshHud();
  U.toast(`🍮 羁绊 +${T.bond.taoyin}　✦ 神力 +1`);
  await skillUnlockNotice(before);
  U.hideDialog(); U.clearSprites();
}
async function skillUnlockNotice(before) {
  const s = G.sim;
  for (const [k, name, text] of [['chance', '🍀 命运的巧合', '让两个人「刚好」遇见。不花行动点！'], ['mind', '💭 心声', '咨询和约会的时候，先听见对方心里的回答！']]) {
    if (before < T.skillBond[k] && s.bond >= T.skillBond[k]) {
      U.showSprite('taoyin', 'ghost', 'center');
      await U.say('小桃', `老板！我好像……变强了！新技能：${name}！${text}`, { id: 'taoyin' });
      U.toast(`解锁：${name}`);
    }
  }
}
export { skillUnlockNotice };

// ───────── 小桃技能（在营业日主界面用的两个） ─────────
async function useSkill(k) {
  const s = G.sim;
  if (!S.skillReady(s, k)) { U.toast(`羁绊到 ${T.skillBond[k]} 才能用（现在 ${s.bond}）。多陪陪小桃吧！`); return; }
  if (k === 'bless' || k === 'mind') { U.toast(k === 'bless' ? '✨ 祝福在「来访咨询」和「约会耳麦」里直接用' : '💭 心声在「来访咨询」和「约会耳麦」里直接用'); return; }
  if (s.power < T.skill[k]) { U.toast('神力不够了。明天会恢复 ✦' + T.powerRegen); return; }
  if (k === 'perceive') {
    const ids = await pickMembers({ title: '🔍 红线透视：看清谁？', sub: '心动招式 → 喜欢的地方 → 雷点 → 隐藏判定，依次揭开' });
    if (!ids) return;
    const r = S.perceive(s, ids[0]);
    refreshHud();
    U.setBg('agency'); U.clearSprites(); U.showSprite(ids[0], '', 'l2'); U.showSprite('taoyin', 'ghost', 'r2');
    await U.say('小桃', '红线透视——！', { id: 'taoyin' });
    await U.say('红线透视・' + N(ids[0]), perceiveText(ids[0], r), { kind: 'stage' });
    U.hideDialog(); U.clearSprites();
  }
  if (k === 'chance') {
    const ids = await pickMembers({ title: '🍀 命运的巧合：让谁和谁偶遇？', sub: '不花行动点。好感、心动、信任都涨一点', pair: true });
    if (!ids) return;
    const [a, b] = CAST[ids[0]].gender === 'm' ? ids : [ids[1], ids[0]];
    if (!S.chance(s, a, b).ok) return;
    refreshHud();
    const sc = pick(CHANCE);
    U.setBg(sc.bg); U.clearSprites(); U.showSprite(a, '', 'l2'); U.showSprite(b, '', 'r2');
    for (const t of sc.lines) { const l = fmtLine(t.replace(/\{A\}/g, N(a)).replace(/\{B\}/g, N(b))); if (!l.who) await U.say('', l.text, { kind: 'stage' }); else { const id = idOf(l.who) || (l.who.startsWith('桃音') ? 'taoyin' : null); await U.say(l.who, l.text, { id }); } }
    U.toast(`🍀 ${N(a)}和${N(b)}的红线，轻轻靠近了一点`);
    U.hideDialog(); U.clearSprites();
  }
}

// ───────── 红线图：只画小桃「看得出来」的线 ─────────
function redLineMap() {
  return new Promise(resolve => {
    const s = G.sim;
    const known = (G.flags.known_pairs || '').split(',');
    // 老板亲手牵过的线：安排过约会、用过巧合、约会里出过招
    const touched = new Set(s.log.flatMap(e => e.type === 'date' || e.type === 'chance' ? [S.coupleKey(e.a, e.b)] : e.type === 'whisper' ? [S.coupleKey(e.coached, e.listener)] : []));
    let focus = null;
    const draw = () => {
      const y = i => 16 + i * 17;
      const lines = [];
      MEN.forEach((a, i) => WOMEN.forEach((b, j) => {
        const couple = s.couples.some(c => (c.a === a && c.b === b) || (c.a === b && c.b === a));
        const ra = S.R(s, a, b), rb = S.R(s, b, a), aff = Math.min(ra.affinity, rb.affinity), sp = (ra.spark + rb.spark) / 2;
        if (!couple && !touched.has(S.coupleKey(a, b)) && !known.includes(S.coupleKey(a, b)) && aff < 40) return;
        if (!S.available(s, a) && !couple || !S.available(s, b) && !couple) return;
        const w = couple ? 5 : aff >= 55 ? 4 : aff >= 40 ? 3 : aff >= 28 ? 2 : 1.2;
        const col = couple ? '#ffb13b' : sp >= 40 ? '#ff4f8b' : sp >= 25 ? '#ff8db3' : '#f3c1d3';
        const dim = focus && focus !== a && focus !== b ? ' dim' : '';
        lines.push(`<path class="rl${dim}" d="M24 ${y(i)} C 50 ${y(i)}, 50 ${y(j)}, 76 ${y(j)}" stroke="${col}" style="stroke-width:${w}px" ${couple || sp >= 25 ? '' : 'stroke-dasharray="6 5"'}/>`);
        if (couple) lines.push(`<text x="50" y="${(y(i) + y(j)) / 2 + 1.5}" class="rl-heart">♥</text>`);
      }));
      const node = (id, x, i) => `<button class="rl-node ${focus === id ? 'on' : ''} ${S.available(s, id) || S.inCouple(s, id) ? '' : 'off'}" data-id="${id}" style="left:${x}%;top:${y(i)}%">${U.avatar(id)}<span>${N(id)}</span></button>`;
      let info = `<p class="rl-tip">${lines.length ? '点一个人，看小桃知道的情报。线越粗＝好感越高，越红＝越心动，金色＝已经在一起。' : '还看不到红线。安排两个人见一面，或者用「命运的巧合」，线就会出现。'}<br>这里只画你牵过线的、透视过的，和已经很明显的。</p>`;
      if (focus) {
        const m = s.members[focus], rv = m.revealed;
        const tastes = (rv.taste || []).map(k => `<span class="tg ${TASTE[focus].love.includes(k) ? 'love' : 'mine'}">${TASTE[focus].love.includes(k) ? '💗' : '⚡'}${TACTICS[k].icon}${TACTICS[k].name}</span>`).join('') || '<span class="muted">招式口味：？？？</span>';
        info = `<div class="rl-info"><b>${N(focus)}</b> <small>${CAST[focus].type}・信任 ${m.trust}</small>
          <div>${tastes}</div>
          <div class="muted">喜欢的地方：${rv.like ? likedVenues(focus).map(k => VENUES[k].name).join('、') : '？？？'}</div>
          <div class="kg"><span>心结</span><div class="bar"><i style="width:${Math.min(100, S.keyGrowth(s, focus) / T.confess.growth * 100)}%"></i></div><small>${S.keyGrowth(s, focus) >= T.confess.growth ? '解开了' : m.arc >= 2 ? '还差一点' : m.arc ? '松动中' : '还没开口'}</small></div>
          <button class="skill-chip" data-a="perceive" ${S.skillReady(s, 'perceive') && s.power >= T.skill.perceive ? '' : 'disabled'}>🔍 透视<small>✦${T.skill.perceive}</small></button></div>`;
      }
      const el = U.sheet(`<div class="sh-head"><span class="sh-kicker">🧶 红线图</span><b>小桃看见的红线</b></div>
        <div class="rl-map"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines.join('')}</svg>${MEN.map((id, i) => node(id, 13, i)).join('')}${WOMEN.map((id, i) => node(id, 87, i)).join('')}</div>
        ${info}<footer class="sh-foot"><button class="btn primary" data-x>回去营业</button></footer>`, 'redmap');
      el.onclick = async e => {
        const n = e.target.closest('[data-id]'); if (n) { focus = focus === n.dataset.id ? null : n.dataset.id; return draw(); }
        const p = e.target.closest('[data-a="perceive"]');
        if (p && !p.disabled) { const r = S.perceive(s, focus); refreshHud(); U.toast(perceiveText(focus, r).slice(0, 40)); return draw(); }
        if (e.target.closest('[data-x]')) { U.closeSheet(); resolve(); }
      };
    };
    draw();
  });
}

// ───────── 夜晚 ─────────
async function night() {
  const s = G.sim;
  U.setBg('room', 'night'); U.clearSprites(); refreshHud();
  const evs = S.nightDirector(s);
  const items = [];
  for (const ev of evs) {
    const text = await nightText(ev);
    if (ev.type === 'group') { pushChat('group', ev.who, text); items.push(['💬', `群聊・${N(ev.who)}`, text]); }
    if (ev.type === 'dm') items.push(['💌', `${N(ev.from)} → ${N(ev.to)}`, `小桃感应到一条私信：「${text}」`]);
    if (ev.type === 'ask') { pushChat(ev.who, ev.who, text); items.push(['📱', `${N(ev.who)}私信了你`, text]); }
    if (ev.type === 'misunderstand') items.push(['💦', `${N(ev.who)}和${N(ev.other)}`, `好像有点小误会……见一面就好了。`]);
  }
  if (!U.UI.fast) {
    const el = U.sheet(`<div class="sh-head"><span class="sh-kicker">🌙 今夜</span><b>${S.dateLabel(s.day)}・打烊之后</b></div>
      <div class="tao-say">${U.avatar('taoyin')}<div class="bubble">${items.length ? '老板！今晚的情报来啦！' : '今晚好安静啊……大家都睡了吗？'}</div></div>
      ${items.map(([i, h, t]) => `<div class="night-item"><i>${i}</i><div><b>${esc(h)}</b><p>${esc(t)}</p></div></div>`).join('')}
      <footer class="sh-foot"><button class="btn primary" data-ok>好</button></footer>`, 'night-sheet');
    await new Promise(r => { el.querySelector('[data-ok]').onclick = r; });
    U.closeSheet();
  }

  // 作者场景：一晚最多两个（自然告白 → 会员心动事件 → 小桃羁绊事件）。圣诞之前不会自然告白
  let budget = 2;
  if (s.day >= S.keyToDay(S.FIRST_CONFESS_DAY))
    for (let c; budget > 0 && (c = S.nightConfession(s));) { await playConfession(c.a, c.b); budget--; }
  const h = budget > 0 && S.heartEventCandidate(s, G.flags);
  if (h) {
    G.flags._hid = h.id; G.flags._hp = h.partner;
    G.flags.M = N(h.id); G.flags.P = N(h.partner);
    await runFile('members', 'heart_' + h.id);
    G.flags['heart_' + h.id] = 1; budget--;
    const sm = await sceneMoment('members', 'heart_' + h.id, [h.id]);
    const mo = addMoment({ kind: 'heart', key: 'h_' + h.id, ...sm, a: h.id, b: h.partner });
    if (mo) await showMoment(mo);
  }
  const bd = budget > 0 && S.bondEventCandidate(s, G.flags);
  if (bd) {
    await runFile('taoyin', bd.id); G.flags[bd.id] = 1;
    const sm = await sceneMoment('taoyin', bd.id, ['taoyin']);
    const mo = addMoment({ kind: 'bond', key: 'b_' + bd.id, ...sm, a: 'taoyin' });
    if (mo) await showMoment(mo);
    budget--;
  }
  U.setBg('room', 'night'); U.clearSprites(); refreshHud();
  U.showSprite('taoyin', 'ghost', 'center');
  U.hideDialog();
  while (true) {
    const opts = [];
    if (s.pending) opts.push(['reply', `回复${N(s.pending.id)}的私信`]);
    opts.push(['chat', '和小桃聊两句再睡'], ['sleep', '直接睡']);
    const i = await U.choose(opts.map(o => o[1]), { title: '深夜' });
    const k = opts[i][0];
    if (k === 'reply') { U.hideDialog(); openThread(s.pending.id); await waitPhoneClosed(); continue; }
    if (k === 'chat') {
      const before = s.bond;
      await U.chatOverlay({
        title: '深夜・小桃（AI）', rounds: 3, quick: ['今天怎么样？', '你觉得谁和谁有戏？', '晚安'],
        onSend: async (text, history) => {
          const r = await taoyinReply(history, text, '深夜私人时间，回顾今天的撮合，陪老板聊天');
          pushChat('taoyin', 'player', text); pushChat('taoyin', 'taoyin', r); delete G.unread.taoyin;
          return { from: 'taoyin', text: r };
        },
      });
      s.bond = Math.min(100, s.bond + T.bond.nightChat);
      U.toast(`羁绊 +${T.bond.nightChat}`);
      await skillUnlockNotice(before);
    }
    break;
  }
  U.clearSprites(); U.hideDialog();
  await U.fx('black');
  G.flags.lockn = S.lockCount(s);
}

export async function playConfession(a, b, { quiet = false } = {}) {
  const s = G.sim;
  const by = S.initiator(s, a, b), other = by === a ? b : a;
  G.flags.RECALL = recallLine(a, b);
  S.confess(s, a, b);
  G.flags.A = N(a); G.flags.B = N(b); G.flags.BY = N(by); G.flags.OTHER = N(other);
  const man = CAST[a].gender === 'm' ? a : b; G.flags.M = N(man); G.flags.F = N(man === a ? b : a);
  G.flags.BYLINE = CAST[by].confess.say; G.flags.YESLINE = CAST[other].confess.yes;
  G.flags.lock = S.lockCount(s); G.flags.quiet = quiet ? 1 : 0;
  G.vars.confess = { a, b, by, other };
  refreshHud();
  await runFile('events', 'confess');
  const mo = addMoment({ kind: 'confess', key: 'c_' + S.coupleKey(a, b), title: `${N(by)} × ${N(other)}`, line: CAST[by].confess.say, by: N(by), a: by, b: other });
  if (mo) await showMoment(mo);
  if (!quiet) U.setBg('room', 'night');
  if (s.couples.length === T.goal && !quiet) await runFile('events', 'lock_full');
}

// 告白时回忆真实因果（ChatGPT V0.4：不虚构玩家做过的事）
function recallLine(a, b) {
  const s = G.sim, two = l => (l.a === a && l.b === b) || (l.a === b && l.b === a);
  const w = s.log.find(l => l.type === 'whisper' && l.landed > 0 && [a, b].includes(l.coached) && [a, b].includes(l.listener));
  if (w) return `老板，还记得吗？${S.dateLabel(w.day)}，你在耳麦里给${N(w.coached)}出的那个主意。就是那天，${N(w.listener)}的红线第一次亮了。`;
  const d = s.log.find(l => l.type === 'date' && two(l) && !l.group);
  if (d) return `${S.dateLabel(d.day)}，是老板安排他们第一次单独见面的。在${VENUES[d.venue]?.name || '那里'}。`;
  const ch = s.log.find(l => l.type === 'chance' && two(l));
  if (ch) return `${S.dateLabel(ch.day)}那次「刚好」遇见……嘿嘿，是我们俩安排的。`;
  const c = s.log.filter(l => l.type === 'consult' && [a, b].includes(l.id) && l.loosen > 0 && !l.skip);
  if (c.length) return `老板那天听${N(c[0].id)}说心事，说的那些话，${N(c[0].id)}好像一直记着呢。`;
  return `……其实老板什么都没做。是他们自己走到这一步的。`;
}

// ───────── 章节里的撮合（@milestone / @action / @dyn）─────────
export async function milestone(goal, soft = false) {
  const pairs = S.milestonePairs(G.sim, goal, soft);
  const file = G.file, label = G.label;
  for (const [a, b] of pairs) await playConfession(a, b, { quiet: true });
  G.file = file; G.label = label;
  G.flags.lock = S.lockCount(G.sim); G.flags.newc = pairs.length;
  return pairs.length;
}
// 章节里的「核心行动」：约谈 / 安排约会 / 命运的巧合，可以「交给他们自己」（NPC 自己推一把，不冒领功劳）
export async function chapterAction(title = '核心行动', n = 1) {
  const s = G.sim, ap0 = s.ap;
  for (let i = 0; i < n; i++) {
    U.hideDialog();
    const el = U.sheet(`<div class="sh-head"><span class="sh-kicker">${n > 1 ? `第 ${i + 1}/${n} 次` : '这一次'}</span><b>${esc(title)}</b><small>想帮谁一把？</small></div>
      <div class="acts">
        <button class="act a-date" data-a="date"><i>💌</i><b>安排约会</b><small>耳麦出主意</small></button>
        <button class="act a-consult" data-a="consult"><i>☕</i><b>约谈会员</b><small>听心事</small></button>
        <button class="act a-tao" data-a="chance" ${S.skillReady(s, 'chance') && s.power >= T.skill.chance ? '' : 'disabled'}><i>🍀</i><b>命运的巧合</b><small>✦${T.skill.chance}</small></button>
        <button class="act a-group" data-a="phone"><i>📱</i><b>看档案</b><small>会员・红线</small></button>
      </div>
      <footer class="sh-foot"><button class="btn small ghost-btn" data-a="skip">交给他们自己 ▶</button></footer>`, 'biz action');
    const a = await new Promise(r => { el.onclick = e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) r(b.dataset.a); }; if (U.UI.fast) r('skip'); });
    U.closeSheet();
    if (a === 'phone') { openPhone('members'); await waitPhoneClosed(); i--; continue; }
    if (a === 'skip') { const t = S.topPairs(s, 1)[0]; if (t) { S.applyDelta(s, t.a, t.b, { affinity: 3, spark: 3 }); S.applyDelta(s, t.b, t.a, { affinity: 3, spark: 3 }); } continue; }
    if (a === 'chance') { const p0 = s.power; await useSkill('chance'); if (s.power === p0) i--; continue; }
    s.ap = 1;
    await ({ consult: doConsult, date: doDate })[a]();
    if (s.ap === 1) i--;     // 选人时取消了：不算次数
  }
  s.ap = ap0; refreshHud(); U.clearSprites();
}
// 动态桥段：mode＝top（还没成的最有戏几对）/ couples（已成的情侣）
export async function dynBeat(mode, n, brief) {
  const s = G.sim;
  const pairs = mode === 'couples' ? s.couples.slice(0, n).map(c => [c.a, c.b]) : S.topPairs(s, n).map(p => [p.a, p.b]);
  if (!pairs.length) return;
  U.clearSprites();
  const [a, b] = pairs[0];
  U.showSprite(a, '', 'l2'); U.showSprite(b, '', 'r2');
  const { lines } = await dynScene({ pairs, brief });
  let shown = `${a}+${b}`;
  for (const l of lines) {
    const id = l.who ? idOf(l.who) : null;
    const pr = l.pair || (id && id !== 'player' && id !== 'taoyin' && !shown.includes(id) ? pairs.find(p => p.includes(id)) : null);
    if (pr && pr.join('+') !== shown) { U.clearSprites(); U.showSprite(pr[0], '', 'l2'); U.showSprite(pr[1], '', 'r2'); shown = pr.join('+'); }
    if (!l.who) { await U.say('', l.text, { kind: 'stage' }); continue; }
    const name = id === 'player' ? G.playerName : id === 'taoyin' ? '桃音（手机）' : id ? CAST[id].name : l.who;
    await U.say(name, l.text, { id });
  }
  G.flags.dyn_names = pairs.map(([x, y]) => `${N(x)}和${N(y)}`).join('、');
}

// 从剧本里取场景标题和「最后一句某人的台词」做名场面卡
async function sceneMoment(file, label, whoIds) {
  const { nodes, idx } = await loadFile(file);
  let k = idx[label]; const title = nodes[k]?.title || label;
  let line = null, by = null;
  for (k = k + 1; k < nodes.length && nodes[k].op !== 'scene'; k++) {
    const n = nodes[k];
    if (n.op === 'quote') { const [w, ...t] = (n.args || '').split('|'); const q = idOf(w.trim()); line = t.join('|'); by = q; break; }
    const who = n.op === 'say' ? n.who : n.op === 'phone' ? (n.args || '').split(/[：:]/)[0] : null;
    if (!who) continue;
    const id = idOf(who.replace(/\{(\w+)\}/g, (m, x) => G.flags[x] ?? m));
    if (id && whoIds.includes(id)) { line = n.op === 'say' ? n.text : (n.args || '').split(/[：:]/).slice(1).join('：'); by = id; }
  }
  const sub = t => t && t.replace(/\{(\w+)\}/g, (m, x) => x === 'name' ? G.playerName : (G.flags[x] ?? m));
  return { title: sub(title), line: sub(line), by: by ? (by === 'taoyin' ? '小桃' : CAST[by].name) : '' };
}
