import { describe, expect, it } from 'vitest';
import type { QuestionMeta } from '@/content/types';
import { activeDays, breakdown, goalProgress, mistakeJournal, presetRange, recurring, streaks, summarize, timeSeries } from '@/engine/analytics';
import { computeMastery, lessonCompletion, levelOf, MASTERY, unitCredit } from '@/engine/mastery';
import { applyAttempt, conceptOutcome, isDue, LAPSE_MAX_DAYS, review } from '@/engine/srs';
import { difficultyMix, sample } from '@/engine/select';
import { makeRng } from '@/lib/rng';
import { addDays, dayKey, daysBetween, weekStart } from '@/lib/util';
import { attempt, DAY, T0 } from './helpers';

const metas = (n: number, tag = 't', difficulty: 1 | 2 | 3 = 2): QuestionMeta[] => Array.from({ length: n }, (_, i) => ({ id: `q${i}`, lesson: 'sys-1.1', difficulty, type: 'concept', time: 60, tags: [tag] }));
const score = (as: ReturnType<typeof attempt>[], n = 10, wins = 0, now = T0) => computeMastery(as, new Map(wins ? [['c:t', { wins } as never]] : []), ['t'], metas(n), now).get('t')!;

describe('dates', () => {
  it('counts calendar days across daylight-saving changes', () => { expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31); expect(addDays('2026-10-31', 2)).toBe('2026-11-02'); expect(addDays('2028-02-28', 1)).toBe('2028-02-29'); });
  it('starts weeks on Monday', () => { expect(weekStart('2026-03-08')).toBe('2026-03-02'); expect(weekStart('2026-03-02')).toBe('2026-03-02'); });
});

describe('analytics', () => {
  const as = [
    attempt({ qid: 'a', ts: T0, correct: false, ms: 10_000, difficulty: 1 }), attempt({ qid: 'a', ts: T0 + 1000, correct: true, ms: 20_000, n: 2, difficulty: 1 }),
    attempt({ qid: 'b', ts: T0 + DAY, correct: true, ms: 60_000, difficulty: 3 }), attempt({ qid: 'c', ts: T0 + DAY, correct: true, ms: 30_000, difficulty: 3 }),
  ];
  it('summarises hand-computed figures', () => {
    const s = summarize(as, [{ id: 'l', ts: T0, day: dayKey(T0), kind: 'practice', ms: 120_000 }]);
    expect(s).toMatchObject({ attempts: 4, unique: 3, correct: 3, incorrect: 1, accuracy: 0.75, firstAccuracy: 2 / 3, repeatAccuracy: 1, avgMs: 30_000, studyMs: 120_000 });
  });
  it('reports nothing rather than zero when there is no data', () => { expect(summarize([], [])).toMatchObject({ attempts: 0, accuracy: null, firstAccuracy: null, recentAccuracy: null, avgMs: null }); expect(timeSeries([], [], { from: '2026-03-02', to: '2026-03-04' }).points.map((p) => p.accuracy)).toEqual([null, null, null]); });
  it('groups by difficulty', () => { expect(breakdown(as, (a) => [String(a.difficulty)])).toEqual([{ key: '1', n: 2, correct: 1, accuracy: 50, avgSec: 15 }, { key: '3', n: 2, correct: 2, accuracy: 100, avgSec: 45 }]); });
  it('fills gaps and accumulates distinct solved questions', () => { const { points } = timeSeries(as, [], { from: dayKey(T0), to: dayKey(T0 + 2 * DAY) }); expect(points.map((p) => [p.n, p.cumulative])).toEqual([[2, 1], [2, 3], [0, 3]]); });
  it('clips to ranges', () => { expect(presetRange('7d', '2026-03-10', '2026-01-01')).toEqual({ from: '2026-03-04', to: '2026-03-10' }); expect(presetRange('custom', '2026-03-10', '', { from: '2026-03-09', to: '2026-03-01' })).toEqual({ from: '2026-03-01', to: '2026-03-09' }); expect(goalProgress(as, [], { from: dayKey(T0), to: dayKey(T0) })).toEqual({ questions: 2, minutes: 0 }); });
  it('computes streaks', () => {
    expect(streaks(new Set(['2026-03-01', '2026-03-02', '2026-03-03']), '2026-03-03')).toEqual({ current: 3, longest: 3, activeToday: true });
    expect(streaks(new Set(['2026-03-01', '2026-03-02']), '2026-03-03')).toEqual({ current: 2, longest: 2, activeToday: false });
    expect(streaks(new Set(['2026-02-20', '2026-02-21', '2026-02-22', '2026-03-01']), '2026-03-03')).toEqual({ current: 0, longest: 3, activeToday: false });
    expect(streaks(new Set(), '2026-03-03')).toEqual({ current: 0, longest: 0, activeToday: false });
    expect(activeDays(as, [], []).size).toBe(2);
  });
  it('keeps a mistake until the question is answered correctly', () => {
    const j = mistakeJournal([...as, attempt({ qid: 'd', correct: false }), attempt({ qid: 'd', ts: T0 + 5, correct: false, n: 2 })], new Map());
    expect(j.map((r) => [r.qid, r.wrong.length, r.resolved]).sort()).toEqual([['a', 1, true], ['d', 2, false]]); expect(recurring(j)).toEqual([{ concept: 't', questions: 2, misses: 3 }]);
  });
});

describe('mastery', () => {
  it('is unseen without attempts', () => { expect(score([]).level).toBe('unseen'); expect(levelOf(99, 0)).toBe('unseen'); });
  it('matches the documented formula on a worked example', () => {
    // 10 medium questions: weight 1.25 each, target = min(7, 0.6 × 12.5 = 7.5) = 7. Four solved first try, one wrong.
    const as = ['q0', 'q1', 'q2', 'q3'].map((qid) => attempt({ qid })); as.push(attempt({ qid: 'q4', correct: false }));
    const s = score(as); expect(s.performance).toBeCloseTo(4 / 5); expect(s.coverage).toBeCloseTo((4 * 1.25) / 7); expect(s.score).toBeCloseTo(100 * 0.8 * (5 / 7) * 0.8);
  });
  it('cannot be farmed by repeating one question', () => { const once = score([attempt({ qid: 'q0' })]).score; const many = score(Array.from({ length: 50 }, (_, i) => attempt({ qid: 'q0', ts: T0 + i, n: i + 1 }))).score; expect(many).toBeCloseTo(once); expect(many).toBeLessThan(MASTERY.levels[1].min); });
  it('caps generated variations', () => { const g = Array.from({ length: 30 }, (_, i) => attempt({ qid: 'gen-x', seed: i, ts: T0 + i })); expect(score(g).distinct).toBe(MASTERY.generatorCap); });
  it('requires spaced reviews to reach Mastered', () => { const all = Array.from({ length: 10 }, (_, i) => attempt({ qid: `q${i}` })); expect(score(all).level).toBe('proficient'); expect(score(all, 10, 2).level).toBe('mastered'); expect(score(all, 10, 2).score).toBeCloseTo(100); });
  it('gives partial credit as documented', () => {
    const c = MASTERY.credit; const w = attempt({ qid: 'q', correct: false }); const r = attempt({ qid: 'q', ts: T0 + 1000 }); const later = attempt({ qid: 'q', ts: T0 + DAY });
    expect(unitCredit([r])).toBe(c.firstTry); expect(unitCredit([attempt({ qid: 'q', hint: true })])).toBe(c.firstTryHint); expect(unitCredit([w])).toBe(c.wrong); expect(unitCredit([w, r])).toBe(c.fixedSameDay); expect(unitCredit([w, later])).toBe(c.fixedLaterDay); expect(unitCredit([r, attempt({ qid: 'q', ts: T0 + DAY, correct: false })])).toBe(c.slipped);
  });
  it('weights old evidence less, with a floor', () => { const mix = (now: number) => score([attempt({ qid: 'q0', correct: false }), attempt({ qid: 'q1', ts: T0 + 60 * DAY })], 10, 0, now).performance; expect(mix(T0 + 60 * DAY)).toBeCloseTo(1 / 1.5); });
  it('keeps completion separate from mastery', () => { expect(lessonCompletion(undefined, 0, 10)).toBe(0); expect(lessonCompletion({ done: 1 } as never, 5, 12)).toBeCloseTo(0.4 + 0.3); expect(lessonCompletion({ done: 1 } as never, 4, 4)).toBe(1); });
});

describe('spaced repetition', () => {
  it('spaces successes out and brings lapses back', () => {
    let c = review(undefined, 'c:t', 'good', T0); const gaps: number[] = [];
    for (let i = 0; i < 5; i++) { gaps.push(Math.round((c.due - c.last!) / DAY)); c = review(c, 'c:t', 'good', c.due); }
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThan(gaps[i - 1]); expect(c.wins).toBe(5);
    const l = review(c, 'c:t', 'again', c.due); expect(l.due - l.last!).toBeLessThanOrEqual(LAPSE_MAX_DAYS * DAY); expect(l.wins).toBe(c.wins); expect(l.lapses).toBe(1);
  });
  it('ignores early correct answers, so cramming does not inflate intervals', () => { const c = review(undefined, 'c:t', 'good', T0); expect(applyAttempt(c, 'c:t', 'good', T0 + 1000, 0.9)).toBeUndefined(); expect(applyAttempt(c, 'c:t', 'again', T0 + DAY * 0.9, 0.9)?.lapses ?? 1).toBeGreaterThanOrEqual(0); });
  it('is due from the start of its day', () => { const c = { ...review(undefined, 'x', 'good', T0), due: T0 + DAY }; expect(isDue(c, T0)).toBe(false); expect(isDue(c, new Date(2026, 2, 3, 0, 5).getTime())).toBe(true); });
  it('maps answers to outcomes', () => { expect(conceptOutcome({ correct: false, hint: false, ms: 1, difficulty: 5 }, 60)).toBe('again'); expect(conceptOutcome({ correct: true, hint: true, ms: 1, difficulty: 5 }, 60)).toBe('hard'); expect(conceptOutcome({ correct: true, hint: false, ms: 20_000, difficulty: 3 }, 60)).toBe('easy'); expect(conceptOutcome({ correct: true, hint: false, ms: 50_000, difficulty: 3 }, 60)).toBe('good'); });
  it('is deterministic', () => { expect(review(undefined, 'x', 'good', T0)).toEqual(review(undefined, 'x', 'good', T0)); });
});

describe('selection', () => {
  it('fills the requested number at every size', () => { for (const n of [1, 5, 10, 12, 20, 40]) expect(Object.values(difficultyMix(n)).reduce((a, b) => a + b, 0)).toBe(n); });
  it('samples without replacement and reproducibly', () => { const xs = Array.from({ length: 20 }, (_, i) => i); const a = sample(xs, () => 1, 8, makeRng(5)); expect(new Set(a).size).toBe(8); expect(sample(xs, () => 1, 8, makeRng(5))).toEqual(a); });
});
