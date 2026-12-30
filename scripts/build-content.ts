/** Compile content/ → src/generated/. `--check` validates only. Exits non-zero on any error. */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { loadContent } from './lib/load.ts';
import { hash } from './lib/parse.ts';
import type { ChapterContent, ContentIndex } from '../src/content/types.ts';

const c = loadContent();
for (const w of c.warnings) console.warn(`warn   ${w}`);
for (const e of c.errors) console.error(`ERROR  ${e}`);
if (c.errors.length) { console.error(`\n${c.errors.length} content error(s).`); process.exit(1); }
console.log(`content OK: ${c.lessons.length} lessons, ${c.questions.length} questions, ${c.concepts.length} concepts, ${c.lessons.reduce((s, l) => s + l.content.flashcards.length, 0)} flashcards`);

if (!process.argv.includes('--check')) {
  const out = new URL('../src/generated/', import.meta.url).pathname;
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out + 'chapters', { recursive: true });
  const chapters: ChapterContent[] = [];
  for (const b of c.books) for (const ch of b.chapters) {
    const ls = c.lessons.filter((l) => l.chapter === ch.id);
    if (ls.length) chapters.push({ id: ch.id, lessons: ls.map((l) => l.content), questions: ls.flatMap((l) => l.questions) });
  }
  const index: ContentIndex = {
    version: hash(JSON.stringify(chapters), 12), books: c.books, lessons: c.metas, concepts: c.concepts,
    questions: c.questions.map((q) => [q.id, q.lesson, q.difficulty, q.type, q.time, q.tags]),
  };
  writeFileSync(out + 'index.json', JSON.stringify(index));
  for (const ch of chapters) writeFileSync(`${out}chapters/${ch.id}.json`, JSON.stringify(ch));
}
