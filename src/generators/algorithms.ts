import type { Generator } from './core';
import { code, near } from './core';
import { dijkstraAfter, dsuFrames, HEX_LAYOUT, kruskal, type GraphSpec, type WEdge } from '@/algos/graphs';
import { avlInsert, bstInsert, heapPop, inorder, knapsackTable, lcsTable, postorder, powmod, prefixFunction, preorder, vectorGrowth, type BstNode } from '@/algos/classic';
import type { Rng } from '@/lib/rng';

const HEX_EDGES: [string, string][] = [['A', 'B'], ['A', 'C'], ['B', 'C'], ['B', 'D'], ['C', 'E'], ['B', 'E'], ['D', 'E'], ['D', 'F'], ['E', 'F']];
function randomGraph(r: Rng, distinct: boolean): GraphSpec {
  const ws = distinct ? r.shuffle(Array.from({ length: 14 }, (_, i) => i + 1)) : HEX_EDGES.map(() => r.int(1, 9)); const drop = r.int(2, 6);
  return { nodes: ['A', 'B', 'C', 'D', 'E', 'F'], edges: HEX_EDGES.map(([a, b], i): WEdge => ({ a, b, w: ws[i] })).filter((_, i) => i !== drop) };
}
export const graphFig = (g: GraphSpec) => ({ name: 'graph', props: { nodes: g.nodes.map((n) => [n, ...HEX_LAYOUT[n]]), edges: g.edges.map((e) => [e.a, e.b, e.w]), directed: !!g.directed } });
const nest = (t?: BstNode): unknown => (t ? { v: String(t.v), c: t.l || t.r ? [t.l ? nest(t.l) : null, t.r ? nest(t.r) : null] : [] } : null);
const list = (a: (number | string)[]) => code(a.join(', '));

export const algorithmGenerators: Generator[] = [
  {
    id: 'gen-dsa-dijkstra', v: 1, title: "Dijkstra's state after three steps", lesson: 'dsa-15.1', difficulty: 3, type: 'diagram', time: 150, tags: ['dijkstra'],
    make: (r) => {
      const g = randomGraph(r, false); const k = 3; const { dist, done } = dijkstraAfter(g, 'A', k); const show = (d: Record<string, number>) => g.nodes.slice(1).map((n) => `${n}=${d[n] === Infinity ? '∞' : d[n]}`).join(', '); const final = dijkstraAfter(g, 'A', 6).dist; const prev = dijkstraAfter(g, 'A', 2).dist;
      const greedy: Record<string, number> = { ...dist }; for (const n of g.nodes.slice(1)) { const e = g.edges.find((x) => x.a === done[2] && x.b === n); if (e) greedy[n] = e.w; }
      return {
        stem: `Run Dijkstra's algorithm from **A** on this undirected graph, breaking ties alphabetically. After **three** vertices have been settled (A counts as the first) and their edges relaxed, what are the tentative distances?`, right: [show(dist)],
        wrong: [[show(prev), 'This is the state after only two vertices are settled.'], [show(final), 'These are the final distances. After three steps some vertices are still tentative or unreached.'], [show(greedy), 'A relaxation adds the settled vertex\'s distance to the edge weight; it does not store the edge weight alone.'], [show(dijkstraAfter(g, 'A', 4).dist), 'This is one step too far.'], [show(dijkstraAfter(g, 'A', 1).dist), 'Only A has been settled here.']], filler: (i) => [show({ ...dist, F: (dist.F === Infinity ? final.F : dist.F) + i }), 'Recheck which edges have been relaxed.'],
        explanation: `Settling order: ${done.map((n) => `${n} (${dijkstraAfter(g, 'A', 6).dist[n]})`).join(' → ')}.\n\nAfter relaxing the edges out of those three vertices: **${show(dist)}**.\n\nSettled distances (${done.join(', ')}) are final; the rest can still drop.`, hint: 'Each round: settle the unsettled vertex with the smallest tentative distance, then relax its edges.', diagram: graphFig(g), params: { edges: g.edges, dist: Object.fromEntries(Object.entries(dist).map(([a, b]) => [a, b === Infinity ? null : b])), done },
      };
    },
  },
  {
    id: 'gen-dsa-mst', v: 1, title: 'Weight of the minimum spanning tree', lesson: 'dsa-16.1', difficulty: 2, type: 'diagram', time: 110, tags: ['mst'],
    make: (r) => {
      const g = randomGraph(r, true); const k = kruskal(g); const small = [...g.edges].sort((a, b) => a.w - b.w).slice(0, 5).reduce((s, e) => s + e.w, 0); const spt = (() => { const d = dijkstraAfter(g, 'A', 6).dist; let t = 0; for (const n of g.nodes.slice(1)) t += Math.min(...g.edges.filter((e) => (e.a === n && d[e.b] + e.w === d[n]) || (e.b === n && d[e.a] + e.w === d[n])).map((e) => e.w)); return t; })(); const rej = k.steps.find((s) => !s.take)!;
      return {
        stem: 'What is the total weight of the minimum spanning tree of this graph?', right: [`${k.total}`],
        wrong: [[`${small}`, 'This adds the five lightest edges, but some of them close a cycle.'], [`${spt}`, 'This is the weight of the shortest-path tree from A, which optimizes a different thing.'], [`${k.total + rej.e.w}`, 'This includes an edge that closes a cycle. A tree on 6 vertices has exactly 5 edges.']], filler: near(k.total),
        explanation: `Kruskal considers edges by weight:\n\n${k.steps.map((s) => `* ${s.e.a}–${s.e.b} (${s.e.w}): ${s.take ? '**take**' : 'skip, closes a cycle'}`).join('\n')}\n\nTotal = ${k.taken.map((e) => e.w).join(' + ')} = **${k.total}**.`, diagram: graphFig(g), params: { edges: g.edges, total: k.total },
      };
    },
  },
  {
    id: 'gen-dsa-master', v: 1, title: 'Solve a divide-and-conquer recurrence', lesson: 'dsa-1.4', difficulty: 3, type: 'complexity', time: 90, tags: ['master-theorem', 'recurrences'],
    make: (r) => {
      const b = r.pick([2, 3, 4]); const e = r.int(1, 2); const cs = r.pick([-1, 0, 1]); const a = cs === 0 ? b ** e : cs < 0 ? r.pick([1, Math.max(1, b ** e - 1)]) : b ** (e + 1); const n = (p: number) => (p === 0 ? '1' : p === 1 ? 'n' : `n^{${p}}`); const f = n(e); const crit = Math.log(a) / Math.log(b); const critS = Number.isInteger(Math.round(crit * 1e9) / 1e9) ? n(Math.round(crit)) : `n^{\\log_{${b}} ${a}}`; const T = (s: string) => `$\\Theta(${s})$`;
      const ans = cs === 0 ? `${f} \\log n` : cs < 0 ? f : critS;
      return {
        stem: `Solve the recurrence $$T(n) = ${a === 1 ? '' : a}\\,T(n/${b}) + \\Theta(${f}).$$`, right: [T(ans)],
        wrong: [[T(cs === 0 ? f : `${f} \\log n`), cs === 0 ? 'Every level costs the same, and there are Θ(log n) levels, so the log factor stays.' : 'The log factor appears only when every level of the recursion tree costs the same.'], [T(cs < 0 ? critS === '1' ? '\\log n' : critS : f), cs < 0 ? 'The leaves are not the dominant cost here: work shrinks geometrically going down.' : cs === 0 ? 'Count the cost over all levels, not only the root.' : 'The root is the cheapest level: work grows geometrically toward the leaves.'], [T(`${critS === '1' ? '' : critS} \\log n`.trim()), 'Compare the per-level costs before adding a log factor.'], [T(n(e + 2)), 'This overestimates the leaf count.']], filler: (k) => [T(n(e + 2 + k)), 'Far larger than the recursion tree allows.'],
        explanation: `Compare $f(n) = ${f}$ with $n^{\\log_{${b}} ${a}}$${Number.isInteger(Math.round(crit * 1e9) / 1e9) ? ` $= ${critS}$` : ` $\\approx n^{${crit.toFixed(2)}}$`}.\n\nCost per level changes by a factor $a/b^{${e}} = ${a}/${b ** e}$: ${cs === 0 ? 'equal at every level, so multiply by the number of levels.' : cs < 0 ? 'shrinking, so the root dominates.' : 'growing, so the leaves dominate.'}\n\n$$T(n) = \\Theta(${ans})$$`, hint: 'How does the total work at depth 1 compare with the work at the root?', params: { a, b, e, case: cs },
      };
    },
  },
  {
    id: 'gen-dsa-binsearch', v: 1, title: 'Trace a binary search', lesson: 'dsa-7.1', difficulty: 2, type: 'trace', time: 90, tags: ['binary-search'],
    make: (r) => {
      const n = r.int(9, 13); let x = r.int(1, 5); const a = Array.from({ length: n }, () => (x += r.int(1, 7))); const t = r.bool(0.7) ? r.pick(a) : r.pick(a) + 1; const probes: number[] = []; let lo = 0; let hi = n; while (lo < hi) { const m = lo + ((hi - lo) >> 1); probes.push(a[m]); if (a[m] < t) lo = m + 1; else hi = m; }
      const closed: number[] = []; { let l = 0; let h = n - 1; while (l <= h) { const m = (l + h) >> 1; closed.push(a[m]); if (a[m] === t) break; if (a[m] < t) l = m + 1; else h = m - 1; } } const upper: number[] = []; { let l = 0; let h = n; while (l < h) { const m = (l + h) >> 1; upper.push(a[m]); if (a[m] <= t) l = m + 1; else h = m; } }
      return {
        stem: `\`a = {${a.join(', ')}}\` and \`t = ${t}\`. Which elements does this loop compare against \`t\`, in order?\n\n\`\`\`cpp\nint lo = 0, hi = a.size();          // half-open [lo, hi)\nwhile (lo < hi) {\n    int mid = lo + (hi - lo) / 2;\n    if (a[mid] < t) lo = mid + 1;\n    else            hi = mid;\n}\n\`\`\``, right: [list(probes)],
        wrong: [[list(closed), 'This is the closed-interval version that stops on equality. This loop never stops early.'], [list(upper), 'This traces the `<=` comparison (upper bound), not `<`.'], [list(probes.slice(0, -1)), 'The loop runs until lo == hi, so one more element is examined.'], [list([...probes].reverse()), 'The order is reversed.']], filler: (k) => [list([...probes.slice(0, -1), a[(k * 3) % n]]), 'Recompute mid at the last step.'],
        explanation: `The loop finds the first index with \`a[i] >= ${t}\`, which is ${lo}. It probes ${probes.length} elements: ${list(probes)}. With a half-open interval there is no early exit on equality; that is what makes it return the *first* match.`, params: { a, t, probes },
      };
    },
  },
  {
    id: 'gen-dsa-heap', v: 1, title: 'Heap array after pop', lesson: 'dsa-12.1', difficulty: 2, type: 'trace', time: 90, tags: ['binary-heap'],
    make: (r) => {
      const n = r.int(7, 10); const v = r.shuffle(Array.from({ length: 30 }, (_, i) => i + 1)).slice(0, n); const h: number[] = []; for (const x of v) { h.push(x); let i = h.length - 1; while (i && h[(i - 1) >> 1] > h[i]) { const p = (i - 1) >> 1; [h[p], h[i]] = [h[i], h[p]]; i = p; } }
      const res = heapPop(h).at(-1)!.heap; const big = (() => { const a = [...h]; const l = a.pop()!; a[0] = l; let i = 0; for (;;) { const c = 2 * i + 1; if (c >= a.length) break; const m = c + 1 < a.length && a[c + 1] > a[c] ? c + 1 : c; if (a[i] <= a[m]) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } return a; })();
      return {
        stem: `A binary **min-heap** is stored in an array (children of \`i\` at \`2i+1\` and \`2i+2\`):\n\n${list(h)}\n\nWhat does the array hold after one \`pop()\`?`, right: [list(res)],
        wrong: [[list(h.slice(1)), 'Shifting everything left destroys the parent–child index relationship and costs O(n).'], [list([h.at(-1)!, ...h.slice(1, -1)]), 'The last element was moved to the root but never sifted down.'], [list([...h.slice(1)].sort((a, b) => a - b)), 'A heap is only partially ordered; pop does not sort the array.'], [list(big), 'This swapped with the larger child, which breaks the heap order at that node.']],
        explanation: `Move the last element (${h.at(-1)}) to the root, then repeatedly swap it with its **smaller** child:\n\n${heapPop(h).map((f) => `* ${f.note} → ${list(f.heap)}`).join('\n')}`, diagram: { name: 'tree', props: { heap: h } }, params: { heap: h, res },
      };
    },
  },
  {
    id: 'gen-dsa-lcs', v: 1, title: 'A cell of the LCS table', lesson: 'dsa-20.3', difficulty: 3, type: 'calc', time: 140, tags: ['lcs'],
    make: (r) => {
      const mk = (n: number) => Array.from({ length: n }, () => r.pick(['A', 'B', 'C', 'D'])).join(''); const a = mk(6); const b = mk(6); const L = lcsTable(a, b)[6][6]; const common = (() => { let m = 0; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { let k = 0; while (i + k < 6 && j + k < 6 && a[i + k] === b[j + k]) k++; m = Math.max(m, k); } return m; })(); const bag = 'ABCD'.split('').reduce((s, c) => s + Math.min(a.split(c).length - 1, b.split(c).length - 1), 0); const pos = a.split('').filter((c, i) => c === b[i]).length;
      return {
        stem: `What is the length of the longest common **subsequence** of ${code(a)} and ${code(b)}?`, right: [`${L}`], wrong: [[`${common}`, 'This is the longest common *substring*; a subsequence may skip characters.'], [`${bag}`, 'This counts shared letters while ignoring their order.'], [`${pos}`, 'This compares only equal positions.']], filler: near(L),
        explanation: (() => { const t = lcsTable(a, b); return `Fill \`L[i][j]\`: on a match take the diagonal + 1, otherwise the larger of up and left.\n\n|   | ∅ | ${b.split('').join(' | ')} |\n|${'---|'.repeat(8)}\n${t.map((row, i) => `| **${i ? a[i - 1] : '∅'}** | ${row.join(' | ')} |`).join('\n')}\n\nThe bottom-right cell is **${L}**.`; })(), params: { a, b, L },
      };
    },
  },
  {
    id: 'gen-dsa-knapsack', v: 1, title: '0/1 knapsack optimum', lesson: 'dsa-20.2', difficulty: 3, type: 'calc', time: 140, tags: ['knapsack'],
    make: (r) => {
      const n = 4; const w = Array.from({ length: n }, () => r.int(2, 6)); const v = w.map((x) => x * r.int(2, 4) + r.int(0, 4)); const W = r.int(8, 11); const best = knapsackTable(w, v, W)[n][W]; const unb = (() => { const t = Array(W + 1).fill(0); for (let c = 1; c <= W; c++) for (let i = 0; i < n; i++) if (w[i] <= c) t[c] = Math.max(t[c], t[c - w[i]] + v[i]); return t[W]; })(); const greedy = (() => { let c = W; let s = 0; for (const i of [0, 1, 2, 3].sort((a, b) => v[b] / w[b] - v[a] / w[a])) if (w[i] <= c) { c -= w[i]; s += v[i]; } return s; })(); const gv = (() => { let c = W; let s = 0; for (const i of [0, 1, 2, 3].sort((a, b) => v[b] - v[a])) if (w[i] <= c) { c -= w[i]; s += v[i]; } return s; })();
      return {
        stem: `Each item can be taken at most once and the capacity is **${W}**. What is the best total value?\n\n| item | weight | value |\n|---|---|---|\n${w.map((x, i) => `| ${i + 1} | ${x} | ${v[i]} |`).join('\n')}`, right: [`${best}`],
        wrong: [[`${unb}`, 'This reuses an item, which is the unbounded version of the problem.'], [`${greedy}`, 'This is what greedy by value/weight ratio gives; it is not optimal for 0/1 knapsack.'], [`${gv}`, 'This is greedy by value.'], [`${v.reduce((a, b) => a + b, 0)}`, 'All items together exceed the capacity.']], filler: near(best),
        explanation: (() => { let s = ''; let m = -1; for (let k = 0; k < 16; k++) { const it = [0, 1, 2, 3].filter((i) => k >> i & 1); const tw = it.reduce((q, i) => q + w[i], 0); const tv = it.reduce((q, i) => q + v[i], 0); if (tw <= W && tv > m) { m = tv; s = `items ${it.map((i) => i + 1).join(', ')} (weight ${tw}, value ${tv})`; } } return `The best feasible subset is ${s}.\n\nThe recurrence \`best[i][c] = max(best[i-1][c], best[i-1][c-w] + v)\` reaches it by considering both choices for every item.`; })(), params: { w, v, W, best },
      };
    },
  },
  {
    id: 'gen-dsa-prefix', v: 1, title: 'Prefix function values', lesson: 'dsa-25.2', difficulty: 3, type: 'trace', time: 120, tags: ['prefix-function'],
    make: (r) => {
      const u = r.pick(['ab', 'aab', 'aba', 'abc']); let s = (u + u + r.pick(['a', 'b', 'c']) + u).slice(0, r.int(7, 9)); if (r.bool()) s = s.slice(0, 4) + r.pick(['a', 'b']) + s.slice(5); const p = prefixFunction(s); const naive = s.split('').map((_, i) => { let k = 0; for (let l = 1; l <= i; l++) if (s.startsWith(s.slice(i - l + 1, i + 1)) && l > k) { k = l; } return k; }); const reset = (() => { const q = Array(s.length).fill(0); for (let i = 1; i < s.length; i++) q[i] = s[i] === s[q[i - 1]] ? q[i - 1] + 1 : s[i] === s[0] ? 1 : 0; return q; })(); const z = s.split('').map((_, i) => { if (!i) return 0; let k = 0; while (i + k < s.length && s[k] === s[i + k]) k++; return k; }); if (JSON.stringify(naive) !== JSON.stringify(p)) throw new Error('prefix function mismatch');
      return {
        stem: `Compute the prefix function (KMP failure function) of ${code(s)}, where \`p[i]\` is the length of the longest **proper** prefix of \`s[0..i]\` that is also its suffix.`, right: [list(p)],
        wrong: [[list(z), 'This is the Z-function: matches starting at i rather than ending at i.'], [list(reset), 'On a mismatch this falls straight back to the start instead of trying p[k−1], missing shorter borders.'], [list(p.map((x, i) => (i ? x + 1 : 1))), 'A proper prefix cannot be the whole string, so p[0] = 0.'], [list([0, ...p.slice(0, -1)]), 'This is shifted by one position (the "next table" convention).']], filler: (k) => [list(p.map((x, i) => (i === p.length - 1 - (k % 4) ? x + 1 : x))), 'One entry is off by one.'],
        explanation: `Extend the previous border when characters match; otherwise fall back through \`k = p[k-1]\`.\n\n| i | ${s.split('').map((_, i) => i).join(' | ')} |\n|${'---|'.repeat(s.length + 1)}\n| s[i] | ${s.split('').join(' | ')} |\n| p[i] | ${p.join(' | ')} |`, params: { s, p },
      };
    },
  },
  {
    id: 'gen-dsa-traversal', v: 1, title: 'Tree traversal order', lesson: 'dsa-10.2', difficulty: 2, type: 'trace', time: 90, tags: ['bst', 'tree-traversal'],
    make: (r) => {
      const vals = r.shuffle([10, 20, 30, 40, 50, 60, 70, 80, 90]).slice(0, 7); let t: BstNode | undefined; for (const v of vals) t = bstInsert(t, v); const which = r.pick(['preorder', 'postorder'] as const); const f = { preorder, postorder }; const other = which === 'preorder' ? 'postorder' : 'preorder';
      return {
        stem: `Insert ${list(vals)} into an empty binary search tree, in that order, with no rebalancing. What is the **${which}** traversal?`, right: [list(f[which](t))],
        wrong: [[list(f[other](t)), `This is the ${other} traversal.`], [list(inorder(t)), 'This is the inorder traversal, which is always sorted for a BST.'], [list(vals), 'This is the insertion order; it usually differs from any traversal.'], [list([...f[which](t)].reverse()), 'The order is reversed.']], filler: (k) => { const a = [...f[which](t)]; const i = k % 6; [a[i], a[i + 1]] = [a[i + 1], a[i]]; return [list(a), 'Two neighbours are swapped.']; },
        explanation: `${which === 'preorder' ? 'Preorder visits node, left subtree, right subtree.' : 'Postorder visits left subtree, right subtree, node.'} Result: ${list(f[which](t))}.`, hint: 'Draw the tree first.', params: { vals, which, tree: nest(t) as object },
      };
    },
  },
  {
    id: 'gen-dsa-avl', v: 1, title: 'Root after AVL insertions', lesson: 'dsa-11.1', difficulty: 3, type: 'trace', time: 130, tags: ['avl-rotations'],
    make: (r) => {
      const vals = r.shuffle([10, 20, 30, 40, 50, 60, 70]).slice(0, 6); let t: BstNode | undefined; let u: BstNode | undefined; const logs: string[] = []; for (const v of vals) { t = avlInsert(t, v, (s) => logs.push(`inserting ${v}: ${s}`)); u = bstInsert(u, v); } const p = list(preorder(t));
      return {
        stem: `Insert ${list(vals)} in order into an empty **AVL tree**. What is the preorder traversal of the result?`, right: [p], wrong: [[list(preorder(u)), 'This is the plain BST with no rotations.'], [list(inorder(t)), 'This is the inorder sequence; it is the same for every BST on these keys.'], [list(postorder(t)), 'This is the postorder traversal.']], filler: (k) => { const a = [...preorder(t)]; const i = k % 5; [a[i], a[i + 1]] = [a[i + 1], a[i]]; return [list(a), 'A rotation was applied at the wrong node.']; },
        explanation: `${logs.length ? `Rotations:\n\n${logs.map((l) => `* ${l}`).join('\n')}` : 'No insertion unbalances the tree, so no rotation is needed.'}\n\nFinal preorder: ${p}.`, diagram: undefined, params: { vals, pre: preorder(t) },
      };
    },
  },
  {
    id: 'gen-dsa-modpow', v: 1, title: 'Modular exponentiation', lesson: 'dsa-27.1', difficulty: 2, type: 'calc', time: 90, tags: ['modular-arithmetic'],
    make: (r) => {
      const m = r.pick([7, 11, 13, 17, 19]); const a = r.int(2, m - 1); const e = r.int(20, 99); const x = powmod(a, e, m);
      return {
        stem: `Compute $${a}^{${e}} \\bmod ${m}$.`, right: [`${x}`], wrong: [[`${powmod(a, e % m, m)}`, `Exponents reduce modulo ${m} − 1 (Fermat), not modulo ${m}.`], [`${(a * e) % m}`, 'This multiplies instead of exponentiating.'], [`${powmod(a, e + 1, m)}`, 'One factor too many.'], [`${powmod(a, e - 1, m)}`, 'One factor too few.']], filler: (k) => [`${(x + k) % m}`, 'Recheck the arithmetic.'],
        explanation: `${m} is prime and does not divide ${a}, so $a^{${m - 1}} \\equiv 1$ (Fermat). Reduce the exponent: ${e} mod ${m - 1} = ${e % (m - 1)}.\n\n$${a}^{${e % (m - 1)}} \\bmod ${m} = ${x}$. In code, binary exponentiation does this in $O(\\log e)$ multiplications.`, hint: `${m} is prime. What does Fermat's little theorem say about the exponent?`, params: { a, e, m, x },
      };
    },
  },
  {
    id: 'gen-dsa-dsu', v: 1, title: 'Union-find parent array', lesson: 'dsa-17.1', difficulty: 3, type: 'trace', time: 120, tags: ['union-find'],
    make: (r) => {
      const n = 7; const ops: [number, number][] = Array.from({ length: 5 }, () => { const a = r.int(0, n - 1); let b = r.int(0, n - 1); if (b === a) b = (a + 1) % n; return [a, b]; }); const end = dsuFrames(n, ops, { size: true, compress: false }).at(-1)!; const naive = dsuFrames(n, ops, { size: false, compress: false }).at(-1)!; const sets = end.parent.filter((p, i) => p === i).length;
      return {
        stem: `Union-find on elements 0–6 uses **union by size** and **no path compression**. On a tie, the root of the *first* argument stays root. After\n\n${ops.map(([a, b]) => code(`unite(${a}, ${b})`)).join(', ')}\n\nwhat is the parent array?`, right: [list(end.parent)],
        wrong: [[list(naive.parent), 'This always hangs the second root under the first, ignoring sizes.'], [list(end.parent.map((_, i) => { let x = i; while (end.parent[x] !== x) x = end.parent[x]; return x; })), 'This is the array after fully compressing every path.'], [list(dsuFrames(n, ops.map(([a, b]) => [b, a]), { size: true, compress: false }).at(-1)!.parent), 'Ties were broken toward the second argument.']], filler: (k) => [list(end.parent.map((p, i) => (i === k % n ? (p + 1) % n : p))), 'One link is wrong.'],
        explanation: `Link roots, never the elements themselves:\n\n${dsuFrames(n, ops, { size: true, compress: false }).slice(1).map((f) => `* ${f.note}`).join('\n')}\n\nFinal parents: ${list(end.parent)}, leaving ${sets} set${sets > 1 ? 's' : ''}.`, params: { ops, parent: end.parent },
      };
    },
  },
  {
    id: 'gen-dsa-doubling', v: 1, title: 'Copies made by a doubling array', lesson: 'dsa-1.5', difficulty: 2, type: 'calc', time: 80, tags: ['amortized-analysis'],
    make: (r) => {
      const n = r.int(10, 70); const g = vectorGrowth(n); const last = g.at(-1)!; const re = g.filter((x) => x.realloc).length;
      return {
        stem: `A dynamic array starts with capacity 0, grows to capacity 1 on the first push, and **doubles** whenever it is full. Over ${n} pushes, how many element copies does reallocation cause in total?`, right: [`${last.copies}`],
        wrong: [[`${last.cap}`, 'This is the final capacity.'], [`${(n * (n - 1)) / 2}`, 'This would be the cost of growing by one slot each time.'], [`${last.cap / 2}`, 'This counts only the last reallocation.'], [`${re}`, 'This is the number of reallocations, not the elements they copy.']], filler: near(last.copies),
        explanation: `Reallocations happen when the size is 1, 2, 4, …, ${last.cap / 2}, copying that many elements each time:\n\n$$1 + 2 + 4 + \\dots + ${last.cap / 2} = ${last.copies}$$\n\nThat is less than $2n = ${2 * n}$, so the amortized cost per push is O(1).`, params: { n, copies: last.copies },
      };
    },
  },
  {
    id: 'gen-dsa-fenwick', v: 1, title: 'Which Fenwick nodes are visited?', lesson: 'dsa-24.1', difficulty: 3, type: 'trace', time: 90, tags: ['fenwick-tree'],
    make: (r) => {
      const n = 32; const i = r.int(9, 31); const q = r.bool(); const down: number[] = []; for (let x = i; x > 0; x -= x & -x) down.push(x); const up: number[] = []; for (let x = i; x <= n; x += x & -x) up.push(x); const half: number[] = []; for (let x = i; x > 0; x >>= 1) half.push(x); const right = q ? down : up;
      return {
        stem: `A 1-indexed Fenwick tree has size ${n}. Which tree cells does ${q ? `the prefix query \`sum(${i})\` read` : `the point update \`add(${i}, x)\` modify`}?`, right: [list(right)], wrong: [[list(q ? up : down), `These are the cells of the opposite operation: ${q ? 'updates add' : 'queries subtract'} the lowest set bit.`], [list(half), 'Halving the index is how a heap or segment tree moves to its parent.'], [list(Array.from({ length: Math.min(4, i) }, (_, k) => i - k)), 'Moving one index at a time would be a linear scan.']], filler: (k) => [list(right.map((x, j) => (j === right.length - 1 ? x + k : x))), 'The last index is wrong.'],
        explanation: `${i} = ${i.toString(2)} in binary. ${q ? 'A query removes' : 'An update adds'} the lowest set bit \`i & -i\` each step: ${right.map((x) => `${x} (${x.toString(2)})`).join(' → ')}.`, params: { i, q, right },
      };
    },
  },
];
