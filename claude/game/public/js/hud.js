import { G } from './state.js';
import { $ } from './ui.js';
import { dayToDate, lockCount, TUNING } from './sim.js';
import { lockSvg } from './fx.js';
import { icon } from './icons.js';

const WEEK = '日一二三四五六';
let lastLock = -1;
export function refreshHud() {
  if (!G) return;
  $('#hud').classList.remove('hidden');
  const t = G.view.time || '';
  // 剧情里 @time 自带日期（如「9月30日 下午」）时，就只显示那一句；否则左上角是日历式的日期
  const own = /月|七夕|年/.test(t), d = dayToDate(G.sim.day);
  $('#hud-day').textContent = own ? '' : d.getUTCDate();
  $('#hud-md').innerHTML = own ? '' : `<b>${d.getUTCMonth() + 1}月</b>星期${WEEK[d.getUTCDay()]}`;
  $('#hud-time').textContent = t;
  const sb = G.mode === 'sandbox' && !/^ch\d/.test(G.file || '');   // 章节在沙盒日程里播，播章节时不显示行动点
  $('#hud-ap').classList.toggle('hidden', !sb);
  $('#hud-ap').innerHTML = Array.from({ length: TUNING.apPerDay }, (_, i) => `<i class="${i < G.sim.ap ? 'on' : ''}"></i>`).join('');
  $('#hud-power').classList.toggle('hidden', !G.unlocked.power);
  $('#hud-power').innerHTML = `${icon('gem')}<b>${G.sim.power}</b>`;
  $('#hud-lock').classList.toggle('hidden', !G.unlocked.lock);
  const n = lockCount(G.sim);
  if (n !== lastLock || !$('#hud-lock').children.length) { $('#hud-lock').innerHTML = Array.from({ length: TUNING.goal }, (_, i) => lockSvg(i < n)).join(''); lastLock = n; }
}
export function refreshToolbar() {
  if (!G) return;
  $('#toolbar').classList.remove('hidden');
  $('#btn-phone').classList.toggle('hidden', !G.unlocked.phone);
  $('#btn-phone').classList.toggle('ping', Object.keys(G.unread || {}).length > 0);
}
