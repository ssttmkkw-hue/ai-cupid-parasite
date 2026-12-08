// 全屏：第一次点屏幕时自动进入全屏（浏览器只允许在点击里请求）。
// 之后如果被退出（切出去、返回手势、按了 Esc），右上角出一个「恢复全屏」按钮，点一下回来。
// iPhone Safari / iPhone 微信不支持网页全屏：拿不到 API 就什么都不做，也不出按钮。
// 微信安卓（XWeb）支持 requestFullscreen，能盖住顶部标题栏。
import { icon } from './icons.js';

const root = document.documentElement;
const req = root.requestFullscreen || root.webkitRequestFullscreen;
const enabled = !!req && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? true);
const current = () => document.fullscreenElement || document.webkitFullscreenElement;

let wanted = false;   // 第一次点击之后才算「玩家在全屏里玩」
let btn = null;

function enter() {
  if (!enabled || current()) return;
  try {
    const r = req.call(root, { navigationUI: 'hide' });
    if (r && r.catch) r.catch(() => {});
  } catch {}
}

function refresh() {
  if (!btn) return;
  const show = wanted && !current();
  btn.classList.toggle('hidden', !show);
  document.getElementById('stage')?.classList.toggle('fs-off', show);
}

export function initFullscreen() {
  if (!enabled) return;
  btn = document.createElement('button');
  btn.id = 'fs-btn';
  btn.className = 'hidden';
  btn.setAttribute('aria-label', '恢复全屏');
  btn.innerHTML = icon('expand') + '<span>全屏</span>';
  btn.addEventListener('click', e => { e.stopPropagation(); enter(); });
  document.getElementById('stage').appendChild(btn);

  // 第一次按下就请求：用 pointerup/click 才算「用户手势」，pointerdown 在部分安卓里不算
  const first = () => {
    wanted = true; enter();
    document.removeEventListener('click', first, true);
    setTimeout(refresh, 600);   // 请求失败（被拒、桌面打开等）时也把按钮亮出来
  };
  document.addEventListener('click', first, true);

  document.addEventListener('fullscreenchange', refresh);
  document.addEventListener('webkitfullscreenchange', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(refresh, 300); });
}
