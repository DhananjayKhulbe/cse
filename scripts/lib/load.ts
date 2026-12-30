/** Loads and validates everything under content/. Shared by the build, validator, coverage and tests. */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { FIGURES } from '../../src/diagrams/names.ts';
import type { BookId, BookMeta, ConceptMeta, LessonMeta, Question } from '../../src/content/types.ts';
import { normaliseFigures, parseLesson, parseToc, type ParsedLesson } from './parse.ts';

export const CONTENT_DIR = new URL('../../content/', import.meta.url).pathname;
export const BOOK_DIRS: Record<BookId, string> = { sys: 'systems', dsa: 'algorithms', cpp: 'cpp' };

export interface Loaded {
  books: BookMeta[]; lessons: ParsedLesson[]; metas: LessonMeta[]; concepts: ConceptMeta[]; questions: Question[];
  errors: string[]; warnings: string[];
}

export function loadContent(): Loaded {
  const errors: string[] = []; const warnings: string[] = [];
  const books: BookMeta[] = []; const lessons: ParsedLesson[] = [];
  for (const book of Object.keys(BOOK_DIRS) as BookId[]) {
    const dir = join(CONTENT_DIR, BOOK_DIRS[book]);
    const toc = parseToc(readFileSync(join(dir, 'toc.md'), 'utf8'), book);
    books.push(toc);
    for (const ch of readdirSync(dir).filter((d) => /^ch\d+$/.test(d)).sort()) {
      const chapterNo = Number(ch.slice(2));
      const chapter = toc.chapters.find((c) => c.number === chapterNo);
      if (!chapter) { errors.push(`${ch}: chapter ${chapterNo} is not in ${BOOK_DIRS[book]}/toc.md`); continue; }
      const files = readdirSync(join(dir, ch)).filter((f) => f.endsWith('.md') && !f.endsWith('.q.md'));
      const nat = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });
      for (const f of files.sort(nat)) {
        const path = join(dir, ch, f); const rel = relative(CONTENT_DIR, path);
        const err = (m: string) => errors.push(`${rel}: ${m}`);
        let text = readFileSync(path, 'utf8');
        const extra = path.replace(/\.md$/, '.q.md');
        if (existsSync(extra)) text += (/^# Questions$/m.test(text) ? '\n' : '\n# Questions\n') + readFileSync(extra, 'utf8');
        const l = parseLesson(text, book, chapterNo, rel, err);
        if (!l) continue;
        lessons.push(l);
        const sec = chapter.sections.find((s) => s.id === l.section);
        if (!sec) err(`section ${l.section} is not in toc.md`); else sec.lessons.push(l.id);
      }
    }
  }
  const concepts: ConceptMeta[] = lessons.flatMap((l) => l.concepts.map((c) => ({ ...c, lesson: l.id, book: l.book, chapter: l.chapter })));
  const questions = lessons.flatMap((l) => l.questions);
  const metas: LessonMeta[] = lessons.map((l) => ({
    id: l.id, book: l.book, chapter: l.chapter, section: l.section, title: l.title, ref: l.ref, minutes: l.minutes,
    concepts: l.concepts.map((c) => c.id), related: l.related, questions: l.questions.length,
  }));
  validate(lessons, concepts, questions, errors, warnings);
  // Prerequisite concepts of a question default to the prerequisites of its concepts.
  const byId = new Map(concepts.map((c) => [c.id, c]));
  for (const q of questions) if (!q.prereqs.length) q.prereqs = [...new Set(q.tags.flatMap((t) => byId.get(t)?.prereqs ?? []))].filter((p) => !q.tags.includes(p));
  return { books, lessons, metas, concepts, questions, errors, warnings };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function validate(lessons: ParsedLesson[], concepts: ConceptMeta[], questions: Question[], errors: string[], warnings: string[]) {
  const dup = (kind: string, ids: string[]) => { const seen = new Set<string>(); for (const i of ids) { if (seen.has(i)) errors.push(`duplicate ${kind} id: ${i}`); seen.add(i); } return seen; };
  const lessonIds = dup('lesson', lessons.map((l) => l.id));
  const conceptIds = dup('concept', concepts.map((c) => c.id));
  dup('question', questions.map((q) => q.id));
  dup('flashcard', lessons.flatMap((l) => l.content.flashcards.map((f) => f.id)));
  const checkFig = (where: string, name: string) => { if (!(FIGURES as readonly string[]).includes(name)) errors.push(`${where}: unknown figure "${name}"`); };

  for (const l of lessons) {
    const w = l.file;
    if (l.content.objectives.length < 2) errors.push(`${w}: needs at least 2 learning objectives`);
    if (!l.content.body.trim()) errors.push(`${w}: empty lesson body`);
    if (l.content.takeaways.length < 2) errors.push(`${w}: needs at least 2 key takeaways`);
    if (!l.concepts.length && !/summary/i.test(l.title)) warnings.push(`${w}: introduces no concepts`);
    for (const r of l.related) if (!lessonIds.has(r.lesson)) (r.lesson.match(/^(sys|dsa|cpp)-/) ? warnings : errors).push(`${w}: related lesson not written yet: ${r.lesson}`);
    for (const c of l.concepts) for (const p of c.prereqs) if (!conceptIds.has(p)) errors.push(`${w}: concept ${c.id} has unknown prerequisite "${p}"`);
    for (const f of normaliseFigures(l.content.body, () => {}).figs) checkFig(w, f.name);
    for (const m of l.content.body.matchAll(/\]\(#\/lesson\/([\w.-]+)\)/g)) if (!lessonIds.has(m[1])) errors.push(`${w}: broken lesson link ${m[1]}`);
    const opens = l.content.body.match(/^:::\w+/gm)?.length ?? 0; const closes = l.content.body.match(/^:::\s*$/gm)?.length ?? 0;
    if (opens !== closes) errors.push(`${w}: unbalanced ::: blocks (${opens} open, ${closes} close)`);
    if ((l.content.body.match(/^```/gm)?.length ?? 0) % 2) errors.push(`${w}: unbalanced code fence`);
  }

  // Prerequisite cycles
  const graph = new Map(concepts.map((c) => [c.id, c.prereqs])); const state = new Map<string, number>();
  const visit = (id: string, path: string[]) => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) { errors.push(`prerequisite cycle: ${[...path, id].join(' → ')}`); return; }
    state.set(id, 1); for (const p of graph.get(id) ?? []) visit(p, [...path, id]); state.set(id, 2);
  };
  for (const c of concepts) visit(c.id, []);

  const stems = new Map<string, string>();
  for (const q of questions) {
    const e = (m: string) => errors.push(`${q.id}: ${m}`);
    if (!q.stem) e('empty stem');
    if (q.choices.length < 4 || q.choices.length > 5) e(`has ${q.choices.length} choices (need 4–5)`);
    if (q.answer < 0 || q.answer >= q.choices.length) e(`invalid answer index ${q.answer}`);
    if (q.explanation.length < 20) e('missing or trivial explanation');
    q.choices.forEach((c, i) => { if (!c.text) e(`choice ${i} is empty`); if (i !== q.answer && c.why.length < 8) e(`choice ${i} ("${c.text.slice(0, 30)}") lacks an explanation`); });
    if (new Set(q.choices.map((c) => c.text.trim())).size !== q.choices.length) e('duplicate choices');
    if (!q.tags.length) e('no concept tags');
    for (const t of q.tags) if (!conceptIds.has(t)) e(`unknown concept tag "${t}"`);
    for (const p of q.prereqs) if (!conceptIds.has(p)) e(`unknown prerequisite "${p}"`);
    if (q.diagram) checkFig(q.id, q.diagram.name);
    for (const c of q.choices) if (/\b(all|none) of the above\b/i.test(c.text)) e('uses "all/none of the above", which breaks when choices are shuffled');
    if (/\b(option|choice|answer) [A-E]\b/.test(q.explanation + q.choices.map((c) => c.why).join(' '))) e('refers to a choice by letter; choices are shuffled');
    const key = norm(q.stem + JSON.stringify(q.diagram ?? ''));
    if (stems.has(key)) e(`duplicate of ${stems.get(key)}`); stems.set(key, q.id);
  }
  // Answer-length bias: a test-taker should not be able to win by picking the longest choice.
  const texty = questions.filter((q) => q.answer >= 0 && q.choices.every((c) => c.text.length > 25));
  const longest = texty.filter((q) => q.choices.every((c, i) => i === q.answer || c.text.length < q.choices[q.answer].text.length)).length;
  if (texty.length > 40 && longest / texty.length > 0.45) warnings.push(`answer-length bias: the correct choice is the longest in ${longest}/${texty.length} prose questions (${Math.round((100 * longest) / texty.length)}%; chance ≈ 25%)`);
}
