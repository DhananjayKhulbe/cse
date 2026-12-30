/** Runtime access to compiled content. The index is eager; chapter bodies load on demand (and are precached). */
import raw from '@/generated/index.json';
import type { BookId, BookMeta, ChapterContent, ChapterMeta, ConceptMeta, ContentIndex, LessonContent, LessonMeta, Question, QuestionMeta, SectionMeta } from './types';
import { GENERATORS, generate, isGenerated } from '@/generators';

const index = raw as unknown as ContentIndex;
export const CONTENT_VERSION = index.version;
export const books: BookMeta[] = index.books;
export const lessons: LessonMeta[] = index.lessons;
export const concepts: ConceptMeta[] = index.concepts;

const by = <T extends { id: string }>(a: T[]) => new Map(a.map((x) => [x.id, x]));
export const bookById = by(books) as Map<string, BookMeta>;
export const lessonById = by(lessons);
export const conceptById = by(concepts);
export const chapterById = new Map<string, ChapterMeta>(books.flatMap((b) => b.chapters.map((c) => [c.id, c] as const)));
export const sectionById = new Map<string, SectionMeta & { chapter: string; book: BookId }>(
  books.flatMap((b) => b.chapters.flatMap((c) => c.sections.map((s) => [s.id, { ...s, chapter: c.id, book: b.id }] as const))));

/** Written questions. */
export const questionMetas: QuestionMeta[] = index.questions.map(([id, lesson, difficulty, type, time, tags]) => ({ id, lesson, difficulty, type, time, tags }));
/** Generators whose home lesson exists. */
export const generatorMetas: QuestionMeta[] = GENERATORS.filter((g) => lessonById.has(g.lesson)).map((g) => ({ id: g.id, lesson: g.lesson, difficulty: g.difficulty, type: g.type, time: g.time, tags: g.tags }));
export const allMetas: QuestionMeta[] = [...questionMetas, ...generatorMetas];
export const metaById = by(allMetas);
export const metasByLesson = new Map<string, QuestionMeta[]>();
for (const q of allMetas) { const g = metasByLesson.get(q.lesson); if (g) g.push(q); else metasByLesson.set(q.lesson, [q]); }

export const chapterHasContent = (chapterId: string): boolean => chapterById.get(chapterId)?.sections.some((s) => s.lessons.length) ?? false;
export const lessonsOfChapter = (chapterId: string): LessonMeta[] => (chapterById.get(chapterId)?.sections ?? []).flatMap((s) => s.lessons.map((l) => lessonById.get(l)!));
export const lessonsOfBook = (book: string): LessonMeta[] => (bookById.get(book)?.chapters ?? []).flatMap((c) => lessonsOfChapter(c.id));
export const conceptsOfLesson = (id: string): string[] => {
  const own = lessonById.get(id)?.concepts ?? [];
  return own.length ? own : [...new Set((metasByLesson.get(id) ?? []).flatMap((q) => q.tags))];
};

/** Linear reading order across a book. */
const order = new Map<string, LessonMeta[]>(books.map((b) => [b.id, lessonsOfBook(b.id)]));
export function neighbours(lessonId: string): { prev?: LessonMeta; next?: LessonMeta } {
  const l = lessonById.get(lessonId); if (!l) return {};
  const seq = order.get(l.book)!; const i = seq.findIndex((x) => x.id === lessonId);
  return { prev: seq[i - 1], next: seq[i + 1] };
}

const loaders = import.meta.glob('../generated/chapters/*.json', { import: 'default' }) as Record<string, () => Promise<ChapterContent>>;
const cache = new Map<string, Promise<ChapterContent>>();
const qCache = new Map<string, Question>();
const lCache = new Map<string, LessonContent>();
export function loadChapter(id: string): Promise<ChapterContent> {
  let p = cache.get(id);
  if (!p) {
    const f = loaders[`../generated/chapters/${id}.json`];
    p = (f ? f() : Promise.reject(new Error(`No content for chapter ${id}`))).then((c) => {
      for (const q of c.questions) qCache.set(q.id, q);
      for (const l of c.lessons) lCache.set(l.id, l);
      return c;
    });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}
export const contentChapterIds = Object.keys(loaders).map((k) => k.replace(/^.*\/|\.json$/g, ''));
export const loadAll = (): Promise<ChapterContent[]> => Promise.all(contentChapterIds.map(loadChapter));

export async function loadLesson(id: string): Promise<LessonContent | undefined> {
  const m = lessonById.get(id); if (!m) return undefined;
  await loadChapter(m.chapter); return lCache.get(id);
}
/** Resolve a question by permanent ID; generated questions are rebuilt from their seed. */
export async function loadQuestion(qid: string, seed?: number): Promise<Question | undefined> {
  if (isGenerated(qid)) { const l = lessonById.get(GENERATORS.find((g) => g.id === qid)?.lesson ?? ''); return l ? generate(qid, seed ?? 1, l) : undefined; }
  const m = metaById.get(qid); if (!m) return undefined;
  await loadChapter(lessonById.get(m.lesson)!.chapter);
  return qCache.get(qid);
}
export const loadQuestions = (items: { qid: string; seed?: number }[]): Promise<(Question | undefined)[]> => Promise.all(items.map((i) => loadQuestion(i.qid, i.seed)));
