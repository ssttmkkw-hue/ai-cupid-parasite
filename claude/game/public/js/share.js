// 名场面卡：屏幕上弹一张卡，点一下（或点「确定」）就收起。卡片自动记进手机相册，不用玩家操心
import { CAST } from './cast.js';
import { G } from './state.js';
import { $, esc } from './ui.js';
import { dateLabel } from './sim.js';

const KIND = { confess: '告白', heart: '心动瞬间', whisper: '场外求助', bond: '和小桃', ending: '七夕' };

export function showMoment(m, { auto = true } = {}) {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'moment-overlay';
    const color = m.a && CAST[m.a]?.color || '#f7a1c4', color2 = m.b && CAST[m.b]?.color || '#ffc4a8';
    wrap.innerHTML = `<div class="moment-card" style="--c1:${color};--c2:${color2}">
      <div class="mc-kind">名场面・${esc(KIND[m.kind] || '')}</div>
      <div class="mc-title">${esc(m.title)}</div>
      ${m.line ? `<div class="mc-line">「${esc(m.line)}」</div>` : ''}
      ${m.by ? `<div class="mc-by">—— ${esc(m.by)}</div>` : ''}
      <div class="mc-foot">${esc(dateLabel(m.day ?? G.sim.day))}・心动补习班</div>
    </div>
    <div class="mc-actions"><button class="btn primary small" data-k="ok">${auto ? '确定' : '关闭'}</button></div>`;
    $('#stage').appendChild(wrap);
    const t0 = performance.now();
    wrap.onclick = e => {
      e.stopPropagation();
      if (!e.target.closest('[data-k]') && performance.now() - t0 < 500) return;   // 卡片外随便点一下也收；防止连点误触
      wrap.remove(); resolve();
    };
  });
}
