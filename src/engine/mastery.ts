/**
 * Mastery model. Pure and deterministic: (attempts, review cards, content) → scores.
 *
 *   score = 100 × Performance × Coverage × Retention
 *
 * Shown to the learner verbatim on the "How mastery works" page; keep MASTERY in sync with nothing —
 * that page reads its numbers from here.
 */
import type { Attempt, LessonProgress, SrsCard } from '@/db/schema';
import type { QuestionMeta } from '@/content/types';
import { DAY } from '@/lib/util';

export const MASTERY = {
  /** Evidence weight by difficulty: a Challenge question says 2.5× as much as an Easy one. */
  difficultyWeight: [0, 1, 1.25, 1.6, 2, 2.5],
  /** The first tag is what a question is mainly about; other tags count half. */
  secondaryTag: 0.5,
  credit: { firstTry: 1, firstTryHint: 0.6, fixedLaterDay: 0.75, fixedSameDay: 0.6, fixedHint: 0.4, slipped: 0.2, wrong: 0 },
  /** Evidence halves in weight every 60 days, never dropping below a third. */
  halfLifeDays: 60, recencyFloor: 1 / 3,
  /** Coverage target: 7 weighted points, or 60% of what exists for small concepts. */
  targetMax: 7, targetShare: 0.6, targetMin: 1.25,
  /** At most this many variations of one generator count as distinct questions. */
  generatorCap: 3,
  /** Retention factor by number of successful spaced reviews. */
  retention: [0.8, 0.9, 1],
  levels: [
    { id: 'learning', name: 'Learning', min: 0 },
    { id: 'developing', name: 'Developing', min: 40 },
    { id: 'proficient', name: 'Proficient', min: 65 },
    { id: 'mastered', name: 'Mastered', min: 85 },
  ],
} as const;

export type Level = 'unseen' | 'learning' | 'developing' | 'proficient' | 'mastered';
export const LEVELS: Level[] = ['unseen', 'learning', 'developing', 'proficient', 'mastered'];
export const LEVEL_NAMES: Record<Level, string> = { unseen: 'Unseen', learning: 'Learning', developing: 'Developing', proficient: 'Proficient', mastered: 'Mastered' };

export interface ConceptScore {
  id: string; score: number; level: Level;
  performance: number; coverage: number; retention: number;
  /** Distinct questions attempted / available. */
  distinct: number; available: number; attempts: number; correct: number; lastSeen: number; recentMisses: number; wins: number;
}

export const unitKey = (a: { qid: string; seed?: number }): string => (a.seed === undefined ? a.qid : `${a.qid}#${a.seed}`);
const isGen = (id: string) => id.startsWith('gen-');

/** Credit in [0,1] for one distinct question given its attempts in time order. */
export function unitCredit(as: Attempt[]): number {
  const c = MASTERY.credit; const first = as[0]; const last = as[as.length - 1];
  if (!last.correct) return first.correct ? c.slipped : c.wrong;
  if (as.every((a) => a.correct)) return first.hint ? c.firstTryHint : c.firstTry;
  if (last.hint) return c.fixedHint;
  const lastWrong = as.findLast((a) => !a.correct)!;
  return last.day > lastWrong.day ? c.fixedLaterDay : c.fixedSameDay;
}

export function levelOf(score: number, attempts: number): Level {
  if (!attempts) return 'unseen';
  let l: Level = 'learning';
  for (const x of MASTERY.levels) if (score >= x.min) l = x.id;
  return l;
}

const tagWeight = (tags: string[], c: string) => (tags[0] === c ? 1 : MASTERY.secondaryTag);

/** Coverage target per concept, from the questions that exist. */
export function coverageTargets(metas: QuestionMeta[]): Map<string, { target: number; available: number }> {
  const m = new Map<string, { w: number; n: number }>();
  for (const q of metas) for (const t of q.tags) {
    const e = m.get(t) ?? { w: 0, n: 0 }; const k = isGen(q.id) ? MASTERY.generatorCap : 1;
    e.w += MASTERY.difficultyWeight[q.difficulty] * tagWeight(q.tags, t) * k; e.n += isGen(q.id) ? 0 : 1; m.set(t, e);
  }
  return new Map([...m].map(([t, e]) => [t, { target: Math.max(MASTERY.targetMin, Math.min(MASTERY.targetMax, MASTERY.targetShare * e.w)), available: e.n }]));
}

export function computeMastery(attempts: Attempt[], srs: Map<string, SrsCard>, conceptIds: string[], metas: QuestionMeta[], now = Date.now()): Map<string, ConceptScore> {
  const targets = coverageTargets(metas);
  // concept → unit → attempts (time-ordered)
  const units = new Map<string, Map<string, Attempt[]>>();
  const sorted = isSorted(attempts) ? attempts : [...attempts].sort((a, b) => a.ts - b.ts);
  for (const a of sorted) for (const t of a.tags) {
    let u = units.get(t); if (!u) units.set(t, (u = new Map()));
    const k = unitKey(a); const g = u.get(k); if (g) g.push(a); else u.set(k, [a]);
  }
  const out = new Map<string, ConceptScore>();
  for (const id of conceptIds) {
    const u = units.get(id); const wins = srs.get(`c:${id}`)?.wins ?? 0;
    const retention = MASTERY.retention[Math.min(wins, MASTERY.retention.length - 1)];
    const { target, available } = targets.get(id) ?? { target: MASTERY.targetMin, available: 0 };
    if (!u) { out.set(id, { id, score: 0, level: 'unseen', performance: 0, coverage: 0, retention, distinct: 0, available, attempts: 0, correct: 0, lastSeen: 0, recentMisses: 0, wins }); continue; }
    // Only the most recent variations of each generator count.
    const perGen = new Map<string, number>(); const list = [...u.values()].sort((a, b) => b[b.length - 1].ts - a[a.length - 1].ts);
    let num = 0; let den = 0; let ev = 0; let n = 0; let correct = 0; let lastSeen = 0; let recentMisses = 0; let distinct = 0;
    for (const as of list) {
      const last = as[as.length - 1];
      n += as.length; correct += as.filter((a) => a.correct).length; lastSeen = Math.max(lastSeen, last.ts);
      if (!last.correct && now - last.ts < 14 * DAY) recentMisses++;
      if (isGen(last.qid)) { const c = perGen.get(last.qid) ?? 0; if (c >= MASTERY.generatorCap) continue; perGen.set(last.qid, c + 1); }
      distinct++;
      const w = MASTERY.difficultyWeight[last.difficulty] * tagWeight(last.tags, id);
      const rec = Math.max(MASTERY.recencyFloor, 0.5 ** (Math.max(0, now - last.ts) / DAY / MASTERY.halfLifeDays));
      const cr = unitCredit(as);
      num += w * rec * cr; den += w * rec; if (cr > 0) ev += w;
    }
    const performance = den ? num / den : 0; const coverage = Math.min(1, ev / target);
    const score = 100 * performance * coverage * retention;
    out.set(id, { id, score, level: levelOf(score, n), performance, coverage, retention, distinct, available, attempts: n, correct, lastSeen, recentMisses, wins });
  }
  return out;
}
const isSorted = (a: Attempt[]) => { for (let i = 1; i < a.length; i++) if (a[i].ts < a[i - 1].ts) return false; return true; };

export const meanMastery = (ids: string[], m: Map<string, ConceptScore>): number => (ids.length ? ids.reduce((s, i) => s + (m.get(i)?.score ?? 0), 0) / ids.length : 0);

/** Questions that must be attempted for a lesson to count as complete. */
export const COMPLETION_QUESTIONS = 10;
/** Completion of one lesson in [0,1]: 40% reading, 60% practice. Says nothing about how well it went. */
export function lessonCompletion(p: LessonProgress | undefined, attempted: number, total: number): number {
  const read = p?.done ? 1 : 0; const need = Math.min(COMPLETION_QUESTIONS, total);
  return need ? 0.4 * read + 0.6 * Math.min(1, attempted / need) : read;
}
