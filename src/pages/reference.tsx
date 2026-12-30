import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft, FileText, Search, Sigma } from 'lucide-react';
import { bookById, chapterById, lessonById, loadAll } from '@/content';
import type { BookId } from '@/content/types';
import { BookDot, Card, Empty, H2, Inline, PageHead, Select, Spinner, btn, inputCls } from '@/components/ui';
import { LessonBody } from '@/components/lesson';
import { useAsync } from '@/lib/hooks';
import { cx } from '@/lib/util';

/** Reference sheets are plain Markdown in content/reference: first line "# Title", second "> summary". Drop a file in to add one. */
const raw = import.meta.glob('/content/reference/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const sheets = Object.entries(raw).map(([p, t]) => { const slug = p.replace(/^.*\/(\d+-)?|\.md$/g, ''); return { slug, order: p, title: /^# (.+)$/m.exec(t)?.[1] ?? slug, sub: /^> (.+)$/m.exec(t)?.[1] ?? '', body: t.replace(/^# .+\n/m, '').replace(/^> .+\n/m, '') }; }).sort((a, b) => a.order.localeCompare(b.order));

export default function ReferencePage() {
  return <div className="space-y-6"><PageHead title="Reference" sub="Sheets to keep open while you work." /><div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3"><Link to="/reference/formulas" className="bg-card border border-line rounded-xl p-4 hover:border-line2 flex gap-3"><Sigma size={18} className="text-accent mt-0.5 shrink-0" /><span><span className="block font-medium">Formula sheet</span><span className="block text-[13px] text-ink2 mt-0.5">Every formula from every lesson, searchable</span></span></Link>{sheets.map((s) => <Link key={s.slug} to={`/reference/${s.slug}`} className="bg-card border border-line rounded-xl p-4 hover:border-line2 flex gap-3"><FileText size={18} className="text-ink2 mt-0.5 shrink-0" /><span><span className="block font-medium">{s.title}</span><span className="block text-[13px] text-ink2 mt-0.5">{s.sub}</span></span></Link>)}</div></div>;
}
export function SheetPage() { const { slug = '' } = useParams(); if (slug === 'formulas') return <Formulas />; const s = sheets.find((x) => x.slug === slug); return <div><Link to="/reference" className={btn('ghost', 'sm', '-ml-2 mb-2')}><ArrowLeft size={16} />Reference</Link>{s ? <><PageHead title={s.title} sub={s.sub} /><LessonBody body={s.body} /></> : <Empty icon={FileText} title="No such sheet" />}</div>; }
function Formulas() {
  const { data } = useAsync(loadAll, []); const [q, setQ] = useState(''); const [book, setBook] = useState<BookId | 'all'>('all'); const groups = useMemo(() => (data ?? []).map((c) => ({ ch: chapterById.get(c.id)!, fs: c.lessons.flatMap((l) => l.formulas.map((f) => ({ ...f, l: lessonById.get(l.id)! }))) })).filter((g) => g.fs.length).sort((a, b) => a.ch.book.localeCompare(b.ch.book) * -1 || a.ch.number - b.ch.number), [data]); if (!data) return <Spinner />;
  const vis = groups.filter((g) => book === 'all' || g.ch.book === book).map((g) => ({ ...g, fs: g.fs.filter((f) => !q || `${f.name} ${f.body} ${f.note ?? ''}`.toLowerCase().includes(q.toLowerCase())) })).filter((g) => g.fs.length);
  return <div><Link to="/reference" className={btn('ghost', 'sm', '-ml-2 mb-2')}><ArrowLeft size={16} />Reference</Link><PageHead title="Formula sheet" /><div className="flex gap-2 mb-5"><div className="relative flex-1"><Search size={16} className="absolute left-3 top-3 text-ink3" /><input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search formulas" placeholder="Search formulas" className={cx(inputCls, 'pl-9')} /></div><Select label="Textbook" className="w-auto!" value={book} onChange={setBook} options={[{ value: 'all', label: 'All' }, { value: 'sys', label: 'Systems' }, { value: 'dsa', label: 'Algorithms' }, { value: 'cpp', label: 'C++' }]} /></div>
    {vis.map((g) => <section key={g.ch.id} className="mb-6"><H2><span className="flex items-center gap-2"><BookDot book={g.ch.book} />{bookById.get(g.ch.book)!.title}: {g.ch.number}. {g.ch.title}</span></H2><Card className="divide-y divide-line">{g.fs.map((f) => <div key={f.l.id + f.name} className="px-4 py-3 sm:grid grid-cols-[13rem_1fr] gap-4"><Link to={`/lesson/${f.l.id}`} className="text-[13.5px] text-ink2 hover:text-ink">{f.name}</Link><div className="min-w-0 overflow-x-auto"><Inline text={f.body} />{f.note && <div className="text-[13px] text-ink2 mt-1"><Inline text={f.note} /></div>}</div></div>)}</Card></section>)}{!vis.length && <Empty icon={Sigma} title="No formulas match" />}</div>;
}
