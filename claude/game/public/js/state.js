// 全局状态与存档
import { newSimState } from './sim.js';
import { PLAYER_DEFAULT } from './cast.js';

const KEY = 'xindong.v1';
export let G = null;

export function newGame() {
  G = {
    version: 1,
    playerName: PLAYER_DEFAULT,
    file: 'ch1', label: null,
    flags: { group_name: '恋爱补习班' }, vars: {},
    unlocked: {},
    sim: newSimState((Date.now() % 100000) + 1),
    chats: {}, unread: {},
    taoyinMemory: [],
    mode: 'story',
    view: { bg: 'black', bgMod: '', time: '', date: '10月1日' },
    history: [],
    album: [],
  };
  return G;
}
export function setG(g) { G = g; }

export function pushChat(thread, from, text, extra = {}) {
  (G.chats[thread] ||= []).push({ from, text, ...extra });
  if (from !== 'player') G.unread[thread] = true;
}

// 名场面：告白、心动事件、耳麦正中、小桃羁绊。相册里可以生成分享图。
export function addMoment(m) {
  (G.album ||= []);
  if (m.key && G.album.some(x => x.key === m.key)) return null;
  const it = { ...m, day: G.sim?.day ?? 0 };
  G.album.push(it);
  return it;
}

export function logLine(who, text) {
  G.history.push({ who, text });
  if (G.history.length > 300) G.history.shift();
}

// 存档：0 号是自动存档
export function save(slot = 0) {
  const all = JSON.parse(localStorage.getItem(KEY) || '{}');
  all[slot] = { at: new Date().toLocaleString('zh-CN'), g: G };
  localStorage.setItem(KEY, JSON.stringify(all));
}
export function listSaves() { return JSON.parse(localStorage.getItem(KEY) || '{}'); }
export function loadSave(slot) {
  const s = listSaves()[slot];
  if (!s) return null;
  G = s.g;
  return G;
}
export function exportSave() { return JSON.stringify(G); }

// 网址带 ?debug 时显示调试信息（告白条件试验值、离线原因）。正式玩家看不到（试玩报告 U4/U8）
export const DEBUG = typeof location !== 'undefined' && /[?&]debug/.test(location.search);
