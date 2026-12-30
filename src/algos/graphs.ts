export interface WEdge { a: string; b: string; w: number }
export interface GraphSpec { nodes: string[]; edges: WEdge[]; directed?: boolean }
export type Adj = Map<string, { to: string; w: number }[]>;
export function adjacency(g: GraphSpec): Adj {
  const m: Adj = new Map(g.nodes.map((n) => [n, []]));
  for (const e of g.edges) { m.get(e.a)!.push({ to: e.b, w: e.w }); if (!g.directed) m.get(e.b)!.push({ to: e.a, w: e.w }); }
  for (const l of m.values()) l.sort((x, y) => (x.to < y.to ? -1 : 1)); return m;
}
export interface DijkstraFrame { line: number; note: string; dist: Record<string, number>; done: string[]; pq: [number, string][]; cur?: string; edge?: [string, string]; parent: Record<string, string> }
/** Lazy-deletion Dijkstra; one frame per queue operation or relaxation. Ties pop in name order. */
export function dijkstraFrames(g: GraphSpec, src: string): DijkstraFrame[] {
  const adj = adjacency(g); const dist: Record<string, number> = Object.fromEntries(g.nodes.map((n) => [n, Infinity])); const parent: Record<string, string> = {}; const done: string[] = [];
  const pq: [number, string][] = [[0, src]]; dist[src] = 0; const F: DijkstraFrame[] = [];
  const snap = (line: number, note: string, x: Partial<DijkstraFrame> = {}) => F.push({ line, note, dist: { ...dist }, done: [...done], pq: pq.map((p) => [...p] as [number, string]), parent: { ...parent }, ...x });
  snap(3, `Start: dist[${src}] = 0, everything else ∞. Push (0, ${src}).`);
  while (pq.length) {
    pq.sort((x, y) => x[0] - y[0] || (x[1] < y[1] ? -1 : 1)); const [d, u] = pq.shift()!;
    if (d > dist[u]) { snap(6, `Pop (${d}, ${u}), but dist[${u}] is already ${dist[u]}. Stale entry: skip.`, { cur: u }); continue; }
    done.push(u); snap(5, `Pop (${d}, ${u}). No remaining path can beat ${d}, so ${u} is settled.`, { cur: u });
    for (const { to, w } of adj.get(u)!) {
      if (done.includes(to)) continue; const nd = d + w;
      if (nd < dist[to]) { const old = dist[to]; dist[to] = nd; parent[to] = u; pq.push([nd, to]); pq.sort((x, y) => x[0] - y[0] || (x[1] < y[1] ? -1 : 1)); snap(9, `Edge ${u}→${to}: ${d} + ${w} = ${nd} < ${old === Infinity ? '∞' : old}. Update dist[${to}] and push.`, { cur: u, edge: [u, to] }); }
      else snap(8, `Edge ${u}→${to}: ${d} + ${w} = ${nd} ≥ ${dist[to]}. No improvement.`, { cur: u, edge: [u, to] });
    }
  }
  snap(12, 'Queue empty: every reachable distance is final.'); return F;
}
/** State after k vertices have been settled and their edges relaxed. */
export function dijkstraAfter(g: GraphSpec, src: string, k: number): { dist: Record<string, number>; done: string[] } {
  const adj = adjacency(g); const dist: Record<string, number> = Object.fromEntries(g.nodes.map((n) => [n, Infinity])); dist[src] = 0; const done: string[] = [];
  while (done.length < k) {
    const u = g.nodes.filter((n) => !done.includes(n) && dist[n] < Infinity).sort((a, b) => dist[a] - dist[b] || (a < b ? -1 : 1))[0]; if (!u) break;
    done.push(u); for (const { to, w } of adj.get(u)!) if (!done.includes(to)) dist[to] = Math.min(dist[to], dist[u] + w);
  }
  return { dist, done };
}
export function bfsOrder(g: GraphSpec, s: string): string[] { const adj = adjacency(g); const q = [s]; const seen = new Set(q); for (let i = 0; i < q.length; i++) for (const { to } of adj.get(q[i])!) if (!seen.has(to)) { seen.add(to); q.push(to); } return q; }
export function dfsOrder(g: GraphSpec, s: string): string[] { const adj = adjacency(g); const out: string[] = []; const go = (u: string) => { if (out.includes(u)) return; out.push(u); for (const { to } of adj.get(u)!) go(to); }; go(s); return out; }

export interface DsuFrame { parent: number[]; size: number[]; note: string; hl: number[] }
export function dsuFrames(n: number, ops: [number, number][], opt: { size: boolean; compress: boolean }): DsuFrame[] {
  const p = Array.from({ length: n }, (_, i) => i); const sz = Array(n).fill(1); const F: DsuFrame[] = [{ parent: [...p], size: [...sz], note: `${n} singleton sets: every element is its own root.`, hl: [] }];
  const find = (x: number): number => { const path = [x]; while (p[path[path.length - 1]] !== path[path.length - 1]) path.push(p[path[path.length - 1]]); const r = path[path.length - 1]; if (opt.compress && path.length > 2) { for (const v of path) p[v] = r; F.push({ parent: [...p], size: [...sz], note: `find(${x}) walked ${path.length - 1} links to root ${r}; path compression points every node on the path straight at ${r}.`, hl: path }); } return r; };
  for (const [a, b] of ops) {
    let ra = find(a); let rb = find(b);
    if (ra === rb) { F.push({ parent: [...p], size: [...sz], note: `union(${a}, ${b}): both have root ${ra}, already connected.`, hl: [a, b] }); continue; }
    if (opt.size && sz[ra] < sz[rb]) [ra, rb] = [rb, ra]; p[rb] = ra; sz[ra] += sz[rb];
    F.push({ parent: [...p], size: [...sz], note: `union(${a}, ${b}): attach root ${rb} under root ${ra}${opt.size ? ' (the larger tree stays on top)' : ''}.`, hl: [ra, rb] });
  }
  return F;
}
export function kruskal(g: GraphSpec): { taken: WEdge[]; steps: { e: WEdge; take: boolean }[]; total: number } {
  const p = new Map(g.nodes.map((n) => [n, n])); const f = (x: string): string => (p.get(x) === x ? x : f(p.get(x)!)); const steps = [...g.edges].sort((a, b) => a.w - b.w || (a.a + a.b < b.a + b.b ? -1 : 1)).map((e) => { const [x, y] = [f(e.a), f(e.b)]; const take = x !== y; if (take) p.set(x, y); return { e, take }; });
  const taken = steps.filter((s) => s.take).map((s) => s.e); return { taken, steps, total: taken.reduce((s, e) => s + e.w, 0) };
}
/** Node layout used by both figures and questions. */
export const HEX_LAYOUT: Record<string, [number, number]> = { A: [40, 90], B: [130, 30], C: [130, 150], D: [230, 30], E: [230, 150], F: [320, 90] };
