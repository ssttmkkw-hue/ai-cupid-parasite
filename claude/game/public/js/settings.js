// 玩家设置（和存档分开存，换存档不丢）＋全局鉴赏记录（看过的 CG）
const KEY = 'xindong.settings.v1';
const DEF = { textSpeed: 30, autoDelay: 1300, sfx: 0.7, bgm: 0.45, blip: true, particles: true, reduce: false };
const store = typeof localStorage !== 'undefined' ? localStorage : { getItem: () => null, setItem() {} };
function load(k, d) { try { return { ...d, ...JSON.parse(store.getItem(k) || '{}') }; } catch { return { ...d }; } }

export const SET = load(KEY, DEF);
if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches && store.getItem(KEY) == null) SET.reduce = true;
export function saveSettings() { store.setItem(KEY, JSON.stringify(SET)); }

// 鉴赏：看过的 CG 标题、结局。跨存档保留
const GKEY = 'xindong.gallery.v1';
export const SEEN = load(GKEY, { cg: [], end: [] });
export function markSeen(kind, id) {
  if (!SEEN[kind]) SEEN[kind] = [];
  if (!SEEN[kind].includes(id)) { SEEN[kind].push(id); store.setItem(GKEY, JSON.stringify(SEEN)); }
}
