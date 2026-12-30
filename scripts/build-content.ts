/** Compile content/ → src/generated/. `--check` validates only. Exits non-zero on any error. */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  // Every figure as JSX. Nothing imports this file except a test; it exists so that tsc checks the props authors wrote.
  const comp = Object.fromEntries([...readFileSync(new URL('../src/diagrams/registry.tsx', import.meta.url), 'utf8').matchAll(/(?:'([\w-]+)'|\b([a-z]+)): (?:(sys|alg|cpp)\('(\w+)'\)|K\.(\w+))/g)].map((m) => [m[1] ?? m[2], m[5] ? `K.${m[5]}` : `${m[3]}.${m[4]}`]));
  const figs = chapters.flatMap((ch) => [...ch.lessons.flatMap((l) => [...l.body.matchAll(/^::fig ([\w-]+) (\{.*\})$/gm)].map((m) => [l.id, m[1], m[2]] as const)), ...ch.questions.filter((q) => q.diagram).map((q) => [q.id, q.diagram!.name, JSON.stringify(q.diagram!.props)] as const)]);
  writeFileSync(out + 'figures.tsx', `import * as K from '@/diagrams/kit';\nimport * as sys from '@/viz/systems';\nimport * as alg from '@/viz/algorithms';\nimport * as cpp from '@/viz/cpp';\n\nexport const FIGS = [\n${figs.map(([w, n, j]) => { const { caption: _, ...props } = JSON.parse(j) as Record<string, unknown>; return `  { at: ${JSON.stringify(`${w} ${n}`)}, el: <${comp[n]}${Object.entries(props).map(([k, v]) => ` ${k}={${JSON.stringify(v)}}`).join('')} /> },`; }).join('\n')}\n];\n`);
  for (const ch of chapters) writeFileSync(`${out}chapters/${ch.id}.json`, JSON.stringify(ch));
}
