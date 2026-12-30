/** Pure aggregation over real events. Nothing here invents data: empty input yields empty output. */
import type { Attempt, LessonProgress, MistakeMeta, Session, StudyLog } from '@/db/schema';
import type { BookId } from '@/content/types';
import { addDays, dayKey, daysBetween, groupBy, sum, weekStart } from '@/lib/util';
import { unitKey } from './mastery';

export interface Range { from: string; to: string }
export type RangePreset = 'today' | '7d' | '30d' | '90d' | 'all' | 'custom';
export function presetRange(p: RangePreset, today: string, first: string, custom?: Range): Range {
  if (p === 'today') return { from: today, to: today };
  if (p === '7d') return { from: addDays(today, -6), to: today };
  if (p === '30d') return { from: addDays(today, -29), to: today };
  if (p === '90d') return { from: addDays(today, -89), to: today };
  if (p === 'custom' && custom) return custom.from <= custom.to ? custom : { from: custom.to, to: custom.from };
  return { from: first <= today ? first : today, to: today };
}
export const inRange = (day: string, r: Range): boolean => day >= r.from && day <= r.to;

export interface Tally { n: number; correct: number; ms: number }
export const tally = (as: Attempt[]): Tally => ({ n: as.length, correct: as.filter((a) => a.correct).length, ms: sum(as.map((a) => a.ms)) });

export interface Summary {
  attempts: number; unique: number; correct: number; incorrect: number; accuracy: number | null; firstAccuracy: number | null; repeatAccuracy: number | null;
  recentAccuracy: number | null; avgMs: number | null; studyMs: number;
}
export function summarize(as: Attempt[], logs: StudyLog[]): Summary {
  const t = tally(as); const first = tally(as.filter((a) => a.n === 1)); const rep = tally(as.filter((a) => a.n > 1));
  const recent = tally([...as].sort((a, b) => a.ts - b.ts).slice(-50)); const acc = (x: Tally) => (x.n ? x.correct / x.n : null);
  return {
    attempts: t.n, unique: new Set(as.map((a) => a.qid)).size, correct: t.correct, incorrect: t.n - t.correct, accuracy: acc(t), firstAccuracy: acc(first),
    repeatAccuracy: acc(rep), recentAccuracy: acc(recent), avgMs: t.n ? t.ms / t.n : null, studyMs: sum(logs.map((l) => l.ms)),
  };
}

/** A day counts toward the streak with ≥1 answered question, a finished lesson, or ≥5 minutes of study. */
export const STREAK_MIN_MS = 5 * 60_000;
export function activeDays(as: Attempt[], logs: StudyLog[], lessons: LessonProgress[]): Set<string> {
  const days = new Set(as.map((a) => a.day));
  for (const l of lessons) if (l.done) days.add(dayKey(l.done));
  for (const [d, ls] of groupBy(logs, (l) => l.day)) if (sum(ls.map((l) => l.ms)) >= STREAK_MIN_MS) days.add(d);
  return days;
}
export function streaks(days: Set<string>, today: string): { current: number; longest: number; activeToday: boolean } {
  let current = 0; const activeToday = days.has(today);
  // Today not yet studied does not break the streak until the day is over.
  for (let d = activeToday ? today : addDays(today, -1); days.has(d); d = addDays(d, -1)) current++;
  let longest = 0; let run = 0; let prev = '';
  for (const d of [...days].sort()) { run = prev && daysBetween(prev, d) === 1 ? run + 1 : 1; longest = Math.max(longest, run); prev = d; }
  return { current, longest, activeToday };
}

export interface DayPoint { day: string; label: string; n: number; correct: number; accuracy: number | null; minutes: number; cumulative: number }
/** One point per day (or per week when the range is long), including empty ones. */
export function timeSeries(as: Attempt[], logs: StudyLog[], r: Range, priorUnique = 0): { points: DayPoint[]; unit: 'day' | 'week' } {
  const span = daysBetween(r.from, r.to) + 1; const unit = span > 120 ? 'week' : 'day'; const step = unit === 'week' ? 7 : 1;
  const key = (d: string) => (unit === 'week' ? weekStart(d) : d);
  const A = groupBy(as, (a) => key(a.day)); const L = groupBy(logs, (l) => key(l.day));
  const seen = new Set<string>(); let cumulative = priorUnique; const points: DayPoint[] = [];
  for (let d = key(r.from); d <= r.to; d = addDays(d, step)) {
    const g = A.get(d) ?? []; const t = tally(g);
    for (const a of g) if (a.correct && !seen.has(unitKey(a))) { seen.add(unitKey(a)); cumulative++; }
    points.push({ day: d, label: d, n: t.n, correct: t.correct, accuracy: t.n ? (100 * t.correct) / t.n : null, minutes: Math.round(sum((L.get(d) ?? []).map((l) => l.ms)) / 6000) / 10, cumulative });
  }
  return { points, unit };
}

export interface GroupRow { key: string; n: number; correct: number; accuracy: number; avgSec: number }
export function breakdown(as: Attempt[], keys: (a: Attempt) => string[]): GroupRow[] {
  const m = new Map<string, Tally>();
  for (const a of as) for (const k of keys(a)) { const t = m.get(k) ?? { n: 0, correct: 0, ms: 0 }; t.n++; t.correct += a.correct ? 1 : 0; t.ms += a.ms; m.set(k, t); }
  return [...m].map(([key, t]) => ({ key, n: t.n, correct: t.correct, accuracy: (100 * t.correct) / t.n, avgSec: t.ms / t.n / 1000 }));
}

export interface GoalProgress { questions: number; minutes: number }
export const goalProgress = (as: Attempt[], logs: StudyLog[], r: Range): GoalProgress => ({
  questions: as.filter((a) => inRange(a.day, r)).length, minutes: sum(logs.filter((l) => inRange(l.day, r)).map((l) => l.ms)) / 60_000,
});

/** Everything the learner has done with one question, latest state first. */
export interface QStatus { n: number; first: boolean; last: boolean; everWrong: boolean; lastTs: number; wrongCount: number }
export function questionStatus(as: Attempt[]): Map<string, QStatus> {
  const m = new Map<string, QStatus>();
  for (const a of as) {
    const s = m.get(a.qid);
    if (!s) m.set(a.qid, { n: 1, first: a.correct, last: a.correct, everWrong: !a.correct, lastTs: a.ts, wrongCount: a.correct ? 0 : 1 });
    else { s.n++; if (a.ts >= s.lastTs) { s.last = a.correct; s.lastTs = a.ts; } if (!a.correct) { s.everWrong = true; s.wrongCount++; } }
  }
  return m;
}

export interface MistakeRow { key: string; qid: string; seed?: number; attempts: Attempt[]; wrong: Attempt[]; latest: Attempt; resolved: boolean; meta?: MistakeMeta }
/** One row per question (or generated variation) ever answered wrong. Resolved = latest attempt correct. */
export function mistakeJournal(as: Attempt[], metas: Map<string, MistakeMeta>): MistakeRow[] {
  const rows: MistakeRow[] = [];
  for (const [key, g] of groupBy(as, unitKey)) {
    const s = [...g].sort((a, b) => a.ts - b.ts); const wrong = s.filter((a) => !a.correct); if (!wrong.length) continue;
    const meta = [...wrong].reverse().map((w) => metas.get(w.id)).find(Boolean);
    rows.push({ key, qid: s[0].qid, seed: s[0].seed, attempts: s, wrong, latest: wrong[wrong.length - 1], resolved: s[s.length - 1].correct, meta });
  }
  return rows.sort((a, b) => b.latest.ts - a.latest.ts);
}
/** The same wrong answer chosen more than once, or one concept missed on several distinct questions. */
export function recurring(rows: MistakeRow[]): { concept: string; questions: number; misses: number }[] {
  const m = new Map<string, { q: Set<string>; n: number }>();
  for (const r of rows) for (const t of r.latest.tags) { const e = m.get(t) ?? { q: new Set(), n: 0 }; e.q.add(r.qid); e.n += r.wrong.length; m.set(t, e); }
  return [...m].filter(([, e]) => e.q.size >= 2 || e.n >= 3).map(([concept, e]) => ({ concept, questions: e.q.size, misses: e.n })).sort((a, b) => b.misses - a.misses);
}

/** Learner's pace relative to the expected solving times, clamped so a few outliers don't distort estimates. */
export function pace(as: Attempt[], expected: (qid: string) => number | undefined): number {
  let a = 0; let e = 0;
  for (const x of as) { const t = expected(x.qid); if (t) { a += Math.min(x.ms, t * 4000); e += t * 1000; } }
  return e && as.length >= 10 ? Math.min(2, Math.max(0.4, a / e)) : 1;
}
export const byBook = (book: BookId | 'all') => (x: { book?: BookId }): boolean => book === 'all' || x.book === book;

/** Right answers out of all items (exam) or out of those answered so far (practice). */
export const scoreOf = (s: Session) => { const total = s.exam ? s.items.length : s.items.filter((i) => i.submitted).length; return { right: s.items.filter((i) => i.correct).length, total }; };
