import type { Choice, DiagramRef, Difficulty, LessonMeta, Question, QuestionType } from '@/content/types';
import { hashSeed, makeRng, type Rng } from '@/lib/rng';

export interface Made {
  stem: string;
  right: [text: string, why?: string];
  /** Plausible errors in priority order. Duplicates of the answer or each other are dropped. */
  wrong: [text: string, why: string][];
  /** Produces extra distractors if collisions leave fewer than three. */
  filler?: (k: number) => [string, string];
  explanation: string; hint?: string; diagram?: DiagramRef; params: Record<string, unknown>;
}
export interface Generator {
  id: string; v: number; title: string; lesson: string; difficulty: Difficulty; type: QuestionType; time: number; tags: string[]; prereqs?: string[];
  make: (r: Rng) => Made;
}

/** Deterministic: the same (generator version, seed) always yields the same question. */
export function instantiate(g: Generator, seed: number, l: Pick<LessonMeta, 'id' | 'book' | 'chapter' | 'section'>): Question {
  const m = g.make(makeRng(seed)); const choices: Choice[] = [{ text: m.right[0], why: m.right[1] ?? 'Correct.' }]; const seen = new Set([m.right[0]]);
  const add = ([text, why]: [string, string]) => { if (!seen.has(text) && choices.length < 4) { seen.add(text); choices.push({ text, why }); } };
  m.wrong.forEach(add); for (let k = 1; choices.length < 4 && k < 60 && m.filler; k++) add(m.filler(k));
  return {
    id: g.id, v: g.v, hash: hashSeed(m.stem + JSON.stringify(choices)).toString(16), book: l.book, chapter: l.chapter, section: l.section, lesson: l.id, type: g.type, difficulty: g.difficulty, tags: g.tags,
    prereqs: g.prereqs ?? [], time: g.time, stem: m.stem, choices, answer: 0, explanation: m.explanation, ...(m.hint ? { hint: m.hint } : {}), ...(m.diagram ? { diagram: m.diagram } : {}), seed, params: m.params,
  };
}
/** Nearby integers, for topping up numeric distractors. */
export const near = (x: number, unit = '', why = 'An off-by-a-step count; recheck each step of the calculation.', step = 1) => (k: number): [string, string] => { const y = x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * step; return y < 0 ? [`${x + (k + 7) * step}${unit}`, why] : [`${y}${unit}`, why]; };
export const code = (s: string | number): string => `\`${s}\``;
