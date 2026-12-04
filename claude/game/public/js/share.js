// 名场面卡：屏幕上弹一张卡，可以「保存图片」（canvas 画成 PNG），方便手机截图分享
import { CAST } from './cast.js';
import { G } from './state.js';
import { $, esc } from './ui.js';
import { dateLabel } from './sim.js';

const KIND = { confess: '告白', heart: '心动瞬间', whisper: '耳麦名场面', bond: '和小桃', ending: '七夕' };

export function showMoment(m, { auto = true } = {}) {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'moment-overlay';
    const color = m.a && CAST[m.a]?.color || '#f7a1c4', color2 = m.b && CAST[m.b]?.color || '#ffc4a8';
    wrap.innerHTML = `<div class="moment-card" style="--c1:${color};--c2:${color2}">
      <div class="mc-kind">📸 名场面・${esc(KIND[m.kind] || '')}</div>
      <div class="mc-title">${esc(m.title)}</div>
      ${m.line ? `<div class="mc-line">「${esc(m.line)}」</div>` : ''}
      ${m.by ? `<div class="mc-by">—— ${esc(m.by)}</div>` : ''}
      <div class="mc-foot">${esc(dateLabel(m.day ?? G.sim.day))}・心动补习班</div>
    </div>
    <div class="mc-actions"><button class="btn small" data-k="save">保存图片</button><button class="btn primary small" data-k="ok">${auto ? '收进相册' : '关闭'}</button></div>`;
    $('#stage').appendChild(wrap);
    wrap.onclick = e => {
      e.stopPropagation();
      const b = e.target.closest('[data-k]'); if (!b) return;
      if (b.dataset.k === 'save') return savePng(m, color, color2);
      wrap.remove(); resolve();
    };
  });
}

function wrapText(ctx, text, x, y, maxW, lh) {
  let line = '', yy = y;
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > maxW) { ctx.fillText(line, x, yy); line = ch; yy += lh; }
    else line += ch;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy + lh;
}
function savePng(m, c1, c2) {
  const W = 720, H = 960, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#fff4f8'); g.addColorStop(1, '#ffe3ec');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const band = ctx.createLinearGradient(0, 0, W, 0); band.addColorStop(0, c1); band.addColorStop(1, c2);
  ctx.fillStyle = band; ctx.fillRect(0, 0, W, 16); ctx.fillRect(0, H - 16, W, 16);
  ctx.textAlign = 'left'; ctx.fillStyle = '#d6588a'; ctx.font = 'bold 30px sans-serif';
  ctx.fillText('📸 名场面・' + (KIND[m.kind] || ''), 60, 110);
  ctx.fillStyle = '#4a3b45'; ctx.font = 'bold 52px sans-serif';
  let y = wrapText(ctx, m.title, 60, 210, W - 120, 66);
  if (m.line) { ctx.font = '40px sans-serif'; ctx.fillStyle = '#5c4a55'; y = wrapText(ctx, '「' + m.line + '」', 60, y + 50, W - 120, 58); }
  if (m.by) { ctx.font = '32px sans-serif'; ctx.fillStyle = '#9a8590'; ctx.textAlign = 'right'; ctx.fillText('—— ' + m.by, W - 60, y + 30); ctx.textAlign = 'left'; }
  ctx.font = '28px sans-serif'; ctx.fillStyle = '#b39aa6';
  ctx.fillText(dateLabel(m.day ?? G.sim.day) + '・心动补习班', 60, H - 60);
  const a = document.createElement('a');
  a.href = cv.toDataURL('image/png'); a.download = `心动补习班_名场面_${Date.now()}.png`; a.click();
}
