// 入口：标题画面、章节串联、工具栏、系统菜单（存读档 / 设置 / 记录 / 鉴赏）
import { G, newGame, loadSave, listSaves, save, deleteSave, setG, exportSave, DEBUG } from './state.js';
import * as U from './ui.js';
import * as FX from './fx.js';
import * as S from './sim.js';
import { CAST } from './cast.js';
import { runFile } from './player.js';
import { sandboxLoop } from './sandbox.js';
import { openPhone, closePhone } from './phone.js';
import { refreshHud, refreshToolbar } from './hud.js';
import { checkAI, AI, keepTryingAI, onAIChange } from './ai.js';
import { SET, saveSettings, SEEN, markSeen } from './settings.js';
import { unlock as audioUnlock, applyVolume, sfx, bgm } from './audio.js';
import { icon } from './icons.js';
import './autoplay.js';
import { initFullscreen } from './fullscreen.js';

// 第一、二章连播；之后是「营业日＋章节」交替（第三～十四章由 sandbox.js 按日程表播放）
const ORDER = ['ch1', 'ch2'];
const $ = U.$;
let running = false;          // 有剧本在跑的时候，读档 / 回标题走「刷新页面再进」，保证旧的流程不会继续执行
const BOOT = 'xindong.boot';

async function play(file, label) {
  enter();
  let sig = { jump: file, label };
  try {
    while (sig) {
      if (sig.sandbox) { await runSandbox(); break; }
      if (sig.jump) { sig = await runFile(sig.jump, sig.label); continue; }
      if (sig.done) {                         // 一章放完，自动接下一章
        const i = ORDER.indexOf(G.file);
        if (i >= 0 && i < ORDER.length - 1) { sig = { jump: ORDER[i + 1] }; continue; }
        sig = { sandbox: true }; continue;
      }
      break;
    }
  } catch (e) { console.error(e); U.toast('剧本出错：' + e.message); }
  toTitle();
}
async function startSandbox() {
  enter();
  try { await runSandbox(); } catch (e) { console.error(e); U.toast('出错了：' + e.message); }
  toTitle();
}
async function runSandbox() {
  const end = await sandboxLoop();
  if (end === 'ending') { markSeen('end', 'qixi'); save(0); }
}
function enter() {
  running = true;
  $('#title-screen').classList.add('hidden');
  refreshHud(); refreshToolbar();
}
function resume() {
  U.restoreView();
  if (G.mode === 'sandbox') startSandbox(); else play(G.file, G.label);
}
function toTitle() {
  document.querySelector('#report')?.remove();
  running = false;
  U.closePanel(); U.closeSheet(); U.hideDialog(); U.clearSprites(); U.hideCg?.(); closePhone();
  U.setAuto(false); U.setSkip(false); FX.particles('off'); FX.camera('out');
  $('#hud').classList.add('hidden'); $('#toolbar').classList.add('hidden');
  $('#title-screen').classList.remove('hidden');
  bgm('taoyin');
  refreshTitle();
}
// 读档 / 回标题：流程进行中就刷新页面（最干净），在标题画面就直接进
function boot(action) {
  if (!running) return doBoot(action);
  sessionStorage.setItem(BOOT, JSON.stringify(action));
  reloadNow(action.load != null ? '读取存档…' : '');
}
// 刷新页面重来。两层保险：
// 1. 先盖一层加载画面：线上（国内连 GitHub Pages）刷新可能要好几秒，旧画面停着就像「点了没反应」
// 2. 有的手机内置浏览器会吞掉 location.reload()：1.5 秒内页面没开始卸载，就换成带参数的跳转再开一次
function reloadNow(msg = '') {
  running = false;
  U.setAuto(false); U.setSkip(false);
  const ov = document.createElement('div');
  ov.className = 'reload-ov';
  ov.innerHTML = `<div class="ro-heart">${icon('heart')}</div><p>${U.esc(msg || '回到标题…')}</p>`;
  $('#stage').appendChild(ov);
  let leaving = false;
  addEventListener('beforeunload', () => { leaving = true; }, { once: true });
  addEventListener('pagehide', () => { leaving = true; }, { once: true });
  setTimeout(() => {
    location.reload();
    setTimeout(() => {
      if (leaving) return;
      const u = new URL(location.href); u.searchParams.set('r', Date.now().toString(36)); u.hash = '';
      location.replace(u.href);
    }, 1500);
  }, 60);   // 先让加载画面画出来
}
function doBoot(action) {
  if (action.load != null && loadSave(action.load)) { U.closePanel(); resume(); return true; }
  return false;
}

// ───────── 标题画面 ─────────
$('.title-logo h1').innerHTML = [...'心动补习班'].map((c, i) => `<i style="--i:${i}">${c}</i>`).join('');
$('.title-petals').innerHTML = Array.from({ length: 13 }, (_, i) => `<i style="--i:${i}"></i>`).join('');
const TBTN = [['t-new', 'heart', '从头开始'], ['t-load', 'load', '读取存档'], ['t-chapter', 'book', '章节选择'], ['t-gallery', 'image', '鉴赏'], ['t-config', 'gear', '设置']];
TBTN.forEach(([id, ic, name], i) => { const b = $('#' + id); b.innerHTML = icon(ic) + name; b.style.setProperty('--i', i + 1); });
function refreshTitle() {
  const auto = listSaves()[0];
  const c = $('#t-continue');
  c.classList.toggle('hidden', !auto);
  $('.title-btns').classList.toggle('has-cont', !!auto);
  $('#t-new').classList.toggle('main', !auto);
  if (auto) c.innerHTML = `${icon('next')}继续<small>${U.esc(auto.meta?.chapter || auto.meta?.date || '')}</small>`;
}
refreshTitle();
initFullscreen();
$('#t-continue').onclick = () => boot({ load: 0 });
$('#t-new').onclick = async () => {
  if (listSaves()[0] && !(await U.confirmBox('从头开始新的故事？\n（自动存档会被覆盖，手动存档保留）', '开始', '取消'))) return;
  newGame(); U.setBg('black'); play('ch1');
};
$('#t-load').onclick = () => showSaves('load');
$('#t-gallery').onclick = () => showGallery();
$('#t-config').onclick = () => showSettings();
$('#title-screen').addEventListener('click', e => { if (e.target.closest('button')) sfx('click'); });

// 章节选择（试玩用）：跳到某一章，前面章节解锁的东西、入会的会员、成对数按主线补齐
const JOINS = { ch2: ['tang_keke', 'xu_zhiyuan'], ch3: ['lu_yang', 'wen_ning'], ch4: ['shen_yizhou', 'bai_yingyue'], ch5: ['gu_yanchuan', 'su_tang'], ch6: ['chen_mo', 'ruan_li'] };
const CHAPTERS = [['ch1', '2026-09-30', '爱神小姐，你找错人了！'], ['ch2', '2026-10-02', '我的初恋剧本'], ...S.FIXED_EVENTS.map(e => [e.id, e.date, e.name])];
const NUM = '一二三四五六七八九十';
const chNo = i => `第${i < 10 ? NUM[i] : i === 10 ? '十一' : '十' + NUM[i - 10]}章`;
$('#t-chapter').onclick = () => {
  const md = d => { const [, m, x] = d.split('-'); return `${+m}/${+x}`; };
  const p = U.panel(`${U.phead('章节选择', 'CHAPTER')}
    <p class="muted">试玩用：直接跳到某一章。之前入会的会员、解锁的神术会按主线补齐，红线从零开始。</p>
    <div class="chap-list">${CHAPTERS.map(([id, d, n], i) => `<button class="chap" data-c="${id}"><i>${md(d)}</i><span><small>${chNo(i)}</small>${U.esc(n)}</span></button>${id === 'ch2' ? `<button class="chap biz" data-c="sandbox"><i>10/6</i><span><small>营业日</small>第一个营业日（会员联络・约谈・神术）</span></button>` : ''}`).join('')}</div>`, 'sys');
  p.onclick = e => {
    if (e.target.closest('[data-close]')) return U.closePanel();
    const b = e.target.closest('[data-c]'); if (!b) return;
    U.closePanel(); jumpTo(b.dataset.c);
  };
};
function jumpTo(c) {
  newGame();
  const idx = c === 'sandbox' ? 2 : CHAPTERS.findIndex(x => x[0] === c);
  if (idx >= 1) Object.assign(G.unlocked, { lock: true, phone: true, chat: true, members: true });
  if (idx >= 2) { Object.assign(G.unlocked, { power: true, group: true }); G.sim.power = 6; }
  for (let i = 1; i < idx; i++) for (const id of JOINS[CHAPTERS[i][0]] || []) { S.join(G.sim, id); G.flags['met_' + id] = 1; }
  if (idx <= 1) return play(c);
  G.mode = 'sandbox';
  G.flags.sandbox_intro = c === 'sandbox' ? 0 : 1;
  if (c !== 'sandbox') {
    const ev = S.SCHEDULE.find(e => e.id === c);
    G.sim.day = S.keyToDay(ev.date);
    for (const e of S.SCHEDULE) if (e.id && S.keyToDay(e.date) < G.sim.day) G.flags['done_' + e.id] = 1;
    if (idx > 2) G.sim.unlock.chance = true;                         // ch3 结尾解锁
    if (idx > 6) { G.sim.unlock.courage = true; G.sim.ult = 0; }     // ch7 结尾解锁
    const need = idx >= 11 ? 3 : idx >= 10 ? 2 : idx >= 8 ? 1 : 0;   // 跳过的节日章：补成对数
    for (const [a, b] of S.milestonePairs(G.sim, need)) S.confess(G.sim, a, b);
    if (idx >= 11) Object.assign(G.flags, { stable: 1, human_ok: 1 });
    if (idx >= 12) G.flags.met_taoyin = 1;
  }
  U.setBg('black');
  startSandbox();
}

// ───────── 存档 / 读档 ─────────
const SLOTS = [0, 'q', 1, 2, 3, 4, 5, 6];
const slotName = k => k === 0 ? 'AUTO' : k === 'q' ? 'QUICK' : 'No.' + k;
function showSaves(mode) {
  const draw = () => {
    const saves = listSaves();
    const p = U.panel(`${U.phead(mode === 'save' ? '存档' : '读档', mode === 'save' ? 'SAVE' : 'LOAD')}
      ${running ? `<div class="tabs"><button data-tab="save" class="${mode === 'save' ? 'on' : ''}">存档</button><button data-tab="load" class="${mode === 'load' ? 'on' : ''}">读档</button></div>` : ''}
      <div class="slots">${SLOTS.filter(k => mode === 'load' || (k !== 0 && k !== 'q')).map(k => {
        const s = saves[k], m = s?.meta || {};
        if (!s) return `<button class="slot empty" data-s="${k}" ${mode === 'load' ? 'disabled' : ''}><div class="s-thumb" data-no="${slotName(k)}"></div><div class="s-info"><div class="s-ch">— 空 —</div><div class="s-line">${mode === 'save' ? '点这里存档' : ''}</div></div></button>`;
        const url = U.bgUrl(m.bg, m.bgMod);
        return `<button class="slot" data-s="${k}"><div class="s-thumb" data-no="${slotName(k)}" style="${url ? `background-image:url(${url})` : 'background:#2a2030'}"></div>
          <div class="s-info"><div class="s-ch">${U.esc(m.chapter || (m.mode === 'sandbox' ? '营业日' : '序章'))}</div><div class="s-line">${U.esc(m.line || '')}</div>
          <div class="s-meta"><span>${U.esc(m.date || '')}・${U.esc(s.at || '')}</span><b>${'♥'.repeat(m.locks || 0)}${'♡'.repeat(3 - (m.locks || 0))}</b></div></div>
          ${k !== 0 ? `<span class="s-del" data-del="${k}">${icon('close')}</span>` : ''}</button>`;
      }).join('')}</div>
      <p class="muted">存档记录的是最近一个场景的开头；读档会从那个场景重新播放。</p>`, 'sys');
    p.onclick = async e => {
      if (e.target.closest('[data-close]')) return U.closePanel();
      const tab = e.target.closest('[data-tab]'); if (tab) { mode = tab.dataset.tab; return draw(); }
      const del = e.target.closest('[data-del]');
      if (del) { e.stopPropagation(); if (await U.confirmBox('删除这个存档？', '删除', '取消')) { deleteSave(del.dataset.del); draw(); } return; }
      const b = e.target.closest('[data-s]'); if (!b || b.disabled) return;
      const k = /^\d+$/.test(b.dataset.s) ? +b.dataset.s : b.dataset.s;
      if (mode === 'save') {
        if (saves[k] && !(await U.confirmBox(`覆盖 ${slotName(k)}？`, '覆盖', '取消'))) return;
        save(k) ? (sfx('success'), U.toast('已存档：' + slotName(k))) : U.toast('存档失败：浏览器存储空间不足', 'warn');
        return draw();
      }
      if (running && !(await U.confirmBox('读取这个存档？\n当前没存的进度会丢失。', '读取', '取消'))) return;
      boot({ load: k });
    };
  };
  draw();
}

// ───────── 系统菜单 ─────────
function showMenu() {
  const p = U.panel(`${U.phead('菜单', 'MENU')}
    <div class="menu-grid">
      <button class="menu-item" data-m="save">${icon('save')}<span>存档<small>SAVE</small></span></button>
      <button class="menu-item" data-m="load">${icon('load')}<span>读档<small>LOAD</small></span></button>
      <button class="menu-item" data-m="log">${icon('log')}<span>对话记录<small>BACKLOG</small></span></button>
      <button class="menu-item" data-m="config">${icon('gear')}<span>设置<small>CONFIG</small></span></button>
      <button class="menu-item" data-m="gallery">${icon('image')}<span>鉴赏<small>GALLERY</small></span></button>
      <button class="menu-item" data-m="title">${icon('home')}<span>回标题<small>TITLE</small></span></button>
      <button class="menu-item wide primary" data-m="">${icon('next')}回到游戏</button>
    </div>
    <p class="muted" style="text-align:center;margin-top:5cqw">${AI.online ? 'AI 已连接' + (DEBUG ? ' ' + U.esc(AI.model || '') : '') : 'AI 离线：自由输入用预设回应，流程不受影响'}${DEBUG ? `<br><a href="#" data-m="export">导出存档（调试）</a>` : ''}</p>
    <p class="muted" style="text-align:center">快捷键：空格 / 回车 继续　A 自动　Ctrl 按住快进　L 记录　H 隐藏界面　Esc 菜单</p>`, 'sys');
  p.onclick = async e => {
    if (e.target.closest('[data-close]')) return U.closePanel();
    const b = e.target.closest('[data-m]'); if (!b) return;
    const m = b.dataset.m;
    if (m === 'save' || m === 'load') return showSaves(m);
    if (m === 'log') return showLog();
    if (m === 'config') return showSettings();
    if (m === 'gallery') return showGallery();
    if (m === 'title') { if (await U.confirmBox('回到标题画面？\n（进度已自动存档到最近的场景）', '回标题', '取消')) reloadNow(); return; }
    if (m === 'export') { e.preventDefault(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportSave()], { type: 'application/json' })); a.download = 'xindong-save.json'; a.click(); return; }
    U.closePanel();
  };
}
function showLog() {
  const line = h => {
    if (h.who === '▶') return `<div class="log-line pick"><b>${icon('next')}</b><span>${U.esc(h.text)}</span></div>`;
    if (!h.who) return `<div class="log-line narr"><b></b><span>${U.esc(h.text)}</span></div>`;
    const col = h.id === 'player' ? '#5d7fa8' : CAST[h.id]?.color;
    return `<div class="log-line"><b ${col ? `style="--nc:color-mix(in srgb, ${col} 70%, #40303a)"` : ''}>${U.esc(h.who)}</b><span>${U.esc(h.text)}</span></div>`;
  };
  const p = U.panel(`${U.phead('对话记录', 'BACKLOG')}${G.history.slice(-200).map(line).join('') || '<p class="muted">还没有记录。</p>'}`, 'sys');
  p.scrollTop = 1e6;
  p.onclick = e => { if (e.target.closest('[data-close]')) U.closePanel(); };
}
function showSettings() {
  const rows = [
    ['textSpeed', '文字速度', 0, 70, 5, v => v === 0 ? '瞬间' : v <= 20 ? '快' : v <= 40 ? '中' : '慢', true],
    ['autoDelay', '自动等待', 400, 3000, 100, v => (v / 1000).toFixed(1) + ' 秒'],
    ['bgm', '音乐音量', 0, 1, .05, v => Math.round(v * 100)],
    ['sfx', '音效音量', 0, 1, .05, v => Math.round(v * 100)],
  ];
  const togs = [['blip', '角色音', '台词出字时的「哔哔」声'], ['particles', '飘落特效', '花瓣、雪、萤火虫'], ['reduce', '减少动态效果', '减弱镜头、震动和闪光']];
  const pct = (v, a, b, inv) => ((inv ? b - v + a : v) - a) / (b - a) * 100;
  const p = U.panel(`${U.phead('设置', 'CONFIG')}
    ${rows.map(([k, n, a, b, st, f, inv]) => `<label class="set-row"><span>${n}</span><input type="range" data-k="${k}" min="${a}" max="${b}" step="${st}" value="${inv ? b - SET[k] + a : SET[k]}" ${inv ? 'data-inv="1"' : ''} style="--v:${pct(SET[k], a, b, inv)}%"><em>${f(SET[k])}</em></label>`).join('')}
    ${togs.map(([k, n, d]) => `<div class="set-row tog" data-t="${k}"><span>${n}<small>${d}</small></span><button class="switch ${SET[k] ? 'on' : ''}" aria-label="${n}"></button></div>`).join('')}
    <div class="set-demo" id="set-demo"></div>
    <p class="muted" style="text-align:center">设置自动保存，对所有存档生效。</p>`, 'sys');
  let demoT = 0;
  const demo = () => {
    clearInterval(demoT); const el = p.querySelector('#set-demo'); if (!el) return;
    const t = '文字速度的预览——小桃：老板，今天也请多关照！'; let i = 0; el.textContent = '';
    if (!SET.textSpeed) { el.textContent = t; return; }
    demoT = setInterval(() => { if (!el.isConnected || i >= t.length) return clearInterval(demoT); el.textContent = t.slice(0, ++i); }, SET.textSpeed);
  };
  demo();
  p.oninput = e => {
    const r = e.target.closest('input[type=range]'); if (!r) return;
    const [k, , a, b, , f, inv] = rows.find(x => x[0] === r.dataset.k);
    SET[k] = inv ? b - +r.value + a : +r.value;
    r.style.setProperty('--v', pct(SET[k], a, b, inv) + '%'); r.nextElementSibling.textContent = f(SET[k]);
    saveSettings(); applyVolume();
    if (k === 'textSpeed') demo();
  };
  p.onchange = e => { if (e.target.dataset?.k === 'sfx') sfx('chime'); };
  p.onclick = e => {
    if (e.target.closest('[data-close]')) return U.closePanel();
    const t = e.target.closest('[data-t]'); if (!t) return;
    const k = t.dataset.t; SET[k] = !SET[k]; t.querySelector('.switch').classList.toggle('on', SET[k]);
    saveSettings(); applySettings(); sfx('select');
  };
}
function applySettings() {
  $('#stage').classList.toggle('reduce', !!SET.reduce);
  applyVolume();
  FX.particles(SET.particles && G ? G.view.particles || 'off' : 'off');
}
// 鉴赏：CG（看过才亮）＋音乐
const TRACKS = [['daily', '日常・咨询室的下午'], ['cute', '可爱・甜品店的招牌曲'], ['tender', '温柔・心动的距离'], ['night', '夜晚・打烊之后'], ['festive', '节日・街上的灯'], ['mystic', '神术・红线'],
  ['taoyin', '桃音的主题（标题）'], ['taoyin_work', '桃音・营业日'], ['taoyin_night', '桃音・晚安'], ['taoyin_tender', '桃音・认真的时候'], ['taoyin_divine', '桃音・爱神的样子'], ['taoyin_finale', '桃音・七夕']];
function showGallery(tab = 'cg') {
  const seen = SEEN.cg || [], n = U.CG_LIST.filter(c => seen.includes(c.title)).length;
  const p = U.panel(`${U.phead('鉴赏', 'GALLERY')}
    <div class="tabs"><button data-tab="cg" class="${tab === 'cg' ? 'on' : ''}">回忆 ${n}/${U.CG_LIST.length}</button><button data-tab="music" class="${tab === 'music' ? 'on' : ''}">音乐</button></div>
    ${tab === 'cg' ? `<div class="gal">${U.CG_LIST.map((c, i) => seen.includes(c.title) || DEBUG
      ? `<button data-cg="${i}" style="background-image:url(${c.img})"><span>${U.esc(c.title)}</span></button>`
      : `<button class="locked" disabled>${icon('lock')}<span>？？？</span></button>`).join('')}</div><p class="muted" style="text-align:center">在故事里看过的画面会收在这里。</p>`
      : `<div class="tracks">${TRACKS.map(([k, name]) => `<button class="track" data-bgm="${k}">${icon('music')}<span>${name}</span></button>`).join('')}<button class="track" data-bgm="">${icon('close')}<span>停止</span></button></div><p class="muted" style="text-align:center">音乐由浏览器实时合成，没有音频文件。</p>`}`, 'sys');
  p.onclick = e => {
    if (e.target.closest('[data-close]')) { if (tab === 'music') bgm(running ? G.view.bgm || 'daily' : 'taoyin'); return U.closePanel(); }
    const t = e.target.closest('[data-tab]'); if (t) return showGallery(t.dataset.tab);
    const m = e.target.closest('[data-bgm]');
    if (m) { p.querySelectorAll('.track').forEach(x => x.classList.toggle('on', x === m && !!m.dataset.bgm)); return bgm(m.dataset.bgm || 'off'); }
    const b = e.target.closest('[data-cg]'); if (!b) return;
    const c = U.CG_LIST[+b.dataset.cg];
    const v = document.createElement('div');
    v.className = 'gal-view'; v.innerHTML = `<img src="${c.img}" alt=""><span>${U.esc(c.title)}</span>`;
    v.onclick = ev => { ev.stopPropagation(); v.remove(); };
    $('#stage').appendChild(v);
  };
}

// ───────── 工具栏 ─────────
const TOOL = { phone: ['phone', '手机'], auto: ['auto', 'AUTO'], fast: ['skip', 'SKIP'], log: ['log', 'LOG'], qsave: ['save', 'Q.SAVE'], qload: ['load', 'Q.LOAD'], hide: ['hide', 'HIDE'], menu: ['menu', 'MENU'] };
for (const b of document.querySelectorAll('#toolbar button')) { const [ic, n] = TOOL[b.dataset.act]; b.innerHTML = icon(ic) + `<span>${n}</span>`; }
$('#phone-close').innerHTML = icon('close');
async function tool(a) {
  if (a === 'phone') return openPhone();
  if (a === 'menu') return showMenu();
  if (a === 'log') return showLog();
  if (a === 'auto') return U.setAuto(!U.UI.auto);
  if (a === 'fast') return U.setSkip(!U.UI.fast);
  if (a === 'hide') return U.hideUi(true);
  if (a === 'qsave') { save('q') ? (sfx('success'), U.toast('快速存档完成')) : U.toast('存档失败', 'warn'); return; }
  if (a === 'qload') {
    if (!listSaves().q) return U.toast('还没有快速存档');
    if (await U.confirmBox('读取快速存档？', '读取', '取消')) boot({ load: 'q' });
  }
}
$('#toolbar').onclick = e => {
  e.stopPropagation();
  const b = e.target.closest('button'); if (!b) return;
  sfx('click'); tool(b.dataset.act);
};
$('#phone-close').onclick = e => { e.stopPropagation(); closePhone(); };
$('#phone').onclick = e => { e.stopPropagation(); if (e.target.id === 'phone') closePhone(); };

// 点击舞台 / 空格 / 回车：推进对话。界面隐藏时，点一下先恢复界面
const BLOCK = '#panel,#choices,#phone,#toolbar,.chat-overlay,#title-screen,#card,#sheet,.member-card,.free-box,.dm-foot,.ov,.paper-ov,.confirm-ov,.moment-overlay,.gal-view';
const busy = () => !$('#title-screen').classList.contains('hidden') || !$('#panel').classList.contains('hidden') || !$('#phone').classList.contains('hidden');
$('#stage').addEventListener('click', e => {
  audioUnlock();
  if (U.UI.hidden) { U.hideUi(false); return; }
  if (e.target.closest(BLOCK)) return;
  if (U.UI.fast) U.setSkip(false);              // 快进中点一下＝停
  U.handleAdvance();
});
$('#stage').addEventListener('contextmenu', e => { e.preventDefault(); if (!busy()) U.hideUi(!U.UI.hidden); });
let ctrlSkip = false;
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  audioUnlock();
  if (e.key === 'Escape') {
    if (!$('#panel').classList.contains('hidden')) return U.closePanel();
    if (!$('#phone').classList.contains('hidden')) return closePhone();
    if (running && !document.querySelector('.ov,.confirm-ov')) showMenu();
    return;
  }
  if (busy() || !running) return;
  if (U.UI.hidden) { U.hideUi(false); return; }
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!document.querySelector('#sheet,.confirm-ov,.paper-ov,.member-card,.chat-overlay,.moment-overlay')) U.handleAdvance(); }
  else if (e.key === 'Control' && !ctrlSkip && !U.UI.fast) { ctrlSkip = true; U.setSkip(true); }
  else if (e.key === 'a' || e.key === 'A') U.setAuto(!U.UI.auto);
  else if (e.key === 'l' || e.key === 'L') showLog();
  else if (e.key === 'h' || e.key === 'H') U.hideUi(true);
});
document.addEventListener('keyup', e => { if (e.key === 'Control' && ctrlSkip) { ctrlSkip = false; U.setSkip(false); } });
$('#stage').addEventListener('wheel', e => { if (e.deltaY < 0 && running && !busy() && !document.querySelector('#sheet,.ov')) showLog(); }, { passive: true });

// 调试入口
window.__xd = { get G() { return G; }, setG, U, S, FX, play, jumpTo, AI, SET };

applySettings();
// 离线缓存（sw.js）：线上版才开；本地调试加 ?sw=1 也能开
if ('serviceWorker' in navigator && (location.protocol === 'https:' && !/^(localhost|127\.)/.test(location.hostname) || /[?&]sw=1/.test(location.search)))
  navigator.serviceWorker.register('./sw.js').catch(() => {});
U.preloadThumbs();
bgm('taoyin');                  // 第一次点击之后才真正出声（浏览器限制）
// AI 状态：线上版第一次没连上（Render 在休眠）就后台重试，连上后自动切回 AI
let aiWasOnline = null;
function showAI(a) {
  $('#ai-status').textContent = a.online ? `AI 已连接${DEBUG ? `（${a.model}）` : ''}　自由输入由 AI 回应`
    : a.waking ? 'AI 正在唤醒……先玩着，连上后自动切换'
    : DEBUG ? `离线模式：${a.reason}` : '离线模式：也能完整玩到结局';
  window.__xdOffline = !a.online;
  if (a.online && aiWasOnline === false && running) U.toast('AI 已连上：自由输入由 AI 回应');
  aiWasOnline = a.online;
}
onAIChange(showAI);
checkAI().then(a => { showAI(a); keepTryingAI(); });
// 流程中读档 / 回标题：刷新之后从这里直接进
try {
  const b = sessionStorage.getItem(BOOT);
  if (b) { sessionStorage.removeItem(BOOT); doBoot(JSON.parse(b)); }
} catch { /* 忽略 */ }
