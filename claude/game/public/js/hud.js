import { G } from './state.js';
import { $ } from './ui.js';
import { dateLabel, lockCount, TUNING } from './sim.js';

export function refreshHud() {
  if (!G) return;
  $('#hud').classList.remove('hidden');
  const t = G.view.time || '';
  // 剧情里 @time 自带日期（如「9月30日 下午」）时，不再重复显示游戏日期
  $('#hud-date').textContent = /月|七夕/.test(t) ? '' : dateLabel(G.sim.day);
  $('#hud-time').textContent = t;
  const sb = G.mode === 'sandbox' && !/^ch\d/.test(G.file || '');   // 第五～十一章在沙盒里播，播章节时不显示行动点
  $('#hud-ap').classList.toggle('hidden', !sb);
  $('#hud-ap').textContent = `行动 ${G.sim.ap}/${TUNING.apPerDay}`;
  $('#hud-power').classList.toggle('hidden', !G.unlocked.power);
  $('#hud-power').textContent = `✦ 神力 ${G.sim.power}`;
  $('#hud-lock').classList.toggle('hidden', !G.unlocked.lock);
  $('#hud-lock').textContent = '♥'.repeat(lockCount(G.sim)) + '♡'.repeat(TUNING.goal - lockCount(G.sim));
}
export function refreshToolbar() {
  if (!G) return;
  $('#toolbar').classList.remove('hidden');
  $('#btn-phone').classList.toggle('hidden', !G.unlocked.phone);
  $('#btn-phone').classList.toggle('ping', Object.keys(G.unread || {}).length > 0);
}
