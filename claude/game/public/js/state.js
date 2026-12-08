// 全局状态与存档
import { newSimState, dateLabel } from './sim.js';
import { PLAYER_DEFAULT } from './cast.js';

const KEY = 'xindong.v2';        // 第二期：章节重新编号、会员分批入会、技能改版，旧档（v1）不再读
export let G = null;

export function newGame() {
  G = {
    version: 2,
    playerName: PLAYER_DEFAULT,
    file: 'ch1', label: null,
    flags: { group_name: '恋爱补习班' }, vars: {},
    unlocked: {},
    sim: newSimState((Date.now() % 100000) + 1),
    chats: {}, unread: {},
    taoyinMemory: [],
    mode: 'story',
    view: { bg: 'black', bgMod: '', time: '', chapter: '', particles: '', bgm: '', cg: '' },
    history: [],
    album: [],
    later: [],                   // @later：下一个营业日早上弹出来的后续反馈
  };
  checkpoint = null;
  return G;
}
export function setG(g) { G = g; }

export function pushChat(thread, from, text, extra = {}) {
  (G.chats[thread] ||= []).push({ from, text, ...extra });
  if (from !== 'player') G.unread[thread] = true;
}

// 名场面：告白、心动事件、场外求助正中、小桃羁绊。相册里可以生成分享图。
export function addMoment(m) {
  (G.album ||= []);
  if (m.key && G.album.some(x => x.key === m.key)) return null;
  const it = { ...m, day: G.sim?.day ?? 0 };
  G.album.push(it);
  return it;
}

export function logLine(who, text, id = null) {
  G.history.push(id ? { who, text, id } : { who, text });
  if (G.history.length > 400) G.history.shift();
}

// ───────── 存档 ─────────
// 0 号＝自动存档，'q'＝快速存档，1–6＝手动。
// 引擎只在「场景开头」和「营业日主界面」存检查点（save(0)）；手动存档存的是最近一个检查点，
// 读档从那个场景开头重播，数值不会重复结算。
let checkpoint = null;
const store = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
function meta() {
  const last = [...G.history].reverse().find(h => h.who !== '▶');
  return { bg: G.view.bg, bgMod: G.view.bgMod, chapter: G.view.chapter || '', date: G.sim ? dateLabel(G.sim.day) : '', line: last ? (last.who ? last.who + '：' : '') + last.text : '', mode: G.mode, locks: G.sim ? Math.min(3, G.sim.couples.length) : 0 };
}
export function save(slot = 0) {
  if (slot === 0 || !checkpoint) checkpoint = JSON.stringify({ at: new Date().toLocaleString('zh-CN', { hour12: false }), meta: meta(), g: G });
  const all = store();
  all[slot] = JSON.parse(checkpoint);
  if (slot !== 0) { all[slot].at = new Date().toLocaleString('zh-CN', { hour12: false }); all[slot].meta.line = meta().line; }
  try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch { return false; }
}
export function listSaves() { return store(); }
export function loadSave(slot) {
  const s = store()[slot];
  if (!s) return null;
  G = s.g;
  G.view ||= {}; G.later ||= []; G.album ||= [];
  checkpoint = JSON.stringify(s);
  return G;
}
export function deleteSave(slot) { const all = store(); delete all[slot]; localStorage.setItem(KEY, JSON.stringify(all)); }
export function exportSave() { return JSON.stringify(G); }

// 网址带 ?debug 时显示调试信息（告白条件试验值、离线原因）。正式玩家看不到
export const DEBUG = typeof location !== 'undefined' && /[?&]debug/.test(location.search);
