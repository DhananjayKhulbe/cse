/** Small reference implementations with unambiguous, documented conventions. */
export function lcsTable(a: string, b: string): number[][] {
  const t = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) t[i][j] = a[i - 1] === b[j - 1] ? t[i - 1][j - 1] + 1 : Math.max(t[i - 1][j], t[i][j - 1]); return t;
}
export function knapsackTable(w: number[], v: number[], W: number): number[][] {
  const t = Array.from({ length: w.length + 1 }, () => Array(W + 1).fill(0));
  for (let i = 1; i <= w.length; i++) for (let c = 0; c <= W; c++) t[i][c] = Math.max(t[i - 1][c], c >= w[i - 1] ? t[i - 1][c - w[i - 1]] + v[i - 1] : 0); return t;
}
export function prefixFunction(s: string): number[] { const p = Array(s.length).fill(0); for (let i = 1; i < s.length; i++) { let k = p[i - 1]; while (k && s[i] !== s[k]) k = p[k - 1]; if (s[i] === s[k]) k++; p[i] = k; } return p; }
export interface HeapFrame { heap: number[]; note: string; hl: number[] }
/** Binary min-heap insertion trace. */
export function heapPush(h0: number[], x: number): HeapFrame[] {
  const h = [...h0, x]; let i = h.length - 1; const F: HeapFrame[] = [{ heap: [...h], note: `Append ${x} at index ${i}.`, hl: [i] }];
  while (i > 0) { const p = (i - 1) >> 1; if (h[p] <= h[i]) { F.push({ heap: [...h], note: `Parent ${h[p]} ≤ ${h[i]}: heap order holds, stop.`, hl: [i, p] }); break; } [h[p], h[i]] = [h[i], h[p]]; F.push({ heap: [...h], note: `Parent was larger: swap indices ${i} and ${p}.`, hl: [i, p] }); i = p; } return F;
}
/** Remove the minimum: move the last element to the root, sift down toward the smaller child. */
export function heapPop(h0: number[]): HeapFrame[] {
  const h = [...h0]; if (!h.length) return [{ heap: [], note: 'Heap is empty.', hl: [] }]; const top = h[0]; const last = h.pop()!; if (!h.length) return [{ heap: [], note: `Remove ${top}; the heap is now empty.`, hl: [] }]; h[0] = last; let i = 0;
  const F: HeapFrame[] = [{ heap: [...h], note: `Remove the minimum ${top}; move the last element ${last} to the root.`, hl: [0] }];
  for (;;) { const l = 2 * i + 1; if (l >= h.length) break; const c = l + 1 < h.length && h[l + 1] < h[l] ? l + 1 : l; if (h[i] <= h[c]) { F.push({ heap: [...h], note: `${h[i]} ≤ both children: stop.`, hl: [i] }); break; } [h[i], h[c]] = [h[c], h[i]]; F.push({ heap: [...h], note: `Swap with the smaller child, now at index ${i}.`, hl: [i, c] }); i = c; } return F;
}
export interface BstNode { v: number; l?: BstNode; r?: BstNode }
export const bstInsert = (t: BstNode | undefined, v: number): BstNode => (!t ? { v } : v < t.v ? { ...t, l: bstInsert(t.l, v) } : v > t.v ? { ...t, r: bstInsert(t.r, v) } : t);
export const height = (t?: BstNode): number => (t ? 1 + Math.max(height(t.l), height(t.r)) : -1);
const rotR = (t: BstNode): BstNode => ({ ...t.l!, r: { ...t, l: t.l!.r } }); const rotL = (t: BstNode): BstNode => ({ ...t.r!, l: { ...t, r: t.r!.l } });
/** AVL insert; `log` receives a description of each rotation. */
export function avlInsert(t: BstNode | undefined, v: number, log: (s: string, before: BstNode) => void = () => {}): BstNode {
  if (!t) return { v }; if (v === t.v) return t; const n: BstNode = v < t.v ? { ...t, l: avlInsert(t.l, v, log) } : { ...t, r: avlInsert(t.r, v, log) }; const b = height(n.l) - height(n.r);
  if (b > 1) { if (v < n.l!.v) { log(`LL case at ${n.v}: rotate right`, n); return rotR(n); } log(`LR case at ${n.v}: rotate left at ${n.l!.v}, then right at ${n.v}`, n); return rotR({ ...n, l: rotL(n.l!) }); }
  if (b < -1) { if (v > n.r!.v) { log(`RR case at ${n.v}: rotate left`, n); return rotL(n); } log(`RL case at ${n.v}: rotate right at ${n.r!.v}, then left at ${n.v}`, n); return rotL({ ...n, r: rotR(n.r!) }); } return n;
}
export const inorder = (t?: BstNode): number[] => (t ? [...inorder(t.l), t.v, ...inorder(t.r)] : []);
export const preorder = (t?: BstNode): number[] => (t ? [t.v, ...preorder(t.l), ...preorder(t.r)] : []);
export const postorder = (t?: BstNode): number[] => (t ? [...postorder(t.l), ...postorder(t.r), t.v] : []);
export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
export const powmod = (a: number, e: number, m: number): number => { let r = 1n; let b = BigInt(a) % BigInt(m); const M = BigInt(m); for (let k = BigInt(e); k > 0n; k >>= 1n) { if (k & 1n) r = (r * b) % M; b = (b * b) % M; } return Number(r); };
/** Growth trace of a doubling vector. */
export function vectorGrowth(pushes: number, factor = 2): { size: number; cap: number; copies: number; realloc: boolean }[] { let cap = 0; let copies = 0; const out = []; for (let s = 1; s <= pushes; s++) { let realloc = false; if (s > cap) { copies += s - 1; cap = cap ? Math.max(cap + 1, Math.floor(cap * factor)) : 1; realloc = true; } out.push({ size: s, cap, copies, realloc }); } return out; }
export const fenwickLow = (i: number): number => i & -i;

/** Fewest coins for each sum 0..S (Infinity = impossible) and the last coin chosen (first coin in the list on ties). */
export function coinTable(coins: number[], S: number): { best: number[]; last: number[] } {
  const best = Array<number>(S + 1).fill(Infinity); const last = Array<number>(S + 1).fill(0); best[0] = 0;
  for (let s = 1; s <= S; s++) for (const c of coins) if (c <= s && best[s - c] + 1 < best[s]) { best[s] = best[s - c] + 1; last[s] = c; }
  return { best, last };
}
/** Floyd's cycle detection on nodes 0..n-1 where node n-1 points back to `start`. Steps of both pointers in both phases. */
export function floyd(n: number, start: number): { slow: number; fast: number; phase: 1 | 2 }[] {
  const next = (i: number) => (i + 1 < n ? i + 1 : start); const out: { slow: number; fast: number; phase: 1 | 2 }[] = [{ slow: 0, fast: 0, phase: 1 }];
  let s = 0; let f = 0; do { s = next(s); f = next(next(f)); out.push({ slow: s, fast: f, phase: 1 }); } while (s !== f);
  s = 0; out.push({ slow: s, fast: f, phase: 2 }); while (s !== f) { s = next(s); f = next(f); out.push({ slow: s, fast: f, phase: 2 }); } return out;
}
