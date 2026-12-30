/** Rule-based recommendations. Every suggestion carries the reason it was chosen. */
import type { ConceptMeta, LessonMeta, QuestionMeta } from '@/content/types';
import type { LessonProgress, SrsCard } from '@/db/schema';
import type { PlanStep, StudyPlan } from '@/db/settings';
import { DAY, dayKey, uid } from '@/lib/util';
import type { QStatus } from './analytics';
import type { ConceptScore } from './mastery';
import { dueCards, dueConcepts, weakConcepts } from './select';

export interface RecInput {
  lessons: LessonMeta[]; concepts: Map<string, ConceptMeta>; metas: QuestionMeta[];
  progress: Map<string, LessonProgress>; mastery: Map<string, ConceptScore>; srs: Map<string, SrsCard>; status: Map<string, QStatus>;
  lastLesson: string; now: number;
}

/** Best next lesson per book: the first unfinished one after the furthest point reached. */
export function nextLessonOf(book: string, i: RecInput): LessonMeta | undefined {
  const seq = i.lessons.filter((l) => l.book === book); if (!seq.length) return undefined;
  const last = seq.filter((l) => i.progress.has(l.id)).sort((a, b) => i.progress.get(b.id)!.last - i.progress.get(a.id)!.last)[0];
  if (!last) return seq[0];
  if (!i.progress.get(last.id)!.done) return last;
  const at = seq.indexOf(last);
  return seq.slice(at + 1).find((l) => !i.progress.get(l.id)?.done) ?? seq.find((l) => !i.progress.get(l.id)?.done);
}
export function activeBook(i: RecInput): string {
  const recent = [...i.progress.values()].sort((a, b) => b.last - a.last)[0];
  return i.lessons.find((l) => l.id === recent?.id)?.book ?? 'sys';
}

/** A prerequisite concept the learner has met but not made solid, if any. */
export function shakyPrereq(lesson: LessonMeta, i: RecInput): ConceptMeta | undefined {
  for (const c of lesson.concepts) for (const p of i.concepts.get(c)?.prereqs ?? []) {
    const m = i.mastery.get(p); const pc = i.concepts.get(p);
    if (pc && pc.lesson !== lesson.id && m && m.attempts >= 2 && m.score < 40) return pc;
  }
  return undefined;
}

export function buildPlan(minutes: number, i: RecInput): StudyPlan {
  const steps: PlanStep[] = []; let left = minutes;
  const add = (s: Omit<PlanStep, 'id'>) => { steps.push({ id: uid(), ...s }); left -= s.minutes; };
  const perQ = 1.25;
  const due = dueConcepts(i.srs, i.now); const cards = dueCards(i.srs, i.now);
  const missed = [...i.status].filter(([, s]) => !s.last && i.now - s.lastTs < 14 * DAY).sort((a, b) => b[1].lastTs - a[1].lastTs).map(([q]) => q).filter((q) => !q.startsWith('gen-'));
  const weak = weakConcepts(i.mastery, 2);

  if (due.length) {
    const n = Math.min(due.length, Math.max(3, Math.floor((minutes * 0.4) / perQ)));
    add({ kind: 'srs', title: `Review ${n} due concept${n > 1 ? 's' : ''}`, reason: `${due.length} concept${due.length > 1 ? 's are' : ' is'} due; recalling now is what makes them stick.`, minutes: Math.min(left, Math.ceil(n * perQ)), count: n });
  }
  if (cards.length >= 4 && left >= 3 && minutes >= 15) {
    const n = Math.min(cards.length, minutes >= 30 ? 20 : 10);
    add({ kind: 'cards', title: `${n} flashcards`, reason: `${cards.length} cards are due.`, minutes: Math.max(1, Math.ceil(n / 5)), count: n });
  }
  if (missed.length >= 2 && left >= 4) {
    const n = Math.min(missed.length, Math.max(2, Math.floor((minutes * 0.2) / perQ)));
    add({ kind: 'mistakes', title: `Retry ${n} recent mistake${n > 1 ? 's' : ''}`, reason: `You missed ${missed.length} question${missed.length > 1 ? 's' : ''} in the last two weeks that you have not yet corrected.`, minutes: Math.ceil(n * perQ), count: n, qids: missed.slice(0, n) });
  }
  const next = nextLessonOf(activeBook(i), i);
  if (next && left >= 8) {
    const pre = shakyPrereq(next, i);
    if (pre) add({ kind: 'weakness', title: `Shore up: ${pre.name}`, reason: `"${next.title}" builds on it and your mastery is ${Math.round(i.mastery.get(pre.id)!.score)}%.`, minutes: 4, count: 3, concepts: [pre.id] });
    const started = i.progress.get(next.id);
    const nq = Math.min(next.questions, Math.max(3, Math.min(10, Math.floor((left - next.minutes) / perQ))));
    if (next.minutes <= left) {
      add({ kind: 'lesson', title: next.title, reason: started ? 'You started this lesson and have not finished it.' : 'Next unfinished lesson in the book you are working through.', minutes: next.minutes, lesson: next.id });
      if (left >= 4 && next.questions) add({ kind: 'practice', title: `Practice: ${next.title}`, reason: 'Answer questions on what you just read while it is fresh.', minutes: Math.min(left, Math.ceil(nq * perQ)), lesson: next.id, count: nq });
    }
  }
  if (weak.length && left >= 4) {
    const top = weak.slice(0, 3); const n = Math.max(3, Math.min(12, Math.floor(left / perQ)));
    add({ kind: 'weakness', title: `Weak spots: ${top.map((w) => i.concepts.get(w.id)?.name ?? w.id).join(', ')}`, reason: `Lowest mastery among concepts you have practised (${top.map((w) => `${Math.round(w.score)}%`).join(', ')}).`, minutes: Math.min(left, Math.ceil(n * perQ)), count: n, concepts: top.map((w) => w.id) });
  }
  if (!steps.length && next) {
    const n = Math.max(3, Math.floor(minutes / perQ));
    if (next.minutes <= minutes + 3) add({ kind: 'lesson', title: next.title, reason: 'Start here: the first unfinished lesson.', minutes: Math.min(minutes, next.minutes), lesson: next.id });
    else add({ kind: 'practice', title: `Practice: ${next.title}`, reason: 'A short question set fits the time you have.', minutes, lesson: next.id, count: n });
  }
  return { id: uid(), day: dayKey(i.now), minutes, created: i.now, steps };
}
