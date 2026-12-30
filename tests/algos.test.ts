import { describe, expect, it } from 'vitest';
import { coinTable, floyd } from '@/algos/classic';

describe('coin change table', () => {
  it('agrees with exhaustive search', () => {
    for (const coins of [[1, 3, 4], [2, 5], [4, 6, 9], [7]]) {
      const { best, last } = coinTable(coins, 16); let reach = new Set([0]); const slow = Array<number>(17).fill(Infinity); slow[0] = 0;
      for (let k = 1; k <= 16; k++) { reach = new Set([...reach].flatMap((s) => coins.map((c) => s + c)).filter((s) => s <= 16)); for (const s of reach) slow[s] = Math.min(slow[s], k); }
      expect(best).toEqual(slow);
      for (let s = 1; s <= 16; s++) if (best[s] < Infinity) { let n = 0; for (let r = s; r > 0; r -= last[r]) { expect(coins).toContain(last[r]); n++; } expect(n).toBe(best[s]); }
    }
  });
});
describe('two-pointer cycle search', () => {
  it('ends at the start of the cycle for every shape', () => {
    for (let n = 2; n <= 9; n++) for (let st = 0; st < n; st++) { const f = floyd(n, st); const end = f[f.length - 1]; expect([end.slow, end.fast, end.phase]).toEqual([st, st, 2]); expect(f.filter((x) => x.phase === 1).length - 1).toBeLessThanOrEqual(n); }
  });
});
