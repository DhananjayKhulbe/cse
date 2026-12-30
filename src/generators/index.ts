/** Registry of parameterized question generators. Add one by appending to a per-book list. */
import type { LessonMeta, Question } from '@/content/types';
import { instantiate, type Generator } from './core';
import { systemsGenerators } from './systems';
import { algorithmGenerators } from './algorithms';
import { cppGenerators } from './cpp';

export const GENERATORS: Generator[] = [...systemsGenerators, ...algorithmGenerators, ...cppGenerators];
const map = new Map(GENERATORS.map((g) => [g.id, g]));
export const generatorById = (id: string): Generator | undefined => map.get(id);
export const isGenerated = (id: string): boolean => id.startsWith('gen-');
export function generate(id: string, seed: number, lesson: Pick<LessonMeta, 'id' | 'book' | 'chapter' | 'section'>): Question | undefined { const g = map.get(id); return g && instantiate(g, seed, lesson); }
