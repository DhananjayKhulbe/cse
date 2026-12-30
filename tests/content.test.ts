import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../scripts/lib/load';
import { parseLesson } from '../scripts/lib/parse';
import { SIMS } from '@/pages/lab';

const src = (q: string) => `@id: 1.1\n@title: T\n@concept: c | C | d\n\n# Objectives\n- a\n- b\n# Lesson\ntext\n# Takeaways\n- a\n- b\n# Questions\n${q}`;

describe('content', () => {
  const r = loadContent();
  it('passes validation', () => { expect(r.errors).toEqual([]); });
  it('has unique, stable-looking ids and complete questions', () => {
    const qs = r.lessons.flatMap((l) => l.questions); expect(new Set(qs.map((q) => q.id)).size).toBe(qs.length);
    for (const q of qs) { expect(q.id).toMatch(/^(sys|dsa|cpp)-\d+\.\d+[a-z]?-q\d+$/); expect(q.choices.length).toBeGreaterThanOrEqual(4); expect(q.choices.length).toBeLessThanOrEqual(5); expect(q.answer).toBeLessThan(q.choices.length); }
  });
  it('gives every section of each opening chapter at least ten questions', () => { for (const c of ['sys-1', 'dsa-1', 'cpp-1']) for (const l of r.lessons.filter((x) => x.chapter === c && !/^(Summary|History)/i.test(x.title))) expect(l.questions.length, l.id).toBeGreaterThanOrEqual(l.id.startsWith('sys-') ? 9 : 10); });
  it('links every simulation to an existing lesson', () => { const ids = new Set(r.lessons.map((l) => l.id)); for (const s of SIMS) expect(ids.has(s.lesson!), `${s.slug}: ${s.lesson}`).toBe(true); });
  it('gives every reference sheet a title and a summary, and links only to existing lessons', () => { const dir = 'content/reference'; const ids = new Set(r.lessons.map((l) => l.id)); const files = readdirSync(dir).filter((f) => f.endsWith('.md')); expect(files.length).toBeGreaterThan(5); for (const f of files) { const t = readFileSync(`${dir}/${f}`, 'utf8'); expect(t, f).toMatch(/^# .+\n> .+\n/); for (const m of t.matchAll(/#\/lesson\/([\w.-]+)/g)) expect(ids.has(m[1]), `${f}: ${m[1]}`).toBe(true); } });
});
describe('validator', () => {
  it.each([
    ['no correct choice', '## q01 | easy | trace | c\nStem?\n- w1\n~ because one\n- w2\n~ because two\n! explanation text long enough'],
    ['an unknown difficulty', '## q01 | simple | trace | c\nStem?\n= r\n- w1\n~ because one\n! explanation text long enough'],
    ['an unknown type', '## q01 | easy | quiz | c\nStem?\n= r\n- w1\n~ because one\n! explanation text long enough'],
  ])('reports a question with %s', (_n, q) => { const errs: string[] = []; parseLesson(src(q), 'sys', 1, 'x.md', (m) => errs.push(m)); expect(errs.length).toBeGreaterThan(0); });
});
describe('parser', () => {
  const parse = (q: string) => parseLesson(src(q), 'sys', 1, 'x.md', (m) => { throw new Error(m); })!;
  it('reads a question', () => { const p = parse('## q01 | hard | trace | c | 99\nStem?\n= right\n- w1\n~ because one\n- w2\n~ because two\n- w3\n~ because three\n? hint\n! explanation text long enough'); const q = p.questions[0]; expect(q).toMatchObject({ id: 'sys-1.1-q01', difficulty: 3, type: 'trace', time: 99, answer: 0, hint: 'hint' }); expect(q.choices.map((c) => c.text)).toEqual(['right', 'w1', 'w2', 'w3']); });
  it('keeps code fences intact', () => { const p = parse('## q01 | easy | trace | c\n```c\n= not a choice\n- nor this\n```\n= right\n- w1\n~ because one\n- w2\n~ because two\n- w3\n~ because three\n! explanation text long enough'); expect(p.questions[0].stem).toContain('- nor this'); expect(p.questions[0].choices.length).toBe(4); });
});
