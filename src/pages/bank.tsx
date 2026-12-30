import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ChevronDown, ListFilter, RotateCcw, Shuffle } from 'lucide-react';
import { books, chapterById, chapterHasContent, conceptById, concepts, lessonById, sectionById } from '@/content';
import { DIFFICULTY_NAMES, QUESTION_TYPES, type Difficulty, type QuestionMeta, type QuestionType } from '@/content/types';
import { Badge, Button, Card, Chip, DifficultyBadge, Empty, H2, PageHead, Segmented, Toggle, inputCls } from '@/components/ui';
import { cx } from '@/lib/util';
import { EMPTY_FILTER, type Filter, type StatusFilter } from '@/engine/select';
import { customPool, startCustom } from '@/engine/start';
import { statusOf, useStore } from '@/store';
import { useAsync } from '@/lib/hooks';
import { loadChapter } from '@/content';
import { plain } from '@/lib/markdown';

const STATUS: { v: StatusFilter; l: string }[] = [{ v: 'unattempted', l: 'Unattempted' }, { v: 'incorrect', l: 'Last answer wrong' }, { v: 'correct', l: 'Last answer right' }, { v: 'bookmarked', l: 'Bookmarked' }, { v: 'due', l: 'Due for review' }];
const flip = <T,>(a: T[], x: T): T[] => (a.includes(x) ? a.filter((y) => y !== x) : [...a, x]);
const KEY = 'stack-bank';
interface Saved { f: Filter; count: number; limit: number; exam: boolean; order: 'mixed' | 'difficulty' | 'book'; fresh: boolean }
const START: Saved = { f: EMPTY_FILTER, count: 15, limit: 0, exam: false, order: 'mixed', fresh: true };
/** Filter choices survive leaving the page; they are view state, not progress, so sessionStorage is enough. */
const restore = (): Saved => { try { const s = JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); return s ? { ...START, ...s, f: { ...EMPTY_FILTER, ...s.f } } : START; } catch { return START; } };

export default function BankPage() {
  const s = useStore(); const nav = useNavigate(); const [params] = useSearchParams(); const [o, setO] = useState<Saved>(() => { const c = params.get('concept'); return c ? { ...START, f: { ...EMPTY_FILTER, concepts: [c] } } : restore(); }); const [cq, setCq] = useState(''); const [show, setShow] = useState(40); const [err, setErr] = useState('');
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(o)); } catch { /* private mode */ } setShow(40); }, [o]);
  const f = o.f; const setF = (p: Partial<Filter>) => setO((x) => ({ ...x, f: { ...x.f, ...p } })); const status = statusOf(s);
  const pool = useMemo(() => customPool(f, o.fresh), [f, o.fresh, s.attempts, s.bookmarks, s.srs]);
  const chapters = books.filter((b) => !f.books.length || f.books.includes(b.id)).flatMap((b) => b.chapters.filter((c) => chapterHasContent(c.id))); const sections = f.chapters.flatMap((c) => chapterById.get(c)?.sections.filter((x) => x.lessons.length) ?? []);
  const cHits = cq.trim() ? concepts.filter((c) => c.name.toLowerCase().includes(cq.toLowerCase()) && !f.concepts.includes(c.id)).slice(0, 8) : [];
  const active = f.books.length + f.chapters.length + f.sections.length + f.concepts.length + f.difficulties.length + f.types.length + f.status.length; const n = Math.min(o.count, pool.length); const mins = Math.round((pool.reduce((t, q) => t + q.time, 0) / Math.max(1, pool.length)) * n / 60);
  const group = (title: string, body: React.ReactNode, on: number, open = false) => <Fold key={title} title={title} n={on} open={open || on > 0}>{body}</Fold>;
  return <div><PageHead title="Question Bank" sub="Filter the bank, then start a quiz from whatever matches." right={active > 0 ? <Button size="sm" variant="ghost" onClick={() => setO({ ...o, f: EMPTY_FILTER })}><RotateCcw size={14} />Clear filters</Button> : undefined} />
    <div className="grid lg:grid-cols-[1fr_320px] gap-5 items-start"><div className="space-y-4 min-w-0"><Card className="px-4 divide-y divide-line">
      {group('Textbook', <Row>{books.map((b) => <Chip key={b.id} on={f.books.includes(b.id)} onClick={() => { const bs = flip(f.books, b.id as string); setF({ books: bs, chapters: f.chapters.filter((c) => !bs.length || bs.includes(chapterById.get(c)!.book)), sections: [] }); }}>{b.title}</Chip>)}</Row>, f.books.length, true)}
      {group('Status', <Row>{STATUS.map((x) => <Chip key={x.v} on={f.status.includes(x.v)} onClick={() => setF({ status: flip(f.status, x.v) })}>{x.l}</Chip>)}</Row>, f.status.length, true)}
      {group('Difficulty', <Row>{([1, 2, 3, 4, 5] as Difficulty[]).map((d) => <Chip key={d} on={f.difficulties.includes(d)} onClick={() => setF({ difficulties: flip(f.difficulties, d) })}>{DIFFICULTY_NAMES[d]}</Chip>)}</Row>, f.difficulties.length, true)}
      {group('Chapter', <Row>{chapters.map((c) => <Chip key={c.id} on={f.chapters.includes(c.id)} onClick={() => { const cs = flip(f.chapters, c.id); setF({ chapters: cs, sections: f.sections.filter((x) => cs.includes(sectionById.get(x)!.chapter)) }); }}>{books.length > 1 && f.books.length !== 1 ? `${{ sys: 'Sys', dsa: 'DSA', cpp: 'C++' }[c.book]} ` : ''}{c.number}. {c.title}</Chip>)}</Row>, f.chapters.length)}
      {sections.length > 0 && group('Section', <Row>{sections.map((x) => <Chip key={x.id} on={f.sections.includes(x.id)} onClick={() => setF({ sections: flip(f.sections, x.id) })}>{x.number} {x.title}</Chip>)}</Row>, f.sections.length, true)}
      {group('Concept', <><input value={cq} onChange={(e) => setCq(e.target.value)} placeholder="Type a concept, e.g. cache" aria-label="Find a concept" className={cx(inputCls, 'mb-2.5')} /><Row>{f.concepts.map((c) => <Chip key={c} on onClick={() => setF({ concepts: flip(f.concepts, c) })}>{conceptById.get(c)?.name ?? c}</Chip>)}{cHits.map((c) => <Chip key={c.id} on={false} onClick={() => { setF({ concepts: [...f.concepts, c.id] }); setCq(''); }}>{c.name}</Chip>)}</Row></>, f.concepts.length)}
      {group('Question type', <Row>{(Object.keys(QUESTION_TYPES) as QuestionType[]).map((t) => <Chip key={t} on={f.types.includes(t)} onClick={() => setF({ types: flip(f.types, t as string) })}>{QUESTION_TYPES[t]}</Chip>)}</Row>, f.types.length)}</Card>
      <section><H2 right={<span className="text-[13px] text-ink2 tnum">{pool.length} matching</span>}>Questions</H2>{!pool.length ? <Empty icon={ListFilter} title="No questions match">Remove a filter to widen the search.</Empty> : <><Card className="divide-y divide-line">{pool.slice(0, show).map((q) => <QRow key={q.id} q={q} st={status.get(q.id)} />)}</Card>{pool.length > show && <Button className="w-full mt-3" onClick={() => setShow(show + 80)}>Show more</Button>}</>}</section></div>
      <Card className="p-4 lg:sticky lg:top-6 order-first lg:order-none"><H2>Custom quiz</H2><div className="space-y-4"><div><div className="flex justify-between text-[13px] text-ink2 mb-1.5"><span>Questions</span><span className="tnum text-ink">{n}</span></div><input type="range" aria-label="Number of questions" min={5} max={60} step={5} value={o.count} onChange={(e) => setO({ ...o, count: Number(e.target.value) })} className="w-full accent-accent" /></div>
        <div><div className="text-[13px] text-ink2 mb-1.5">Time limit</div><Segmented full label="Time limit" value={String(o.limit)} onChange={(v) => setO({ ...o, limit: Number(v) })} options={[{ value: '0', label: 'None' }, { value: '10', label: '10 m' }, { value: '20', label: '20 m' }, { value: '45', label: '45 m' }]} /></div>
        <div><div className="text-[13px] text-ink2 mb-1.5">Order</div><Segmented full label="Order" value={o.order} onChange={(v) => setO({ ...o, order: v })} options={[{ value: 'mixed', label: 'Shuffled' }, { value: 'difficulty', label: 'Easy first' }, { value: 'book', label: 'Book order' }]} /></div>
        <div className="divide-y divide-line border-y border-line"><Toggle on={o.exam} onChange={(v) => setO({ ...o, exam: v })} label="Hide answers until the end" /><Toggle on={o.fresh} onChange={(v) => setO({ ...o, fresh: v })} label="Include generated questions" sub="New numbers every time" /></div>
        {err && <p role="alert" className="text-bad text-[13px]">{err}</p>}<Button variant="primary" size="lg" className="w-full" disabled={!pool.length} onClick={() => void startCustom({ filter: f, count: o.count, limitMin: o.limit, exam: o.exam, order: o.order, fresh: o.fresh }).then((x) => nav(`/session/${x.id}`), (e: Error) => setErr(e.message))}><Shuffle size={16} />Start {n} question{n === 1 ? '' : 's'}</Button><p className="text-[12.5px] text-ink3 text-center">About {Math.max(1, mins)} min at the expected pace</p></div></Card></div></div>;
}
const Row = ({ children }: { children: React.ReactNode }) => <div className="flex flex-wrap gap-2">{children}</div>;
function Fold({ title, n, open: init, children }: { title: string; n: number; open: boolean; children: React.ReactNode }) { const [open, setOpen] = useState(init); return <div className="py-1"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="w-full flex items-center justify-between h-11"><span className="flex items-center gap-2 text-[14px] font-medium">{title}{n > 0 && <Badge tone="accent">{n}</Badge>}</span><ChevronDown size={16} className={cx('text-ink2 transition-transform', open && 'rotate-180')} /></button>{open && <div className="pb-3.5">{children}</div>}</div>; }
export function QRow({ q, st }: { q: QuestionMeta; st?: { last: boolean; n: number } }) {
  const l = lessonById.get(q.lesson)!; const gen = q.id.startsWith('gen-'); const { data } = useAsync(async () => (gen ? null : (await loadChapter(l.chapter)).questions.find((x) => x.id === q.id)), [q.id]); const text = gen ? 'Generated: new numbers every time' : data ? plain(data.stem).replace(/\$/g, '') : '…';
  return <Link to={`/question/${q.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-raised first:rounded-t-xl last:rounded-b-xl"><i className={cx('w-2 h-2 rounded-full shrink-0', !st ? 'border border-line2' : st.last ? 'bg-good' : 'bg-bad')} title={!st ? 'Not attempted' : st.last ? 'Last answer correct' : 'Last answer wrong'} /><span className="min-w-0 flex-1"><span className="block text-[14px] truncate">{text}</span><span className="block text-[12.5px] text-ink2 truncate">{l.ref} {l.title} · {QUESTION_TYPES[q.type]}</span></span><DifficultyBadge d={q.difficulty} /></Link>;
}
