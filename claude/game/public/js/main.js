// 入口：标题画面、章节串联、工具栏
import { G, newGame, loadSave, listSaves, save, setG, exportSave, DEBUG } from './state.js';
import * as U from './ui.js';
import { runFile } from './player.js';
import { sandboxLoop } from './sandbox.js';
import { openPhone, closePhone } from './phone.js';
import { refreshHud, refreshToolbar } from './hud.js';
import { checkAI, AI } from './ai.js';
import { dateLabel as dateLabelOf } from './sim.js';
import * as S from './sim.js';
import './autoplay.js';

// 第一～四章连播；之后是「营业日＋章节」交替（第五～十一章由 sandbox.js 按日程表播放）
const ORDER = ['ch1', 'ch2', 'ch3', 'ch4'];

async function play(file, label) {
  U.$('#title-screen').classList.add('hidden');
  refreshHud(); refreshToolbar();
  let sig = { jump: file, label };
  try {
    while (sig) {
      if (sig.sandbox) { await sandboxLoop(); break; }
      if (sig.jump) { sig = await runFile(sig.jump, sig.label); continue; }
      if (sig.done) {                         // 一章放完，自动接下一章
        const i = ORDER.indexOf(G.file);
        if (i >= 0 && i < ORDER.length - 1) { sig = { jump: ORDER[i + 1] }; continue; }
        G.mode = 'sandbox';
        sig = { sandbox: true }; continue;
      }
      break;
    }
  } catch (e) {
    console.error(e);
    U.toast('剧本出错：' + e.message);
  }
  toTitle();
}

function toTitle() {
  U.closePanel(); U.hideDialog(); U.clearSprites(); closePhone();
  U.$('#hud').classList.add('hidden'); U.$('#toolbar').classList.add('hidden');
  U.$('#title-screen').classList.remove('hidden');
  refreshContinue();
}
function refreshContinue() {
  const auto = listSaves()[0];
  U.$('#t-continue').classList.toggle('hidden', !auto);
  if (auto) U.$('#t-continue').textContent = `继续（${auto.g.mode === 'sandbox' ? S_label(auto.g) : '剧情'}）`;
}
const S_label = g => { try { return dateLabelOf(g.sim.day); } catch { return '营业中'; } };
refreshContinue();
U.$('#t-continue').onclick = () => {
  loadSave(0);
  U.$('#title-screen').classList.add('hidden');
  U.setBg(G.view.bg || 'agency', G.view.bgMod || '');
  if (G.mode === 'sandbox') startSandbox(); else play(G.file, G.label);
};

// ───────── 标题画面 ─────────
U.$('#t-new').onclick = () => { newGame(); U.setBg('black'); play('ch1'); };
U.$('#t-load').onclick = () => showLoad(true);
U.$('#t-chapter').onclick = () => {
  U.$('#title-screen').classList.add('hidden');
  const p = U.panel(`<h2>章节选择（试玩用）</h2>
    <div class="actions" style="grid-template-columns:1fr">
    ${[['ch1', '第一章 爱神小姐，你找错人了！'], ['ch2', '第二章 这些人真的想谈恋爱吗？'], ['ch3', '第三章 恋爱这种事，也需要面试吗？'], ['ch4', '第四章 才不是喜欢他呢！'], ['sandbox', '第四章之后：营业日（10/10 起）'], ['ch5', '第五章 双十一（跳过营业日）'], ['ch6', '第六章 圣诞'], ['ch7', '第七章 休息日'], ['ch8', '第八章 情人节'], ['ch9', '第九章 520'], ['ch10', '第十章 七夕前夕'], ['ch11', '第十一章 第零次告白']].map(([k, n]) => `<button class="btn" data-c="${k}">${n}</button>`).join('')}
    <button class="btn" data-c="">返回</button></div>`);
  p.onclick = e => {
    const b = e.target.closest('[data-c]'); if (!b) return;
    U.closePanel();
    const c = b.dataset.c;
    if (!c) return toTitle();
    newGame();
    // 跳章时补齐前面章节解锁的东西
    const idx = ['ch1', 'ch2', 'ch3', 'ch4'].indexOf(c);
    if (idx >= 1 || idx < 0) Object.assign(G.unlocked, { phone: true, chat: true });
    if (idx >= 2 || idx < 0) Object.assign(G.unlocked, { members: true, group: true, lock: true, power: true });
    G.sim.day = idx >= 0 ? [0, 0, 1, 1][idx] : 3;
    for (const id of Object.keys(G.sim.members)) G.flags['met_' + id] = idx < 0 || idx >= 3 ? 1 : 0;
    if (idx < 0) {                 // 营业日或第五章以后：直接把日期拨到那一章，前面的章节记为已看
      G.flags.sandbox_intro = c === 'sandbox' ? 0 : 1;
      if (c !== 'sandbox') {
        const ev = S.SCHEDULE.find(e => e.id === c);
        G.sim.day = S.keyToDay(ev.date);
        for (const e of S.SCHEDULE) if (e.id && S.keyToDay(e.date) < G.sim.day) G.flags['done_' + e.id] = 1;
        const need = { ch7: 1, ch8: 1, ch9: 2, ch10: 3, ch11: 3 }[c] || 0;   // 跳过的章节节点：补成对数
        for (const [a, b] of S.milestonePairs(G.sim, need)) S.confess(G.sim, a, b);
        if (['ch8', 'ch9', 'ch10', 'ch11'].includes(c)) G.flags.human_ok = 1;
      }
      return startSandbox();
    }
    play(c);
  };
};
async function startSandbox() {
  U.$('#title-screen').classList.add('hidden');
  const end = await sandboxLoop();
  toTitle();
}

// ───────── 读档 / 菜单 ─────────
function showLoad(fromTitle) {
  const saves = listSaves();
  const slots = [0, 1, 2, 3].map(i => `<button class="btn" data-l="${i}" ${saves[i] ? '' : 'disabled'}>${i ? '存档 ' + i : '自动存档'}<small>${saves[i] ? saves[i].at + '・' + (saves[i].g.mode === 'sandbox' ? '沙盒' : saves[i].g.file) : '空'}</small></button>`).join('');
  if (fromTitle) U.$('#title-screen').classList.add('hidden');
  const p = U.panel(`<h2>读取存档</h2><div class="actions" style="grid-template-columns:1fr">${slots}<button class="btn" data-l="x">返回</button></div>`);
  p.onclick = e => {
    const b = e.target.closest('[data-l]'); if (!b || b.disabled) return;
    U.closePanel();
    if (b.dataset.l === 'x') { if (fromTitle) toTitle(); return; }
    loadSave(+b.dataset.l);
    U.setBg(G.view.bg || 'agency', G.view.bgMod || '');
    if (G.mode === 'sandbox') startSandbox();
    else play(G.file, G.label);
  };
}

function showMenu() {
  const p = U.panel(`<h2>菜单</h2>
    <p class="muted">AI：${AI.online ? '已连接 ' + (AI.model || '') : '离线模式（' + U.esc(AI.reason || '') + '）'}</p>
    <div class="actions">${[1, 2, 3].map(i => `<button class="btn" data-m="save${i}">存到 ${i} 号</button>`).join('')}
    <button class="btn" data-m="load">读档</button><button class="btn" data-m="export">导出存档</button><button class="btn" data-m="title">回标题</button></div>
    <div class="actions" style="grid-template-columns:1fr"><button class="btn primary" data-m="">继续</button></div>`);
  p.onclick = e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const m = b.dataset.m;
    if (m.startsWith('save')) { save(+m.slice(4)); U.toast('已存档'); return; }
    U.closePanel();
    if (m === 'load') showLoad(false);
    if (m === 'title') location.reload();
    if (m === 'export') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportSave()], { type: 'application/json' })); a.download = 'xindong-save.json'; a.click(); }
  };
}
function showLog() {
  const p = U.panel(`<h2>对话记录</h2>${G.history.slice(-120).map(h => `<div class="log-line">${h.who ? `<b>${U.esc(h.who)}</b>　` : ''}${U.esc(h.text)}</div>`).join('')}
    <div class="actions" style="grid-template-columns:1fr"><button class="btn primary">关闭</button></div>`);
  p.scrollTop = 1e6;
  p.querySelector('.btn.primary').onclick = () => U.closePanel();
}

U.$('#toolbar').onclick = e => {
  e.stopPropagation();
  const b = e.target.closest('button'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'phone') openPhone();
  if (a === 'menu') showMenu();
  if (a === 'log') showLog();
  if (a === 'fast') { U.UI.fast = !U.UI.fast; b.classList.toggle('on', U.UI.fast); if (U.UI.fast) U.handleAdvance(); }
};
U.$('#phone-close').onclick = e => { e.stopPropagation(); closePhone(); };
U.$('#phone').onclick = e => { e.stopPropagation(); if (e.target.id === 'phone') closePhone(); };

// 点击舞台 / 空格 / 回车：推进对话
U.$('#stage').addEventListener('click', e => {
  if (e.target.closest('#panel,#choices,#phone,#toolbar,.chat-overlay,#title-screen,#card,#sheet,.member-card,.free-box')) return;
  U.handleAdvance();
});
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); U.handleAdvance(); }
});

// 调试入口
window.__xd = { get G() { return G; }, setG, U, play, AI };

checkAI().then(a => {
  U.$('#ai-status').textContent = a.online ? `AI 已连接（${a.model}）` : DEBUG ? `离线模式：${a.reason}（流程照常可玩，AI 对话用预设回应）` : 'AI 暂时连不上，也能完整玩到结局';
  if (!a.online) (window.__xdOffline = true);
});
