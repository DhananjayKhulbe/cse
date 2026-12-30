import type { Attempt } from '@/db/schema';
import { dayKey } from '@/lib/util';
let k = 0;
export const T0 = new Date(2026, 2, 2, 12).getTime(); // a Monday, local noon
export const DAY = 86_400_000;
export function attempt(o: Partial<Attempt> & { qid: string }): Attempt {
  const ts = o.ts ?? T0; const correct = o.correct ?? true;
  return { id: `a${++k}`, day: dayKey(ts), v: 1, hash: 'h', book: 'sys', chapter: 'sys-1', section: 'sys-1.1', lesson: 'sys-1.1', tags: ['t'], difficulty: 2, selected: correct ? 0 : 1, answer: 0, selectedText: '', answerText: '', ms: 30_000, hint: false, n: 1, session: 's', mode: 'practice', ...o, ts, correct };
}
