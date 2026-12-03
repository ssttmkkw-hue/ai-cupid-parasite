// 自动试玩（调试用）：控制台 __auto.start() / __auto.stop()
// 选项默认选第一个（可传 pick 函数），AI 对话自动发一句再结束。
export const auto = {
  timer: null, log: [], stopAt: null,
  start({ pick = () => 0, say = '你好呀', stopWhen = null } = {}) {
    const U = window.__xd.U;
    U.UI.fast = true; document.querySelector('#btn-fast')?.classList.add('on');
    let sent = new WeakSet();
    this.timer = setInterval(() => {
      if (stopWhen && stopWhen()) return this.stop();
      const card = document.querySelector('#card:not(.hidden)'); if (card) return card.click();
      const co = document.querySelector('.chat-overlay');
      if (co) {
        const input = co.querySelector('input');
        if (input && !input.disabled && !sent.has(co)) { sent.add(co); input.value = say; co.querySelector('.btn.primary').click(); return; }
        if (co.querySelector('.typing')) return;
        const end = co.querySelector('.co-end'); if (end) return end.click();
        return co.click();
      }
      const ch = document.querySelectorAll('#choices:not(.hidden) button:not(.done)');
      if (ch.length) { const i = pick([...ch].map(b => b.textContent)); this.log.push(ch[Math.min(i, ch.length - 1)].textContent); return ch[Math.min(i, ch.length - 1)].click(); }
      const nm = document.querySelector('#nm-ok'); if (nm) return nm.click();
      if (!document.querySelector('#panel.hidden')) return; // 沙盒面板：交给调用方
      U.handleAdvance();
    }, 60);
  },
  stop() { clearInterval(this.timer); this.timer = null; },
};
window.__auto = auto;
