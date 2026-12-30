/**
 * Parser for Stack's plain-text content format (see CONTENT_GUIDE.md).
 * Pure functions: text in, structured data + error list out.
 */
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import {
  DEFAULT_TIME, DIFFICULTY_KEYS, QUESTION_TYPES,
  type BookId, type Choice, type DiagramRef, type Difficulty, type Flashcard, type Formula,
  type LessonContent, type Question, type QuestionType, type RelatedLink,
} from '../../src/content/types.ts';

export interface RawConcept { id: string; name: string; def: string; prereqs: string[] }
export interface ParsedLesson {
  id: string; book: BookId; chapter: string; section: string; title: string; ref: string; minutes: number;
  concepts: RawConcept[]; related: RelatedLink[]; content: LessonContent; questions: Question[]; verify: VerifySpec[]; tests: string; file: string;
}
export interface VerifySpec { qid: string; kind: 'run' | 'calc'; arg: string }

export const hash = (s: string, n = 8) => createHash('sha256').update(s).digest('hex').slice(0, n);

/** Evaluate a relaxed object literal (unquoted keys, single quotes). Build-time only; content is trusted source. */
export function evalLiteral(src: string): Record<string, unknown> {
  return JSON.parse(JSON.stringify(vm.runInNewContext(`(${src})`, {}, { timeout: 200 })));
}

/** Split text into fence-aware lines. */
function* linesWithFence(text: string): Generator<{ line: string; fenced: boolean }> {
  let fence = false;
  for (const line of text.split('\n')) {
    const isFence = /^```/.test(line);
    if (isFence) { yield { line, fenced: true }; fence = !fence; } else yield { line, fenced: fence };
  }
}

function splitTop(text: string): { head: string; parts: Record<string, string> } {
  const parts: Record<string, string> = {};
  let cur = ''; let head = ''; let buf: string[] = [];
  const flush = () => { if (cur) parts[cur] = buf.join('\n').trim(); else head = buf.join('\n'); buf = []; };
  for (const { line, fenced } of linesWithFence(text)) {
    const m = !fenced && /^# (\w[\w ]*)$/.exec(line);
    if (m) { flush(); cur = m[1].trim().toLowerCase(); } else buf.push(line);
  }
  flush();
  return { head, parts };
}

const bullets = (s?: string): string[] => {
  if (!s) return [];
  const out: string[] = [];
  for (const line of s.split('\n')) {
    if (/^- /.test(line)) out.push(line.slice(2).trim());
    else if (line.trim() && out.length) out[out.length - 1] += '\n' + line;
  }
  return out;
};

/** Read a balanced {...} literal beginning at `from`; returns end index (exclusive). */
export function balancedEnd(s: string, from: number): number {
  let depth = 0; let q = '';
  for (let i = from; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'" || c === '`') q = c;
    else if (c === '{' || c === '[') depth++;
    else if (c === '}' || c === ']') { depth--; if (depth === 0) return i + 1; }
  }
  return -1;
}

/** Normalise `::fig name {relaxed literal}` to `::fig name {strict JSON}` on a single line. */
export function normaliseFigures(body: string, err: (m: string) => void): { body: string; figs: DiagramRef[] } {
  const figs: DiagramRef[] = [];
  let out = ''; let i = 0;
  const re = /^::fig ([\w-]+)[ ]*/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    out += body.slice(i, m.index);
    const start = m.index + m[0].length;
    if (body[start] === '{') {
      const end = balancedEnd(body, start);
      if (end < 0) { err(`unbalanced literal in ::fig ${m[1]}`); i = start; continue; }
      try {
        const props = evalLiteral(body.slice(start, end));
        figs.push({ name: m[1], props });
        out += `::fig ${m[1]} ${JSON.stringify(props)}`;
      } catch (e) { err(`bad literal in ::fig ${m[1]}: ${(e as Error).message}`); }
      i = end; re.lastIndex = end;
    } else { figs.push({ name: m[1], props: {} }); out += `::fig ${m[1]} {}`; i = start; }
  }
  return { body: out + body.slice(i), figs };
}

export function parseQuestions(
  text: string, ctx: { book: BookId; chapter: string; section: string; lesson: string }, err: (m: string) => void,
): { questions: Question[]; verify: VerifySpec[] } {
  const questions: Question[] = []; const verify: VerifySpec[] = [];
  const blocks: { head: string; lines: { line: string; fenced: boolean }[] }[] = [];
  for (const l of linesWithFence(text)) {
    if (!l.fenced && /^## /.test(l.line)) blocks.push({ head: l.line.slice(3), lines: [] });
    else if (blocks.length) blocks[blocks.length - 1].lines.push(l);
    else if (l.line.trim()) err(`text before first question: "${l.line.slice(0, 40)}"`);
  }
  for (const b of blocks) {
    const [slug, diff, type, tags, time] = b.head.split('|').map((s) => s.trim());
    const id = `${ctx.lesson}-${slug}`;
    const e = (m: string) => err(`${id}: ${m}`);
    const difficulty = DIFFICULTY_KEYS.indexOf(diff as never) as Difficulty;
    if (difficulty < 1) e(`unknown difficulty "${diff}"`);
    if (!(type in QUESTION_TYPES)) e(`unknown type "${type}"`);
    let mode: 'stem' | 'choice' | 'why' | 'hint' | 'expl' = 'stem';
    const stem: string[] = []; const hint: string[] = []; const expl: string[] = [];
    const choices: { text: string[]; why: string[]; right: boolean }[] = [];
    const meta: Record<string, string> = {};
    for (const { line, fenced } of b.lines) {
      if (!fenced) {
        const mm = /^@(\w+):?\s*(.*)$/.exec(line);
        if (mm) {
          if (mm[1] === 'run' || mm[1] === 'calc') verify.push({ qid: id, kind: mm[1], arg: mm[2] });
          else meta[mm[1]] = mm[2];
          continue;
        }
        if (/^[=-] /.test(line)) { choices.push({ text: [line.slice(2)], why: [], right: line[0] === '=' }); mode = 'choice'; continue; }
        if (/^~ /.test(line)) { if (!choices.length) e('"~" before any choice'); else choices[choices.length - 1].why.push(line.slice(2)); mode = 'why'; continue; }
        if (/^\? /.test(line)) { hint.push(line.slice(2)); mode = 'hint'; continue; }
        if (/^! /.test(line)) { expl.push(line.slice(2)); mode = 'expl'; continue; }
      }
      if (mode === 'stem') stem.push(line);
      else if (mode === 'hint') hint.push(line);
      else if (mode === 'expl') expl.push(line);
      else if (mode === 'why') choices[choices.length - 1].why.push(line);
      else choices[choices.length - 1].text.push(line);
    }
    const j = (a: string[]) => a.join('\n').trim();
    const cs: Choice[] = choices.map((c) => ({ text: j(c.text), why: j(c.why) }));
    const rights = choices.map((c, i) => (c.right ? i : -1)).filter((i) => i >= 0);
    if (rights.length !== 1) e(`needs exactly one "=" answer, found ${rights.length}`);
    const explanation = j(expl);
    const answer = rights[0] ?? -1;
    if (cs[answer] && !cs[answer].why) cs[answer].why = 'Correct.';
    let diagram: DiagramRef | undefined;
    let stemText = j(stem);
    const nf = normaliseFigures(stemText, e);
    if (nf.figs.length) { diagram = nf.figs[0]; stemText = nf.body.replace(/^::fig .*$/m, '').replace(/\n{3,}/g, '\n\n').trim(); }
    const q: Question = {
      id, v: Number(meta.v ?? 1), hash: hash(stemText + JSON.stringify(cs.map((c) => c.text)) + answer), ...ctx,
      type: type as QuestionType, difficulty, tags: (tags ?? '').split(',').map((t) => t.trim()).filter(Boolean),
      prereqs: (meta.prereq ?? '').split(',').map((t) => t.trim()).filter(Boolean),
      time: time ? Number(time) : DEFAULT_TIME[difficulty] ?? 60,
      stem: stemText, choices: cs, answer, explanation,
      ...(hint.length ? { hint: j(hint) } : {}), ...(diagram ? { diagram } : {}),
    };
    questions.push(q);
  }
  return { questions, verify };
}

export function parseLesson(text: string, book: BookId, chapterNo: number, file: string, err: (m: string) => void): ParsedLesson | null {
  const { head, parts } = splitTop(text);
  const meta: Record<string, string> = {}; const concepts: RawConcept[] = []; const related: RelatedLink[] = [];
  for (const line of head.split('\n')) {
    if (!line.trim()) continue;
    const m = /^@(\w+):\s*(.*)$/.exec(line);
    if (!m) { err(`unexpected header line: "${line.slice(0, 60)}"`); continue; }
    if (m[1] === 'concept') {
      const [id, name, def, pre] = m[2].split(/\s+\|\s+/);
      if (!id || !name || !def) err(`malformed @concept: ${m[2].slice(0, 60)}`);
      concepts.push({ id, name, def: def ?? '', prereqs: (pre ?? '').split(',').map((s) => s.trim()).filter(Boolean) });
    } else if (m[1] === 'related') {
      const [lesson, why] = m[2].split(/\s+\|\s+/);
      related.push({ lesson: lesson.trim(), why: (why ?? '').trim() });
    } else meta[m[1]] = m[2].trim();
  }
  if (!meta.id || !meta.title) { err('missing @id or @title'); return null; }
  const sectionNo = meta.section ?? meta.id.replace(/[a-z]+$/, '');
  if (Number(sectionNo.split('.')[0]) !== chapterNo) err(`section ${sectionNo} is not in chapter ${chapterNo}`);
  const id = `${book}-${meta.id}`; const chapter = `${book}-${chapterNo}`; const section = `${book}-${sectionNo}`;
  const { body } = normaliseFigures(parts['lesson'] ?? '', err);
  const words = body.replace(/```[\s\S]*?```/g, ' ').replace(/^::fig .*$/gm, ' ').split(/\s+/).length;
  const formulas: Formula[] = bullets(parts['formulas']).map((b) => { const [name, fb, note] = b.split(/\s+::\s+/); return { name, body: fb ?? '', ...(note ? { note } : {}) }; });
  const flashcards: Flashcard[] = bullets(parts['flashcards']).map((b) => { const [front, back] = b.split(/\s+::\s+/); if (!back) err(`flashcard without back: ${front}`); return { id: `${id}-f${hash(front, 6)}`, front, back: back ?? '', lesson: id }; });
  const known = new Set(['objectives', 'lesson', 'takeaways', 'formulas', 'flashcards', 'questions', 'tests']);
  for (const k of Object.keys(parts)) if (!known.has(k)) err(`unknown part "# ${k}"`);
  const { questions, verify } = parseQuestions(parts['questions'] ?? '', { book, chapter, section, lesson: id }, err);
  return {
    id, book, chapter, section, title: meta.title, ref: meta.ref ?? sectionNo, file,
    minutes: meta.minutes ? Number(meta.minutes) : Math.max(3, Math.round(words / 170 + (body.match(/```/g)?.length ?? 0) / 2 * 0.6 + (body.match(/^::fig /gm)?.length ?? 0) * 0.8)),
    concepts, related,
    content: { id, objectives: bullets(parts['objectives']), body, takeaways: bullets(parts['takeaways']), formulas, flashcards },
    questions, verify, tests: /```cpp[^\n]*\n([\s\S]*?)\n```/.exec(parts['tests'] ?? '')?.[1] ?? '',
  };
}

/** toc.md:  `# Book title | subtitle`, blurb text, `## 1. Chapter | blurb`, `- 1.1 Section title` (`?` suffix = optional) */
export function parseToc(text: string, book: BookId) {
  const lines = text.split('\n');
  const [title, subtitle] = lines[0].replace(/^# /, '').split(' | ');
  const chapters: { id: string; number: number; title: string; blurb: string; book: BookId; sections: { id: string; number: string; title: string; lessons: string[] }[] }[] = [];
  const blurb: string[] = []; let note = '';
  for (const line of lines.slice(1)) {
    const c = /^## (\d+)\.\s+(.*)$/.exec(line);
    if (c) { const [t, b] = c[2].split(' | '); chapters.push({ id: `${book}-${c[1]}`, number: Number(c[1]), title: t, blurb: b ?? '', book, sections: [] }); continue; }
    const s = /^- ([\d.]+)\s+(.*)$/.exec(line);
    if (s && chapters.length) { chapters[chapters.length - 1].sections.push({ id: `${book}-${s[1]}`, number: s[1], title: s[2], lessons: [] }); continue; }
    if (line.startsWith('> ')) { note += line.slice(2) + ' '; continue; }
    if (line.trim() && !chapters.length) blurb.push(line.trim());
  }
  return { id: book, title, subtitle: subtitle ?? '', blurb: blurb.join(' '), ...(note ? { note: note.trim() } : {}), chapters };
}
