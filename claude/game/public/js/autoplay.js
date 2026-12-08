// 自动试玩（调试用）：控制台 __auto.start() / __auto.stop()
// 剧情选项轮流选（避开「先到这里」这类会退出的）；营业日：先听来访，再轮流用四种行动和神术，然后打烊。
const AVOID = /先到这里|再想想|^返回|算了/;
export const auto = {
  timer: null, log: [], n: 0, tried: {},
  start({ pick = null, say = '你好呀', stopWhen = null } = {}) {
    const { U } = window.__xd;
    U.setSkip(true);
    const sent = new WeakSet();
    const q = s => document.querySelector(s);
    this.timer = setInterval(() => {
      const G = window.__xd.G;
      if (!G || !q('#title-screen.hidden')) return;
      if (stopWhen && stopWhen()) return this.stop();
      if (!U.UI.fast) U.setSkip(true);
      const cf = q('.confirm-ov [data-v="1"]'); if (cf) return cf.click();
      const mo = q('.moment-overlay [data-k="ok"]'); if (mo) return mo.click();
      const ov = q('.ov'); if (ov) return ov.click();
      const pp = q('.paper-ov'); if (pp) return pp.click();
      const mc = q('.member-card'); if (mc) return mc.click();
      const card = q('#card:not(.hidden)'); if (card) return card.click();
      const co = q('.chat-overlay');
      if (co) {
        const input = co.querySelector('input');
        if (input && !input.disabled && !sent.has(co)) { sent.add(co); input.value = say; co.querySelector('.btn.primary').click(); return; }
        if (co.querySelector('.typing')) return;
        const end = co.querySelector('.co-end'); if (end) return end.click();
        return co.click();
      }
      const ch = [...document.querySelectorAll('#choices:not(.hidden) button:not(.done)')];
      if (ch.length) {
        const ok = ch.filter(b => !AVOID.test(b.textContent));
        const list = ok.length ? ok : ch;
        const b = list[pick ? Math.min(pick(list.map(x => x.textContent)), list.length - 1) : this.n++ % list.length];
        this.log.push(b.textContent); return b.click();
      }
      const nm = q('#nm-ok'); if (nm) return nm.click();
      const hub = q('#sheet.biz:not(.action)');
      if (hub) {
        const v = hub.querySelector('.visit:not(.done)'); if (v) return v.click();
        const once = (k, sel) => { const key = G.sim.day + k; if (this.tried[key]) return null; const b = hub.querySelector(sel); if (b) { this.tried[key] = 1; this.log.push('[' + k + ']'); } return b; };
        const sk = once('ult', '.ult-btn.ready') || once('chance', '.k-chance:not(.locked):not([data-off])') || once('perceive', '.k-perceive:not(:disabled)');
        if (sk) return sk.click();
        const acts = [...hub.querySelectorAll('.act:not(:disabled)')];
        if (acts.length) { const b = acts[this.n++ % acts.length]; this.log.push('[' + b.dataset.a + ']'); return b.click(); }
        return hub.querySelector('[data-a="end"]').click();
      }
      const ok = q('#sheet [data-ok], #sheet [data-x], #sheet [data-a="skip"]'); if (ok) return ok.click();
      if (!q('#phone.hidden')) {            // 回私信：发一句，等回复，关手机
        const inp = q('#ph-in'), send = q('#ph-send');
        if (inp && send && !send.disabled && !this.phSent) { this.phSent = Date.now(); inp.value = say; return send.click(); }
        if (!this.phSent || Date.now() - this.phSent > 1500) { this.phSent = 0; return q('#phone-close').click(); }
        return;
      }
      if (q('#sheet') || !q('#panel.hidden')) return;
      U.handleAdvance();
    }, 40);
  },
  stop() { clearInterval(this.timer); this.timer = null; window.__xd.U.setSkip(false); },
};
window.__auto = auto;
