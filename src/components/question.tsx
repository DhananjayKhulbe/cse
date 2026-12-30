import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { BookOpen, Check, ChevronDown, Lightbulb, StickyNote, Strikethrough, X } from 'lucide-react';
import type { Question } from '@/content/types';
import { QUESTION_TYPES } from '@/content/types';
import { conceptById, lessonById } from '@/content';
import { Fig } from '@/diagrams/registry';
import { Button, Inline, Prose, btn } from './ui';
import { cx } from '@/lib/util';
import { annotateMistake, saveNote, targetKey, useStore } from '@/store';
import { MISTAKE_KINDS, type MistakeKind } from '@/db/schema';

const L = 'ABCDE';
export interface QViewProps { q: Question; order: number[]; selected?: number; crossed?: number[]; reveal: boolean; onSelect?: (c: number) => void; onCross?: (c: number) => void }
/** Stem plus answer cards. `selected`/`crossed` are canonical choice indices; `order` maps display position to them. */
export function QuestionView({ q, order, selected, crossed = [], reveal, onSelect, onCross }: QViewProps) {
  return <div><Prose text={q.stem} />{q.diagram && <Fig name={q.diagram.name} props={q.diagram.props} />}
    <div role="radiogroup" aria-label="Answer choices" className="mt-5 space-y-2.5">{order.map((c, i) => {
      const ch = q.choices[c]; const sel = selected === c; const right = c === q.answer; const x = crossed.includes(c) && !reveal; const state = reveal ? (right ? 'good' : sel ? 'bad' : 'none') : sel ? 'sel' : 'none';
      return <div key={c} className={cx('rounded-xl border transition-colors', state === 'good' ? 'border-good bg-good-dim' : state === 'bad' ? 'border-bad bg-bad-dim' : state === 'sel' ? 'border-accent bg-accent-dim' : 'border-line bg-card', !reveal && !sel && 'hover:border-line2')}>
        <div className="flex items-stretch"><button type="button" role="radio" aria-checked={sel} disabled={reveal || !onSelect} onClick={() => onSelect?.(c)} className={cx('flex-1 min-w-0 flex items-start gap-3 text-left p-3.5 cursor-pointer disabled:cursor-default', x && 'opacity-40')}>
          <span className={cx('w-6 h-6 rounded-md border grid place-items-center text-[12px] font-semibold shrink-0 mt-px', state === 'good' ? 'bg-good border-good text-[#06251a]' : state === 'bad' ? 'bg-bad border-bad text-[#2a0c0c]' : state === 'sel' ? 'bg-accent border-accent text-[#0b0c1a]' : 'border-line2 text-ink2')}>{state === 'good' ? <Check size={14} strokeWidth={3} /> : state === 'bad' ? <X size={14} strokeWidth={3} /> : L[i]}</span>
          <span className={cx('min-w-0 text-[15px] leading-relaxed', x && 'line-through decoration-ink2')} style={{ fontSize: 'calc(15px * var(--reading))' }}><Inline text={ch.text} /></span></button>
          {!reveal && onCross && <button type="button" aria-label={`${x ? 'Restore' : 'Cross out'} choice ${L[i]}`} title={`Cross out (Shift+${i + 1})`} aria-pressed={x} onClick={() => onCross(c)} className={cx('w-11 grid place-items-center shrink-0 rounded-r-xl', x ? 'text-ink' : 'text-ink3 hover:text-ink')}><Strikethrough size={16} /></button>}</div>
        {reveal && <div data-why className="px-3.5 pb-3.5 pl-[3.1rem] text-[14px] text-[#c9c9cf] -mt-1">{(right || sel) && <span className={cx('font-medium', right ? 'text-good' : 'text-bad')}>{right ? (sel ? 'Your answer, correct. ' : 'Correct answer. ') : 'Your answer. '}</span>}{!(right && ch.why === 'Correct.') && <Inline text={ch.why} />}</div>}
      </div>; })}</div></div>;
}

export function Hint({ text, open, onOpen }: { text: string; open: boolean; onOpen: () => void }) {
  return open ? <div className="mt-4 rounded-xl border border-[#4a3b16] bg-warn-dim px-4 py-3 text-[14.5px] flex gap-3"><Lightbulb size={17} className="text-warn shrink-0 mt-0.5" /><Inline text={text} /></div> : <Button variant="ghost" size="sm" className="mt-3 -ml-2" onClick={onOpen}><Lightbulb size={15} /> Show hint</Button>;
}

/** Everything shown after an answer: verdict, explanation, lesson link, mistake label and note. */
export function Feedback({ q, correct, attemptId, defaultOpen = true }: { q: Question; correct?: boolean; attemptId?: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen); const l = lessonById.get(q.lesson); const meta = useStore((s) => (attemptId ? s.mistakes.get(attemptId) : undefined));
  return <div className="mt-5 space-y-4">
    <div className="rounded-xl border border-line bg-card"><button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="w-full flex items-center justify-between px-4 h-12"><span className={cx('font-semibold text-[14.5px]', correct === true && 'text-good', correct === false && 'text-bad')}>{correct === true ? 'Correct' : correct === false ? 'Not quite' : 'Explanation'}</span><span className="flex items-center gap-1.5 text-[13px] text-ink2">{open ? 'Hide' : 'Show'} explanation <ChevronDown size={16} className={cx('transition-transform', open && 'rotate-180')} /></span></button>
      {open && <div className="px-4 pb-4 border-t border-line pt-4"><Prose text={q.explanation} className="sm" /><div className="flex flex-wrap items-center gap-2 mt-4">{l && <Link to={`/lesson/${l.id}`} className={btn('secondary', 'sm')}><BookOpen size={15} /> {l.ref} {l.title}</Link>}</div><div className="mt-3 text-[13px] text-ink2">Tests {q.tags.map((t, i) => <span key={t}>{i > 0 && ', '}<Link className="text-ink underline decoration-line2 underline-offset-2" to={`/concept/${t}`}>{conceptById.get(t)?.name ?? t}</Link></span>)} · {QUESTION_TYPES[q.type]}</div></div>}</div>
    {correct === false && attemptId && <div><div className="text-[13px] text-ink2 mb-2">What went wrong?</div><div className="flex flex-wrap gap-2">{(Object.keys(MISTAKE_KINDS) as MistakeKind[]).map((k) => <button key={k} type="button" aria-pressed={meta?.kind === k} onClick={() => void annotateMistake(attemptId, { kind: meta?.kind === k ? undefined : k })} className={cx('h-8 px-3 rounded-full border text-[13px]', meta?.kind === k ? 'border-accent bg-accent-dim text-[#c7ccff]' : 'border-line text-ink2 hover:text-ink')}>{MISTAKE_KINDS[k]}</button>)}</div></div>}
    <NoteBox type="question" target={q.id} seed={q.seed} />
  </div>;
}
export function NoteBox({ type, target, seed, placeholder = 'Write a note to your future self' }: { type: 'lesson' | 'question'; target: string; seed?: number; placeholder?: string }) {
  const id = targetKey(type, target, seed); const saved = useStore((s) => s.notes.get(id)?.text ?? ''); const [open, setOpen] = useState(!!saved); const [text, setText] = useState(saved); const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle');
  useEffect(() => { setText(saved); setOpen(!!saved); setState('idle'); }, [id]);
  useEffect(() => { if (text === saved) return; setState('saving'); const t = setTimeout(() => { void saveNote(type, target, text, seed).then(() => setState('saved')); }, 500); return () => clearTimeout(t); }, [text]);
  if (!open) return <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setOpen(true)}><StickyNote size={15} /> Add a note</Button>;
  return <div><div className="flex justify-between text-[13px] text-ink2 mb-1.5"><span>Personal note</span><span aria-live="polite">{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : ''}</span></div><textarea value={text} onChange={(e) => setText(e.target.value)} onBlur={() => { if (text !== saved) void saveNote(type, target, text, seed).then(() => setState('saved')); }} rows={3} placeholder={placeholder} aria-label="Personal note" className="w-full rounded-lg bg-raised border border-line px-3 py-2 focus:border-accent outline-none resize-y" /></div>;
}
