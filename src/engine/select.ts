/** Question selection for every practice mode. Deterministic for a given RNG seed and history. */
import type { Difficulty, QuestionMeta } from '@/content/types';
import type { SrsCard } from '@/db/schema';
import type { Rng } from '@/lib/rng';
import type { QStatus } from './analytics';
import type { ConceptScore } from './mastery';
import { groupBy } from '@/lib/util';
import { isDue } from './srs';

export type StatusFilter = 'unattempted' | 'incorrect' | 'correct' | 'bookmarked' | 'due';
export interface Filter {
  books: string[]; chapters: string[]; sections: string[]; concepts: string[]; difficulties: Difficulty[]; types: string[];
  /** A question passes if it matches any selected status. Empty = no restriction. */
  status: StatusFilter[];
}
export const EMPTY_FILTER: Filter = { books: [], chapters: [], sections: [], concepts: [], difficulties: [], types: [], status: [] };

export interface Ctx {
  where: (lesson: string) => { book: string; chapter: string; section: string };
  status: Map<string, QStatus>;
  bookmarked: Set<string>;
  srs: Map<string, SrsCard>;
  mastery: Map<string, ConceptScore>;
  now: number;
}
const isGen = (q: QuestionMeta) => q.id.startsWith('gen-');

export function matches(q: QuestionMeta, f: Filter, c: Ctx): boolean {
  const w = c.where(q.lesson);
  if (f.books.length && !f.books.includes(w.book)) return false;
  if (f.chapters.length && !f.chapters.includes(w.chapter)) return false;
  if (f.sections.length && !f.sections.includes(w.section)) return false;
  if (f.concepts.length && !q.tags.some((t) => f.concepts.includes(t))) return false;
  if (f.difficulties.length && !f.difficulties.includes(q.difficulty)) return false;
  if (f.types.length && !f.types.includes(q.type)) return false;
  if (f.status.length) {
    const s = c.status.get(q.id);
    const ok = f.status.some((x) => (x === 'unattempted' ? !s || isGen(q) : x === 'incorrect' ? !!s && !s.last : x === 'correct' ? !!s && s.last
      : x === 'bookmarked' ? c.bookmarked.has(q.id) : q.tags.some((t) => { const k = c.srs.get(`c:${t}`); return !!k && isDue(k, c.now); })));
    if (!ok) return false;
  }
  return true;
}

/** Weighted sampling without replacement (exponential-keys method). */
export function sample<T>(items: T[], weight: (t: T) => number, k: number, rng: Rng): T[] {
  return items.map((t) => ({ t, key: Math.max(rng.next(), 1e-12) ** (1 / Math.max(weight(t), 1e-6)) })).sort((a, b) => b.key - a.key).slice(0, k).map((x) => x.t);
}

/** Fresh and previously missed questions are more useful than ones already answered correctly. */
export const freshness = (q: QuestionMeta, c: Ctx): number => {
  if (isGen(q)) return 1.5;
  const s = c.status.get(q.id); if (!s) return 3; if (!s.last) return 2;
  return 0.25 + Math.min(1, (c.now - s.lastTs) / (30 * 86_400_000)) * 0.75;
};

/** Spread picks over groups (sections by default) so one large section can't dominate. */
export function pickSpread(pool: QuestionMeta[], k: number, c: Ctx, rng: Rng, group: (q: QuestionMeta) => string = (q) => c.where(q.lesson).section): QuestionMeta[] {
  const queues = rng.shuffle([...groupBy(pool, group).values()].map((g) => sample(g, (q) => freshness(q, c), g.length, rng)));
  const out: QuestionMeta[] = [];
  for (let i = 0; out.length < k && queues.some((q) => q.length > i); i++) for (const q of queues) if (q[i] && out.length < k) out.push(q[i]);
  return out;
}
export const byDifficulty = (a: QuestionMeta, b: QuestionMeta): number => a.difficulty - b.difficulty;

/** Target difficulty mix for a set of n: bell-shaped around Medium–Hard. */
export function difficultyMix(n: number): Record<Difficulty, number> {
  const p: [Difficulty, number][] = [[1, 0.2], [2, 0.35], [3, 0.3], [4, 0.1], [5, 0.05]];
  const r = Object.fromEntries(p.map(([d, x]) => [d, Math.floor(x * n)])) as Record<Difficulty, number>;
  let left = n - Object.values(r).reduce((a, b) => a + b, 0);
  for (const d of [2, 3, 1, 4, 5] as Difficulty[]) if (left > 0) { r[d]++; left--; }
  return r;
}

/** Exams and daily sets: hit the difficulty mix, spread over `group`, then top up from whatever is left. */
export function pickBalanced(pool: QuestionMeta[], k: number, c: Ctx, rng: Rng, group?: (q: QuestionMeta) => string): QuestionMeta[] {
  const mix = difficultyMix(Math.min(k, pool.length)); const out: QuestionMeta[] = [];
  const g = group ?? ((q: QuestionMeta) => c.where(q.lesson).section);
  const used = new Map<string, number>();
  for (const d of [5, 4, 3, 2, 1] as Difficulty[]) {
    const cand = sample(pool.filter((q) => q.difficulty === d), (q) => freshness(q, c), Infinity, rng);
    for (let i = 0; i < mix[d]; i++) {
      const best = cand.filter((q) => !out.includes(q)).sort((a, b) => (used.get(g(a)) ?? 0) - (used.get(g(b)) ?? 0))[0];
      if (!best) break; out.push(best); used.set(g(best), (used.get(g(best)) ?? 0) + 1);
    }
  }
  if (out.length < k) out.push(...pickSpread(pool.filter((q) => !out.includes(q)), k - out.length, c, rng, g));
  return out.sort(byDifficulty);
}

/** Weakness of a concept: low score, many recent misses. Only concepts with evidence qualify. */
export function weakConcepts(mastery: Map<string, ConceptScore>, minAttempts = 1): (ConceptScore & { weakness: number })[] {
  return [...mastery.values()].filter((m) => m.attempts >= minAttempts && m.level !== 'mastered')
    .map((m) => ({ ...m, weakness: (100 - m.score) * (0.4 + 0.6 * (1 - m.performance)) * (1 + 0.25 * Math.min(4, m.recentMisses)) }))
    .filter((m) => m.performance < 0.9 || m.recentMisses > 0).sort((a, b) => b.weakness - a.weakness);
}
export function pickWeakness(pool: QuestionMeta[], k: number, c: Ctx, rng: Rng, only?: string[]): QuestionMeta[] {
  const weak = only ? only.map((id) => ({ id })) : weakConcepts(c.mastery).slice(0, 6); const out: QuestionMeta[] = [];
  const queues = weak.map((w) => sample(pool.filter((q) => q.tags.includes(w.id)), (q) => freshness(q, c) * (q.tags[0] === w.id ? 2 : 1), Infinity, rng));
  for (let i = 0; out.length < k && queues.some((q) => q.length > i); i++) for (const q of queues) if (q[i] && !out.includes(q[i]) && out.length < k) out.push(q[i]);
  return out;
}

export const dueConcepts = (srs: Map<string, SrsCard>, now: number): SrsCard[] => [...srs.values()].filter((s) => s.id.startsWith('c:') && isDue(s, now)).sort((a, b) => a.due - b.due);
export const dueCards = (srs: Map<string, SrsCard>, now: number): SrsCard[] => [...srs.values()].filter((s) => s.id.startsWith('f:') && isDue(s, now)).sort((a, b) => a.due - b.due);
/** One question per due concept, most overdue first. */
export function pickDue(pool: QuestionMeta[], k: number, c: Ctx, rng: Rng): QuestionMeta[] {
  const out: QuestionMeta[] = []; const covered = new Set<string>();
  for (const card of dueConcepts(c.srs, c.now)) {
    if (out.length >= k) break;
    const id = card.id.slice(2); if (covered.has(id)) continue;
    const [q] = sample(pool.filter((x) => x.tags[0] === id && !out.includes(x)), (x) => freshness(x, c), 1, rng).concat(sample(pool.filter((x) => x.tags.includes(id) && !out.includes(x)), (x) => freshness(x, c), 1, rng));
    if (q) { out.push(q); q.tags.forEach((t) => covered.add(t)); }
  }
  return out;
}
