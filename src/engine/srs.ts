/** FSRS scheduling (via the MIT-licensed ts-fsrs library), at day granularity and with fuzz off so it is deterministic. */
import { createEmptyCard, fsrs, Rating, type Card, type Grade } from 'ts-fsrs';
import type { SrsCard } from '@/db/schema';
import { DAY, dayKey } from '@/lib/util';

export type Outcome = 'again' | 'hard' | 'good' | 'easy';
const GRADE: Record<Outcome, Grade> = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy };

const schedulers = new Map<number, ReturnType<typeof fsrs>>();
const scheduler = (retention: number) => {
  let s = schedulers.get(retention);
  if (!s) { s = fsrs({ request_retention: retention, enable_fuzz: false, enable_short_term: false, maximum_interval: 365 }); schedulers.set(retention, s); }
  return s;
};
const toCard = (c: SrsCard): Card => ({
  ...createEmptyCard(new Date(c.due)), due: new Date(c.due), stability: c.stability, difficulty: c.difficulty, reps: c.reps, lapses: c.lapses,
  state: c.state, scheduled_days: c.scheduled, last_review: c.last ? new Date(c.last) : undefined,
} as Card);

/** Due by the end of the given local day. */
export const isDue = (c: SrsCard, now = Date.now()): boolean => dayKey(c.due) <= dayKey(now);

export function review(prev: SrsCard | undefined, id: string, outcome: Outcome, now: number, retention = 0.9): SrsCard {
  const base = prev ? toCard(prev) : createEmptyCard(new Date(now));
  const { card } = scheduler(retention).next(base, new Date(now), GRADE[outcome]);
  const spaced = !!prev && outcome !== 'again' && isDue(prev, now) && !!prev.last && dayKey(prev.last) < dayKey(now);
  return {
    id, due: outcome === 'again' ? Math.min(+card.due, now + LAPSE_MAX_DAYS * DAY) : +card.due, stability: card.stability, difficulty: card.difficulty, reps: card.reps, lapses: card.lapses, state: card.state,
    scheduled: outcome === 'again' ? Math.min(card.scheduled_days, LAPSE_MAX_DAYS) : card.scheduled_days, last: now, wins: (prev?.wins ?? 0) + (spaced ? 1 : 0), updated: now,
  };
}

/** After a miss, look again within this many days (stated on the "How mastery works" page), however long the previous interval was. */
export const LAPSE_MAX_DAYS = 1;

/** Interval each button would give, for display. */
export function previewDays(prev: SrsCard | undefined, now: number, retention = 0.9): Record<Outcome, number> {
  const f = (o: Outcome) => Math.max(1, Math.round((review(prev, 'x', o, now, retention).due - now) / DAY));
  return { again: f('again'), hard: f('hard'), good: f('good'), easy: f('easy') };
}

/**
 * Turn an answered question into a scheduling event for each concept it tests.
 *  - new concept: scheduled for the first time
 *  - wrong at any time: lapse, comes back soon
 *  - right and due: real spaced review, interval grows
 *  - right but not due yet: ignored, so cramming cannot inflate intervals
 */
export function conceptOutcome(a: { correct: boolean; hint: boolean; ms: number; difficulty: number }, expectedSec: number): Outcome {
  if (!a.correct) return 'again';
  if (a.hint) return 'hard';
  return a.difficulty >= 3 && a.ms < expectedSec * 600 ? 'easy' : 'good';
}
export function applyAttempt(card: SrsCard | undefined, id: string, outcome: Outcome, now: number, retention: number): SrsCard | undefined {
  if (!card || isDue(card, now)) return review(card, id, outcome, now, retention);
  // Not due: only a miss changes the schedule, and at most one lapse per day.
  if (outcome === 'again' && !(card.last && dayKey(card.last) === dayKey(now) && card.scheduled <= 1)) return review(card, id, outcome, now, retention);
  return undefined;
}
