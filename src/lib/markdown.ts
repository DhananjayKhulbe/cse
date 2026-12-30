import { Marked } from 'marked';
import katex from 'katex';
import hljs from 'highlight.js/lib/core';
import cpp from 'highlight.js/lib/languages/cpp';
import bash from 'highlight.js/lib/languages/bash';

hljs.registerLanguage('cpp', cpp); hljs.registerLanguage('bash', bash);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** AT&T x86-64 / Y86-64 highlighter (highlight.js only knows Intel syntax). */
export function hlAsm(src: string): string {
  return src.split('\n').map((line) => {
    const m = /^(.*?)(\s*#.*)?$/.exec(line)!; let c = esc(m[1]);
    c = c.replace(/(%\w+)|(\$-?(?:0x[\da-f]+|\d+)|\$[.\w]+)|(^\s*[.\w$]+:)|(^\s*[a-z][\w.]*)/gi, (s, r, i, l, o) => `<span class="${r ? 'asm-reg' : i ? 'asm-imm' : l ? 'asm-label' : o ? 'asm-op' : ''}">${s}</span>`);
    return c + (m[2] ? `<span class="hljs-comment">${esc(m[2])}</span>` : '');
  }).join('\n');
}
export function highlight(src: string, lang = ''): string {
  const l = lang.split(/\s/)[0];
  if (l === 'asm' || l === 's') return hlAsm(src);
  if (l === 'c' || l === 'cpp') return hljs.highlight(src, { language: 'cpp', ignoreIllegals: true }).value;
  if (l === 'bash' || l === 'sh') return hljs.highlight(src, { language: 'bash', ignoreIllegals: true }).value;
  return esc(src);
}
const tex = (s: string, displayMode: boolean) => katex.renderToString(s, { displayMode, throwOnError: false, output: 'html', strict: false });
const marked = new Marked({ gfm: true, breaks: false });
marked.use({
  extensions: [
    { name: 'mathBlock', level: 'block', start: (s) => s.indexOf('$$'), tokenizer: (s) => { const m = /^\$\$([\s\S]+?)\$\$(?:\n|$)/.exec(s); return m ? { type: 'mathBlock', raw: m[0], text: m[1].trim() } : undefined; }, renderer: (t) => tex(t.text, true) },
    { name: 'math', level: 'inline', start: (s) => s.indexOf('$'), tokenizer: (s) => { const d = /^\$\$([\s\S]+?)\$\$/.exec(s); if (d) return { type: 'math', raw: d[0], text: d[1].trim(), display: true }; const m = /^\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\d)/.exec(s); return m ? { type: 'math', raw: m[0], text: m[1], display: false } : undefined; }, renderer: (t) => tex(t.text, !!t.display) },
  ],
  renderer: {
    code: ({ text, lang }) => `<pre tabindex="0"><code>${highlight(text, lang)}</code></pre>\n`,
    table(t) { const row = (cells: { tokens: any[] }[], tag: string) => `<tr>${cells.map((c) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`).join('')}</tr>`; const head = t.header.some((h) => h.text.trim()) ? `<thead>${row(t.header, 'th')}</thead>` : ''; return `<div class="tbl"><table>${head}<tbody>${t.rows.map((r) => row(r, 'td')).join('')}</tbody></table></div>`; },
  },
});
const cache = new Map<string, string>();
/** Render trusted, bundled Markdown to HTML. Never call this on learner-entered text. */
export function md(src: string): string {
  let h = cache.get(src); if (h === undefined) { h = marked.parse(src, { async: false }) as string; if (cache.size > 600) cache.clear(); cache.set(src, h); } return h;
}

export type Block =
  | { kind: 'md'; text: string }
  | { kind: 'fig'; name: string; props: Record<string, unknown> }
  | { kind: 'box'; box: string; title: string; blocks: Block[] };
/** Split a lesson body into Markdown runs, figures and `:::` callouts. */
export function parseBlocks(body: string): Block[] {
  const root: Block[] = []; const stack: Block[][] = [root]; let buf: string[] = []; let fence = false;
  const flush = () => { const t = buf.join('\n').trim(); if (t) stack[stack.length - 1].push({ kind: 'md', text: t }); buf = []; };
  for (const line of body.split('\n')) {
    if (/^```/.test(line)) fence = !fence;
    if (!fence) {
      const f = /^::fig ([\w-]+) (\{.*\})$/.exec(line); if (f) { flush(); stack[stack.length - 1].push({ kind: 'fig', name: f[1], props: JSON.parse(f[2]) }); continue; }
      const o = /^:::(\w+)\s*(.*)$/.exec(line); if (o) { flush(); const b: Block = { kind: 'box', box: o[1], title: o[2], blocks: [] }; stack[stack.length - 1].push(b); stack.push(b.blocks); continue; }
      if (/^:::\s*$/.test(line)) { flush(); if (stack.length > 1) stack.pop(); continue; }
    }
    buf.push(line);
  }
  flush(); return root;
}
/** Plain text for search and previews. */
export const plain = (s: string): string => s.replace(/```\w*[^\n]*\n?/g, ' ').replace(/^::fig .*$/gm, ' ').replace(/^:::\w*/gm, ' ').replace(/[*`#|>]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\s+/g, ' ').trim();
