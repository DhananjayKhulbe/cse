/** Every generator is checked against a second implementation written for this test, not against the app's own code. */
import { describe, expect, it } from 'vitest';
import { GENERATORS, generate } from '@/generators';
import { conceptById, lessonById } from '@/content';

const SEEDS = 400;
const loc = (id: string) => ({ id, book: id.slice(0, 3) as 'sys', chapter: 'c', section: 's' });
const make = (id: string, seed: number) => generate(id, seed, loc(GENERATORS.find((g) => g.id === id)!.lesson))!;
const num = (s: string) => { const h = /0x[0-9a-f]+/i.exec(s); return h ? parseInt(h[0], 16) : Number(/-?\d+(\.\d+)?/.exec(s.replace(/−/g, '-').replace(/,/g, ''))![0]); };
const nums = (s: string) => s.replace(/`/g, '').split(',').map((x) => Number(x.trim()));
const SIZE: Record<string, number> = { char: 1, short: 2, int: 4, float: 4, long: 8, double: 8, 'char *': 8 };
const sizeOf = (t: string) => SIZE[t] ?? 8;

/** Brute-force reference answers. Each returns what the right choice should say. */
const REF: Record<string, (p: any, stem: string) => { value: unknown; read: (s: string) => unknown }> = {
  'gen-sys-cache-misses': (p) => {
    const sets: number[][] = Array.from({ length: p.S }, () => []); let miss = 0;
    for (const a of p.addrs) { const b = Math.floor(a / p.B); const s = sets[b % p.S]; const i = s.indexOf(b); if (i < 0) { miss++; if (s.length === p.E) s.shift(); } else s.splice(i, 1); s.push(b); }
    return { value: miss, read: num };
  },
  'gen-sys-cache-fields': (p, stem) => { const m = /\*\*(\d+)( KB|-byte)\*\*/.exec(stem)!; const B = 2 ** p.b; const S = (+m[1] * (m[2] === ' KB' ? 1024 : 1)) / (B * p.E); return { value: Math.floor(p.addr / B) % S, read: num }; },
  'gen-sys-vpn': (p) => ({ value: [Math.floor(p.va / 2 ** p.p), p.va % 2 ** p.p].join(), read: (s) => [...s.matchAll(/0x[0-9a-f]+/g)].map((m) => parseInt(m[0])).join() }),
  'gen-sys-translate': (p, stem) => {
    const [tlbT, ptT] = stem.split('**Page table'); const rows = (t: string) => [...t.matchAll(/^\| (.+) \|$/gm)].map((m) => m[1].split(' | ')).filter((r) => /^(0x|\d)/.test(r[0]));
    const vpn = p.va >> 6; const off = p.va & 63; const tlb = rows(tlbT).find((r) => +r[0] === vpn % 4 && r[3] === '1' && parseInt(r[1]) === vpn >> 2); const pt = rows(ptT).find((r) => parseInt(r[0]) === vpn);
    const v = tlb ? `hit ${(parseInt(tlb[2]) << 6) | off}` : pt && pt[2] === '1' ? `miss ${(parseInt(pt[1]) << 6) | off}` : 'fault';
    return { value: v, read: (s) => (/fault/.test(s) ? 'fault' : `${/hit/.test(s) ? 'hit' : 'miss'} ${num(s)}`) };
  },
  'gen-sys-twos': (p) => ({ value: p.w === 8 ? new Int8Array([p.u])[0] : p.u >= 2 ** (p.w - 1) ? p.u - 2 ** p.w : p.u, read: num }),
  'gen-sys-add': (p) => ({ value: new Int8Array([p.x + p.y])[0], read: num }),
  'gen-sys-float': (p) => {
    const bits = p.bits.toString(2).padStart(1 + p.k + p.n, '0'); const e = parseInt(bits.slice(1, 1 + p.k), 2); const f = parseInt(bits.slice(1 + p.k), 2) / 2 ** p.n; const bias = 2 ** (p.k - 1) - 1; const s = bits[0] === '1' ? -1 : 1;
    const v = e === 2 ** p.k - 1 ? (f ? NaN : s * Infinity) : e ? s * (1 + f) * 2 ** (e - bias) : s * f * 2 ** (1 - bias);
    return { value: Number.isNaN(v) ? 'NaN' : v, read: (t) => { if (/NaN/.test(t)) return 'NaN'; const sg = /[−-]\s*(\\|\d|∞)/.test(t.replace(/\{[^}]*\}/g, '')) || /^\$?[−-]/.test(t.replace(/^`/, '')) ? -1 : 1; if (/infty|∞/.test(t)) return sg * Infinity; const fr = /frac\{(\d+)\}\{(\d+)\}/.exec(t); const pw = /2\^\{?(-?\d+)/.exec(t.replace(/−/g, '-')); const base = fr ? +fr[1] / +fr[2] : Math.abs(num(t)); return sg * base * (pw ? 2 ** +pw[1] : 1); } };
  },
  'gen-sys-endian': (p) => { const d = new DataView(new Uint8Array(p.bytes).buffer); return { value: d.getUint32(0, p.little), read: num }; },
  'gen-sys-pipeline': (p) => {
    // Cycle-by-cycle simulation: each instruction advances one stage per cycle unless the hazard rule holds it in D.
    const ins = (p.prog as string[]).map((t) => {
      const [op, ...rest] = t.split(' '); const a = rest.join(' '); const regs = a.match(/%\w+/g) ?? []; const load = op === 'mrmovq'; const imm = /^\$/.test(a);
      const dst = op === 'rmmovq' ? undefined : regs[regs.length - 1]; const reads = op === 'irmovq' ? [] : load ? regs.slice(0, 1) : op === 'rrmovq' ? regs.slice(0, 1) : imm ? regs.slice(-1) : regs; return { load, dst, reads };
    });
    const st = ins.map(() => -1); let cycle = 0; let next = 0; // stages 0..4 = F D E M W, 5 = retired
    while (st[st.length - 1] !== 5) {
      cycle++; const before = [...st];
      for (let i = 0; i < ins.length; i++) {
        if (before[i] === -1) { if (i === next && (i === 0 || st[i - 1] >= 1)) { st[i] = 0; next++; } continue; }
        if (before[i] >= 5) continue;
        if (before[i] === 0) { if (st[i - 1] === undefined || st[i - 1] >= 2) st[i] = 1; continue; }
        if (before[i] === 1) {
          const blocked = ins[i].reads.some((r) => { for (let j = i - 1; j >= 0; j--) if (ins[j].dst === r) return p.fwd ? ins[j].load && before[j] === 2 : before[j] <= 4; return false; });
          if (!blocked) st[i] = 2; continue;
        }
        st[i]++;
      }
    }
    return { value: cycle - 1, read: num };
  },
  'gen-sys-struct': (p) => { let o = 0; let al = 1; for (const t of p.types) { const z = sizeOf(t); while (o % z) o++; o += z; al = Math.max(al, z); } while (o % al) o++; return { value: o, read: num }; },
  'gen-sys-amdahl': (p) => ({ value: (1 / (1 - p.a + p.a / p.k)).toFixed(2), read: (s) => num(s).toFixed(2) }),
  'gen-sys-amat': (p) => ({ value: Math.round(100 * (p.h1 + (p.m1 / 100) * (p.h2 + (p.m2 / 100) * p.mem))), read: (s) => Math.round(100 * num(s)) }),
  'gen-sys-block': (p) => { let b = 32; while (b < p.n + 8) b += 16; return { value: b, read: num }; },
  'gen-sys-leaq': (_p, stem) => {
    const asm = /```asm\n([\s\S]*?)```/.exec(stem)![1]; const run = (x: number) => { let rax = 0; for (const l of asm.trim().split('\n')) { const q = /leaq (-?\d*)\((%\w+)?,?(%\w+)?,?(\d)?\), %rax/.exec(l); const v = (r?: string) => (r === '%rdi' ? x : r === '%rax' ? rax : 0); if (q) rax = Number(q[1] || 0) + v(q[2]) + v(q[3]) * Number(q[4] ?? 1); const s = /salq \$(\d+)/.exec(l); if (s) rax *= 2 ** +s[1]; const ad = /addq (\$-?\d+|%rdi), %rax/.exec(l); if (ad) rax += ad[1] === '%rdi' ? x : Number(ad[1].slice(1)); const sb = /subq %rdi, %rax/.exec(l); if (sb) rax -= x; } return rax; };
    return { value: [run(0), run(1), run(17)].join(), read: (s) => { const f = new Function('x', `return ${s.replace(/`/g, '').replace(/−/g, '-')}`); return [f(0), f(1), f(17)].join(); } };
  },
  'gen-sys-disk': (p) => { const rot = 60_000 / p.rpm; return { value: (p.seek + rot / 2 + rot / p.spt).toFixed(2), read: (s) => num(s).toFixed(2) }; },
  'gen-sys-shift': (p) => { const b = p.u.toString(2).padStart(8, '0'); return { value: ((p.ar ? b[0] : '0').repeat(p.k) + b).slice(0, 8), read: (s) => s.replace(/`/g, '') }; },
  'gen-dsa-dijkstra': (p) => {
    const D: Record<string, number> = { A: 0 }; const done = new Set<string>();
    for (let k = 0; k < 3; k++) { const u = Object.keys(D).filter((v) => !done.has(v)).sort((a, b) => D[a] - D[b] || a.localeCompare(b))[0]; done.add(u); for (const e of p.edges) for (const [x, y] of [[e.a, e.b], [e.b, e.a]]) if (x === u && !(D[y] <= D[u] + e.w)) D[y] = D[u] + e.w; }
    return { value: 'BCDEF'.split('').map((v) => `${v}=${D[v] ?? '∞'}`).join(', '), read: (s) => s };
  },
  'gen-dsa-mst': (p) => { // exhaustive: every 5-edge subset that connects all six vertices
    let best = Infinity; const E = p.edges; for (let m = 0; m < 1 << E.length; m++) { const c = E.filter((_: unknown, i: number) => (m >> i) & 1); if (c.length !== 5) continue; const r = new Set(['A']); for (let k = 0; k < 6; k++) for (const e of c) { if (r.has(e.a)) r.add(e.b); if (r.has(e.b)) r.add(e.a); } if (r.size === 6) best = Math.min(best, c.reduce((s: number, e: any) => s + e.w, 0)); } return { value: best, read: num };
  },
  'gen-dsa-master': (p) => { // compare measured growth of the unrolled recurrence with the claimed closed form
    const L = p.e as number; const T = (d: number): number => { let t = 1; for (let i = 1; i <= d; i++) t = p.a * t + (p.b ** i) ** L; return t; };
    return { value: true, read: (s) => { const inner = s.replace(/[$\s]/g, '').replace(/\\Theta\(/, '').replace(/\)$/, ''); const f = (n: number) => { const lg = /\\log/.test(inner) ? Math.log(n) : 1; const x = inner.replace(/\\,|\\log.*$/g, ''); if (!x || x === '1') return lg; const lb = /n\^\{\\log_\{?(\d+)\}?\{?(\d+)\}?\}/.exec(x); const pw = lb ? Math.log(+lb[2]) / Math.log(+lb[1]) : /n\^\{?([\d.]+)/.exec(x) ? +/n\^\{?([\d.]+)/.exec(x)![1] : 1; return n ** pw * lg; }; const r = (d: number) => T(d) / f(p.b ** d); const q = r(60) / r(30); return q > 0.8 && q < 1.25; } };
  },
  'gen-dsa-binsearch': (p) => { const out: number[] = []; let lo = 0; let hi = p.a.length; while (lo < hi) { const m = Math.floor((lo + hi) / 2); out.push(p.a[m]); if (p.a[m] < p.t) lo = m + 1; else hi = m; } return { value: out.join(), read: (s) => nums(s).join() }; },
  'gen-dsa-heap': (p) => { const h = [...p.heap]; const last = h.pop()!; h[0] = last; let i = 0; for (;;) { const c = [2 * i + 1, 2 * i + 2].filter((j) => j < h.length).sort((a, b) => h[a] - h[b])[0]; if (c === undefined || h[c] >= h[i]) break; [h[i], h[c]] = [h[c], h[i]]; i = c; } return { value: h.join(), read: (s) => nums(s).join() }; },
  'gen-dsa-lcs': (p) => { const subs = (s: string) => { const o = new Set<string>(); for (let m = 0; m < 1 << s.length; m++) o.add([...s].filter((_, i) => (m >> i) & 1).join('')); return o; }; const A = subs(p.a); return { value: Math.max(...[...subs(p.b)].filter((x) => A.has(x)).map((x) => x.length)), read: num }; },
  'gen-dsa-knapsack': (p) => { let best = 0; for (let m = 0; m < 1 << p.w.length; m++) { let w = 0; let v = 0; p.w.forEach((x: number, i: number) => { if ((m >> i) & 1) { w += x; v += p.v[i]; } }); if (w <= p.W) best = Math.max(best, v); } return { value: best, read: num }; },
  'gen-dsa-prefix': (p) => { const s = p.s as string; return { value: [...s].map((_, i) => { const t = s.slice(0, i + 1); let k = t.length - 1; while (k && t.slice(0, k) !== t.slice(-k)) k--; return k; }).join(), read: (x) => nums(x).join() }; },
  'gen-dsa-traversal': (p) => { type N = { v: number; l?: N; r?: N }; let root: N | undefined; for (const v of p.vals) { const n: N = { v }; if (!root) { root = n; continue; } let c = root; for (;;) { const k = v < c.v ? 'l' : 'r'; if (!c[k]) { c[k] = n; break; } c = c[k]!; } } const o: number[] = []; const go = (n?: N) => { if (!n) return; if (p.which === 'preorder') o.push(n.v); go(n.l); if (p.which === 'inorder') o.push(n.v); go(n.r); if (p.which === 'postorder') o.push(n.v); }; go(root); return { value: o.join(), read: (s) => nums(s).join() }; },
  'gen-dsa-avl': (p) => { // rebuild from scratch with an explicit rebalance after each insertion
    type N = { v: number; l: N | null; r: N | null }; const h = (n: N | null): number => (n ? 1 + Math.max(h(n.l), h(n.r)) : 0); const R = (n: N) => { const x = n.l!; n.l = x.r; x.r = n; return x; }; const L = (n: N) => { const x = n.r!; n.r = x.l; x.l = n; return x; };
    const ins = (n: N | null, v: number): N => { if (!n) return { v, l: null, r: null }; if (v < n.v) n.l = ins(n.l, v); else n.r = ins(n.r, v); const b = h(n.l) - h(n.r); if (b > 1) { if (h(n.l!.l) < h(n.l!.r)) n.l = L(n.l!); return R(n); } if (b < -1) { if (h(n.r!.r) < h(n.r!.l)) n.r = R(n.r!); return L(n); } return n; };
    let t: N | null = null; for (const v of p.vals) t = ins(t, v); const o: number[] = []; const go = (n: N | null) => { if (n) { o.push(n.v); go(n.l); go(n.r); } }; go(t); return { value: o.join(), read: (s) => nums(s).join() };
  },
  'gen-dsa-modpow': (p) => { let x = 1; for (let i = 0; i < p.e; i++) x = (x * p.a) % p.m; return { value: x, read: num }; },
  'gen-dsa-dsu': (p) => { const par = Array.from({ length: p.parent.length }, (_, i) => i); const f = (x: number): number => (par[x] === x ? x : f(par[x])); const size = (r: number) => par.filter((_, i) => f(i) === r).length; for (const [a, b] of p.ops) { let x = f(a); let y = f(b); if (x === y) continue; if (size(x) < size(y)) [x, y] = [y, x]; par[y] = x; } return { value: par.join(), read: (s) => nums(s).join() }; },
  'gen-dsa-doubling': (p) => { let cap = 0; let c = 0; for (let s = 0; s < p.n; s++) if (s === cap) { c += s; cap = cap ? cap * 2 : 1; } return { value: c, read: num }; },
  'gen-dsa-fenwick': (p) => { const o: number[] = []; const low = (i: number) => { let k = 1; while (i % (2 * k) === 0) k *= 2; return k; }; for (let i = p.i; p.q ? i > 0 : i <= 32; i += (p.q ? -1 : 1) * low(i)) o.push(i); return { value: o.join(), read: (s) => nums(s).join() }; },
  'gen-cpp-realloc': (p) => { let cap = p.res; let re = 0; for (let s = 0; s < p.n; s++) if (s === cap) { cap = cap ? cap * 2 : 1; re++; } return { value: re, read: num }; },
  'gen-cpp-layout': (p) => { let o = 0; let off = 0; for (const t of p.ty) { const z = sizeOf(t); while (o % z) o++; off = o; o += z; } return { value: off, read: num }; },
  'gen-cpp-unsigned': (p, stem) => { if (!p.cmp) return { value: new Uint32Array([p.a - p.b])[0], read: (t) => (/^-?\d+$/.test(t) ? +t : t) }; const x = +/int x = (-?\d+)/.exec(stem)![1]; const y = +/unsigned y = (\d+)/.exec(stem)![1]; const ux = x >>> 0; const out = /cout << (.+);/.exec(stem)![1]; return { value: out.split(" << ' ' << ").map((e) => { const ev = e.replace(/^\(|\)$/g, ''); if (ev === 'x < y') return +(ux < y); if (ev === 'x + y > 0') return +(((x + y) >>> 0) > 0); if (ev === 'y - x > 0') return +(((y - x) >>> 0) > 0); return `?${e}`; }).join(' '), read: (s) => s.replace(/`/g, '') }; },
  'gen-cpp-pointer': (p, stem) => { if (p.j !== undefined) return { value: [...Array(p.i).keys()].length - p.j, read: (t) => (/0x/.test(t) ? t : num(t)) }; const z = num(/is (\d+) byte/.exec(stem)![1]); return { value: p.base + z * p.i, read: num }; },
};

describe('generators', () => {
  it('has a reference implementation for every generator', () => { expect(GENERATORS.map((g) => g.id).filter((id) => !REF[id])).toEqual([]); });
  it('uses unique ids', () => { expect(new Set(GENERATORS.map((g) => g.id)).size).toBe(GENERATORS.length); });
  for (const g of GENERATORS) {
    it(`${g.id}: ${SEEDS} seeds agree with the reference and are well formed`, () => {
      const stems = new Set<string>();
      for (let s = 1; s <= SEEDS; s++) {
        const q = make(g.id, s * 7919); const ref = REF[g.id]?.(q.params, q.stem); const right = q.choices[q.answer].text;
        if (ref) expect(ref.read(right), `seed ${s * 7919}: ${q.stem}`).toEqual(ref.value);
        expect(q.choices.length, `seed ${s * 7919}`).toBeGreaterThanOrEqual(4);
        expect(new Set(q.choices.map((c) => c.text.replace(/\s/g, ''))).size).toBe(q.choices.length);
        for (const [i, c] of q.choices.entries()) if (i !== q.answer) { expect(c.why.length).toBeGreaterThan(8); if (ref) expect(ref.read(c.text), `distractor equals the answer, seed ${s * 7919}: ${c.text}`).not.toEqual(ref.value); }
        expect(q.explanation).not.toMatch(/NaN|undefined|Infinity/); expect(q.stem).not.toMatch(/NaN|undefined/);
        stems.add(q.stem + JSON.stringify(q.diagram ?? ''));
      }
      expect(stems.size).toBeGreaterThan(8);
    });
  }
  it('is deterministic: the same seed gives the same question', () => { for (const g of GENERATORS) expect(make(g.id, 42)).toEqual(make(g.id, 42)); });
  it('uses concept tags that exist once the lesson has been written', () => {
    for (const g of GENERATORS) if (lessonById.has(g.lesson)) for (const t of g.tags) expect(conceptById.has(t), `${g.id}: ${t}`).toBe(true);
  });
});
