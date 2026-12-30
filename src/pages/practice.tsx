import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Bookmark, CalendarDays, CircleAlert, Clock, FileText, Gauge, Play, Repeat2, Shuffle, SlidersHorizontal, Target, type LucideIcon } from 'lucide-react';
import { bookById, books, chapterHasContent, chapterById } from '@/content';
import { Badge, Button, Card, H2, Modal, PageHead, Select, btn } from '@/components/ui';
import { dayKey, cx, fmtWhen } from '@/lib/util';
import { masteryOf, useStore } from '@/store';
import { mistakeJournal } from '@/engine/analytics';
import { dueConcepts, weakConcepts } from '@/engine/select';
import { startBookmarked, startDaily, startExam, startMistakes, startMixed, startQuick, startReview, startWeakness } from '@/engine/start';
import { PlanCard, resumeTarget } from './dashboard';
import { scoreOf } from './report';

export default function PracticePage() {
  const s = useStore(); const nav = useNavigate(); const [err, setErr] = useState(''); const [exam, setExam] = useState(false); const daily = [...s.sessions.values()].find((x) => x.daily === dayKey()); const open = [...s.sessions.values()].filter((x) => x.status === 'active').sort((a, b) => b.updated - a.updated);
  const miss = useMemo(() => mistakeJournal(s.attempts, s.mistakes).filter((r) => !r.resolved).length, [s.attempts, s.mistakes]); const due = dueConcepts(s.srs, Date.now()).length; const weak = weakConcepts(masteryOf(s)).length; const marks = [...s.bookmarks.values()].filter((b) => b.type === 'question').length;
  const go = (p: Promise<{ id: string; status: string }>) => { setErr(''); void p.then((x) => nav(x.status === 'done' ? `/session/${x.id}/report` : `/session/${x.id}`), (e: Error) => setErr(e.message)); };
  const M = ({ icon: I, title, sub, n, off, on }: { icon: LucideIcon; title: string; sub: string; n?: ReactNode; off?: string; on: () => void }) => <button type="button" disabled={!!off} onClick={on} className={cx('text-left bg-card border border-line rounded-xl p-4 flex gap-3.5 transition-colors', off ? 'opacity-55' : 'hover:border-line2')}><I size={19} className="text-accent shrink-0 mt-0.5" strokeWidth={1.8} /><span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="font-medium text-[15px]">{title}</span>{n}</span><span className="block text-[13px] text-ink2 mt-0.5">{off ?? sub}</span></span></button>;
  return <div className="space-y-6"><PageHead title="Practice" sub="Every answer is saved the moment you give it." />
    {err && <div role="alert" className="rounded-xl border border-bad bg-bad-dim px-4 py-3 text-[14px]">{err}</div>}
    {open.length > 0 && <section><H2>In progress</H2><Card className="divide-y divide-line">{open.slice(0, 4).map((x) => <Link key={x.id} to={`/session/${x.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-raised first:rounded-t-xl last:rounded-b-xl"><span className="min-w-0"><span className="block font-medium truncate">{x.title}</span><span className="block text-[12.5px] text-ink2">Question {x.index + 1} of {x.items.length} · {fmtWhen(x.updated)}</span></span><span className={btn('secondary', 'sm')}><Play size={13} fill="currentColor" />Resume</span></Link>)}</Card></section>}
    <div className="grid lg:grid-cols-[1fr_1fr] gap-4 items-start"><Card className="p-5"><div className="flex items-center justify-between"><div className="flex items-center gap-2 font-semibold"><CalendarDays size={18} className="text-accent" />Daily challenge</div>{daily?.status === 'done' && <Badge tone="good">{scoreOf(daily).right}/10 today</Badge>}</div><p className="text-[14px] text-ink2 mt-1.5">Ten questions in a fixed difficulty mix, drawn from the chapters you have opened. The set stays the same all day.</p><Button variant="primary" size="lg" className="w-full mt-4" onClick={() => go(startDaily())}>{!daily ? 'Start today’s ten' : daily.status === 'done' ? 'See today’s report' : 'Continue'}</Button></Card><PlanCard /></div>
    <section><H2>Modes</H2><div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
      <M icon={Play} title="Quick practice" sub="Ten questions with instant feedback, from chapters you have opened." on={() => go(startQuick(10))} />
      <M icon={Repeat2} title="Spaced review" sub="One question for each concept that is due." n={due > 0 && <Badge tone="accent">{due}</Badge>} off={due ? undefined : 'Nothing is due right now.'} on={() => go(startReview())} />
      <M icon={Gauge} title="Weakness" sub="Prioritises your lowest-mastery concepts." off={weak ? undefined : 'Answer some questions first so weak spots can be found.'} on={() => go(startWeakness())} />
      <M icon={CircleAlert} title="Mistakes" sub="Questions whose latest answer was wrong." n={miss > 0 && <Badge>{miss}</Badge>} off={miss ? undefined : 'No open mistakes.'} on={() => go(startMistakes())} />
      <M icon={Shuffle} title="Mixed practice" sub="Interleaves chapters and books, which improves transfer." on={() => go(startMixed())} />
      <M icon={Bookmark} title="Bookmarked" sub="The questions you saved." n={marks > 0 && <Badge>{marks}</Badge>} off={marks ? undefined : 'Bookmark questions while practising to collect them here.'} on={() => go(startBookmarked())} />
      <M icon={FileText} title="Chapter exam" sub="Timed, no feedback until you submit." on={() => setExam(true)} />
      <M icon={SlidersHorizontal} title="Custom quiz" sub="Choose topics, difficulty, length and timing." on={() => nav('/bank')} />
      <M icon={Target} title="Learn mode" sub="Read a section, then answer its questions." on={() => nav(resumeTarget(s)?.to.startsWith('/lesson') ? resumeTarget(s)!.to : '/library')} /></div></section>
    <ExamPicker open={exam} onClose={() => setExam(false)} onStart={(c) => go(startExam(c))} /></div>;
}
function ExamPicker({ open, onClose, onStart }: { open: boolean; onClose: () => void; onStart: (c: string) => void }) {
  const opts = books.flatMap((b) => b.chapters.filter((c) => chapterHasContent(c.id)).map((c) => ({ value: c.id, label: `${bookById.get(b.id)!.title}: ${c.number}. ${c.title}` }))); const [c, setC] = useState(opts[0]?.value ?? ''); return <Modal open={open} onClose={onClose} title="Chapter exam"><Select label="Chapter" value={c} onChange={setC} options={opts} /><ul className="text-[14px] text-ink2 mt-4 space-y-1.5"><li className="flex gap-2"><FileText size={16} className="mt-0.5 shrink-0" />10–25 questions across every section of {chapterById.get(c)?.title ?? 'the chapter'}</li><li className="flex gap-2"><Clock size={16} className="mt-0.5 shrink-0" />Time limit of 1.25× the expected solving time. The clock pauses if you close the app.</li></ul><Button variant="primary" size="lg" className="w-full mt-5" onClick={() => onStart(c)}>Start exam</Button></Modal>;
}
