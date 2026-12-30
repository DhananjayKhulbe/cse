/** Reference simulations shared by visualizations, question generators and tests. */

// ── caches ──────────────────────────────────────────────────────────────────
export interface CacheConfig { S: number; E: number; B: number; policy?: 'LRU' | 'FIFO' }
export interface CacheLine { valid: boolean; tag: number; used: number; loaded: number }
export interface CacheStep { addr: number; tag: number; set: number; offset: number; hit: boolean; way: number; evicted?: number; sets: CacheLine[][]; kind: 'hit' | 'cold' | 'evict' | 'fill' }
export function simulateCache(cfg: CacheConfig, addrs: number[]): CacheStep[] {
  const { S, E, B } = cfg; let t = 0; const seen = new Set<number>();
  const sets: CacheLine[][] = Array.from({ length: S }, () => Array.from({ length: E }, () => ({ valid: false, tag: 0, used: 0, loaded: 0 })));
  return addrs.map((addr) => {
    t++; const block = Math.floor(addr / B); const set = block % S; const tag = Math.floor(block / S); const offset = addr % B; const lines = sets[set];
    let way = lines.findIndex((l) => l.valid && l.tag === tag); const hit = way >= 0; let evicted: number | undefined; const first = !seen.has(block); seen.add(block);
    if (hit) lines[way].used = t;
    else {
      way = lines.findIndex((l) => !l.valid);
      if (way < 0) { const k = cfg.policy === 'FIFO' ? 'loaded' : 'used'; way = lines.reduce((b, l, i) => (l[k] < lines[b][k] ? i : b), 0); evicted = lines[way].tag; }
      lines[way] = { valid: true, tag, used: t, loaded: t };
    }
    return { addr, tag, set, offset, hit, way, ...(evicted === undefined ? {} : { evicted }), sets: sets.map((s) => s.map((l) => ({ ...l }))), kind: hit ? 'hit' : first ? 'cold' : evicted !== undefined ? 'evict' : 'fill' };
  });
}
export const log2 = (n: number): number => Math.round(Math.log2(n));

// ── virtual memory ──────────────────────────────────────────────────────────
export interface VmConfig { vaBits: number; paBits: number; pageBits: number; tlbSets: number; tlb: { set: number; tag: number; ppn: number; valid: boolean }[]; pt: Record<number, { ppn: number; valid: boolean }> }
export interface VmResult { va: number; vpn: number; vpo: number; tlbi: number; tlbt: number; tlbHit: boolean; fault: boolean; ppn?: number; pa?: number }
export function translate(c: VmConfig, va: number): VmResult {
  const vpo = va % 2 ** c.pageBits; const vpn = Math.floor(va / 2 ** c.pageBits); const tlbi = vpn % c.tlbSets; const tlbt = Math.floor(vpn / c.tlbSets);
  const e = c.tlb.find((x) => x.valid && x.set === tlbi && x.tag === tlbt); const pte = c.pt[vpn]; const ppn = e ? e.ppn : pte?.valid ? pte.ppn : undefined;
  return { va, vpn, vpo, tlbi, tlbt, tlbHit: !!e, fault: ppn === undefined, ...(ppn === undefined ? {} : { ppn, pa: ppn * 2 ** c.pageBits + vpo }) };
}

// ── integers ────────────────────────────────────────────────────────────────
export const toSigned = (u: number, w: number): number => (u >= 2 ** (w - 1) ? u - 2 ** w : u);
export const toUnsigned = (x: number, w: number): number => ((x % 2 ** w) + 2 ** w) % 2 ** w;
export const bin = (u: number, w: number): string => u.toString(2).padStart(w, '0');
export const hex = (u: number, digits = 0): string => '0x' + u.toString(16).padStart(digits, '0');

// ── tiny floats: 1 sign, k exponent, n fraction bits ────────────────────────
export interface FloatParts { sign: number; exp: number; frac: number; kind: 'normalized' | 'denormalized' | 'infinity' | 'nan'; bias: number; E: number; M: number; value: number }
export function decodeFloat(bits: number, k: number, n: number): FloatParts {
  const frac = bits % 2 ** n; const exp = Math.floor(bits / 2 ** n) % 2 ** k; const sign = Math.floor(bits / 2 ** (n + k)) % 2; const bias = 2 ** (k - 1) - 1; const s = sign ? -1 : 1;
  if (exp === 2 ** k - 1) return { sign, exp, frac, kind: frac ? 'nan' : 'infinity', bias, E: NaN, M: NaN, value: frac ? NaN : s * Infinity };
  if (exp === 0) { const E = 1 - bias; const M = frac / 2 ** n; return { sign, exp, frac, kind: 'denormalized', bias, E, M, value: s * M * 2 ** E }; }
  const E = exp - bias; const M = 1 + frac / 2 ** n; return { sign, exp, frac, kind: 'normalized', bias, E, M, value: s * M * 2 ** E };
}

// ── pipeline: classic 5 stages F D E M W ────────────────────────────────────
export interface Instr { text: string; reads: string[]; writes?: string; load?: boolean }
export interface PipeRow { instr: Instr; start: number; cells: string[] }
/** Issue-in-order pipeline. Without forwarding a reader decodes the cycle after the writer's W stage completes (Y86-64 PIPE register file semantics). */
export function simulatePipeline(prog: Instr[], forwarding: boolean): { rows: PipeRow[]; cycles: number; stalls: number } {
  const rows: PipeRow[] = []; let stalls = 0; let fetch = 1; let prevDecodeDone = 0; const lastWrite = new Map<string, { e: number; m: number; w: number; load: boolean }>();
  for (const ins of prog) {
    const f = fetch; let d = Math.max(f + 1, prevDecodeDone + 1); let ready = d;
    for (const r of ins.reads) { const w = lastWrite.get(r); if (!w) continue; ready = Math.max(ready, forwarding ? (w.load ? w.m : w.e) : w.w + 1); }
    const dDone = ready; stalls += dDone - d; const e = dDone + 1; const cells: string[] = [];
    cells.push('F'); for (let c = f + 1; c < d; c++) cells.push('F'); for (let c = d; c < dDone; c++) cells.push('•'); cells.push('D', 'E', 'M', 'W');
    rows.push({ instr: ins, start: f, cells }); if (ins.writes) lastWrite.set(ins.writes, { e, m: e + 1, w: e + 2, load: !!ins.load });
    prevDecodeDone = dDone; fetch = d;
  }
  const lastRow = rows[rows.length - 1]; return { rows, cycles: lastRow ? lastRow.start + lastRow.cells.length - 1 : 0, stalls };
}

// ── implicit free list allocator (sizes in bytes, 16-byte alignment, 8+8 overhead) ─
export interface Block { start: number; size: number; free: boolean; id?: string; payload?: number }
export const blockSize = (payload: number, align = 16, overhead = 8, min = 32): number => Math.max(min, Math.ceil((payload + overhead) / align) * align);
export function allocStep(heap: Block[], op: { kind: 'malloc'; id: string; size: number } | { kind: 'free'; id: string }, fit: 'first' | 'best'): { heap: Block[]; note: string; ok: boolean } {
  const h = heap.map((b) => ({ ...b }));
  if (op.kind === 'malloc') {
    const need = blockSize(op.size); const c = h.map((b, i) => ({ b, i })).filter(({ b }) => b.free && b.size >= need);
    if (!c.length) return { heap: h, note: `malloc(${op.size}) needs a ${need}-byte block; no single free block is big enough, although ${h.filter((b) => b.free).reduce((s, b) => s + b.size, 0)} bytes are free in total.`, ok: false };
    const { b, i } = fit === 'best' ? c.reduce((x, y) => (y.b.size < x.b.size ? y : x)) : c[0]; const rest = b.size - need;
    if (rest >= 32) h.splice(i, 1, { start: b.start, size: need, free: false, id: op.id, payload: op.size }, { start: b.start + need, size: rest, free: true }); else h[i] = { ...b, free: false, id: op.id, payload: op.size };
    return { heap: h, ok: true, note: `malloc(${op.size}) → ${need}-byte block at ${b.start}${rest >= 32 ? `, splitting off ${rest} free bytes` : rest ? `; the ${rest}-byte remainder is too small to split, so it is internal fragmentation` : ''}.` };
  }
  const i = h.findIndex((b) => b.id === op.id && !b.free); if (i < 0) return { heap: h, note: `free(${op.id}): no such live block. In real C this is undefined behavior.`, ok: false };
  h[i] = { start: h[i].start, size: h[i].size, free: true }; let note = `free(${op.id})`; let j = i;
  if (h[j + 1]?.free) { h[j].size += h[j + 1].size; h.splice(j + 1, 1); note += ', coalesce with next'; }
  if (j > 0 && h[j - 1].free) { h[j - 1].size += h[j].size; h.splice(j, 1); j--; note += ', coalesce with previous'; }
  return { heap: h, note: `${note} → ${h[j].size}-byte free block at ${h[j].start}.`, ok: true };
}
