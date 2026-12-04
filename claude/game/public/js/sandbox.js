// 中后期试验沙盒：营业日循环（行动点、约谈、见面、活动、小桃技能、夜间结算）
import { CAST, MEMBER_IDS, MEN, WOMEN, VENUES } from './cast.js';
import { G, save, pushChat, addMoment } from './state.js';
import * as U from './ui.js';
import * as S from './sim.js';
import { dateScene, dateTail, nightText, taoyinReply, whisperScene, dynScene } from './ai.js';
import { consultSession, idOf, runFile, loadFile } from './player.js';
import { quip, WHISPER_CHIPS } from './quips.js';
import { showMoment } from './share.js';
import { refreshHud, refreshToolbar } from './hud.js';
import { openPhone, openThread, memberDetail } from './phone.js';

const T = S.TUNING;

export async function sandboxLoop() {
  G.mode = 'sandbox'; G.view.time = '';
  S.enterSchedule(G.sim);
  G.unlocked.lock = G.unlocked.power = G.unlocked.members = G.unlocked.phone = G.unlocked.group = true;
  refreshHud(); refreshToolbar();
  if (!G.flags.sandbox_intro) { G.flags.sandbox_intro = 1; await runFile('events', 'sandbox_intro'); }
  while (true) {
    // 今天是章节日（读档回来、或刚推进到）：先把章节演完
    const end = await playChapterDays();
    if (end) return end;
    const r = await dayScreen();
    if (r === 'night') { await night(); S.advance(G.sim); refreshHud(); }
  }
}

// 章节日：演 ChatGPT 的章节剧本；演完自动推进到下一天，直到遇到营业日
async function playChapterDays() {
  const s = G.sim;
  for (let ev = S.eventToday(s); ev; ev = S.eventToday(s)) {
    if (!G.flags['done_' + ev.id]) {
      const resume = G.file === ev.id && G.label ? G.label : null;
      G.view.time = '';
      await runFile(ev.id, resume);
      G.flags['done_' + ev.id] = 1;
      G.file = ''; G.label = null;      // 章节演完，回到营业日（HUD 据此重新显示行动点）
    }
    if (ev.id === S.END_ID) return 'ending';
    S.advance(s); refreshHud();
    if (ev.actEnd) {                // 幕间：手机玩家一次约一小时，这里是自然的下线点
      save(0);
      U.hideDialog(); U.clearSprites();
      const i = await U.choose([`继续玩第${ev.act === 1 ? '二' : '三'}幕`, '先到这里（已自动存档）'], { title: `第${ev.act === 1 ? '一' : '二'}幕 完` });
      if (i === 1) return 'pause';
    }
  }
  return null;
}

// ───────── 白天 ─────────
function dayScreen() {
  return new Promise(resolve => {
    G.view.time = ''; U.clearSprites(); U.setBg('agency'); U.hideDialog(); refreshHud(); refreshToolbar();
    save(0);
    const s = G.sim, nx = S.nextFixedEvent(s);
    const act = S.actOf(s), left = S.daysLeft(s);
    const p = U.panel(`<h2>${S.dateLabel(s.day)}・营业中</h2>
      <p class="muted">${['', '第一幕・秋', '第二幕・冬', '第三幕・春夏'][act]}　还剩 ${left} 个营业日　心之锁 ${S.lockCount(s)}/3<br>行动点 ${s.ap}/${T.apPerDay}　神力 ✦${s.power}${nx ? `<br>下一章：${S.dateLabel(S.keyToDay(nx.date))}「${U.esc(nx.name)}」` : ''}</p>
      ${s.blessed ? `<p class="tag">爱神祝福待命：${CAST[s.blessed].name}</p>` : ''}
      ${briefingHtml(s)}
      <div class="actions">
        <button class="btn" data-a="consult" ${s.ap < 1 ? 'disabled' : ''}>约谈会员<small>1 行动点・AI 对话</small></button>
        <button class="btn" data-a="date" ${s.ap < 1 ? 'disabled' : ''}>安排见面<small>1 行动点・两人约会</small></button>
        <button class="btn" data-a="group" ${s.ap < 2 ? 'disabled' : ''}>组织活动<small>2 行动点・最多 6 人</small></button>
        <button class="btn" data-a="taoyin" ${s.ap < 1 ? 'disabled' : ''}>陪小桃<small>1 行动点・羁绊 / 神力</small></button>
        <button class="btn" data-a="skill">小桃技能<small>花神力，不花行动点</small></button>
        <button class="btn" data-a="phone">看手机<small>会员档案・姻缘</small></button>
      </div>
      <div class="actions" style="grid-template-columns:1fr"><button class="btn ${s.ap ? '' : 'primary'}" data-a="end">${s.ap ? `提前打烊<small>还剩 ${s.ap} 行动点</small>` : '打烊・进入夜晚'}</button></div>
      `);
    p.onclick = async e => {
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      p.onclick = null;
      const a = b.dataset.a;
      if (a === 'end') { U.closePanel(); return resolve('night'); }
      if (a === 'phone') { U.closePanel(); openPhone('members'); await waitPhoneClosed(); return resolve('day'); }
      U.closePanel();
      await ({ consult: doConsult, date: doDate, group: doGroup, taoyin: doTaoyin, skill: doSkill })[a]();
      resolve('day');
    };
  });
}
// 小桃早间播报：不报数字，只给方向（数值都在 S.briefing 里算好）
const NEED_TEXT = {
  affinity: (a, b) => `${a}和${b}互相有好感了，但还没到「非你不可」。多让他们见见面吧！`,
  spark: (a, b) => `${a}和${b}聊得挺好的，就是差一点心跳的感觉。换个刺激点的地方？`,
  fake: (a, b) => `${a}和${b}之间的心动……有一部分是错觉哦！吓一跳不等于喜欢。`,
  growth_a: (a, b) => `${a}自己心里那道锁还没松。光让他们见面没用，老板去约谈一下吧。`,
  growth_b: (a, b) => `${b}自己心里那道锁还没松。光让他们见面没用，老板去约谈一下吧。`,
  ready: (a, b) => `${a}和${b}……我有预感，就快了！`,
};
function briefingHtml(s) {
  const lines = S.briefing(s).map(x => x.k === 'dm'
    ? `📱 ${CAST[x.id].name}昨晚给你发了私信，还没回呢！（手机・聊天）`
    : NEED_TEXT[x.need](CAST[x.a].name, CAST[x.b].name));
  if (!lines.length) return '';
  return `<div class="card brief"><b>小桃：</b>${lines.map(U.esc).join('<br>')}</div>`;
}
function waitPhoneClosed() { return new Promise(r => { const t = setInterval(() => { if (U.$('#phone').classList.contains('hidden')) { clearInterval(t); r(); } }, 200); }); }

// 选人面板
function pickMembers({ title, max = 1, filter = () => true, hint = '' }) {
  return new Promise(resolve => {
    const sel = new Set();
    const draw = () => {
      const p = U.panel(`<h2>${U.esc(title)}</h2>${hint ? `<p class="muted">${U.esc(hint)}</p>` : ''}
        <h3>男会员</h3><div class="grid">${MEN.map(cell).join('')}</div>
        <h3>女会员</h3><div class="grid">${WOMEN.map(cell).join('')}</div>
        <div class="actions"><button class="btn" data-x="cancel">取消</button><button class="btn primary" data-x="ok" ${sel.size ? '' : 'disabled'}>确定（${sel.size}/${max}）</button></div>`);
      p.onclick = e => {
        const c = e.target.closest('[data-id]');
        if (c) { const id = c.dataset.id; sel.has(id) ? sel.delete(id) : (sel.size < max ? sel.add(id) : max === 1 && (sel.clear(), sel.add(id))); draw(); return; }
        const x = e.target.closest('[data-x]'); if (!x) return;
        U.closePanel(); resolve(x.dataset.x === 'ok' ? [...sel] : null);
      };
    };
    const cell = id => {
      const ok = S.available(G.sim, id) && filter(id);
      return `<div class="pick ${sel.has(id) ? 'sel' : ''} ${ok ? '' : 'off'}" data-id="${id}">${U.avatar(id)}<div>${CAST[id].name}</div></div>`;
    };
    draw();
  });
}
function pickVenue(a, b) {
  return new Promise(resolve => {
    const likes = id => CAST[id].like;
    const p = U.panel(`<h2>选地点</h2><p class="muted">喜好标签会加分；隐藏判定要靠感知才看得见。</p>
      <div class="grid g2">${Object.entries(VENUES).map(([k, v]) => {
        const hits = [a, b].filter(Boolean).filter(id => v.tags.some(t => likes(id).includes(t))).map(id => CAST[id].name);
        return `<button class="btn small" data-v="${k}">${v.name}${hits.length ? `<br><small>${hits.join('、')}喜欢</small>` : ''}</button>`;
      }).join('')}</div><div class="actions" style="grid-template-columns:1fr"><button class="btn" data-v="">取消</button></div>`);
    p.onclick = e => { const b2 = e.target.closest('[data-v]'); if (!b2) return; U.closePanel(); resolve(b2.dataset.v || null); };
  });
}

// ───────── 行动 ─────────
async function doConsult() {
  const ids = await pickMembers({ title: '约谈哪位会员？', hint: '说中他/她的恋爱障碍，障碍才会松动。先在手机里看档案，或用小桃的感知。' });
  if (!ids) return;
  G.sim.ap -= 1; refreshHud();
  U.setBg('agency_desk'); U.showSprite(ids[0], '', 'center');
  const n0 = G.sim.log.length;
  await consultSession(ids[0], 3);
  const hit = G.sim.log.slice(n0).some(l => l.type === 'consult' && l.loosen > 0);
  U.showSprite('taoyin', 'ghost', 'r2');
  await U.say('小桃', quip(hit ? 'consult_hit' : 'consult_miss', { A: CAST[ids[0]].name }), { id: 'taoyin' });
  U.hideDialog(); U.clearSprites();
}

async function doDate() {
  const m = await pickMembers({ title: '安排见面：先选一位男会员', filter: id => CAST[id].gender === 'm' });
  if (!m) return;
  const f = await pickMembers({ title: `和 ${CAST[m[0]].name} 见面的女会员`, filter: id => CAST[id].gender === 'f' });
  if (!f) return;
  const v = await pickVenue(m[0], f[0]);
  if (!v) return;
  G.sim.ap -= 1; refreshHud();
  const rep = S.simulateDate(G.sim, m[0], f[0], v);
  await playDate(rep, { tail: false });          // 见面开场 → 耳麦 → 按耳麦结果收尾（试玩报告 A4）
  rep.whisper = await whisperMoment(rep);
  await playTail(rep, rep.whisper ? rep.whisper.landed : null);
  rep.lies = S.settleLies(G.sim, rep.a, rep.b);
  await dateReport(rep);
  const w = rep.whisper, lie = (rep.lies || [])[0];
  const kind = lie ? (lie.kind === 'true' ? 'lie_true' : 'lie_exposed')
    : w ? (w.followed === 0 ? 'whisper_ignored' : w.landed > 0 ? 'whisper_hit' : w.landed < 0 ? 'whisper_miss' : null) : null;
  const k2 = kind || ({ spark: 'date_spark', warm: 'date_warm', awkward: 'date_awkward' }[rep.mood] || 'date_warm');
  U.showSprite('taoyin', 'ghost', 'center');
  await U.say('小桃', quip(k2, { A: CAST[lie ? lie.to : w ? w.coached : rep.a].name, B: CAST[w ? w.listener : rep.b].name }), { id: 'taoyin' });
  U.hideDialog(); U.clearSprites();
}

// ───────── 约会耳麦：老板在现场给一方出主意 ─────────
async function whisperMoment(rep) {
  const s = G.sim, v = VENUES[rep.venue];
  const raw = v.moments[Math.floor(Math.random() * v.moments.length)];
  const focus = Math.random() < 0.5 ? rep.a : rep.b, other = focus === rep.a ? rep.b : rep.a;
  const moment = raw.replace(/\{A\}/g, CAST[other].name).replace(/\{B\}/g, CAST[focus].name);
  const p = U.panel(`<h2>🎧 耳麦时刻</h2><p>${U.esc(moment)}</p>
    <p class="muted">你戴着耳麦，可以悄悄给其中一个人出一句主意。说什么都行——对方吃不吃这一套，看的是另一个人的心动点和雷点。会员越信任你，越会照做。</p>
    <div class="actions">
      <button class="btn" data-w="${rep.a}">给${CAST[rep.a].name}出主意<small>信任 ${s.members[rep.a].trust}</small></button>
      <button class="btn" data-w="${rep.b}">给${CAST[rep.b].name}出主意<small>信任 ${s.members[rep.b].trust}</small></button>
    </div><div class="actions" style="grid-template-columns:1fr"><button class="btn" data-w="">不出声，让他们自己来</button></div>`);
  const coached = await new Promise(r => { p.onclick = e => { const b = e.target.closest('[data-w]'); if (b) r(b.dataset.w); }; });
  U.closePanel();
  if (!coached) return null;
  const listener = coached === rep.a ? rep.b : rep.a;
  const rv = s.members[listener].revealed.charm || [], ch = CAST[listener].charm;
  const known = [rv.includes('heart') ? `💗 ${ch.heart}` : '', rv.includes('mine') ? `⚡ ${ch.mine}` : ''].filter(Boolean);
  const p2 = U.panel(`<h2>🎧 对${CAST[coached].name}说</h2><p>${U.esc(moment)}</p>
    ${known.length ? `<div class="card brief"><b>你知道${CAST[listener].name}的：</b><br>${known.map(U.esc).join('<br>')}</div>` : `<p class="muted">${CAST[listener].name}的心动点和雷点还不知道。多看档案、约谈、感知，或者赌一把。</p>`}
    <div class="input-row"><input id="wh" maxlength="40" placeholder="想让ta怎么做、怎么说？（一句话）"><button class="btn primary small" id="wh-ok">说</button></div>
    <div class="chips">${WHISPER_CHIPS.map(c => `<button class="btn small" data-chip="${U.esc(c)}">${U.esc(c)}</button>`).join('')}</div>`);
  const text = await new Promise(res => {
    const ok = () => { const t = p2.querySelector('#wh').value.trim(); if (t) res(t); };
    p2.querySelector('#wh-ok').onclick = ok;
    p2.querySelector('.chips').onclick = e => { const b = e.target.closest('[data-chip]'); if (b) res(b.dataset.chip); };
    p2.querySelector('#wh').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') ok(); };
    setTimeout(() => p2.querySelector('#wh')?.focus(), 50);
  });
  U.closePanel();
  const followed = S.whisperRoll(s, coached);
  U.setBg(v.name); U.clearSprites(); U.showSprite(rep.a, '', 'l2'); U.showSprite(rep.b, '', 'r2');
  await U.say('', moment, { kind: 'stage' });
  await U.say('', `（耳麦里，你对${CAST[coached].name}说：「${text}」）`, { kind: 'stage' });
  U.toast('……');
  const sc = await whisperScene({ a: coached, b: listener, venue: rep.venue, moment, text, followed });
  for (const l of sc.lines) {
    const id = idOf(l.who);
    await U.say(id ? (id === 'taoyin' ? '小桃' : CAST[id].name) : l.who, l.text, { id, kind: l.who ? 'say' : 'narr' });
  }
  const res = S.applyWhisper(s, coached, listener, followed, sc.landed);
  const head = { 1: '照做了', 2: '照做了，但说走样了', 0: '没听你的，自己发挥了' }[followed];
  const verdict = { 1: '💗 心动', 0: '还行', '-1': '⚡ 踩雷' }[res.landed];
  U.showSprite('taoyin', 'ghost', 'center');
  await U.say('小桃', `${CAST[coached].name}${head}。${CAST[listener].name}：${verdict}！${sc.why ? sc.why : ''}`, { id: 'taoyin' });
  if (res.learned) U.toast(`记下了${CAST[listener].name}的${res.learned === 'heart' ? '心动点' : '雷点'}（手机・会员档案）`);
  U.hideDialog(); U.clearSprites();
  if (res.landed > 0) {
    const best = sc.offline ? sc.lines.find(l => idOf(l.who) === listener) : (sc.lines.find(l => idOf(l.who) === coached) || sc.lines[0]);
    const mo = addMoment({ kind: 'whisper', title: `${CAST[coached].name} × ${CAST[listener].name}・${v.name}`, line: best?.text, by: best ? (idOf(best.who) ? CAST[idOf(best.who)].name : best.who) : '', a: coached, b: listener });
    if (mo) await showMoment(mo);
  }
  return { coached, listener, text, followed, ...res, offline: sc.offline };
}

async function playLines(lines) {
  for (const l of lines) {
    const id = idOf(l.who);
    await U.say(id ? (id === 'taoyin' ? '小桃' : CAST[id].name) : l.who, l.text, { id, kind: l.who ? 'say' : 'narr' });
  }
}
async function playDate(rep, { tail = true } = {}) {
  U.setBg(VENUES[rep.venue].name);
  U.clearSprites(); U.showSprite(rep.a, '', 'l2'); U.showSprite(rep.b, '', 'r2');
  await U.say('', `${CAST[rep.a].name}和${CAST[rep.b].name}在${VENUES[rep.venue].name}见面了。`, { kind: 'stage' });
  await playLines(await dateScene(rep));
  if (tail) await playLines(dateTail(rep));
  U.hideDialog();
}
async function playTail(rep, landed) {
  U.setBg(VENUES[rep.venue].name);
  U.clearSprites(); U.showSprite(rep.a, '', 'l2'); U.showSprite(rep.b, '', 'r2');
  await playLines(dateTail(rep, landed));
  U.hideDialog(); U.clearSprites();
}

function fmt(d) {
  const p = (k, n) => d[k] ? `${n}${d[k] > 0 ? '+' : ''}${d[k]}` : '';
  return [p('affinity', '好感'), p('spark', '心动'), p('trust', '信任'), d.fake ? `错觉+${d.fake}` : ''].filter(Boolean).join(' ') || '没什么变化';
}
async function dateReport(rep) {
  const s = G.sim;
  const seen = new Set(), knownN = [], unknown = new Set();
  for (const n of rep.notes) {
    if (s.members[n.who].revealed.rules.includes(n.rule)) { if (!seen.has(n.who + n.rule)) { seen.add(n.who + n.rule); knownN.push(n); } }
    else unknown.add(CAST[n.who].name);
  }
  const note = knownN.map(n => `<li>${CAST[n.who].name}：${U.esc(n.text)}</li>`).join('')
    + (unknown.size ? `<li class="muted">${[...unknown].join('、')}好像还有什么特别的反应……用小桃的「姻缘感知」能看清。</li>` : '');
  const p = U.panel(`<h2>见面报告</h2><p>${CAST[rep.a].name} × ${CAST[rep.b].name}・${VENUES[rep.venue].name}</p>
    ${rep.mishap ? `<p class="tag">小意外：${U.esc(rep.mishap)}</p>` : ''}
    <div class="card">${CAST[rep.a].name}→${CAST[rep.b].name}：${fmt(rep.totals[rep.a])}<br>${CAST[rep.b].name}→${CAST[rep.a].name}：${fmt(rep.totals[rep.b])}</div>
    ${rep.whisper ? `<div class="card">🎧 耳麦（对${CAST[rep.whisper.coached].name}）：「${U.esc(rep.whisper.text)}」<br><span class="muted">${{ 1: '照做', 2: '走样', 0: '没照做' }[rep.whisper.followed]}・${CAST[rep.whisper.listener].name} ${{ 1: '心动', 0: '一般', '-1': '踩雷' }[rep.whisper.landed]}　心动${rep.whisper.delta.spark >= 0 ? '+' : ''}${rep.whisper.delta.spark} 好感${rep.whisper.delta.affinity >= 0 ? '+' : ''}${rep.whisper.delta.affinity}${rep.whisper.offline ? '〔离线判定〕' : ''}</span></div>` : ''}
    ${(rep.lies || []).map(l => l.kind === 'true'
      ? `<p class="tag">弄假成真：你传的那句「${CAST[l.about].name}喜欢你」，现在是真的了。两人心动 +</p>`
      : `<p class="tag gray">露馅了：${CAST[l.to].name}发现${CAST[l.about].name}根本没那个意思……对你的信任大降</p>`).join('')}
    ${note ? `<h3>隐藏判定</h3><ul>${note}</ul>` : ''}
    <div class="actions" style="grid-template-columns:1fr"><button class="btn primary">好</button></div>`);
  await new Promise(r => { p.querySelector('.btn.primary').onclick = r; });
  U.closePanel(); U.clearSprites();
}

async function doGroup() {
  const ids = await pickMembers({ title: '组织小活动：选 3–6 位会员', max: 6 });
  if (!ids || ids.length < 2) return;
  const v = await pickVenue();
  if (!v) return;
  G.sim.ap -= 2; refreshHud();
  await runActivity(v, ids);
}

export async function runActivity(venue, ids) {
  ids = ids || MEMBER_IDS.filter(id => S.available(G.sim, id));
  const reps = S.groupActivity(G.sim, ids, venue);
  U.setBg(VENUES[venue].name);
  await U.say('', `大家在${VENUES[venue].name}玩了一整天。`, { kind: 'stage' });
  if (reps[0]) await playDate(reps[0]);
  const p = U.panel(`<h2>活动报告・${VENUES[venue].name}</h2><p class="muted">参加：${ids.map(id => CAST[id].name).join('、')}</p>
    ${reps.slice(0, 4).map(r => `<div class="card"><b>${CAST[r.a].name} × ${CAST[r.b].name}</b><br><span class="muted">${fmt(r.totals[r.a])}／${fmt(r.totals[r.b])}</span></div>`).join('') || '<p>大家各玩各的，没什么火花。</p>'}
    <div class="actions" style="grid-template-columns:1fr"><button class="btn primary">好</button></div>`);
  await new Promise(r => { p.querySelector('.btn.primary').onclick = r; });
  U.closePanel(); U.clearSprites();
}

async function doTaoyin() {
  G.sim.ap -= 1; G.sim.bond = Math.min(100, G.sim.bond + T.bond.taoyin); G.sim.power = Math.min(T.powerMax, G.sim.power + 1); refreshHud();
  U.setBg('agency'); U.showSprite('taoyin', 'ghost', 'center');
  await U.say('小桃', quip('taoyin_time'), { id: 'taoyin' });
  U.hideDialog();
  await U.chatOverlay({
    title: '陪小桃（AI）', rounds: 2, quick: ['今天辛苦了', '你想去哪里玩？', '布丁还记得吗？'],
    onSend: async (text, history) => {
      const r = await taoyinReply(history, text, '老板专门抽时间陪她，她很开心但嘴硬');
      pushChat('taoyin', 'player', text); pushChat('taoyin', 'taoyin', r); delete G.unread.taoyin;
      return { from: 'taoyin', text: r };
    },
  });
  U.toast(`羁绊 +${T.bond.taoyin}　神力 +1`);
  U.clearSprites();
}

async function doSkill() {
  const s = G.sim;
  const p = U.panel(`<h2>小桃技能</h2><p class="muted">神力 ✦${s.power}</p>
    <div class="actions" style="grid-template-columns:1fr">
      <button class="btn" data-k="perceive" ${s.power < T.skill.perceive ? 'disabled' : ''}>姻缘感知・会员（${T.skill.perceive}）<small>揭示一条隐藏判定或障碍</small></button>
      <button class="btn" data-k="pair" ${s.power < T.skill.perceive ? 'disabled' : ''}>姻缘感知・一对（${T.skill.perceive}）<small>看清两人的双向好感、心动和「错觉」</small></button>
      <button class="btn" data-k="bless" ${s.power < T.skill.bless ? 'disabled' : ''}>爱神祝福（${T.skill.bless}）<small>下一次约谈这位会员，建议一定被认真听</small></button>
      <button class="btn" data-k="boost" ${s.power < T.skill.boost ? 'disabled' : ''}>心动助力（${T.skill.boost}）<small>A 对 B 心动 +${T.skill.boostSpark}（不松动障碍）</small></button>
      <button class="btn" data-k="">返回</button></div>`);
  const k = await new Promise(r => { p.onclick = e => { const b = e.target.closest('[data-k]'); if (b && !b.disabled) r(b.dataset.k); }; });
  U.closePanel();
  if (!k) return;
  U.showSprite('taoyin', 'ghost', 'center');
  if (k === 'perceive') {
    const ids = await pickMembers({ title: '感知哪位会员？' }); if (!ids) return U.clearSprites();
    const r = S.perceive(s, ids[0]);
    await U.say('小桃', `经姻缘感知——${CAST[ids[0]].name}：${r.text}`, { id: 'taoyin' });
  } else if (k === 'pair') {
    const ids = await pickMembers({ title: '选一男一女', max: 2 });
    if (!ids || ids.length < 2 || !S.isCross(ids[0], ids[1])) { U.toast('要选一男一女'); return U.clearSprites(); }
    s.power -= T.skill.perceive;
    const key = S.coupleKey(ids[0], ids[1]);
    const known = G.flags.known_pairs ? G.flags.known_pairs.split(',') : [];
    if (!known.includes(key)) known.push(key);
    G.flags.known_pairs = known.join(',');
    const [a, b] = CAST[ids[0]].gender === 'm' ? ids : [ids[1], ids[0]];
    const ra = S.R(s, a, b), rb = S.R(s, b, a);
    await U.say('小桃', `${CAST[a].name}→${CAST[b].name}：好感 ${ra.affinity}、心动 ${ra.spark}${ra.fake ? `、错觉 ${ra.fake}` : ''}。${CAST[b].name}→${CAST[a].name}：好感 ${rb.affinity}、心动 ${rb.spark}${rb.fake ? `、错觉 ${rb.fake}` : ''}。`, { id: 'taoyin' });
    await U.say('小桃', `关键障碍松动：${CAST[a].name} ${S.keyGrowth(s, a)}，${CAST[b].name} ${S.keyGrowth(s, b)}。`, { id: 'taoyin' });
  } else if (k === 'bless') {
    const ids = await pickMembers({ title: '祝福哪位会员？' }); if (!ids) return U.clearSprites();
    S.bless(s, ids[0]);
    await U.say('小桃', `爱神祝福，准备完毕！下次约谈${CAST[ids[0]].name}的时候，好好说哦！不合理的建议可没用！`, { id: 'taoyin' });
  } else if (k === 'boost') {
    const a = await pickMembers({ title: '谁的心动？（A）' }); if (!a) return U.clearSprites();
    const b = await pickMembers({ title: `${CAST[a[0]].name} 对谁心动？（B）`, filter: id => S.isCross(a[0], id) }); if (!b) return U.clearSprites();
    S.boost(s, a[0], b[0]);
    await U.say('小桃', '心动助力！……先说好，好感不等于爱情！你会向布丁告白吗？', { id: 'taoyin' });
  }
  refreshHud(); U.hideDialog(); U.clearSprites();
}

// ───────── 夜晚 ─────────
async function night() {
  const s = G.sim;
  U.setBg('room', 'night'); U.clearSprites(); refreshHud();
  const evs = S.nightDirector(s);
  const lines = [];
  for (const ev of evs) {
    const text = await nightText(ev);
    if (ev.type === 'group') { pushChat('group', ev.who, text); lines.push(`群聊・${CAST[ev.who].name}：${text}`); }
    if (ev.type === 'dm') lines.push(`小桃感应到：${CAST[ev.from].name} 给 ${CAST[ev.to].name} 发了消息——「${text}」`);
    if (ev.type === 'ask') { pushChat(ev.who, ev.who, text); lines.push(`📱 ${CAST[ev.who].name} 私信了你：「${text}」`); }
    if (ev.type === 'misunderstand') lines.push(`小桃感应到：${CAST[ev.who].name} 好像误会了 ${CAST[ev.other].name} 什么……（小别扭，见一面就好了）`);
  }
  U.showSprite('taoyin', 'ghost', 'center');
  await U.say('小桃', lines.length ? '老板！今晚的情报来啦！' : '今晚好安静啊……大家都睡了吗？', { id: 'taoyin' });
  for (const l of lines) await U.say('', l, { kind: 'stage' });

  // 作者场景：一晚最多两个（自然告白 → 会员心动事件 → 小桃羁绊事件）。圣诞之前不会自然告白（剧本节点）
  let budget = 2;
  if (s.day >= S.keyToDay(S.FIRST_CONFESS_DAY))
    for (let c; budget > 0 && (c = S.nightConfession(s));) { await playConfession(c.a, c.b); budget--; }
  const h = budget > 0 && S.heartEventCandidate(s, G.flags);
  if (h) {
    G.flags._hid = h.id; G.flags._hp = h.partner;
    G.flags.M = CAST[h.id].name; G.flags.P = CAST[h.partner].name;
    await runFile('members', 'heart_' + h.id);
    G.flags['heart_' + h.id] = 1; budget--;
    const sm = await sceneMoment('members', 'heart_' + h.id, [h.id]);
    const mo = addMoment({ kind: 'heart', key: 'h_' + h.id, ...sm, a: h.id, b: h.partner });
    if (mo) await showMoment(mo);
  }
  const bd = budget > 0 && S.bondEventCandidate(s, G.flags);
  const bondScene = async id => {
    await runFile('taoyin', id); G.flags[id] = 1;
    const sm = await sceneMoment('taoyin', id, ['taoyin']);
    const mo = addMoment({ kind: 'bond', key: 'b_' + id, ...sm, a: 'taoyin' });
    if (mo) await showMoment(mo);
  };
  if (bd) { await bondScene(bd.id); budget--; }
  U.setBg('room', 'night'); U.clearSprites(); refreshHud();

  U.showSprite('taoyin', 'ghost', 'center');
  U.hideDialog();
  while (true) {
    const opts = [];
    if (s.pending) opts.push(['reply', `回复${CAST[s.pending.id].name}的私信`]);
    opts.push(['chat', '和小桃聊两句再睡'], ['sleep', '直接睡']);
    const i = await U.choose(opts.map(o => o[1]), { title: '深夜' });
    const k = opts[i][0];
    if (k === 'reply') { U.hideDialog(); openThread(s.pending.id); await waitPhoneClosed(); continue; }
    if (k === 'chat') {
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
  G.flags.A = CAST[a].name; G.flags.B = CAST[b].name; G.flags.BY = CAST[by].name; G.flags.OTHER = CAST[other].name;
  const man = CAST[a].gender === 'm' ? a : b; G.flags.M = CAST[man].name; G.flags.F = CAST[man === a ? b : a].name; // 告白差分：男左女右、面对面
  G.flags.BYLINE = CAST[by].confess.say; G.flags.YESLINE = CAST[other].confess.yes;
  G.flags.lock = S.lockCount(s); G.flags.quiet = quiet ? 1 : 0;
  G.vars.confess = { a, b, by, other };
  refreshHud();
  await runFile('events', 'confess');
  const mo = addMoment({ kind: 'confess', key: 'c_' + S.coupleKey(a, b), title: `${CAST[by].name} × ${CAST[other].name}`, line: CAST[by].confess.say, by: CAST[by].name, a: by, b: other });
  if (mo) await showMoment(mo);
  if (!quiet) U.setBg('room', 'night');
  if (s.couples.length === T.goal && !quiet) await runFile('events', 'lock_full');
}

// 告白时回忆真实因果（ChatGPT V0.4：不虚构玩家做过的事）：只引用日志里真的发生过的
function recallLine(a, b) {
  const s = G.sim, A = CAST[a].name, B = CAST[b].name, two = l => (l.a === a && l.b === b) || (l.a === b && l.b === a);
  const w = s.log.find(l => l.type === 'whisper' && l.landed > 0 && [a, b].includes(l.coached) && [a, b].includes(l.listener));
  if (w) return `老板，还记得吗？${S.dateLabel(w.day)}，你在耳麦里给${CAST[w.coached].name}出的那个主意。就是那天，${CAST[w.listener].name}的红线第一次亮了。`;
  const d = s.log.find(l => l.type === 'date' && two(l) && !l.group);
  if (d) return `${S.dateLabel(d.day)}，是老板安排他们第一次单独见面的。在${VENUES[d.venue]?.name || '那里'}。`;
  const c = s.log.filter(l => l.type === 'consult' && [a, b].includes(l.id) && l.loosen > 0);
  if (c.length) return `老板约谈${CAST[c[0].id].name}说的那些话，${CAST[c[0].id].name}好像一直记着呢。`;
  return `……其实老板什么都没做。是他们自己走到这一步的。`;
}

// ───────── 章节里的撮合（@milestone / @action / @dyn）─────────
export async function milestone(goal, soft = false) {
  const pairs = S.milestonePairs(G.sim, goal, soft);
  const file = G.file, label = G.label;          // 告白在 events 里演，演完把读档位置还给章节
  for (const [a, b] of pairs) await playConfession(a, b, { quiet: true });
  G.file = file; G.label = label;
  G.flags.lock = S.lockCount(G.sim); G.flags.newc = pairs.length;
  return pairs.length;
}
// 章节里的「核心行动」：一次约谈 / 安排见面 / 小桃技能，可以跳过（跳过就让 NPC 自己推一把，不冒领功劳）
export async function chapterAction(title = '核心行动', n = 1) {
  const s = G.sim, ap0 = s.ap;
  for (let i = 0; i < n; i++) {
    U.hideDialog();
    const p = U.panel(`<h2>${U.esc(title)}</h2><p class="muted">${n > 1 ? `第 ${i + 1}/${n} 次　` : ''}想帮谁一把？</p>
      <div class="actions">
        <button class="btn" data-a="consult">约谈会员<small>AI 对话・说中障碍</small></button>
        <button class="btn" data-a="date">安排见面<small>两人约会＋耳麦</small></button>
        <button class="btn" data-a="skill">小桃技能<small>感知・祝福・助力</small></button>
        <button class="btn" data-a="phone">看手机<small>档案・姻缘</small></button>
      </div><div class="actions" style="grid-template-columns:1fr"><button class="btn" data-a="skip">交给他们自己（跳过）</button></div>`);
    const a = await new Promise(r => { p.onclick = e => { const b = e.target.closest('[data-a]'); if (b) r(b.dataset.a); }; });
    U.closePanel();
    if (a === 'phone') { openPhone('members'); await waitPhoneClosed(); i--; continue; }
    if (a === 'skip') { const t = S.topPairs(s, 1)[0]; if (t) { S.applyDelta(s, t.a, t.b, { affinity: 3, spark: 3 }); S.applyDelta(s, t.b, t.a, { affinity: 3, spark: 3 }); } continue; }
    s.ap = 1;
    await ({ consult: doConsult, date: doDate, skill: doSkill })[a]();
    if (s.ap === 1 && a !== 'skill') i--;     // 选人时取消了：不算次数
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
    if (pr && pr.join('+') !== shown) { U.clearSprites(); U.showSprite(pr[0], '', 'l2'); U.showSprite(pr[1], '', 'r2'); shown = pr.join('+'); }   // 换到下一对时换立绘
    if (!l.who) { await U.say('', l.text, { kind: 'stage' }); continue; }
    const name = id === 'player' ? G.playerName : id === 'taoyin' ? '桃音（手机）' : id ? CAST[id].name : l.who;
    await U.say(name, l.text, { id });
  }
  G.flags.dyn_names = pairs.map(([x, y]) => `${CAST[x].name}和${CAST[y].name}`).join('、');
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
