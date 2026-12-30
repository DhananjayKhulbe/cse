/** Full-text search over bundled content. The index is built on first use, entirely on the device. */
import MiniSearch from 'minisearch';
import { conceptById, concepts, lessonById, lessons, loadAll } from '@/content';
import { plain } from './markdown';
import type { BookId } from '@/content/types';

export type HitKind = 'lesson' | 'definition' | 'formula' | 'question';
export interface Doc { id: string; kind: HitKind; title: string; text: string; extra: string; to: string; book: BookId; where: string }
let p: Promise<MiniSearch<Doc>> | null = null; const docs = new Map<string, Doc>();
export function buildSearch(): Promise<MiniSearch<Doc>> {
  return (p ??= loadAll().then((chs) => {
    const all: Doc[] = []; const where = (l: string) => { const m = lessonById.get(l)!; return `${m.ref} ${m.title}`; };
    for (const l of lessons) all.push({ id: `l:${l.id}`, kind: 'lesson', title: l.title, text: '', extra: l.concepts.map((c) => conceptById.get(c)?.name).join(' '), to: `/lesson/${l.id}`, book: l.book, where: `${l.ref}` });
    for (const c of concepts) all.push({ id: `c:${c.id}`, kind: 'definition', title: c.name, text: plain(c.def), extra: '', to: `/concept/${c.id}`, book: c.book, where: where(c.lesson) });
    for (const ch of chs) {
      for (const l of ch.lessons) { const d = all.find((x) => x.id === `l:${l.id}`)!; d.text = plain([l.body, ...l.takeaways].join('\n')); l.formulas.forEach((f, i) => all.push({ id: `f:${l.id}:${i}`, kind: 'formula', title: f.name, text: plain(f.body), extra: f.note ?? '', to: `/lesson/${l.id}`, book: d.book, where: where(l.id) })); }
      for (const q of ch.questions) all.push({ id: `q:${q.id}`, kind: 'question', title: plain(q.stem).slice(0, 110), text: plain(q.stem), extra: q.tags.map((t) => conceptById.get(t)?.name).join(' '), to: `/question/${q.id}`, book: q.book, where: where(q.lesson) });
    }
    const ms = new MiniSearch<Doc>({ fields: ['title', 'extra', 'text'], idField: 'id', searchOptions: { boost: { title: 4, extra: 2 }, prefix: true, fuzzy: (t) => (t.length > 4 ? 0.15 : false), combineWith: 'AND' } });
    for (const d of all) docs.set(d.id, d); ms.addAll(all); return ms;
  }));
}
const RANK: Record<HitKind, number> = { lesson: 1.6, definition: 1.5, formula: 1.1, question: 0.7 };
export async function search(q: string, kind: HitKind | 'all', limit = 40): Promise<Doc[]> {
  if (!q.trim()) return []; const ms = await buildSearch();
  return ms.search(q).map((r) => ({ d: docs.get(r.id as string)!, s: r.score * RANK[docs.get(r.id as string)!.kind] })).filter((x) => kind === 'all' || x.d.kind === kind).sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.d);
}
