/**
 * Accuracy checks that go beyond structure:
 *   @run            compile and run the question's first code fence; stdout must equal the correct choice
 *   @run: stmts     the same, with `int main(){ stmts }` appended to the fence
 *                   (```asm fences are assembled as function `f`, or under their own labels, and called from stmts)
 *   @run: s => x    compares the output with x instead of the marked answer; without a fence, s alone is run
 *   @calc: expr     evaluate a JS expression; it must equal the first number in the correct choice
 *   @calc: e => v   evaluate e and compare it with v (for answers that are not a plain number)
 *   ```cpp fences   every C++ fence in a lesson must compile, alone or inside main(). Mark deliberate
 *                   fragments or errors with ```cpp frag / ```cpp bad.
 *   # Tests         a ```cpp fence with a main(): compiled with every C++ fence of the lesson that stands alone,
 *                   under AddressSanitizer and UBSan; it must exit 0. Used to run lesson algorithms against brute force.
 * Usage: npm run verify:snippets [lesson id prefixes, e.g. dsa-3. cpp-12.]
 */
import { execFile } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { loadContent } from './lib/load.ts';

const filters = process.argv.slice(2); const c = loadContent(); const dir = join(tmpdir(), `stack-verify-${process.pid}`); mkdirSync(dir, { recursive: true });
const C_HEAD = '#include <stdio.h>\n#include <stddef.h>\n#include <stdlib.h>\n#include <string.h>\n#include <stdint.h>\n#include <limits.h>\n#include <stdbool.h>\n#include <unistd.h>\n#include <math.h>\n#include <errno.h>\n#include <signal.h>\n#include <setjmp.h>\n#include <fcntl.h>\n#include <pthread.h>\n#include <semaphore.h>\n#include <sys/wait.h>\n#include <sys/stat.h>\n#include <sys/mman.h>\n';
const CPP_HEAD = '#include "pre.h"\nusing namespace std;\n';
writeFileSync(join(dir, 'pre.h'), '#include <bits/stdc++.h>\n#include <unistd.h>\n');
const run = (cmd: string, args: string[], timeout = 60_000) => new Promise<{ ok: boolean; out: string; err: string }>((res) => execFile(cmd, args, { cwd: dir, timeout, maxBuffer: 1 << 24 }, (e, out, err) => res({ ok: !e, out, err: err || String(e ?? '') })));
const SANITIZE = ['-g', '-fsanitize=address,undefined', '-fno-sanitize-recover=all', '-D_GLIBCXX_ASSERTIONS'];
// GCC uses a precompiled header only for exactly the same options, so there is one for each combination in use.
mkdirSync(join(dir, 'pre.h.gch')); await Promise.all([[], SANITIZE].map((f, i) => run('g++', ['-std=c++20', ...f, '-O1', '-pthread', '-x', 'c++-header', 'pre.h', '-o', `pre.h.gch/${i}`])));

const fence = (s: string) => /```(\w+)([^\n]*)\n([\s\S]*?)\n```/.exec(s);
const tokens = (s: string) => s.replace(/[`"'“”]/g, '').replace(/\\n/g, ' ').replace(/\band\b|\bthen\b|,/g, ' ').trim().split(/\s+/).join(' ');
const num = (s: string): number | null => { const t = s.replace(/[$`]/g, '').replace(/(\d)[,  ](?=\d{3}\b)/g, '$1').replace(/\\times\s*10\^\{?(-?\d+)\}?/g, 'e$1').replace(/(\d)\s*·\s*10([⁰¹²³⁴-⁹⁻]+)/g, (_, d: string, e: string) => `${d}e${[...e].map((c) => SUP[c]).join('')}`).replace(/−/g, '-').replace(/\s+e/g, 'e'); const m = /-?0x[\da-f_]+|-?0b[01]+|-?\d+(\.\d+)?(e-?\d+)?/i.exec(t); return m ? (m[0].startsWith('-') ? -Number(m[0].slice(1)) : Number(m[0].replace(/_/g, ''))) : null; };
const SUP: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
/** Every number in a text, with superscripts, fractions and powers of ten understood ("3.5·10⁹", "2⁻¹⁰", "1/4"). */
const numbers = (s: string): number[] => { const t = s.replace(/[$`]/g, '').replace(/(\d)[,  ](?=\d{3}\b)/g, '$1').replace(/−/g, '-').replace(/[⁰¹²³⁴-⁹⁻]+/g, (m) => '^' + [...m].map((c) => SUP[c]).join('')); return [...t.matchAll(/(?:(\d+(?:\.\d+)?)\s*[·×*]\s*)?(\d+(?:\.\d+)?)(?:\^(-?\d+))?(?:\/(\d+))?/g)].map((m) => Number(m[1] ?? 1) * Number(m[2]) ** Number(m[3] ?? 1) / Number(m[4] ?? 1)); };
/** With `=> value` the value is checked, not the marked choice: point out choices whose numbers do not contain it. */
const suspicious = (q: { id: string }, right: string, want: string) => { const w = num(want), c = numbers(right); if (w !== null && /^[-−]?[\d.e+x]+$/.test(want) && c.length && ![1, 1e3, 1e6, 1e9, 1024, 100].some((u) => c.some((x) => Math.abs(x * u - Math.abs(w)) <= 0.1 * Math.abs(w) || Math.abs(x - Math.abs(w) * u) <= 0.1 * Math.abs(w) * u))) odd.push(`${q.id}: marked "${right}", computed ${want}`); };
const odd: string[] = [];
const bad: string[] = []; const jobs: (() => Promise<void>)[] = []; const tests: (() => Promise<void>)[] = []; let n = { run: 0, calc: 0, compile: 0, tests: 0 }; let id = 0;
const isC = (l: string) => l === 'c';
/** Library features of C++23 that a program in the course may use. */
const CPP23 = /\bexpected<|views::(zip|enumerate|chunk|adjacent|slide)\b|std::print|\bthis auto\b/;
/** Assemble x86-64 AT&T code (labelled, or anonymous as `f`) and call it from C. */
async function buildAsm(src: string, main: string) {
  const base = `t${id++}`; const labels = [...src.matchAll(/^([A-Za-z_]\w*):/gm)].map((m) => m[1]); const names = labels.length ? labels : ['f'];
  writeFileSync(join(dir, `${base}a.s`), `.text\n${names.map((n) => `.globl ${n}\n`).join('')}${labels.length ? '' : 'f:\n'}${src}\n.section .note.GNU-stack,"",@progbits\n`); writeFileSync(join(dir, `${base}m.c`), `${C_HEAD}${names.map((n) => `long ${n}();`).join('')}\nint main(){ ${main} }\n`);
  const r = await run('gcc', ['-w', '-no-pie', `${base}a.s`, `${base}m.c`, '-o', base]); return r.ok ? run(join(dir, base), [], 10_000) : r;
}
async function build(lang: string, src: string, runIt: boolean, flags: string[] = []) { const base = `t${id++}`; const f = `${base}.${isC(lang) ? 'c' : 'cpp'}`; writeFileSync(join(dir, f), (isC(lang) ? C_HEAD : CPP_HEAD) + src); const std = isC(lang) ? ['gcc', '-std=gnu17'] : ['g++', CPP23.test(src) ? '-std=c++23' : '-std=c++20']; const r = await run(std[0], [std[1], '-w', ...flags, '-O1', '-pthread', ...(runIt ? [f, '-o', base, '-lm'] : ['-fsyntax-only', f])]); if (!r.ok || !runIt) return r; return run(join(dir, base), [], 10_000); }
const firstErr = (e: string) => e.split('\n').find((l) => /error/.test(l))?.slice(0, 170) ?? e.slice(0, 170);

for (const l of c.lessons) {
  if (filters.length && !filters.some((f) => l.id.startsWith(f))) continue;
  for (const v of l.verify) {
    const q = l.questions.find((x) => x.id === v.qid)!; const right = q.choices[q.answer].text;
    if (v.kind === 'calc') {
      n.calc++; const at = v.arg.lastIndexOf(' => '); const [expr, want] = at < 0 ? [v.arg] : [v.arg.slice(0, at).trim(), v.arg.slice(at + 4).trim()];
      if (want !== undefined) suspicious(q, right, want);
      try { const got = Number(vm.runInNewContext(expr, { Math, BigInt, log2: Math.log2, ceil: Math.ceil, floor: Math.floor, min: Math.min, max: Math.max })); const w = num(want ?? right); if (w === null || Math.abs(got - w) > Math.max(1e-9, Math.abs(w) * 0.01)) bad.push(`${q.id}: @calc ${expr} = ${got}, but the answer says "${want ?? right}"`); } catch (e) { bad.push(`${q.id}: @calc failed: ${(e as Error).message}`); }
    } else jobs.push(async () => {
      n.run++; const text = ` ${v.arg}`; const cut = text.lastIndexOf(' => '); const given = (cut < 0 ? text : text.slice(0, cut)).trim(); const alone = given.startsWith('alone '); const arg = alone ? given.slice(6) : given; /* `alone`: ignore the stem's code */ const want = cut < 0 ? right : text.slice(cut + 4).trim(); if (cut >= 0) suspicious(q, right, want);
      const f = (alone ? null : fence(q.stem)) ?? (arg ? ['', q.book === 'sys' ? 'c' : 'cpp', '', ''] : null); if (!f) { bad.push(`${q.id}: @run without a code fence`); return; }
      const src = /\bint main\b/.test(f[3]) ? f[3] : arg ? `${f[3]}\nint main(){ ${arg} }` : `int main(){\n${f[3]}\n}`; const r = f[1] === 'asm' ? await buildAsm(f[3], arg) : await build(f[1], src, true);
      if (!r.ok) bad.push(`${q.id}: @run failed: ${firstErr(r.err)}`); else if (tokens(r.out) !== tokens(want) && !(num(r.out) !== null && num(r.out) === num(want) && f[1] === 'asm')) bad.push(`${q.id}: prints "${tokens(r.out)}", but the answer is "${tokens(want)}"`);
    });
  }
  let k = 0; const alone: string[] = []; let release = () => {}; const allDone = new Promise<void>((r) => { release = r; }); let left = 0;
  const done = () => { if (--left === 0) release(); };
  const FENCE = /```(cpp|c)\b([^\n]*)\n([\s\S]*?)\n```/g; const all = [...l.content.body.matchAll(FENCE)].filter((x) => !/frag|bad/.test(x[2]));
  for (const m of all) {
    const which = k++; const [, lang, , src] = m; left++;
    jobs.push(async () => {
      n.compile++; const keep = () => { if (lang === 'cpp') alone[which] = src; done(); }; const before = all.filter((x) => x.index < m.index && x[1] === lang && !/int main/.test(x[3])).map((x) => x[3]).join('\n');
      const a = await build(lang, src, false); if (a.ok) return keep();
      if (before && (await build(lang, `${before}\n${src}`, false)).ok) return keep();
      const b = await build(lang, `int main(){\n${src}\n}`, false); const ok = b.ok || (before !== '' && (await build(lang, `${before}\nint main(){\n${src}\n}`, false)).ok);
      if (!ok) bad.push(`${l.id}: ${lang === 'c' ? 'C' : 'C++'} fence ${which + 1} does not compile: ${firstErr(/int main/.test(src) || /^\s*(template|struct|class|typedef|\w[\w:<>,&* ]*\()/.test(src) ? a.err : b.err)}`); done();
    });
  }
  if (l.tests) { n.tests++; if (!left) release(); tests.push(async () => { await allDone; const r = await build('cpp', `${alone.filter((x) => x && !/int main/.test(x)).join('\n')}\n${l.tests}`, true, SANITIZE); if (!r.ok) bad.push(`${l.id}: # Tests failed: ${firstErr(r.err) || r.err.slice(0, 200)}`); }); }
}
const drain = (q: (() => Promise<void>)[]) => Promise.all(Array.from({ length: availableParallelism() }, async () => { for (let j = q.pop(); j; j = q.pop()) await j(); }));
await drain(jobs); await drain(tests);
rmSync(dir, { recursive: true, force: true });
for (const o of odd.sort()) console.warn(`check ${o}`);
for (const b of bad.sort()) console.error(`FAIL  ${b}`);
console.log(`verified: ${n.run} programs run, ${n.calc} calculations, ${n.compile} lesson snippets compiled, ${n.tests} lesson test programs; ${bad.length} failure(s)`);
process.exit(bad.length ? 1 : 0);
