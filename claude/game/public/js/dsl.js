// 剧本解析：把贴近 ChatGPT 剧本格式的文本，解析成节点树。格式说明见 docs/剧本格式.md
// 行类型：
//   # ch1 章名           章
//   ## SC01 场景名        场景（可作为 @goto 目标）
//   @指令 参数            引擎指令
//   【……】               演出说明（显示成旁白小字；@ 指令负责真正的效果）
//   角色：台词 / 角色（内心）：台词
//   其他                  旁白
// 块：@choice / @investigate / @chat / @advise / @free（块写法）到 @end；选项以「* 」开头；@if 条件 / @else / @endif

const BLOCK_OPEN = new Set(['choice', 'investigate', 'chat']);

export function parseScript(src, file = '') {
  const lines = src.replace(/\r/g, '').split('\n').map((t, i) => ({ t: t.trim(), n: i + 1 }))
    .filter(l => l.t && !l.t.startsWith('//') && !l.t.startsWith('>'));
  let i = 0;
  const err = (l, m) => { throw new Error(`${file}:${l.n} ${m} → ${l.t}`); };

  function parseLine(l) {
    const t = l.t;
    if (t.startsWith('## ')) { const [label, ...rest] = t.slice(3).split(/\s+/); return { op: 'scene', label, title: rest.join(' '), n: l.n }; }
    if (t.startsWith('# ')) { const [id, ...rest] = t.slice(2).split(/\s+/); return { op: 'chapter', id, title: rest.join(' '), n: l.n }; }
    if (t.startsWith('@')) {
      const m = t.match(/^@(\S+)\s*(.*)$/);
      return { op: m[1], args: m[2], n: l.n };
    }
    if (/^【.*】$/.test(t)) return { op: 'stage', text: t.slice(1, -1), n: l.n };
    const m = t.match(/^([^：:「」【】\s]{1,12}?)(?:（([^）]{1,6})）)?[：:](.*)$/);
    if (m) return { op: 'say', who: m[1], tag: m[2] || '', text: m[3].trim(), n: l.n };
    return { op: 'narr', text: t, n: l.n };
  }

  // 解析直到遇到 stop 中的某一种行（不消费它）
  function block(stop) {
    const out = [];
    while (i < lines.length) {
      const l = lines[i], t = l.t;
      if (stop(t)) return out;
      i++;
      if (t.startsWith('@')) {
        const node = parseLine(l);
        // @free 不带「|」时是块写法：* 快捷句 → 写好的下文；@advise 永远是块
        if (BLOCK_OPEN.has(node.op) || node.op === 'advise' || (node.op === 'free' && !node.args.includes('|'))) {
          node.options = []; node.body = [];
          if (node.op === 'chat') {
            node.body = block(x => x === '@end');
          } else {
            while (i < lines.length && lines[i].t.startsWith('* ')) {
              const head = lines[i].t.slice(2); i++;
              const mm = head.match(/^(.*?)\s*(?:=>\s*(.+))?$/);
              const opt = { text: mm[1].trim(), set: mm[2] ? mm[2].trim() : '', body: block(x => x.startsWith('* ') || x === '@end') };
              node.options.push(opt);
            }
          }
          if (i >= lines.length || lines[i].t !== '@end') err(l, `@${node.op} 没有对应的 @end`);
          i++;
          out.push(node);
          continue;
        }
        if (node.op === 'if') {
          node.cond = node.args;
          node.then = block(x => x === '@else' || x === '@endif');
          node.else = [];
          if (lines[i] && lines[i].t === '@else') { i++; node.else = block(x => x === '@endif'); }
          if (!lines[i] || lines[i].t !== '@endif') err(l, '@if 没有对应的 @endif');
          i++;
          out.push(node);
          continue;
        }
        out.push(node);
        continue;
      }
      out.push(parseLine(l));
    }
    return out;
  }

  const nodes = block(() => false);
  return nodes;
}

// 把一个文件切成 { 场景标签: 起始下标 }，方便 @goto / 读档
export function indexScenes(nodes) {
  const idx = {};
  nodes.forEach((n, k) => { if (n.op === 'scene' || n.op === 'chapter') idx[n.label || n.id] = k; });
  return idx;
}
