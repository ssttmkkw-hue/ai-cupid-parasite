// 营业日（第二期：ChatGPT V0.9 营业行动与桃音神术）
//   今日来访（不花行动，V0.10 固定事件）／会员联络（手机上的日常聊天，最多 5 句：自己打字由 AI 接话，快捷话题是近况、帮看草稿、探口风、鼓励邀约）／约谈会员／集体活动（V0.12 群像）／陪小桃
//   神术：红线透视、心动祝福（嵌在咨询里）、命运巧合（V0.12 偶遇）、爱神勇气（大招，独立充能，带过场）
// 「3 个固定选项＋自由输入」的地方：固定选项的下文全部写好，只有玩家自己打字才叫 AI。
import { CAST, MEMBER_IDS, MEN, WOMEN, VENUES } from './cast.js';
import { G, save, pushChat, addMoment } from './state.js';
import * as U from './ui.js';
import * as S from './sim.js';
import * as FX from './fx.js';
import { sfx, bgm } from './audio.js';
import { icon } from './icons.js';
import { dateScene, dateTail, nightText, taoyinReply, whisperScene, dynScene, memberChat } from './ai.js';
import { idOf, runFile, loadFile, consultSession } from './player.js';
import { quip } from './quips.js';
import { showMoment } from './share.js';
import { refreshHud, refreshToolbar } from './hud.js';
import { openPhone, openThread } from './phone.js';
import { TACTICS, TACTIC_IDS, TASTE, TASTE_WHY, DO_LINES, FUMBLE, REACT2, MOMENTS_EXTRA, OPENINGS, perceiveText, likedVenues } from './tactics.js';
import { FEEL_HIGH, FEEL_MID, FEEL_LOW, pick } from './offline.js';
import { TEXTING, pickDrafts } from './contact.js';

const T = S.TUNING;
const N = id => CAST[id].name;
const esc = U.esc;
const WEEK = '日一二三四五六';
const mood = m => { G.view.bgm = m; bgm(m); };
const HUB_BGM = 'taoyin_work';            // 营业画面：桃音主题的散步版（全剧听得最多的一首）
const taoSay = (text, pos = 'center') => { U.showSprite('taoyin', 'ghost', pos); return U.say('小桃', text, { id: 'taoyin' }); };
const ymd = day => { const d = S.dayToDate(day); return { m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: WEEK[d.getUTCDay()] }; };
// 演一小段写好的剧本（来访、巧合、群像、告白…），演完把「当前文件」还原，存档点仍然在主界面/章节里
async function sub(file, label) {
  const f = G.file, l = G.label;
  try { return await runFile(file, label); } finally { G.file = f; G.label = l; }
}
async function hasScene(file, label) { try { return (await loadFile(file)).idx[label] != null; } catch { return false; } }
const emo = (id, type) => { U.expr(id, type); FX.emote(id, type); };   // 漫画符号＋表情差分
const cleanStage = () => { U.dmClose(true); U.clearSprites(); U.hideDialog(); FX.camera('out'); FX.particles('off'); G.view.particles = ''; };
// 今天发生过什么（睡前小剧场挑段子用）：约会顺不顺、办没办活动、陪没陪小桃、用没用大招、有没有新的一对
const td = () => { const s = G.sim; if (s.today?.day !== s.day) s.today = { day: s.day }; return s.today; };
function know(a, b) { const k = S.coupleKey(a, b), l = (G.flags.known_pairs || '').split(',').filter(Boolean); if (!l.includes(k)) { l.push(k); G.flags.known_pairs = l.join(','); } }

export async function sandboxLoop() {
  G.mode = 'sandbox'; G.view.time = '';
  if (!S.SCHEDULE.some(e => e.id === G.file)) { G.file = ''; G.label = null; }     // 从第二章接过来：之后「当前文件」只记日程里的章节
  S.enterSchedule(G.sim);
  G.unlocked.lock = G.unlocked.power = G.unlocked.members = G.unlocked.phone = G.unlocked.group = true;
  refreshHud(); refreshToolbar();
  while (true) {
    const end = await playChapterDays();
    if (end) return end;
    await morning();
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
      if (!resume) { cleanStage(); U.setBg('black'); await FX.dayCard({ from: s.prev != null ? ymd(s.prev) : null, to: ymd(s.day), label: ev.name, sub: '— 主线 —', fast: U.UI.fast }); }
      await runFile(ev.id, resume);
      G.flags['done_' + ev.id] = 1;
      G.file = ''; G.label = null;
      S.gainEvent(s, 2);
    }
    if (ev.id === S.END_ID) return 'ending';
    S.advance(s); refreshHud();
    if (ev.actEnd) {
      save(0);
      cleanStage(); U.setBg('act' + ev.act); mood('tender');       // 幕间：婚介所门口，这一季的样子
      const i = await U.choose([`继续：第${ev.act === 1 ? '二' : '三'}幕`, '先到这里（已自动存档）'], { title: `第${ev.act === 1 ? '一' : '二'}幕　完`, kind: 'menu' });
      if (i === 1) return 'pause';
      U.setBg('act' + (ev.act + 1));                                // 换季
      if (!U.UI.fast) { await U.sleep(900); await U.card(`ACT ${ev.act + 1}`, ACT_NAME[ev.act + 1], ev.act === 1 ? '圣诞节之前，点亮第一格' : '520 之前，点亮剩下的两格'); }
    }
  }
  return null;
}

// ───────── 早上：翻日历 → 昨天的后续反馈（@later） ─────────
const BIZ_DAYS = S.SCHEDULE.filter(e => !e.id);
const ACT_NAME = ['', '第一幕・秋', '第二幕・冬', '第三幕・春夏'];
function bizIndex(s) { return BIZ_DAYS.findIndex(e => S.keyToDay(e.date) === s.day) + 1; }
async function morning() {
  const s = G.sim;
  if (s.morn === s.day) return;
  s.morn = s.day;
  cleanStage(); U.setBg('agency'); mood(HUB_BGM);
  await FX.dayCard({ from: s.prev != null ? ymd(s.prev) : null, to: ymd(s.day), label: '营业日', sub: `${ACT_NAME[S.actOf(s)]}　第 ${bizIndex(s)} / ${BIZ_DAYS.length} 天`, fast: U.UI.fast });
  if (!G.flags.sandbox_intro) { G.flags.sandbox_intro = 1; await sub('events', 'sandbox_intro'); cleanStage(); }
  const later = G.later || []; G.later = [];
  for (const m of later.slice(0, 4)) {
    const id = CAST[m.id] ? m.id : null;
    if (id) { pushChat(id, id, m.text); delete G.unread[id]; s.members[id] && (s.members[id].trust = Math.min(100, s.members[id].trust + 1)); }
    await U.paper('phone', `${id ? N(id) : m.id}・后续`, m.text);
  }
}

// ───────── 白天：营业日主界面 ─────────
// 小桃晨报：不报数字，只给方向
const NEED_TEXT = {
  affinity: (a, b) => `${a}和${b}互相有好感了，但还没到「非你不可」。多创造点见面的机会吧！`,
  spark: (a, b) => `${a}和${b}聊得挺好，就是差一点心跳。下次他们约会求助的时候，出对主意！`,
  fake: (a, b) => `${a}和${b}之间的心动……有一部分是错觉哦！吓一跳不等于喜欢。`,
  growth_a: (a, b) => `${a}和${b}就差${a}心里那个结了。光见面没用——约谈${a}，把话说到结上！`,
  growth_b: (a, b) => `${a}和${b}就差${b}心里那个结了。光见面没用——约谈${b}，把话说到结上！`,
  ready: (a, b) => `${a}和${b}……我有预感，就快了！`,
};
const MORNING = ['老板早！今天也是撮合的好天气！', '早上好！本爱神已经充好电了！', '老板，你的领带歪了。……骗你的，你没系领带。', '今天也要努力营业！为了七夕！为了布丁！', '早！我昨晚梦见红线了。全是粉色的！'];
function briefing(s) {
  const out = [pick(MORNING)];
  for (const x of S.briefing(s)) out.push(x.k === 'dm' ? `${N(x.id)}昨晚给你发了私信，还没回呢！` : NEED_TEXT[x.need](N(x.a), N(x.b)));
  if (out.length === 1) {
    const n = MEMBER_IDS.filter(id => s.joined[id]).length;
    out.push(n <= 2 ? '会员还只有两位。先听听他们的后续，再在手机上问问近况吧。' : S.ultReady(s) ? '「爱神勇气」充满了！谁明明有心意却不敢动，就用在谁身上！' : '红线图里还看不出谁和谁有戏。多联络、多听心事，线就会出现！');
  }
  return out;
}
async function visitInfo(id) {
  const { nodes, idx } = await loadFile('visits');
  const k = idx[`v_${id}_${G.sim.members[id].arc + 1}`];
  if (k == null) return { title: '想和老板聊聊', obst: S.mainKnot(G.sim, id) };
  // 这段来访要疏导的是哪条心结：顺着节点往下找第一个 @advise（可能在 @if 里）
  let i = k, obst = null;
  const find = list => { for (const x of list || []) { if (obst != null) return; if (x.op === 'advise') { obst = +(x.args.split('|')[0].trim().split(/\s+/)[1]) || 0; return; } for (const key of ['body', 'then', 'else', 'a', 'b']) if (Array.isArray(x[key])) find(x[key]); } };
  for (; i < nodes.length && obst == null && (i === k || nodes[i].op !== 'scene'); i++) find([nodes[i]]);
  return { title: nodes[k].title, obst: obst ?? S.mainKnot(G.sim, id) };
}
const hearts = s => Array.from({ length: T.goal }, (_, i) => FX.lockSvg(i < S.lockCount(s))).join('');

async function dayScreen() {
  const s = G.sim;
  G.view.time = ''; cleanStage(); U.setBg('agency'); mood(HUB_BGM); refreshHud(); refreshToolbar();
  save(0);
  const vis = S.visitors(s);
  const vinfo = {}; for (const id of vis) vinfo[id] = await visitInfo(id);
  const brief = briefing(s).slice(0, 2);
  return new Promise(resolve => {
    const draw = () => {
      const d = ymd(s.day), nx = S.nextFixedEvent(s);
      const toNext = nx ? BIZ_DAYS.filter(e => S.keyToDay(e.date) >= s.day && S.keyToDay(e.date) < S.keyToDay(nx.date)).length : 0;
      const nAvail = MEMBER_IDS.filter(id => S.available(s, id)).length;
      const vcard = id => {
        const done = (s.visit?.done || []).includes(id), m = s.members[id], oi = vinfo[id].obst, v = m.obst[oi];
        return `<button class="visit ${done ? 'done' : ''}" data-a="visit" data-id="${id}" ${done ? 'disabled' : ''} style="--c:${CAST[id].color}">
          ${U.bust(id)}<div class="v-body"><div class="v-name">${N(id)}<small>${done ? '聊过了' : '来访'}</small></div>
          <div class="v-title">「${esc(vinfo[id].title)}」</div>
          <div class="v-knot s${S.knotState(v)}">${icon('knot')}<span class="kn-bar"><i style="width:${v}%"></i><u style="left:${T.confess.growth}%"></u></span><small>心结${S.KNOT[S.knotState(v)]}</small></div></div></button>`;
      };
      const cw = S.chanceWhy(s), ult = s.ult || 0, uOn = !!s.unlock?.courage;
      const el = U.sheet(`
        <header class="biz-top">
          <div class="biz-date"><em>${d.m}月</em><b>${d.d}</b><span>星期${d.w}</span></div>
          <div class="biz-info">
            <div class="biz-sub"><span>${ACT_NAME[S.actOf(s)]}　营业日 ${bizIndex(s)}/${BIZ_DAYS.length}${nx ? `<br>离「${esc(nx.name)}」还有 ${toNext} 个营业日` : ''}</span>
              <button class="biz-q" data-a="map">${icon('thread')}<small>红线图</small></button><button class="biz-q" data-a="phone">${icon('book')}<small>档案</small></button><button class="biz-q" data-a="help">${icon('help')}<small>玩法</small></button></div>
            <div class="biz-stats">
              <span class="ap" title="行动">${[0, 1, 2].map(i => `<i class="${i < s.ap ? 'on' : ''}"></i>`).join('')}<small>行动</small></span>
              <span class="pw">${icon('gem')}${s.power}<small>/${T.powerMax}</small></span><span class="lk-row">${hearts(s)}</span>
            </div>
          </div>
        </header>
        <div class="tao-say">${U.avatar('taoyin')}<div class="bubble">${brief.map(esc).join('<br>')}</div></div>
        ${vis.length ? `<h4 class="biz-h">今日来访<small>带着心结来的・疏导不花行动</small></h4><div class="visits ${vis.length > 1 ? 'n2' : ''}">${vis.map(vcard).join('')}</div>` : ''}
        <h4 class="biz-h">营业<small>还剩 ${s.ap} 次行动</small><button class="biz-end ${s.ap ? '' : 'go'}" data-a="end">${icon('moon')}<span><b>打烊</b><small>${s.ap ? '结束今天' : '行动用完了'}</small></span></button></h4>
        <div class="acts">
          <button class="act a-contact" data-a="contact" ${s.ap < 1 || !nAvail ? 'disabled' : ''}><i>${icon('phone')}</i><b>会员联络</b><small>手机闲聊・看草稿・邀约</small></button>
          <button class="act a-consult" data-a="consult" ${s.ap < 1 || !nAvail ? 'disabled' : ''}><i>${icon('cup')}</i><b>约谈会员</b><small>面对面・疏导心结</small></button>
          <button class="act a-group" data-a="group" ${s.ap < 2 || nAvail < 4 ? 'disabled' : ''}><i>${icon('group')}</i><b>集体活动</b><small>${nAvail < 4 ? '会员满 4 位开放' : '2 行动・大家一起'}</small></button>
          <button class="act a-tao" data-a="taoyin" ${s.ap < 1 ? 'disabled' : ''}><i>${icon('pudding')}</i><b>陪小桃</b><small>羁绊 ${s.bond}・神力 +2</small></button>
        </div>
        <h4 class="biz-h">桃音神术<small>每个事件回 1 点神力</small></h4>
        <div class="skills">
          <button class="skill-chip k-perceive" data-a="skill" data-k="perceive" ${s.power < T.skill.perceive || !nAvail ? 'disabled' : ''}>${icon('eye')}<span>红线透视<small>神力 ${T.skill.perceive}</small></span></button>
          <button class="skill-chip k-bless" data-a="skill" data-k="bless">${icon('bless')}<span>心动祝福<small>神力 ${T.skill.bless}・咨询时</small></span></button>
          <button class="skill-chip k-chance ${S.skillReady(s, 'chance') ? '' : 'locked'}" data-a="skill" data-k="chance" ${cw ? 'data-off="1"' : ''}>${icon('clover')}<span>命运巧合<small>${cw || `神力 ${T.skill.chance}＋行动`}</small></span></button>
          <button class="ult-btn ${uOn ? '' : 'locked'} ${S.ultReady(s) ? 'ready' : ''}" data-a="skill" data-k="courage">
            <i>${icon('wing')}</i><span><b>爱神勇气</b><small>${!uOn ? '双十一之后解锁' : S.ultReady(s) ? '充能完毕！让一个人迈出决定性的一步' : `充能中　再经历 ${T.ultMax - ult} 个事件`}</small></span>
            <em class="gauge">${Array.from({ length: T.ultMax }, (_, i) => `<u class="${i < ult ? 'on' : ''}"></u>`).join('')}</em></button>
        </div>`, 'biz');
      el.onclick = async e => {
        e.stopPropagation();
        const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
        const a = b.dataset.a;
        if (a === 'help') return bizTutorial(el);
        if (a === 'end' && s.ap > 0 && !(await U.confirmBox(`还剩 ${s.ap} 次行动。\n今天就到这里吗？`, '打烊', '再想想'))) return;
        U.closeSheet();
        if (a === 'end') return resolve('night');
        if (a === 'phone') { openPhone('members'); await waitPhoneClosed(); return draw(); }
        if (a === 'map') { await redLineMap(); return draw(); }
        if (a === 'skill') await useSkill(b.dataset.k);
        else if (a === 'visit') await doVisit(b.dataset.id);
        else await ({ contact: doContact, consult: doConsult, group: doGroup, taoyin: doTaoyin })[a]();
        cleanStage(); U.setBg('agency'); mood(HUB_BGM); refreshHud(); save(0);
        draw();
      };
    };
    draw();
    // 第一次进营业日：手把手教一遍（尤其是「打烊」），之后点右上角「玩法」可以再看
    if (!G.flags.biz_tut) { G.flags.biz_tut = 1; save(0); setTimeout(() => { const el = U.$('#sheet.biz'); if (el) bizTutorial(el); }, 450); }
  });
}
// 营业日教学：一步一步把亮光打在按钮上，小桃在旁边讲
function bizTutorial(root) {
  return U.coach(root, [
    ['.visits', '这里是「今日来访」！带着心事的会员会自己上门。点开听听，给一句建议就好——<b>不花行动</b>！'],
    ['.acts', '这些要花「行动」，<b>每天 3 次</b>（上面那三个圆点）。联络、约谈、陪小桃……用在谁身上，老板说了算！'],
    ['.skills', '本爱神的神术都在这里！花<b>神力</b>看清线索、给建议加成。神力不够了，就多陪陪我～'],
    ['.biz-q[data-a=map]', '「红线图」：谁和谁有戏，一眼就能看出来。旁边的「档案」是全体会员的资料。'],
    ['.biz-end', '最重要的！今天想做的做完了，就点「<b>打烊</b>」结束这一天。晚上大家会偷偷联系，明天又是新的营业日。<br>行动没用完，也可以<b>提前打烊</b>哦！'],
    ['.biz-q[data-a=help]', '忘了怎么玩，就点这里再看一遍！'],
  ]);
}
function waitPhoneClosed() { return new Promise(r => { const t = setInterval(() => { if (U.$('#phone').classList.contains('hidden')) { clearInterval(t); r(); } }, 200); }); }

// ───────── 选人、选地点 ─────────
function memberBadge(id, arcTag) {
  const s = G.sim;
  if (!s.joined[id]) return '<em class="b gray">未入会</em>';
  if (S.inCouple(s, id)) return '<em class="b gold">交往中</em>';
  if (s.visit?.day === s.day && s.visit.ids.includes(id) && !s.visit.done.includes(id)) return '<em class="b pink">今日来访</em>';
  if (arcTag && S.arcReady(s, id)) return '<em class="b pink">有心事</em>';
  return '';
}
// 选人：pair＝一男一女。只列已入会的
function pickMembers({ title, sub: st = '', filter = () => true, pair = false, kicker = '', arcTag = false }) {
  return new Promise(resolve => {
    const sel = [];
    const draw = () => {
      const cell = id => {
        const ok = S.available(G.sim, id) && filter(id);
        return `<button class="pick2 ${sel.includes(id) ? 'sel' : ''}" data-id="${id}" ${ok ? '' : 'disabled'} style="--c:${CAST[id].color}">${U.bust(id)}<span>${N(id)}</span>${memberBadge(id, arcTag)}</button>`;
      };
      const row = ids => { const l = ids.filter(id => G.sim.joined[id]); return l.some(id => S.available(G.sim, id) && filter(id)) ? `<div class="pick-row">${l.map(cell).join('')}</div>` : ''; };
      const ready = pair ? sel.length === 2 : sel.length >= 1;
      const st2 = pair && sel.length === 2 ? S.pairStage(G.sim, sel[0], sel[1]) : -1;
      const el = U.sheet(`<div class="sh-head">${kicker ? `<span class="sh-kicker">${kicker}</span>` : ''}<b>${esc(title)}</b>${st ? `<small>${esc(st)}</small>` : ''}</div>
        ${pair && sel.length ? `<div class="pair-preview">${sel.map(id => U.bust(id)).join('<span class="x">×</span>')}${st2 >= 0 ? `<em class="st s${st2}">${S.STAGES[st2]}</em>` : ''}</div>` : ''}
        ${row(MEN)}${row(WOMEN)}
        <footer class="sh-foot"><button class="btn small" data-x="cancel">返回</button><button class="btn primary" data-x="ok" ${ready ? '' : 'disabled'}>确定</button></footer>`, 'picker');
      el.onclick = e => {
        const c = e.target.closest('[data-id]');
        if (c && !c.disabled) {
          const id = c.dataset.id, i = sel.indexOf(id);
          if (i >= 0) sel.splice(i, 1);
          else if (pair) { const same = sel.findIndex(x => CAST[x].gender === CAST[id].gender); if (same >= 0) sel.splice(same, 1); sel.push(id); }
          else { sel.length = 0; sel.push(id); }
          return draw();
        }
        const x = e.target.closest('[data-x]'); if (!x || x.disabled) return;
        U.closeSheet(); resolve(x.dataset.x === 'ok' ? [...sel] : null);
      };
    };
    if (U.UI.fast) {                     // 自动试玩：挑第一个能选的
      const ok = id => S.available(G.sim, id) && filter(id);
      const m = MEN.find(ok), f = WOMEN.find(ok);
      return resolve(pair ? (m && f ? [m, f] : null) : (m || f ? [m || f] : null));
    }
    draw();
  });
}
const BG_OF = { cafe: 'cafe', dessert: 'dessert_shop', gym: 'gym', arcade: 'arcade', boardgame: 'boardgame', park: 'park', gallery: 'exhibit', amusement: 'amusement', fancy: 'fine_dining', konbini: 'konbini' };
function pickVenue(ids = [], title = '去哪里？', st = '透视过「喜欢的地方」的会员，会在这里标出来') {
  if (U.UI.fast) return Promise.resolve('cafe');
  return new Promise(resolve => {
    const s = G.sim;
    const el = U.sheet(`<div class="sh-head"><b>${esc(title)}</b><small>${esc(st)}</small></div>
      <div class="venues">${Object.entries(VENUES).map(([k, v], i) => {
        const fans = ids.filter(id => s.members[id].revealed.like && likedVenues(id).includes(k)).map(N);
        return `<button class="venue" data-v="${k}" style="background-image:url(assets/bg/${BG_OF[k]}.webp);--i:${i}"><span>${v.name}</span>${fans.length ? `<em>${icon('heart')}${fans.join('、')}</em>` : ''}</button>`;
      }).join('')}</div>
      <footer class="sh-foot"><button class="btn small" data-v="">返回</button></footer>`, 'picker');
    el.onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; U.closeSheet(); resolve(b.dataset.v || null); };
  });
}

// ───────── 今日来访：V0.10 固定事件（story/visits.txt），不花行动 ─────────
async function doVisit(id) {
  const s = G.sim, m = s.members[id];
  const partner = S.arcPartner(s, id);
  G.flags.M = N(id); G.flags.P = partner ? N(partner) : '';
  G.vars.advPartner = partner;
  G.flags.adv = '';
  cleanStage(); U.setBg('agency_desk');
  sfx('bell');
  await sub('visits', `v_${id}_${m.arc + 1}`);
  G.vars.advPartner = null;
  const grade = G.flags.adv || 'skip';
  G.flags[`v_${id}_${m.arc + 1}`] = 1;            // 剧本里可以用 @if v_lu_yang_2 回扣「上次来访」
  S.finishArc(s, id); S.gainEvent(s);
  if (partner) know(id, partner);
  cleanStage(); U.setBg('agency_desk');
  await taoSay(quip({ good: 'consult_hit', half: 'consult_half', bad: 'consult_miss', skip: 'consult_skip' }[grade], { A: N(id) }));
  refreshHud();
}

// ───────── 会员联络（1 行动）：手机上的日常聊天，最多 5 句 ─────────
// 和来访、约谈的分工：来访、约谈是写好的心结戏；联络是随手聊的窗口——老板自己打字时由 AI 接话（ai.js memberChat），
// 快捷话题（近况／草稿／探口风／邀约）的下文全部写好（contact.js）。说满 5 句，或者老板说先这样，ta 会自己收尾。
const HESITATE = ['……我、我再想想。现在还不行。', '消息打好了。……又删掉了。下次，下次一定。', '还差一点点勇气。老板，不是你的问题。'];
const DECLINED = ['发出去了！……对方说这周不太方便，改天。', '回了。说最近有点忙，下次再约。……「下次」是真的下次吧？'];
const ACCEPTED = ['……答应了。答应了！！老板，我现在该穿什么！？', '回了一个「好」。就一个字。但是是「好」！', '说「可以啊」。还加了一个表情。……我截图了。'];
const LAND_WORD = { 1: '心动', 0: '一般', '-1': '踩雷' };
const CHAT_MAX = 5;
async function doContact() {
  const s = G.sim;
  const ids = await pickMembers({ title: '联络哪位会员？', sub: `在手机上随便聊聊，最多 ${CHAT_MAX} 句。发不发消息、约不约人，都是ta自己的事`, kicker: icon('phone') + '会员联络' });
  if (!ids) return;
  const id = ids[0], c = CAST[id], m = s.members[id], X = TEXTING[id];
  const others = (c.gender === 'm' ? WOMEN : MEN).filter(o => S.available(s, o));
  const fill = (t, o) => t.replace(/\{O\}/g, o ? N(o) : '');
  const nth = s.log.filter(l => l.type === 'contact').length;
  cleanStage(); U.setBg('agency'); U.hideDialog(); sfx('phone');
  const chat = U.wxChat(id);
  await chat.say(pick(X.hi));
  // 这一类要先挑「对谁」：直接在聊天里点名字
  const whom = async title => { const list = others.slice(0, 5); const i = await chat.choose([...list.map(N), '算了，换个话题'], { title, fast: Math.max(0, list.indexOf(S.bestPartner(s, id))) }); return list[i] || null; };

  // 快捷话题：返回 false＝这句不算（不占句数、不扣行动）；'date'＝约成了，聊天到此为止
  const TOPIC = {
    async life() {
      await chat.say('最近在忙什么？', { me: true });
      const first = !m.revealed.like;
      await chat.say(first ? X.life : pick(X.life2));
      m.trust = Math.min(100, m.trust + 3);
      if (first) { m.revealed.like = true; chat.sys(`档案更新 · ${N(id)}喜欢去：${likedVenues(id).map(v => VENUES[v].name).join('、')}`); U.toast(`${N(id)}的档案更新了`); }
      const p = S.bestPartner(s, id), lv = p ? S.feelingLevel(s, id, p) : 'low';
      if (p && lv !== 'low') { know(id, p); await chat.note(lv === 'high' ? `老板老板！${N(id)}打这几行字的时候，红线一直往${N(p)}那边飘！` : `嗯……${N(id)}最近好像有点在意${N(p)}。还只是「有点」。`); }
      else if (first) await chat.note(`记下来了！以后${N(id)}要约人，挑这些地方准没错！`);
    },
    async draft() {
      const o = await whom(`${N(id)}想发给谁？`);
      if (!o) return false;
      know(id, o);
      await chat.say(`想给${N(o)}发消息的话，草稿我帮你看看。`, { me: true });
      const sent = (td().texted ||= []);
      if (!S.textReady(s, id, o)) { await chat.say(fill(X.notyet, o)); await chat.note(`他们还不够熟。先用「命运巧合」或者集体活动，让两个人认识一下吧！`); return false; }
      if (sent.includes(id + '>' + o)) { await chat.say(`今天已经给${N(o)}发过一条了。再发……就显得太急了。`); return false; }
      await chat.say(fill(X.ask, o));
      const keys = pickDrafts(id, TASTE[o].love);
      const i = await chat.drafts(keys.map(t => ({ name: TACTICS[t].name, icon: TACTICS[t].icon, text: X.drafts[t], mark: S.knownTaste(s, o, t) ? S.tacticLanded(o, t) : null })), { title: `${N(id)}的三条草稿 · 帮ta挑一条`, fast: nth % 3 });
      const t = keys[i];
      await chat.say(`发「${TACTICS[t].name}」这条。`, { me: true });
      const r = S.textMsg(s, id, o, t);
      sent.push(id + '>' + o);
      chat.sys(`${N(id)}把消息发给了${N(o)}`);
      await chat.shot(`${N(id)} 和 ${N(o)} 的聊天`, [{ from: id, me: true, text: X.drafts[t] }, { from: o, text: pick(TEXTING[o].reply[r.landed]) }]);
      await chat.say(X.after[r.landed]);
      const why = TASTE_WHY[o][r.landed > 0 ? 'love' : 'mine'];
      await chat.note(r.landed > 0 ? `戳中了！${N(o)}吃「${TACTICS[t].name}」这一套——${why}。` : r.landed < 0 ? `踩雷了……${N(o)}的雷点：${why}。记下来，下次绕开！` : `不功不过。${N(o)}对「${TACTICS[t].name}」没什么特别的反应。`);
      if (r.fresh) chat.sys(`档案更新 · ${N(o)}对「${TACTICS[t].name}」：${LAND_WORD[r.landed]}`);
      U.toast(r.landed > 0 ? `${N(o)}心动了一下` : r.landed < 0 ? `${N(o)}有点为难` : `${N(o)}回了消息`);
    },
    async feel() {
      const o = await whom(`问问${N(id)}：你觉得……怎么样？`);
      if (!o) return false;
      know(id, o);
      await chat.say(`你觉得${N(o)}怎么样？`, { me: true });
      const lv = S.feelingLevel(s, id, o);
      await chat.say((lv === 'high' ? FEEL_HIGH[id] : pick(lv === 'mid' ? FEEL_MID : FEEL_LOW)).replace(/\{O\}/g, N(o)));
      m.trust = Math.min(100, m.trust + 2);
      await chat.note({ high: `老板！${N(id)}说起${N(o)}的时候，记得好多小事！`, mid: `嗯……${N(id)}对${N(o)}印象不坏，但还没到那一步。`, low: `${N(id)}对${N(o)}……好像还没什么感觉呢。` }[lv]);
    },
    async invite() {
      const o = await whom(`${N(id)}想约谁？`);
      if (!o) return false;
      know(id, o);
      await chat.say(`想约${N(o)}的话，就约吧。搞砸了算我的。`, { me: true });
      const r = S.invite(s, id, o);
      if (!r.dared) {
        await chat.say(pick(HESITATE));
        await chat.note(`没敢开口……卡住${N(id)}的，是「${c.obstacles[r.block].t}」。不过说出来以后，松了一点点！下次会更敢的。`);
        U.toast(`${N(id)}的心结松动了一点`);
        return;
      }
      await chat.say(['……好。我现在就发。', '老板你别走开，我怕我反悔。']);
      chat.sys('过了很久');
      if (!r.accepted) { await chat.say(pick(DECLINED)); await chat.note(`「改天」不是拒绝！${N(o)}的红线没有躲开。下次再约，一定会去的！`); return; }
      await chat.say([pick(ACCEPTED), '老板，去哪里好？帮我参谋一下！']);
      dateWith = o;
      return 'date';
    },
  };
  const LABEL = { life: '最近在忙什么？', draft: '有想发消息的人吗？草稿我帮你看', feel: '你觉得……怎么样？', invite: '有想约的人吗？想约就约吧' };
  const topics = ['life', ...(others.length ? ['draft', 'feel', 'invite'] : [])];
  let left = CHAT_MAX, charged = false, dateWith = null, resend = 0;
  const charge = k => {            // 说出第一句才花行动；什么都没说就收起手机，不花
    if (!charged) { charged = true; s.ap -= 1; S.gainEvent(s); s.log.push({ type: 'contact', day: s.day, id, kinds: [] }); }
    s.log.findLast(l => l.type === 'contact').kinds.push(k);
    refreshHud();
  };
  while (left > 0) {
    const r = await chat.ask({ chips: topics.map(k => LABEL[k]), left, fast: charged ? null : nth % topics.length, hint: charged ? '' : `说出第一句才花行动 · 最多 ${CHAT_MAX} 句` });
    if (r.end) break;
    if (r.text) {
      left--; charge('talk');
      await chat.say(r.text, { me: true });
      chat.typing(true);
      const d = await memberChat(id, chat.history.slice(0, -1), r.text, { last: left === 0 });
      chat.typing(false);
      if (d.failed && resend < 2) {       // AI 在线却没回上来：不拿不相干的固定台词顶替，这句不算，让玩家再发一次
        resend++; left++;
        chat.sys('信号不太好，这句对方没收到。再发一次试试？（不算句数）');
        continue;
      }
      await chat.say(d.lines);
      m.trust = Math.min(100, m.trust + 1);
      if (d.memory && !m.memories.includes(d.memory)) { m.memories.push(d.memory); if (m.memories.length > 6) m.memories.shift(); }
      continue;
    }
    const k = topics.splice(r.chip, 1)[0];
    const res = await TOPIC[k]();
    if (res === false) continue;
    left--; charge(k);
    if (res === 'date') break;
    if (left === 0) await chat.say(X.end);
  }
  if (dateWith) {
    await chat.close('帮ta参谋');
    let v = await pickVenue([id, dateWith], `${N(id)}问：约${N(dateWith)}去哪里好？`, '只是参谋。最后去哪，是ta自己发出去的');
    if (!v) v = likedVenues(id)[0] || 'cafe';
    const [man, woman] = c.gender === 'm' ? [id, dateWith] : [dateWith, id];
    return runDate(man, woman, v, { by: id });
  }
  if (left > 0) {                  // 老板先收的：说过话就道个别，没说过就当问候
    await chat.say(charged ? '先聊到这儿，回头说。' : '没事，就是问候一下。', { me: true });
    await chat.say(charged ? X.end : X.bye);
  }
  chat.sys(charged ? `${N(id)}去忙了` : '（没有花行动）');
  await chat.close();
  refreshHud();
}

// ───────── 约谈会员（1 行动）：有没说完的心事＝演那段固定事件；没有＝坐下来聊（AI／离线判定） ─────────
async function doConsult() {
  const s = G.sim;
  const ids = await pickMembers({ title: '约谈哪位会员？', sub: '标着「有心事」的人，正好有话想说', kicker: icon('cup') + '约谈', arcTag: true });
  if (!ids) return;
  const id = ids[0];
  s.ap -= 1; refreshHud();
  if (S.arcReady(s, id)) return doVisit(id);
  S.gainEvent(s);
  cleanStage(); U.setBg('agency_desk'); U.showSprite(id, '', 'center');
  await U.say(N(id), pick(['老板找我？', '嗯，我坐这儿可以吗？', '是要聊……那方面的事吗？']), { id });
  U.hideDialog();
  await consultSession(id, 3);
  refreshHud();
}

// ───────── 约会：会员自己约成的。小桃开红线直播，中途会员会偷偷发消息求助 ─────────
async function runDate(m, f, v, { by = null, sure = false } = {}) {
  const rep = S.simulateDate(G.sim, m, f, v);
  know(m, f);
  await playDate(rep, { tail: false, live: true });
  rep.whisper = await heartMoment(rep, { by, sure });
  await playTail(rep, rep.whisper ? rep.whisper.landed : null);
  rep.lies = S.settleLies(G.sim, rep.a, rep.b);
  td().date = { a: rep.a, b: rep.b, r: rep.whisper ? rep.whisper.landed : 0 };
  await dateReport(rep);
}
async function playLines(lines) {
  for (const l of lines) {
    const id = idOf(l.who);
    if (!l.who) { await U.say('', l.text, { kind: 'stage' }); continue; }
    await U.say(id ? (id === 'taoyin' ? '小桃' : CAST[id].name) : l.who, l.text, { id });
  }
}
const stagePair = rep => { U.setBg(VENUES[rep.venue].name); U.clearSprites(); U.showSprite(rep.a, '', 'l2'); U.showSprite(rep.b, '', 'r2'); };
async function playDate(rep, { tail = true, live = false } = {}) {
  cleanStage();
  if (live) { U.setBg('agency'); await taoSay(pick([`红线直播，开始——！${N(rep.a)}和${N(rep.b)}到${VENUES[rep.venue].name}了！`, `老板快看！本爱神的红线转播！今天的主角是${N(rep.a)}和${N(rep.b)}！`])); }
  mood(['amusement', 'arcade', 'boardgame', 'gym'].includes(rep.venue) ? 'cute' : 'tender');
  stagePair(rep);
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
  stagePair(rep);
  if (landed > 0) { FX.particles('hearts'); }
  await playLines(dateTail(rep, landed));
  cleanStage();
}

// 场外求助：约会到一半，会员偷偷给老板发消息。三句主意（尽量各放一句两个人吃的那一套），或者自己打一句
function drawCards(a, b) {
  const out = [];
  const add = k => { if (k && !out.includes(k)) out.push(k); };
  add(pick(TASTE[b].love)); add(pick(TASTE[a].love));
  while (out.length < 3) add(pick(TACTIC_IDS));
  return out.sort(() => Math.random() - 0.5);
}
async function heartMoment(rep, { by = null, sure = false } = {}) {
  const s = G.sim, v = VENUES[rep.venue];
  const all = [...v.moments, MOMENTS_EXTRA[rep.venue]].filter(Boolean);
  const raw = pick(all);
  const coached = by || rep.a;
  const focus = coached === rep.a ? rep.b : rep.a;
  const moment = raw.replace(/\{A\}/g, N(coached)).replace(/\{B\}/g, N(focus));
  const cards = drawCards(rep.a, rep.b);
  U.hideDialog();
  sfx('buzz');
  const choice = await new Promise(res => {
    const draw = () => {
      const el = U.sheet(`<div class="sh-head"><span class="sh-kicker">${icon('mail')}场外求助</span><b>${esc(moment)}</b></div>
        <div class="sos"><div class="avatar" style="--c:${CAST[coached].color};background-image:url(${U.thumbOf(coached)})"></div><div class="bubble">老板！！现在怎么办！<small>${N(coached)}・刚刚</small></div></div>
        <div class="tlines">${cards.map((k, i) => `<button class="tline" data-t="${k}" style="--i:${i}">${TACTICS[k].tip}</button>`).join('')}</div>
        <div class="input-row"><input maxlength="40" placeholder="或者，自己回一句……"><button class="btn primary small wh-send">发送</button></div>
        <div class="sh-foot"><button class="btn small ghost-btn" data-k="quiet">不回，相信ta自己${icon('next')}</button></div>`, 'whisper');
      const input = el.querySelector('input');
      const send = () => { const t = input.value.trim(); if (t) { U.closeSheet(); res({ text: t }); } };
      el.querySelector('.wh-send').onclick = send;
      input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') send(); };
      el.onclick = e => {
        const t = e.target.closest('[data-t]'); if (t) { sfx('select'); U.closeSheet(); return res({ tactic: t.dataset.t }); }
        if (e.target.closest('[data-k="quiet"]')) { U.closeSheet(); return res(null); }
      };
    };
    if (U.UI.fast) return res({ tactic: cards[0] });
    draw();
  });
  stagePair(rep);
  if (!choice) {
    await U.say('', moment, { kind: 'stage' });
    await U.say('', '（你没有回。两个人自己慢慢聊了下去。）', { kind: 'stage' });
    return null;
  }
  const listener = coached === rep.a ? rep.b : rep.a;
  const followed = sure ? 1 : S.whisperRoll(s, coached);
  await U.say('', moment, { kind: 'stage' });
  let landed, offline = false, why = '', learned = null;
  if (choice.tactic) {
    const k = choice.tactic, tl = S.tacticLanded(listener, k);
    await U.say('', `（你飞快地回了${N(coached)}一条：「${TACTICS[k].tip}」）`, { kind: 'stage' });
    if (followed === 1) {
      const line = DO_LINES[coached][k].replace(/\{B\}/g, N(listener));
      if (line.startsWith('【')) await U.say('', line.slice(1, -1), { kind: 'stage' }); else await U.say(N(coached), line, { id: coached });
      landed = tl;
    } else if (followed === 2) { emo(coached, 'sweat'); await U.say(N(coached), FUMBLE[coached], { id: coached }); landed = tl > 0 ? 0 : tl; }
    else { await U.say(N(coached), pick(CAST[coached].offline), { id: coached }); landed = Math.random() < 0.25 ? 1 : 0; }
    U.showSprite(listener, landed > 0 ? 'shy' : landed < 0 ? 'reaction' : '', listener === rep.a ? 'l2' : 'r2');
    if (landed > 0) { emo(listener, 'heart'); FX.burst('heart', listener === rep.a ? 34 : 66, 34, 12); await U.fx('pulse'); }
    else if (landed < 0) { emo(listener, 'gloom'); sfx('fail'); FX.motion(listener, 'back'); }
    await U.say(N(listener), pick(REACT2[listener][landed]), { id: listener });
    if (followed !== 0 && S.learnTaste(s, listener, k) && landed !== 0) { learned = { k, landed }; U.toast(`记下了：${N(listener)}${landed > 0 ? '吃' : '怕'}「${TACTICS[k].name}」这一套`); }
    why = followed === 0 ? `${N(coached)}没看手机，自由发挥了！` : landed > 0 ? `正中红心！${N(listener)}最吃这一套：${TASTE_WHY[listener].love}。` : landed < 0 ? `踩雷了……${TASTE_WHY[listener].mine}。` : followed === 2 ? `${N(coached)}太紧张，说走样了……信任再高一点就好了。` : `嗯……${N(listener)}觉得还行，不好不坏。`;
  } else {
    await U.say('', `（你飞快地回了${N(coached)}一条：「${choice.text}」）`, { kind: 'stage' });
    const sc = await whisperScene({ a: coached, b: listener, venue: rep.venue, moment, text: choice.text, followed });
    await playLines(sc.lines);
    landed = sc.landed; offline = sc.offline; why = sc.why || '';
    if (landed > 0) { emo(listener, 'heart'); FX.burst('heart', listener === rep.a ? 34 : 66, 34, 12); }
  }
  const res = S.applyWhisper(s, coached, listener, followed, landed, sure ? 1.5 : 1);
  await taoSay(why || quip(landed > 0 ? 'whisper_hit' : landed < 0 ? 'whisper_miss' : 'date_warm', { A: N(coached), B: N(listener) }));
  U.hideDialog(); U.clearSprites();
  if (res.landed > 0) {
    const mo = addMoment({ kind: 'whisper', title: `${N(coached)} × ${N(listener)}・${v.name}`, line: choice.tactic ? DO_LINES[coached][choice.tactic].replace(/\{B\}/g, N(listener)).replace(/^【|】$/g, '') : choice.text, by: N(coached), a: coached, b: listener });
    if (mo) await showMoment(mo);
  }
  return { coached, listener, tactic: choice.tactic, text: choice.text || TACTICS[choice.tactic]?.name, followed, ...res, offline, learnedTaste: learned };
}

const pips = n => n > 0 ? `<span class="pips">${'<i></i>'.repeat(Math.min(5, Math.ceil(n / 3)))}</span>` : n < 0 ? '<span class="pips down">↓</span>' : '<span class="pips none">—</span>';
async function sheetOk(html, cls) {
  if (U.UI.fast) return;
  const el = U.sheet(html + `<footer class="sh-foot"><button class="btn primary" data-ok>好</button></footer>`, cls);
  await new Promise(r => { el.querySelector('[data-ok]').onclick = r; });
  U.closeSheet();
}
async function dateReport(rep) {
  const s = G.sim, w = rep.whisper, st = S.pairStage(s, rep.a, rep.b);
  const side = (x, y) => { const t = rep.totals[x]; return `<div class="rp-side">${U.avatar(x)}<div><b>${N(x)} → ${N(y)}</b><div class="rp-row"><span>好感</span>${pips(t.affinity + (w && w.listener === x ? w.delta.affinity : 0))}</div><div class="rp-row sp"><span>心动</span>${pips(t.spark + (w && w.listener === x ? w.delta.spark : 0))}</div>${t.fake ? '<div class="rp-row"><span>错觉</span><em class="fk">有一点</em></div>' : ''}</div></div>`; };
  const known = rep.notes.filter(n => s.members[n.who].revealed.rules.includes(n.rule));
  const unknown = [...new Set(rep.notes.filter(n => !s.members[n.who].revealed.rules.includes(n.rule)).map(n => N(n.who)))];
  sfx('chime');
  await sheetOk(`<div class="sh-head"><span class="sh-kicker">${icon('thread')}红线直播・回放</span><b>${N(rep.a)} × ${N(rep.b)}・${VENUES[rep.venue].name}<em class="st s${st}">${S.STAGES[st]}</em></b></div>
    <div class="report">${side(rep.a, rep.b)}${side(rep.b, rep.a)}</div>
    ${rep.mishap ? `<p class="rp-note">小意外：${esc(rep.mishap)}（一起狼狈，反而更亲近）</p>` : ''}
    ${w ? `<p class="rp-note">${N(w.coached)}${w.tactic ? `用了「${TACTICS[w.tactic].name}」` : `照你说的「${esc(w.text)}」`}${{ 1: '', 2: '（走样了）', 0: '（没照做）' }[w.followed]} → ${N(w.listener)}${{ 1: '心动了', 0: '觉得还行', '-1': '被踩到雷点' }[w.landed]}</p>` : ''}
    ${w && w.learnedTaste ? `<p class="rp-note learn">记下了：${N(w.listener)}${w.learnedTaste.landed > 0 ? '<b>吃</b>' : '<b>怕</b>'}「${TACTICS[w.learnedTaste.k].name}」这一套<small>（以后的主意卡上会直接标出来）</small></p>` : ''}
    ${(rep.lies || []).map(l => l.kind === 'true' ? `<p class="rp-note">弄假成真：你传的那句「${N(l.about)}喜欢你」，现在是真的了！</p>` : `<p class="rp-note gray">露馅了：${N(l.to)}发现${N(l.about)}根本没那个意思……</p>`).join('')}
    ${known.length ? `<p class="rp-note">${known.map(n => `${N(n.who)}：${esc(n.text)}`).join('<br>')}</p>` : ''}
    ${unknown.length ? `<p class="rp-note gray">${unknown.join('、')}好像还有什么特别的反应……用「红线透视」能看清。</p>` : ''}`, 'report-sheet');
}

// ───────── 集体活动（2 行动）：先演一段群像喜剧（V0.12 G01–G08），再看谁和谁说上了话 ─────────
const GROUPS = [
  { id: 'g01', name: '档案照大会', bg: 'agency_rest', venue: 'gallery' }, { id: 'g02', name: '理想约会评选', bg: 'agency_rest', venue: 'cafe' },
  { id: 'g03', name: '漫画读书会', bg: 'agency_rest', venue: 'cafe' }, { id: 'g04', name: '桌游大会', bg: 'boardgame', venue: 'boardgame' },
  { id: 'g05', name: '交换礼物', bg: 'agency_rest', venue: 'dessert' }, { id: 'g06', name: '雨天滞留', bg: 'agency_rest', venue: 'konbini', fx: 'rain' },
  { id: 'g07', name: '店里临时帮工', bg: 'agency', venue: 'park' }, { id: 'g08', name: '恋爱经验分享', bg: 'agency_rest', venue: 'cafe' },
];
async function doGroup() {
  const s = G.sim, seen = (s.seen.groups ||= []);
  const plans = GROUPS.filter(g => !seen.includes(g.id)).slice(0, 2);
  let g = null, v = null;
  if (plans.length && !U.UI.fast) {
    const i = await U.choose([...plans.map(p => `企划：${p.name}`), '带大家出去玩（选地点）', '再想想'], { title: '集体活动：办什么？' });
    if (i === plans.length + 1) return;
    g = plans[i] || null;
  } else if (plans.length) g = plans[0];
  if (!g) { v = await pickVenue(MEMBER_IDS.filter(id => S.available(s, id)), '集体活动去哪里？'); if (!v) return; }
  s.ap -= 2; S.gainEvent(s, 2); refreshHud(); td().group = 1;
  if (g) {
    seen.push(g.id);
    cleanStage(); U.setBg(g.bg); if (g.fx) { FX.particles(g.fx); G.view.particles = g.fx; }
    await sub('groups', g.id);
    cleanStage();
  }
  await runActivity(g ? g.venue : v, null, g ? { bg: g.bg, name: g.name } : {});
}
export async function runActivity(venue, ids, { bg = null, name = null } = {}) {
  ids = ids || MEMBER_IDS.filter(id => S.available(G.sim, id));
  const reps = S.groupActivity(G.sim, ids, venue);
  U.setBg(bg || VENUES[venue].name);
  if (!name) { mood('cute'); await U.say('', `大家在${VENUES[venue].name}玩了一整天。`, { kind: 'stage' }); if (reps[0]) await playDate(reps[0]); }
  for (const r of reps.slice(0, 4)) know(r.a, r.b);
  sfx('chime');
  await sheetOk(`<div class="sh-head"><span class="sh-kicker">${icon('group')}活动之后</span><b>${esc(name || VENUES[venue].name)}</b><small>小桃看见，这几位今天多说了几句话</small></div>
    ${reps.slice(0, 4).map(r => `<div class="rp-pair">${U.avatar(r.a)}<span>${N(r.a)} × ${N(r.b)}</span>${U.avatar(r.b)}${pips((r.totals[r.a].spark + r.totals[r.b].spark) / 2.4)}</div>`).join('') || '<p class="rp-note">大家各玩各的，热闹是热闹，红线没怎么动。</p>'}`, 'report-sheet');
  U.clearSprites();
}

// ───────── 陪小桃：写好的小话题（story/taoyin_talk.txt，按顺序） ─────────
const TALKS = ['tt_1', 'tt_2', 'tt_3', 'tt_4', 'tt_5', 'tt_6', 'tt_7', 'tt_8'];
async function doTaoyin() {
  const s = G.sim;
  s.ap -= 1; refreshHud();
  const n = G.flags.talk_n || 0;
  G.flags.talk_n = n + 1;
  td().tao = 1;
  cleanStage(); U.setBg('agency'); mood('taoyin');
  await sub('taoyin_talk', TALKS[n % TALKS.length]);
  s.bond = Math.min(100, s.bond + T.bond.taoyin); S.gainEvent(s); s.power = Math.min(T.powerMax, s.power + 1);
  refreshHud();
  FX.burst('heart', 50, 40, 10); sfx('success');
  U.toast(`和小桃的羁绊 +${T.bond.taoyin}　神力 +2`);
}

// ───────── 桃音神术 ─────────
const CHANCE_IDS = Array.from({ length: 15 }, (_, i) => 'e' + String(i + 1).padStart(2, '0'));
const CHANCE_END = {
  click: [['【两个人聊着聊着，忘了看时间】', '{B}：……原来你也会这样。', '{A}：下次，不用靠巧合也可以。'], ['【说好的「就一会儿」，变成了一个下午】', '{A}：今天……挺开心的。', '{B}：嗯。我也是。']],
  ok: [['【两人搭了把手，说了几句话】', '{A}：那，我先走了。', '{B}：嗯。……路上小心。'], ['【事情一起办完了。分开的时候，两人都回头看了一眼】', '{B}：今天谢谢你。', '{A}：没什么。……下次见。']],
  leave: [['【两人点了点头，各自走开了】'], ['【打了个招呼。谁都没有多留】', '{A}：……那，回头见。']],
};
const CHANCE_TAO = { click: '聊开了聊开了！本爱神只负责「遇上」，后面全是他们自己聊的！', ok: '嗯，搭了把手。不算心动，但红线靠近了一点点。', leave: '……诶？就这样？好吧，留不留下来是他们的事。巧合不能强迫人。' };
const FEST = () => { const e = S.SCHEDULE.find(x => x.goal && S.keyToDay(x.date) >= G.sim.day); return e ? { ch8: '圣诞节', ch10: '情人节', ch11: '520' }[e.id] : '七夕'; };
async function useSkill(k) {
  const s = G.sim, face = CAST.taoyin.art.q;
  if (k === 'bless') { U.toast('心动祝福在「咨询」里用：这一次，对方会更认真地听'); return; }
  if (k === 'perceive') {
    if (s.power < T.skill.perceive) { U.toast('神力不够了'); return; }
    const ids = await pickMembers({ title: '看清谁？', sub: '看ta的红线朝着谁、心里打着什么结、吃哪一套', kicker: icon('eye') + '红线透视' });
    if (!ids) return;
    const id = ids[0];
    cleanStage(); U.setBg('agency'); U.showSprite(id, '', 'center');
    await U.sightUse(id);                      // 过场 → 透视子画面（红线朝向／心结／新看见的喜好）
    refreshHud(); cleanStage();
    return;
  }
  if (k === 'chance') {
    const why = S.chanceWhy(s);
    if (why) { U.toast('命运巧合：' + why); return; }
    const ids = await pickMembers({ title: '让谁和谁「刚好」遇见？', sub: `神力 ${T.skill.chance}＋1 行动。只管遇上——聊不聊、留不留，由他们自己决定`, pair: true, kicker: icon('clover') + '命运巧合' });
    if (!ids) return;
    const [a, b] = CAST[ids[0]].gender === 'm' ? ids : [ids[1], ids[0]];
    const seen = (s.seen.chance ||= []);
    let pool = CHANCE_IDS.filter(x => !seen.includes(x)); if (!pool.length) { seen.length = 0; pool = CHANCE_IDS; }
    const eid = pick(pool);
    const title = (await loadFile('chance')).nodes[(await loadFile('chance')).idx[eid]].title;
    if (!U.UI.fast && !(await U.confirmBox(`偶遇情境：「${title}」\n${N(a)} 和 ${N(b)}\n\n消耗 神力 ${T.skill.chance}・行动 1`, '发动', '算了'))) return;
    const r = S.chance(s, a, b);
    if (!r.ok) return;
    seen.push(eid); S.gainEvent(s); know(a, b); refreshHud();
    cleanStage();
    await FX.skillCutin({ name: '命运巧合', sub: 'TWIST OF FATE', face, tone: 'green', fast: U.UI.fast });
    G.flags.A = N(a); G.flags.B = N(b);
    await sub('chance', eid);
    const fill = t => t.replace(/\{A\}/g, N(a)).replace(/\{B\}/g, N(b));
    if (r.outcome === 'click') { U.showSprite(b, 'shy', 'r2'); emo(b, 'note'); }
    for (const t of pick(CHANCE_END[r.outcome])) { const l = fmtLine(fill(t)); if (!l.who) await U.say('', l.text, { kind: 'stage' }); else await U.say(l.who, l.text, { id: idOf(l.who) }); }
    await taoSay(CHANCE_TAO[r.outcome]);
    U.toast({ click: `${N(a)}和${N(b)}聊开了，红线靠近了一大步`, ok: `${N(a)}和${N(b)}的红线靠近了一点`, leave: `${N(a)}和${N(b)}只是打了个招呼` }[r.outcome]);
    return;
  }
  if (k === 'courage') {
    if (!s.unlock?.courage) { U.toast('爱神勇气：双十一之后解锁'); return; }
    if (!S.ultReady(s)) { U.toast(`爱神勇气还在充能：再经历 ${T.ultMax - (s.ult || 0)} 个事件`); return; }
    const ids = await pickMembers({ title: '把勇气借给哪一对？', sub: '勇气不制造喜欢，只让已经有的心意迈出一步。对方答不答应，仍然是对方的事', pair: true, kicker: icon('wing') + '爱神勇气' });
    if (!ids) return;
    const [a, b] = CAST[ids[0]].gender === 'm' ? ids : [ids[1], ids[0]];
    const plan = S.ultPlan(s, a, b);
    if (!plan) { U.toast('这一对已经在一起啦'); return; }
    const who = plan.who, other = who === a ? b : a;
    const what = { invite: `${N(who)}会主动约${N(other)}出去`, break: `${N(who)}会亲手跨过心里那个结`, confess: `${N(who)}会向${N(other)}告白`, promise: `${N(who)}会约${N(other)}：${FEST()}那天，有话要说` }[plan.kind];
    if (!U.UI.fast && !(await U.confirmBox(`${N(a)} × ${N(b)}　现在：${S.STAGES[plan.stage]}\n\n决定性的一步：\n${what}`, '发动', '再想想'))) return;
    S.ultUse(s, a, b); know(a, b); refreshHud(); td().ult = 1;
    cleanStage(); mood('taoyin_divine');        // 爱神勇气：桃音主题的神术变奏
    await FX.ultCutscene({ art: CAST.taoyin.art.divine, bust: true, short: !!G.flags.ult_seen, fast: U.UI.fast });
    G.flags.ult_seen = 1;
    await ultScene(plan, a, b);
    cleanStage(); U.setBg('agency'); mood(HUB_BGM);
    await taoSay('呼……累死本爱神了！这个要攒好久才能再用一次的！');
  }
}
async function ultScene(plan, a, b) {
  const s = G.sim, who = plan.who, other = who === a ? b : a;
  const P = id => id === a ? 'l2' : 'r2';
  if (plan.kind === 'invite') {
    U.setBg('street', 'dusk'); mood('tender'); U.showSprite(who, '', 'center');
    await U.say('', `${N(who)}盯着手机里那个名字，看了很久。这一次，没有删掉。`, { kind: 'stage' });
    await U.say(N(who), `「这个周末有空吗？我想约你。不是顺路，是专门的。」……发、发出去了。`, { id: who });
    sfx('phone'); emo(who, '!');
    await U.say(N(who), `回了。……说「好」。`, { id: who });
    S.invite(s, who, other, true);
    const v = likedVenues(other)[0] || likedVenues(who)[0] || 'cafe';
    await runDate(a, b, v, { by: who, sure: true });
    return;
  }
  U.setBg('confession'); mood('tender'); FX.particles('petals'); G.view.particles = 'petals';
  U.showSprite(a, '', 'l2'); U.showSprite(b, '', 'r2');
  if (plan.kind === 'break') {
    const oi = CAST[who].obstacles.map((o, i) => o.key ? i : -1).filter(i => i >= 0)[0];
    await U.say('', `${N(who)}把${N(other)}叫了出来。手心全是汗。`, { kind: 'stage' });
    FX.motion(who, 'step');
    await U.say(N(who), `我有件事，一直没敢说。`, { id: who });
    await U.say(N(who), `我这个人，总是「${CAST[who].obstacles[oi].t}」。你大概早就看出来了。`, { id: who });
    await U.say(N(who), `……今天不想这样了。至少，在你面前不想。`, { id: who });
    U.showSprite(other, 'shy', P(other)); emo(other, 'heart'); FX.burst('heart', 50, 36, 16); await U.fx('pulse');
    await U.say(N(other), pick(REACT2[other][1]), { id: other });
    U.toast(`${N(who)}跨过了心里的结。${N(a)}和${N(b)}进入了「尝试」`);
    return;
  }
  if (plan.kind === 'promise') {
    await U.say('', `${N(who)}拦住了正要回去的${N(other)}。`, { kind: 'stage' });
    FX.motion(who, 'step');
    await U.say(N(who), `${FEST()}那天，可以把时间留给我吗？`, { id: who });
    await U.say(N(who), `我有话想说。想在那天说。`, { id: who });
    U.showSprite(other, 'shy', P(other)); emo(other, 'blush');
    await U.say(N(other), `……好。我等你。`, { id: other });
    await taoSay(`约好了！${FEST()}的心之锁，本爱神先预定了！`);
    U.toast(`${N(a)}和${N(b)}约好了：${FEST()}见`);
    return;
  }
  U.clearSprites(); FX.particles('off');
  await playConfession(a, b);
}

// ───────── 红线图：只画小桃「看得出来」的线，线上标关系阶段 ─────────
function redLineMap() {
  return new Promise(resolve => {
    const s = G.sim;
    const men = MEN.filter(id => s.joined[id]), women = WOMEN.filter(id => s.joined[id]);
    const known = (G.flags.known_pairs || '').split(',');
    const touched = new Set(s.log.flatMap(e => e.type === 'date' || e.type === 'chance' ? [S.coupleKey(e.a, e.b)] : e.type === 'whisper' ? [S.coupleKey(e.coached, e.listener)] : []));
    let focus = null;
    const draw = () => {
      const y = (i, n) => n <= 1 ? 50 : 12 + i * (76 / (n - 1));
      const lines = [], tags = [];
      men.forEach((a, i) => women.forEach((b, j) => {
        const st = S.pairStage(s, a, b), couple = st === 5;
        const ra = S.R(s, a, b), rb = S.R(s, b, a), aff = Math.min(ra.affinity, rb.affinity), sp = (ra.spark + rb.spark) / 2;
        if (!couple && !touched.has(S.coupleKey(a, b)) && !known.includes(S.coupleKey(a, b)) && aff < 36) return;
        if (!couple && (!S.available(s, a) || !S.available(s, b))) return;
        const w = couple ? 5 : 1.2 + st * .9;
        const col = couple ? '#ffb13b' : sp >= 38 ? '#ff4f8b' : sp >= 22 ? '#ff8db3' : '#f3c1d3';
        const dim = focus && focus !== a && focus !== b ? ' dim' : '';
        const ya = y(i, men.length), yb = y(j, women.length);
        lines.push(`<path class="rl${dim}${couple ? ' gold' : ''}" d="M24 ${ya} C 50 ${ya}, 50 ${yb}, 76 ${yb}" stroke="${col}" style="stroke-width:${w}px" ${couple || st >= 2 ? '' : 'stroke-dasharray="6 5"'}/>`);
        if (couple || (focus && (focus === a || focus === b))) tags.push(`<em class="rl-tag st s${st}${dim}" style="left:50%;top:${(ya + yb) / 2}%">${S.STAGES[st]}</em>`);
      }));
      const node = (id, x, i, n) => `<button class="rl-node ${focus === id ? 'on' : ''} ${S.available(s, id) || S.inCouple(s, id) ? '' : 'off'}" data-id="${id}" style="left:${x}%;top:${y(i, n)}%">${U.avatar(id)}<span>${N(id)}</span></button>`;
      let info = `<p class="rl-tip">${lines.length ? '点一个人，看小桃知道的情报。线越粗＝走得越近，越红＝越心动，金色＝已经在一起。' : '还看不到红线。联络会员、听他们说心事，或者用「命运巧合」，线就会出现。'}<br>阶段：相遇 → 在意 → 障碍 → 尝试 → 确认。</p>`;
      if (focus) {
        const m = s.members[focus], rv = m.revealed;
        const tastes = (rv.taste || []).map(k => `<span class="tg ${TASTE[focus].love.includes(k) ? 'love' : 'mine'}">${TASTE[focus].love.includes(k) ? '吃' : '怕'}「${TACTICS[k].name}」</span>`).join('') || '<span class="muted">吃哪一套：还不知道</span>';
        const g = S.keyGrowth(s, focus);
        info = `<div class="rl-info"><b>${N(focus)}</b> <small>${CAST[focus].type}・信任 ${m.trust}</small>
          <div>${tastes}</div>
          <div class="muted">喜欢的地方：${rv.like ? likedVenues(focus).map(k => VENUES[k].name).join('、') : '还不知道'}</div>
          ${U.knotStrip(focus, S.mainKnot(s, focus), { who: false })}
          <button class="skill-chip k-perceive" data-a="perceive" ${s.power >= T.skill.perceive ? '' : 'disabled'}>${icon('eye')}<span>红线透视<small>神力 ${T.skill.perceive}</small></span></button></div>`;
      }
      const el = U.sheet(`<div class="sh-head"><span class="sh-kicker">${icon('thread')}红线图</span><b>小桃看见的红线</b></div>
        <div class="rl-map"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines.join('')}</svg>${tags.join('')}${men.map((id, i) => node(id, 13, i, men.length)).join('')}${women.map((id, i) => node(id, 87, i, women.length)).join('')}</div>
        ${info}<footer class="sh-foot"><button class="btn primary" data-x>回去营业</button></footer>`, 'redmap');
      el.onclick = async e => {
        const n = e.target.closest('[data-id]'); if (n) { focus = focus === n.dataset.id ? null : n.dataset.id; return draw(); }
        const p = e.target.closest('[data-a="perceive"]');
        if (p && !p.disabled) { await U.sightUse(focus); refreshHud(); return draw(); }
        if (e.target.closest('[data-x]')) { U.closeSheet(); resolve(); }
      };
    };
    if (U.UI.fast) return resolve();
    draw();
  });
}

// ───────── 夜晚 ─────────
async function night() {
  const s = G.sim;
  cleanStage(); U.setBg('room', 'night'); mood('night'); refreshHud();
  await U.fx('black');
  const evs = S.nightDirector(s);
  const items = [];
  for (const ev of evs) {
    const text = await nightText(ev);
    if (ev.type === 'group') { pushChat('group', ev.who, text); items.push(['chat', `群聊・${N(ev.who)}`, text]); }
    if (ev.type === 'dm') { know(ev.from, ev.to); items.push(['mail', `${N(ev.from)} → ${N(ev.to)}`, `小桃感应到一条私信：「${text}」`]); }
    if (ev.type === 'ask') { pushChat(ev.who, ev.who, text); items.push(['phone', `${N(ev.who)}私信了你`, text]); }
    if (ev.type === 'misunderstand') items.push(['heart', `${N(ev.who)}和${N(ev.other)}`, `好像有点小误会……见一面就好了。`]);
  }
  await sheetOk(`<div class="sh-head"><span class="sh-kicker">${icon('moon')}今夜</span><b>${S.dateLabel(s.day)}・打烊之后</b></div>
    <div class="tao-say">${U.avatar('taoyin')}<div class="bubble">${items.length ? '老板！今晚的情报来啦！' : '今晚好安静啊……大家都睡了吗？'}</div></div>
    ${items.map(([i, h, t], n) => `<div class="night-item" style="--i:${n}"><i>${icon(i)}</i><div><b>${esc(h)}</b><p>${esc(t)}</p></div></div>`).join('')}`, 'night-sheet');

  // 作者场景：一晚最多两个（自然告白 → 会员心动事件 → 小桃羁绊事件）。心之锁的节奏见 sim.coupleCap
  let budget = 2;
  for (let c; budget > 0 && (c = S.nightConfession(s));) { await playConfession(c.a, c.b); budget--; }
  const h = budget > 0 && S.heartEventCandidate(s, G.flags);
  if (h && await hasScene('members', 'heart_' + h.id)) {
    G.flags._hid = h.id; G.flags._hp = h.partner;
    G.flags.M = N(h.id); G.flags.P = N(h.partner);
    cleanStage();
    await sub('members', 'heart_' + h.id);
    G.flags['heart_' + h.id] = 1; budget--;
    const sm = await sceneMoment('members', 'heart_' + h.id, [h.id]);
    const mo = addMoment({ kind: 'heart', key: 'h_' + h.id, ...sm, a: h.id, b: h.partner });
    if (mo) await showMoment(mo);
  }
  const bd = budget > 0 && S.bondEventCandidate(s, G.flags);
  if (bd && await hasScene('taoyin', bd.id)) {
    cleanStage();
    await sub('taoyin', bd.id); G.flags[bd.id] = 1;
    const sm = await sceneMoment('taoyin', bd.id, ['taoyin']);
    const mo = addMoment({ kind: 'bond', key: 'b_' + bd.id, ...sm, a: 'taoyin' });
    if (mo) await showMoment(mo);
    budget--;
  }
  cleanStage(); U.setBg('room', 'night'); mood('night'); refreshHud();
  U.showSprite('taoyin', 'ghost', 'center');
  if (s.pending) {
    const who = s.pending.id;
    const i = await U.choose([`回复${N(who)}的私信`, '明天再说'], { title: '深夜', kind: 'menu' });
    if (i === 0) { U.hideDialog(); openThread(who); await waitPhoneClosed(); }
  }
  await bedtime();
  U.clearSprites(); U.hideDialog();
  await U.fx('fadeout');
  G.flags.lockn = S.lockCount(s);
  setTimeout(() => U.fx('fadein'), 400);
}

// ───────── 睡前小剧场（night.txt）：每晚演一段写好的，中间可以接一句话，聊完说晚安 ─────────
// 场景 id 的前缀＝什么时候能演（见 night.txt 开头的说明）。演过的记在 sim.seen.night，全部演完才会重复。
const NEW_NO = x => +x.slice(4);
const NIGHT_REQ = {
  ny_04: s => S.lockCount(s) === 1,                         // 台词里说「第一格亮着」
  new_31: s => S.lockCount(s) >= 1, new_39: s => S.lockCount(s) >= 1,   // 聊到「以后能碰东西」：亮过第一格才演
};
const SEASONS = [['fall', '2026-10-01', '2026-11-12'], ['xmas', '2026-11-12', '2026-12-24'], ['ny', '2027-01-02', '2027-02-14'], ['spring', '2027-02-15', '2027-05-20']];
const nightPhase = s => s.day < S.keyToDay('2026-11-12') ? 0 : s.day < S.keyToDay('2027-02-15') ? 1 : 2;   // 前 / 中 / 后期
const flirty = x => x?.startsWith('new_') && NEW_NO(x) >= 41;     // new_41–50 偏暧昧：不连着两晚演
export async function pickNightTalk() {
  const s = G.sim, t = td(), seen = (s.seen.night ||= []);
  let file; try { file = await loadFile('night'); } catch { return null; }
  const ids = Object.keys(file.idx);
  const pool = p => ids.filter(x => x.startsWith(p + '_') && !seen.includes(x) && (!NIGHT_REQ[x] || NIGHT_REQ[x](s)));
  const one = l => l[Math.floor(Math.random() * l.length)];
  if (!seen.length && bizIndex(s) === 1 && pool('first').length) return one(pool('first'));
  // 今天有大事：优先聊这件事
  const big = t.couple ? 'couple' : t.ult ? 'ult' : t.date?.r > 0 ? 'date' : t.date?.r < 0 ? 'flop' : null;
  if (big && pool(big).length) return one(pool(big));
  const small = t.group ? 'group' : t.tao ? 'tao' : !t.date ? 'quiet' : null;
  if (small && pool(small).length && Math.random() < (small === 'quiet' ? 0.25 : 0.6)) return one(pool(small));
  // 没有大事：旧池（当季 + 随时）和 V0.16 新池各一半；新池按「标题末尾 w前/中/后」的权重抽
  const ph = nightPhase(s), last = seen[seen.length - 1];
  const weight = x => +(file.nodes[file.idx[x]].title.match(/w(\d+)\/(\d+)\/(\d+)$/)?.[ph + 1] ?? 1);
  const fresh = pool('new').filter(x => weight(x) > 0 && !(flirty(x) && flirty(last)));
  const sea = SEASONS.find(([, from, to]) => s.day >= S.keyToDay(from) && s.day < S.keyToDay(to))?.[0];
  const a = sea ? pool(sea) : [], b = pool('any');
  const old = a.length && (Math.random() < 0.5 || !b.length) ? a : b;
  if (fresh.length && (Math.random() < 0.5 || !old.length)) {
    let r = Math.random() * fresh.reduce((n, x) => n + weight(x), 0);
    return fresh.find(x => (r -= weight(x)) < 0) || fresh[fresh.length - 1];
  }
  if (old.length) return one(old);
  s.seen.night = seen.filter(x => !x.startsWith('any_'));     // 全演过了：随时能演的那批重新来
  return one(ids.filter(x => x.startsWith('any_')));
}
async function bedtime() {
  const s = G.sim, t = td();
  const id = await pickNightTalk(); if (!id) return;
  (s.seen.night ||= []).push(id);
  const pair = t.couple || t.date;
  if (pair) { const m = CAST[pair.a].gender === 'm' ? pair.a : pair.b, f = m === pair.a ? pair.b : pair.a; G.flags.DA = N(m); G.flags.DB = N(f); }
  const said = G.flags.free_count || 0;
  mood('taoyin_night');                                       // 睡前小剧场：桃音主题的摇篮曲变奏，每晚都会听到
  await sub('night', id);
  if ((G.flags.free_count || 0) > said) {                      // 接了话才加羁绊
    s.bond = Math.min(100, s.bond + T.bond.nightChat);
    U.toast(`和小桃的羁绊 +${T.bond.nightChat}`);
  }
}

// ───────── 告白：有写好的组合专属场景（pairs.txt）就演那一段，否则演通用的；之后是点亮心之锁的仪式 ─────────
export async function playConfession(a, b, { quiet = false } = {}) {
  const s = G.sim;
  const by = S.initiator(s, a, b), other = by === a ? b : a;
  G.flags.RECALL = recallLine(a, b);
  S.confess(s, a, b); td().couple = { a, b };
  G.flags.A = N(a); G.flags.B = N(b); G.flags.BY = N(by); G.flags.OTHER = N(other);
  const man = CAST[a].gender === 'm' ? a : b, woman = man === a ? b : a; G.flags.M = N(man); G.flags.F = N(woman);
  G.flags.BYLINE = CAST[by].confess.say; G.flags.YESLINE = CAST[other].confess.yes;
  G.flags.lock = S.lockCount(s); G.flags.quiet = quiet ? 1 : 0;
  G.vars.confess = { a, b, by, other };
  const bg0 = [G.view.bg, G.view.bgMod], bgm0 = G.view.bgm;
  const label = 'confess_' + [a, b].sort().join('__');
  if (await hasScene('pairs', label)) await sub('pairs', label); else await sub('events', 'confess');
  U.hideDialog(); FX.camera('out');
  await FX.lockCeremony({ n: S.lockCount(s), total: T.goal, left: U.avatar(man), right: U.avatar(woman), names: `${N(man)} × ${N(woman)}`, fast: U.UI.fast });
  refreshHud();
  const mo = addMoment({ kind: 'confess', key: 'c_' + S.coupleKey(a, b), title: `${N(by)} × ${N(other)}`, line: CAST[by].confess.say, by: N(by), a: by, b: other });
  if (mo && !U.UI.fast) await showMoment(mo);
  FX.particles('off'); G.view.particles = '';
  if (!quiet) { U.clearSprites(); U.setBg('room', 'night'); if (s.couples.length === T.goal) await sub('events', 'lock_full'); }
  else { U.setBg(bg0[0], bg0[1]); if (bgm0) mood(bgm0); }
}

// 告白时回忆真实因果（V0.4：不虚构玩家做过的事）
function recallLine(a, b) {
  const s = G.sim, two = l => (l.a === a && l.b === b) || (l.a === b && l.b === a);
  const u = s.log.find(l => l.type === 'ult' && two(l));
  if (u) return `${S.dateLabel(u.day)}，老板让我把「勇气」借给了${N(u.who)}。喜欢是本来就有的，我们只推了那一步。`;
  const w = s.log.find(l => l.type === 'whisper' && l.landed > 0 && [a, b].includes(l.coached) && [a, b].includes(l.listener));
  if (w) return `老板，还记得吗？${S.dateLabel(w.day)}，${N(w.coached)}约会到一半偷偷问你怎么办。就是你回的那一句，让${N(w.listener)}的红线第一次亮了。`;
  const c = s.log.filter(l => l.type === 'consult' && [a, b].includes(l.id) && l.loosen > 0 && !l.skip);
  const ct = c.find(l => l.text && l.grade === 'good');
  if (ct) return `${S.dateLabel(ct.day)}，老板对${N(ct.id)}说的那句「${ct.text}」，${N(ct.id)}一直记着呢。`;
  const d = s.log.find(l => l.type === 'date' && two(l));
  if (d) return `${S.dateLabel(d.day)}，他们第一次单独出去，是在${VENUES[d.venue]?.name || '那里'}。是老板在电话里壮的胆。`;
  const ch = s.log.find(l => l.type === 'chance' && two(l));
  if (ch) return `${S.dateLabel(ch.day)}那次「刚好」遇见……嘿嘿，是我们俩安排的。留下来聊天，可是他们自己选的。`;
  if (c.length) return `老板那天听${N(c[0].id)}说心事，说的那些话，${N(c[0].id)}好像一直记着呢。`;
  return `……其实老板什么都没做。是他们自己走到这一步的。`;
}

// ───────── 章节里的撮合（@milestone / @action / @dyn / @after）─────────
export async function milestone(goal, soft = false) {
  const pairs = S.milestonePairs(G.sim, goal, soft);
  for (const [a, b] of pairs) await playConfession(a, b, { quiet: true });
  G.flags.lock = S.lockCount(G.sim); G.flags.newc = pairs.length;
  return pairs.length;
}
// 第七章「最佳搭档」：玩家任选一男一女重点安排，其余人小桃分组。结果写进 flags：
//   PM / PF＝重点那一对的名字；duo＝原配组合的键（lu_wen…，沿用旧变量）或 free（自由组合）
//   g_lu_wen …＝这组原配还凑得齐（照演写好的小段）；LM / LF＝被拆开之后凑成的一组（没有就是空）
const DUO11 = [['lu_yang', 'wen_ning', 'lu_wen'], ['gu_yanchuan', 'su_tang', 'gu_su'], ['shen_yizhou', 'bai_yingyue', 'shen_bai'], ['xu_zhiyuan', 'tang_keke', 'xu_tang'], ['chen_mo', 'ruan_li', 'chen_ruan']];
export async function pickDuo(title) {
  let sel = null;
  while (!sel) sel = await pickMembers({ title: title || '今天重点给谁安排合作？', sub: '一男一女，任选。其他人小桃自动分组', pair: true, kicker: `${icon('heart')}最佳搭档` });
  const [m, f] = CAST[sel[0]].gender === 'm' ? sel : [sel[1], sel[0]];
  const F = G.flags, hit = DUO11.find(d => d[0] === m && d[1] === f);
  F.PM = N(m); F.PF = N(f); F.duo = hit ? hit[2] : 'free';
  for (const [a, b, k] of DUO11) F['g_' + k] = (a === m) === (b === f) ? 1 : 0;      // 两个人都没被拆走，或者选的就是这一组
  F.LM = hit ? '' : N(DUO11.find(d => d[1] === f)[0]);                              // 她原来的搭档
  F.LF = hit ? '' : N(DUO11.find(d => d[0] === m)[1]);                              // 他原来的搭档
  G.sim.duo = { a: m, b: f, day: G.sim.day };                                        // 之后再撮合过这一对，圣诞那个告白节点就是他们（sim.js duoFollowed）
  return [m, f];
}
// 章节里的「核心行动」：会员联络 / 约谈 / 命运巧合，可以「交给他们自己」（NPC 自己推一把，不冒领功劳）
export async function chapterAction(title = '核心行动', n = 1) {
  const s = G.sim, ap0 = s.ap, view = [G.view.bg, G.view.bgMod, G.view.bgm];
  for (let i = 0; i < n; i++) {
    U.hideDialog();
    let a = 'skip';
    if (!U.UI.fast) {
      const cw = S.chanceWhy({ ...s, ap: 1 });
      const el = U.sheet(`<div class="sh-head"><span class="sh-kicker">${n > 1 ? `第 ${i + 1}/${n} 次` : '这一次'}</span><b>${esc(title)}</b><small>想帮谁一把？</small></div>
        <div class="acts">
          <button class="act a-contact" data-a="contact"><i>${icon('phone')}</i><b>会员联络</b><small>手机闲聊・看草稿・邀约</small></button>
          <button class="act a-consult" data-a="consult"><i>${icon('cup')}</i><b>约谈会员</b><small>听心事</small></button>
          <button class="act a-tao" data-a="chance" ${cw ? 'disabled' : ''}><i>${icon('clover')}</i><b>命运巧合</b><small>${cw || `神力 ${T.skill.chance}`}</small></button>
          <button class="act a-group" data-a="phone"><i>${icon('book')}</i><b>看档案</b><small>会员・红线</small></button>
        </div>
        <footer class="sh-foot"><button class="btn small ghost-btn" data-a="skip">交给他们自己${icon('next')}</button></footer>`, 'biz action');
      a = await new Promise(r => { el.onclick = e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) r(b.dataset.a); }; });
    }
    U.closeSheet();
    if (a === 'phone') { openPhone('members'); await waitPhoneClosed(); i--; continue; }
    if (a === 'skip') { const t = S.topPairs(s, 1)[0]; if (t) { S.applyDelta(s, t.a, t.b, { affinity: 3, spark: 3 }); S.applyDelta(s, t.b, t.a, { affinity: 3, spark: 3 }); } continue; }
    s.ap = 1;
    if (a === 'chance') await useSkill('chance'); else await ({ consult: doConsult, contact: doContact })[a]();
    if (s.ap === 1) i--;     // 选人时取消了：不算次数
    cleanStage(); U.setBg(view[0], view[1]); if (view[2]) mood(view[2]);
  }
  s.ap = ap0; refreshHud(); U.clearSprites();
}
// 动态桥段：mode＝top（还没成的最有戏几对）/ couples（已成的情侣）
export async function dynBeat(mode, n, brief, pairsIn = null) {
  const s = G.sim;
  const pairs = pairsIn || (mode === 'couples' ? s.couples.slice(0, n).map(c => [c.a, c.b]) : S.topPairs(s, n).map(p => [p.a, p.b]));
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
// 后日谈（@after）：每一对已成的情侣一小段。pairs.txt 里有 after_… 就演写好的，没有就动态生成
export async function afterStories() {
  for (const c of G.sim.couples) {
    const man = CAST[c.a].gender === 'm' ? c.a : c.b, woman = man === c.a ? c.b : c.a;
    G.flags.M = N(man); G.flags.F = N(woman);
    const label = 'after_' + [c.a, c.b].sort().join('__');
    U.clearSprites();
    if (await hasScene('pairs', label)) await sub('pairs', label);
    else await dynBeat('couples', 1, '交往之后的日常：一个只属于这两个人的小习惯', [[man, woman]]);
  }
  U.clearSprites();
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
  const fill = t => t && t.replace(/\{(\w+)\}/g, (m, x) => x === 'name' ? G.playerName : (G.flags[x] ?? m));
  return { title: fill(title), line: fill(line), by: by ? (by === 'taoyin' ? '小桃' : CAST[by].name) : '' };
}
