// 手机：聊天 / 会员 / 姻缘 / 日程 / 相册 / 神术（随剧情解锁）
import { CAST, MEMBER_IDS, MEN, WOMEN } from './cast.js';
import { G, pushChat, DEBUG } from './state.js';
import { $, esc, avatar } from './ui.js';
import * as S from './sim.js';
import { TACTICS, TASTE, likedVenues } from './tactics.js';
import { VENUES } from './cast.js';
import { taoyinReply, memberConsult } from './ai.js';
import { refreshHud } from './hud.js';
import { consultExtras } from './player.js';
import { refreshToolbar } from './hud.js';
import { icon } from './icons.js';
import { lockSvg } from './fx.js';
import { sfx } from './audio.js';

let tab = 'chat';
const TABS = [
  ['chat', '聊天', 'phone', 'chat'], ['members', '会员', 'members', 'user'], ['lock', '姻缘', 'lock', 'thread'], ['cal', '日程', 'phone', 'cal'], ['album', '相册', 'phone', 'camera'], ['power', '神术', 'power', 'gem'],
];

export function openPhone(t) {
  if (t) tab = t;
  if (!TABS.some(([k, , need]) => k === tab && G.unlocked[need])) tab = 'chat';
  $('#phone').classList.remove('hidden');
  sfx('phone');
  render();
}
export function openThread(id) {
  tab = 'chat'; current = id;
  $('#phone').classList.remove('hidden');
  render();
  $('#phone-body').innerHTML = threadView(id); bindSend(); $('#phone-body').scrollTop = 1e6;
}
export function closePhone() { $('#phone').classList.add('hidden'); refreshToolbar(); }

function render() {
  $('#phone-tabs').innerHTML = TABS.filter(([, , need]) => G.unlocked[need]).map(([k, n, , ic]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${icon(ic)}${n}</button>`).join('');
  $('#phone-tabs').onclick = e => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; sfx('click'); render(); } };
  $('#phone-title').textContent = { chat: '聊天', members: '会员档案', lock: '姻缘', cal: '日程', album: '名场面相册', power: '桃音神术' }[tab];
  const body = $('#phone-body');
  body.innerHTML = ({ chat: chatList, members: memberList, lock: lockView, cal: calView, album: albumView, power: powerView }[tab])();
  body.scrollTop = 0;
  body.onclick = onBodyClick;
}

// ───────── 聊天 ─────────
function chatList() {
  const threads = ['taoyin', ...(G.unlocked.group ? ['group'] : []), ...MEMBER_IDS.filter(id => G.chats[id]?.length)];
  return threads.map(t => {
    const last = (G.chats[t] || []).slice(-1)[0];
    const name = t === 'group' ? (G.flags.group_name || '会员群') : CAST[t].name;
    const av = t === 'group' ? `<div class="avatar noart" style="--c:#ffb3c7" data-n="群"></div>` : avatar(t);
    return `<div class="thread" data-th="${t}">${av}<div><div class="t-name">${esc(name)}</div><div class="t-last">${esc(last ? last.text : '（还没有消息）')}</div></div>${G.unread[t] ? '<span class="dot"></span>' : ''}</div>`;
  }).join('');
}
function threadView(t) {
  delete G.unread[t];
  const msgs = (G.chats[t] || []).map(m => {
    if (m.from === 'sys') return `<div class="msg sys"><div class="bubble">${esc(m.text)}</div></div>`;
    const me = m.from === 'player';
    const name = me ? G.playerName : CAST[m.from]?.name || m.from;
    return `<div class="msg ${me ? 'me' : ''}">${avatar(m.from)}<div><div class="who">${esc(name)}</div><div class="bubble">${esc(m.text)}</div></div></div>`;
  }).join('') || '<p class="muted">还没有消息。</p>';
  const pend = G.sim?.pending && G.sim.pending.id === t;
  const canTalk = t === 'taoyin' || pend;
  const tip = t === 'taoyin' ? `小桃私聊不花行动点（AI${G.flags.ai_offline ? '・离线' : ''}）。`
    : `${CAST[t].name}在等你回复。只能回一条，不花行动点；说中了照样能松动障碍（效果打折）。不回的话，下个营业日信任会下降。`;
  return `<button class="btn small" data-back="1">${icon('back')}返回</button><div class="msgs" style="margin-top:2cqw">${msgs}</div>
    ${canTalk ? `<div class="input-row"><input id="ph-in" maxlength="80" placeholder="${t === 'taoyin' ? '和小桃说点什么……' : '回复' + esc(CAST[t].name) + '……'}"><button class="btn primary small" id="ph-send">发送</button></div><p class="muted">${tip}</p>` : '<p class="muted">会员只有主动来问你的时候才能回私信。想和会员聊，在营业时间用「约谈会员」。</p>'}`;
}

// ───────── 会员 ─────────
function memberList() {
  return MEMBER_IDS.filter(id => G.flags['met_' + id] || G.sim.joined[id]).map(id => {
    const c = CAST[id], m = G.sim.members[id];
    const st = !G.sim.joined[id] ? '<span class="tag gray">还没入会</span>' : S.inCouple(G.sim, id) ? '<span class="tag">交往中</span>' : S.arcReady(G.sim, id) ? '<span class="tag">有心事</span>' : '';
    return `<div class="thread" data-mem="${id}">${avatar(id)}<div><div class="t-name">${esc(c.name)} <small class="muted">${c.age}・${esc(c.job)}</small> ${st}</div><div class="t-last">「${esc(c.quote)}」</div></div></div>`;
  }).join('') || '<p class="muted">还没有见到会员。</p>';
}
export function memberDetail(id) {
  const c = CAST[id], m = G.sim.members[id];
  const ob = c.obstacles.map((o, i) => {
    const known = m.revealed.obst.includes(i);
    return `<div class="row spread"><span>${known ? esc(o.t) : '？？？'}${o.key && known ? ' <span class="tag">关键</span>' : ''}</span><span class="muted">${known ? m.obst[i] : ''}</span></div><div class="bar"><i style="width:${known ? m.obst[i] : 0}%"></i></div>`;
  }).join('');
  const rules = c.rules.filter(r => m.revealed.rules.includes(r.id)).map(r => `<li>${esc(r.text)}</li>`).join('') || '<li class="muted">还没有感知到。（对ta多用几次「红线透视」可以看到）</li>';
  return `<button class="btn small" data-back="1">${icon('back')}返回</button>
    <div class="card"><div class="row"><div style="width:18cqw;flex:none">${avatar(id)}</div><div><b style="font-size:4.4cqw">${esc(c.name)}</b><br><span class="muted">${c.age}岁・${esc(c.job)}・${esc(c.type)}</span></div></div>
    <p>「${esc(c.quote)}」</p><p class="muted">${esc(c.persona)}</p>
    <div class="row spread"><span>对你的信任</span><span class="muted">${m.trust}</span></div><div class="bar b3"><i style="width:${m.trust}%"></i></div></div>
    <h3>复合恋爱障碍</h3><div class="card">${ob}<p class="muted">心里的结松开了，才迈得出告白那一步。来访和约谈时说中心结，它就会松动。</p></div>
    <h3>心事</h3><div class="card">${arcHtml(id, m)}</div>
    <h3>心动点 / 雷点</h3><div class="card">${charmHtml(id, m)}</div>
    <h3>隐藏判定</h3><div class="card"><ul style="margin:0;padding-left:5cqw">${rules}</ul></div>
    ${m.memories.length ? `<h3>记住的事</h3><div class="card">${m.memories.map(x => `<span class="tag gray">${esc(x)}</span>`).join('')}</div>` : ''}
    <p class="muted">潜在对象（作者建议，非强制）：${c.potential.map(p => CAST[p].name).join('、')}</p>`;
}

function charmHtml(id, m) {
  const c = CAST[id].charm, rv = m.revealed, t = TASTE[id] || { love: [], mine: [] }, known = rv.taste || [];
  const chip = (k, cls) => `<span class="tag ${cls}">${TACTICS[k].icon} ${TACTICS[k].name}</span>`;
  const love = t.love.filter(k => known.includes(k)), mine = t.mine.filter(k => known.includes(k));
  const venues = rv.like ? likedVenues(id).map(v => VENUES[v]?.name).filter(Boolean).join('、') : '';
  return `<div>${icon('heart')} ${(rv.charm || []).includes('heart') ? esc(c.heart) : '<span class="muted">？？？</span>'}</div>
    <div>${icon('bolt')} ${(rv.charm || []).includes('mine') ? esc(c.mine) : '<span class="muted">？？？</span>'}</div>
    <div style="margin-top:1.4cqw">吃这一套：${love.map(k => chip(k, '')).join('') || '<span class="muted">还不知道</span>'}${love.length < t.love.length ? '<span class="muted"> …</span>' : ''}</div>
    <div>别这样：${mine.map(k => chip(k, 'gray')).join('') || '<span class="muted">还不知道</span>'}</div>
    <div>喜欢去：${venues ? esc(venues) : '<span class="muted">还不知道</span>'}</div>
    <p class="muted">约会中途的「场外求助」里出过一次主意，就会记下对方吃不吃；「红线透视」能直接看到。</p>`;
}
function arcHtml(id, m) {
  const st = m.arc >= 3 ? '三段心事都听完了。剩下的，是ta自己和那个人的事。' : m.arc === 2 ? '说过两次心事。等ta和在意的人再走近一些，还会来找你。' : m.arc === 1 ? '说过一次心事。过几天还会再来。' : '还没主动来找过你。营业日的「今日来访」里会出现。';
  return `<div class="row spread"><span class="arc-dots">${[0, 1, 2].map(i => `<i class="${i < m.arc ? 'on' : ''}"></i>`).join('')}</span><span class="muted">${S.keyGrowth(G.sim, id) >= S.TUNING.confess.growth ? '心结解开了' : '心结还在'}</span></div><p class="muted" style="margin:.6cqw 0 0">${st}</p>`;
}

// ───────── 姻缘 ─────────
function lockView() {
  const s = G.sim, n = S.lockCount(s);
  const couples = s.couples.map(c => `<div class="card couple"><div class="cp">${avatar(c.a)}${icon('heart')}${avatar(c.b)}</div><b>${CAST[c.a].name} × ${CAST[c.b].name}</b><div class="muted">${S.dateLabel(c.day)}，${CAST[c.by].name}先开口</div></div>`).join('');
  const known = G.flags.known_pairs ? G.flags.known_pairs.split(',') : [];
  const pairs = [];
  for (const a of MEN) for (const b of WOMEN) {
    if (!s.joined[a] || !s.joined[b] || S.inCouple(s, a) || S.inCouple(s, b)) continue;
    const st = S.pairStage(s, a, b), k = S.coupleKey(a, b);
    if (!known.includes(k) && st < 2) continue;
    const ra = S.R(s, a, b), rb = S.R(s, b, a);
    const hint = ['刚认识', '见过面，还谈不上在意', '开始在意对方了', `${CAST[S.stuckOne(s, a, b) || a].name}心里有个结还没松开`, '在试着靠近', '就差一个开口的时机'][st];
    pairs.push({ sum: st * 100 + ra.spark + rb.spark, html: `<div class="card"><div class="row spread"><b>${CAST[a].name} × ${CAST[b].name}</b><em class="st s${st}">${S.STAGES[st]}</em></div>
      <div class="stage-bar">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= st ? 'on' : ''}"></i>`).join('')}</div><div class="muted">${hint}${ra.fake + rb.fake > 8 ? '。有一部分心动是错觉' : ''}</div></div>` });
  }
  pairs.sort((x, y) => y.sum - x.sum);
  const left = S.keyToDay('2027-08-08') - s.day;
  return `<div class="lock">${[0, 1, 2].map(i => lockSvg(i < n)).join('')}</div>
    <p style="text-align:center" class="muted">心之锁 ${n}/3${left > 0 ? `・距离七夕还有 ${left} 天` : ''}</p>
    ${couples}<h3>正在发展的关系</h3>${pairs.map(p => p.html).join('') || '<p class="muted">还看不出什么。联络会员、听他们说心事，这里会出现苗头。</p>'}
    <p class="muted">阶段：相遇 → 在意 → 障碍 → 尝试 → 确认。喜欢不能被制造，只能被发现、被推一把。</p>
    ${DEBUG ? `<p class="muted">告白条件（试验值）：双方好感 ≥ ${S.TUNING.confess.affinity}、心动 ≥ ${S.TUNING.confess.spark}，且双方关键障碍松动 ≥ ${S.TUNING.confess.growth}。</p>` : ''}`;
}

// ───────── 日程 ─────────
const FEST = { ch7: '双十一', ch8: '平安夜', ch9: '元旦', ch10: '情人节', ch11: '520', ch13: '七夕前夜', ch14: '七夕' };
function calView() {
  const s = G.sim; let act = 0;
  return `<p>今天：<b>${S.dateLabel(s.day)}</b></p><div class="cal-list">` + S.SCHEDULE.map(e => {
    const d = S.keyToDay(e.date), past = d < s.day, now = d === s.day;
    const head = e.act !== act ? `<h3>${['', '第一幕・秋', '第二幕・冬', '第三幕・春夏'][act = e.act]}</h3>` : '';
    const name = !e.id ? '营业日' : past || now || G.flags['done_' + e.id] ? e.name : FEST[e.id] || '？？？';
    return `${head}<div class="cal-item ${past ? 'past' : ''} ${now ? 'now' : ''} ${e.id ? 'main' : ''}"><i>${S.dateLabel(d)}</i><span>${esc(name)}</span>${e.goal ? `<em>${lockSvg(S.lockCount(s) >= e.goal)}</em>` : ''}</div>`;
  }).join('') + '</div>';
}

// ───────── 名场面相册 ─────────
const KIND_ICON = { confess: 'heart', heart: 'star', whisper: 'mail', bond: 'pudding' };
function albumView() {
  const al = G.album || [];
  if (!al.length) return '<p class="muted">还没有名场面。告白、心动事件、场外求助正中红心、和小桃的回忆都会收进来，可以生成图片分享。</p>';
  return `<p class="muted">共 ${al.length} 张。点开可以保存图片。</p>` + al.map((m, i) => `<div class="card album-item" data-alb="${i}">${icon(KIND_ICON[m.kind] || 'camera')} <b>${esc(m.title)}</b>${m.line ? `<div class="muted">「${esc(m.line)}」</div>` : ''}<div class="muted" style="text-align:right">${S.dateLabel(m.day)}</div></div>`).join('');
}

// ───────── 神术 ─────────
function powerView() {
  const T = S.TUNING, s = G.sim;
  const row = (k, ic, name, cost, desc, lockText) => {
    const ok = S.skillReady(s, k);
    return `<div class="card skill-card k-${k}" style="${ok ? '' : 'opacity:.55'}"><i>${icon(ic)}</i><div><b>${name}</b> <span class="tag ${ok ? '' : 'gray'}">${ok ? cost : lockText}</span><p class="muted">${desc}</p></div></div>`;
  };
  const ult = s.ult || 0;
  return `<div class="card"><div class="row spread"><b style="font-size:5cqw;color:var(--violet)">${icon('gem')} ${s.power} <small class="muted">/ ${T.powerMax}</small></b><span class="muted">每个营业日 +${T.powerRegen}・每个事件 +${T.powerOnEvent}</span></div>
    <div class="row spread" style="margin-top:1.6cqw"><span>和小桃的羁绊</span><span class="muted">${s.bond}</span></div><div class="bar b3"><i style="width:${s.bond}%"></i></div></div>
    <h3>日常神术</h3>
    ${row('perceive', 'eye', '红线透视', `神力 ${T.skill.perceive}`, '咨询时：小桃念出一条线索。主界面：看清一个人现在在意谁、吃哪一套。看到的是倾向，不是答案。', '')}
    ${row('bless', 'bless', '心动祝福', `神力 ${T.skill.bless}`, '咨询时用：这一次，对方会更认真地听。不对的建议，祝福了也没用。', '')}
    <h3>高级神术</h3>
    ${row('chance', 'clover', '命运巧合', `神力 ${T.skill.chance}＋1 行动`, `让两个人「刚好」遇见。只管遇上——聊不聊、留不留，由他们自己决定。用过之后要隔 ${T.chanceCd} 个事件。`, '第三章解锁')}
    <h3>大招</h3>
    <div class="card ult-card ${s.unlock?.courage ? '' : 'locked'}"><b>${icon('wing')} 爱神勇气</b> <span class="tag ${s.unlock?.courage ? '' : 'gray'}">${!s.unlock?.courage ? '双十一之后解锁' : S.ultReady(s) ? '充能完毕' : `充能 ${ult}/${T.ultMax}`}</span>
      <div class="stage-bar ult">${Array.from({ length: T.ultMax }, (_, i) => `<i class="${i < ult ? 'on' : ''}"></i>`).join('')}</div>
      <p class="muted">不花神力，靠经历事件充能。让一个明明有心意却不敢动的人，迈出决定性的一步：约出去、跨过心结、或者告白。勇气不制造喜欢；对方答不答应，仍然是对方的事。</p></div>
    <p class="muted">透视、巧合、勇气在营业日主界面用；祝福在咨询里用。</p>`;
}

// ───────── 点击 ─────────
let current = null;
async function onBodyClick(e) {
  const body = $('#phone-body');
  if (e.target.closest('[data-back]')) { current = null; render(); return; }
  const th = e.target.closest('[data-th]');
  if (th) { current = th.dataset.th; body.innerHTML = threadView(current); bindSend(); body.scrollTop = 1e6; return; }
  const alb = e.target.closest('[data-alb]');
  if (alb) { const { showMoment } = await import('./share.js'); await showMoment(G.album[+alb.dataset.alb], { auto: false }); return; }
  const mem = e.target.closest('[data-mem]');
  if (mem) { body.innerHTML = memberDetail(mem.dataset.mem); return; }
}
function bindSend() {
  const btn = $('#ph-send'); if (!btn) return;
  const input = $('#ph-in');
  const t = current || 'taoyin';
  const redraw = () => { $('#phone-body').innerHTML = threadView(t); bindSend(); $('#phone-body').scrollTop = 1e6; };
  const go = async () => {
    const text = input.value.trim(); if (!text) return;
    input.value = ''; btn.disabled = true;
    if (t !== 'taoyin') {                       // 回复会员私信：一次性的简短约谈
      const hist = (G.chats[t] || []).filter(m => m.from !== 'sys').slice(-6);
      pushChat(t, 'player', text); redraw();
      const r = await memberConsult(t, hist, text);
      const res = S.answerDm(G.sim, r);
      pushChat(t, t, r.reply); delete G.unread[t];
      if (res && res.loosen > 0) pushChat(t, 'sys', `说中了「${CAST[t].obstacles[r.obstacle_hit].t}」 松动 +${res.loosen}`);
      const extra = consultExtras(t, r); if (extra) pushChat(t, 'sys', extra);
      delete G.unread[t]; refreshHud(); refreshToolbar(); redraw();
      return;
    }
    pushChat('taoyin', 'player', text);
    redraw();
    const reply = await taoyinReply(G.chats.taoyin.slice(0, -1), text);
    pushChat('taoyin', 'taoyin', reply); delete G.unread.taoyin;
    if (/记住|我喜欢|我叫|我以前/.test(text)) { G.taoyinMemory.push(text.slice(0, 30)); if (G.taoyinMemory.length > 8) G.taoyinMemory.shift(); }
    redraw();
  };
  btn.onclick = go;
  input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') go(); };
}
