/** Turns user intent ("daily challenge", "exam on chapter 3") into a stored session. */
import { allMetas, chapterById, conceptById, generatorMetas, lessonById, lessons, lessonsOfChapter, metasByLesson, questionMetas } from '@/content';
import type { QuestionMeta } from '@/content/types';
import type { Session } from '@/db/schema';
import type { PlanStep } from '@/db/settings';
import { createSession, masteryOf, statusOf, useStore, type NewSession, type State } from '@/store';
import { dayKey } from '@/lib/util';
import { freshSeed, hashSeed, makeRng, type Rng } from '@/lib/rng';
import { byDifficulty, matches, pickBalanced, pickDue, pickSpread, pickWeakness, type Ctx, type Filter } from './select';
import { mistakeJournal } from './analytics';

export function ctxOf(s: State): Ctx {
  return {
    where: (l) => { const m = lessonById.get(l)!; return { book: m.book, chapter: m.chapter, section: m.section }; },
    status: statusOf(s), bookmarked: new Set([...s.bookmarks.values()].filter((b) => b.type === 'question').map((b) => b.target)), srs: s.srs, mastery: masteryOf(s), now: Date.now(),
  };
}
/** Attach seeds to generator picks. */
const seeded = (qs: QuestionMeta[], rng: Rng) => qs.map((q) => (q.id.startsWith('gen-') ? { qid: q.id, seed: rng.int(1, 0x7fffffff) } : { qid: q.id }));
const start = (o: Omit<NewSession, 'items'>, qs: QuestionMeta[], rng: Rng): Promise<Session> => createSession({ ...o, items: seeded(qs, rng) });
const setup = () => { const s = useStore.getState(); return { s, c: ctxOf(s), rng: makeRng(freshSeed()) }; };

/** Chapters the learner has touched; until then, the first chapter of each book. */
export function reachablePool(s: State): QuestionMeta[] {
  const seen = new Set<string>(); for (const p of s.progress.keys()) { const l = lessonById.get(p); if (l) seen.add(l.chapter); } for (const a of s.attempts) seen.add(a.chapter);
  if (!seen.size) for (const l of lessons) if (l.chapter.endsWith('-1')) seen.add(l.chapter);
  return allMetas.filter((q) => seen.has(lessonById.get(q.lesson)!.chapter));
}

export function startLesson(lessonId: string, count?: number, planStep?: string): Promise<Session> {
  const { c, rng } = setup(); const l = lessonById.get(lessonId)!; const pool = metasByLesson.get(lessonId) ?? []; const written = pool.filter((q) => !q.id.startsWith('gen-')); const gens = pool.filter((q) => q.id.startsWith('gen-'));
  let qs = [...written, ...gens];
  if (count && count < qs.length) qs = pickSpread(qs, count, c, rng, (q) => String(q.difficulty));
  return start({ mode: 'learn', title: l.title, book: l.book, scope: l.id, planStep }, [...qs].sort(byDifficulty), rng);
}
export function startExam(chapterId: string): Promise<Session> {
  const { c, rng } = setup(); const ch = chapterById.get(chapterId)!; const ids = new Set(lessonsOfChapter(chapterId).map((l) => l.id)); const pool = allMetas.filter((q) => ids.has(q.lesson));
  const qs = pickBalanced(pool, Math.min(25, Math.max(10, Math.ceil(pool.length * 0.6))), c, rng); const limit = Math.ceil((qs.reduce((t, q) => t + q.time, 0) * 1.25) / 60) * 60_000;
  return start({ mode: 'exam', title: `Chapter ${ch.number} exam: ${ch.title}`, exam: true, limit, book: ch.book, scope: chapterId }, rng.shuffle(qs), rng);
}
export function startMistakes(limit = 20, qids?: string[], planStep?: string): Promise<Session> {
  const { s, rng } = setup(); const rows = mistakeJournal(s.attempts, s.mistakes).filter((r) => (qids ? qids.includes(r.qid) : !r.resolved));
  // Generated mistakes come back with the same seed, so it is the same question.
  return createSession({ mode: 'mistakes', title: 'Mistakes', planStep, items: rng.shuffle(rows).slice(0, limit).map((r) => ({ qid: r.qid, ...(r.seed === undefined ? {} : { seed: r.seed }) })) });
}
export function startWeakness(count = 12, only?: string[], planStep?: string): Promise<Session> {
  const { c, rng } = setup(); const qs = pickWeakness(allMetas, count, c, rng, only);
  return start({ mode: 'weakness', title: only?.length === 1 ? `Focus: ${conceptById.get(only[0])?.name}` : 'Weakness practice', planStep }, qs, rng);
}
export function startBookmarked(): Promise<Session> {
  const { s, rng } = setup(); const b = [...s.bookmarks.values()].filter((x) => x.type === 'question');
  return createSession({ mode: 'bookmarked', title: 'Bookmarked questions', items: rng.shuffle(b).slice(0, 30).map((x) => ({ qid: x.target, ...(x.seed === undefined ? {} : { seed: x.seed }) })) });
}
export function startReview(count = 20, planStep?: string): Promise<Session> { const { c, rng } = setup(); return start({ mode: 'srs', title: 'Spaced review', planStep }, pickDue(allMetas, count, c, rng), rng); }
export function startMixed(count = 15): Promise<Session> { const { s, c, rng } = setup(); return start({ mode: 'mixed', title: 'Mixed practice' }, rng.shuffle(pickSpread(reachablePool(s), count, c, rng)), rng); }
export function startQuick(count = 5): Promise<Session> { const { s, c, rng } = setup(); return start({ mode: 'practice', title: 'Quick practice' }, pickSpread(reachablePool(s), count, c, rng).sort(byDifficulty), rng); }
/** Ten questions, the same all day on this device: the seed is the date and the session is stored. */
export async function startDaily(): Promise<Session> {
  const s = useStore.getState(); const day = dayKey(); const existing = [...s.sessions.values()].find((x) => x.daily === day); if (existing) return existing;
  const rng = makeRng(hashSeed(`daily|${day}`)); const qs = pickBalanced(reachablePool(s), 10, ctxOf(s), rng, (q) => lessonById.get(q.lesson)!.chapter);
  return start({ mode: 'daily', title: 'Daily challenge', daily: day }, qs, rng);
}
export interface CustomOptions { filter: Filter; count: number; limitMin: number; exam: boolean; order: 'mixed' | 'difficulty' | 'book'; fresh: boolean }
export function customPool(f: Filter, fresh: boolean): QuestionMeta[] { const c = ctxOf(useStore.getState()); return (fresh ? [...questionMetas, ...generatorMetas] : questionMetas).filter((q) => matches(q, f, c)); }
export function startCustom(o: CustomOptions): Promise<Session> {
  const { c, rng } = setup(); const pool = customPool(o.filter, o.fresh); let qs = pickSpread(pool, o.count, c, rng);
  const pos = new Map(allMetas.map((q, i) => [q.id, i])); qs = o.order === 'mixed' ? rng.shuffle(qs) : [...qs].sort(o.order === 'difficulty' ? byDifficulty : (a, b) => pos.get(a.id)! - pos.get(b.id)!);
  return start({ mode: 'custom', title: 'Custom quiz', exam: o.exam, ...(o.limitMin ? { limit: o.limitMin * 60_000 } : {}) }, qs, rng);
}
/** Launch a plan step that is a question set. */
export function startPlanStep(p: PlanStep): Promise<Session> | null {
  switch (p.kind) {
    case 'srs': return startReview(p.count, p.id);
    case 'mistakes': return startMistakes(p.count, p.qids, p.id);
    case 'weakness': return startWeakness(p.count, p.concepts, p.id);
    case 'practice': return startLesson(p.lesson!, p.count, p.id);
    default: return null;
  }
}
