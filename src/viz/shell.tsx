import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { IconButton, inputCls } from '@/components/ui';
import { cx } from '@/lib/util';
import { highlight } from '@/lib/markdown';
import { useStore } from '@/store';

export interface Frame { note: string; line?: number | number[]; vars?: Record<string, string | number> }

/** Shared player for every step-through visualization. Arrow keys and space work while it has focus. */
export function Viz<F extends Frame>({ title, frames, render, code, lang = 'cpp', inputs, resetKey }: { title: string; frames: F[]; render: (f: F, i: number) => ReactNode; code?: string; lang?: string; inputs?: ReactNode; resetKey?: string }) {
  const [i, setI] = useState(0); const [playing, setPlaying] = useState(false); const [speed, setSpeed] = useState(1); const last = frames.length - 1; const cur = Math.min(i, last); const f = frames[cur];
  useEffect(() => { setI(0); setPlaying(false); }, [resetKey]);
  useEffect(() => { if (!playing) return; if (cur >= last) { setPlaying(false); return; } const t = setTimeout(() => setI(cur + 1), 1300 / speed); return () => clearTimeout(t); }, [playing, cur, last, speed]);
  const go = (n: number) => { setPlaying(false); setI(Math.max(0, Math.min(last, n))); };
  if (!f) return null;
  return <section aria-label={title} tabIndex={0} className="my-5 rounded-xl border border-line bg-[#0d0d0f] outline-none focus-visible:border-accent" onKeyDown={(e) => { if ((e.target as HTMLElement).matches('input,select,textarea')) return; if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); go(cur + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); go(cur - 1); } else if (e.key === ' ' && e.target === e.currentTarget) { e.preventDefault(); setPlaying((p) => !p); } }}>
    <div className="px-4 pt-3 pb-3 border-b border-line flex flex-wrap items-center justify-between gap-3"><h3 className="text-[14px] font-semibold">{title}</h3><span className="text-[12px] text-ink3">Interactive</span>{inputs && <div className="w-full flex flex-wrap gap-2 items-end">{inputs}</div>}</div>
    <div className={cx('p-4', code && 'lg:grid lg:grid-cols-[1.35fr_1fr] lg:gap-5')}><div className="min-w-0">{render(f, cur)}</div>{code && <Code code={code} lang={lang} line={f.line} />}</div>
    {f.vars && <div className="px-4 pb-3 flex flex-wrap gap-1.5">{Object.entries(f.vars).map(([k, v]) => <span key={k} className="font-mono text-[12px] px-2 py-0.5 rounded-md bg-raised border border-line"><span className="text-ink2">{k}</span> = {v}</span>)}</div>}
    <div className="px-4 pb-3 min-h-[3.4rem] text-[14px] text-[#dcdce0] leading-snug" aria-live="polite">{f.note}</div>
    <div className="px-2 py-1.5 border-t border-line flex max-[380px]:flex-wrap max-[380px]:justify-between items-center gap-1"><IconButton label="Step back" icon={ChevronLeft} onClick={() => go(cur - 1)} disabled={cur === 0} /><IconButton label={playing ? 'Pause' : 'Play'} icon={playing ? Pause : Play} onClick={() => { if (cur >= last) setI(0); setPlaying(!playing); }} disabled={last === 0} /><IconButton label="Step forward" icon={ChevronRight} onClick={() => go(cur + 1)} disabled={cur >= last} /><IconButton label="Reset" icon={RotateCcw} size={16} onClick={() => go(0)} />
      <input type="range" aria-label="Step" min={0} max={last} value={cur} onChange={(e) => go(Number(e.target.value))} className="flex-1 min-w-10 max-[380px]:order-last max-[380px]:basis-full accent-accent h-8" /><span className="text-[12px] text-ink2 tnum w-14 text-center shrink-0">{cur + 1} / {frames.length}</span><select aria-label="Playback speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="bg-raised border border-line rounded-md h-8 px-1 text-[12px]!">{[0.5, 1, 2, 4].map((s) => <option key={s} value={s}>{s}×</option>)}</select></div>
  </section>;
}
export function Code({ code, lang, line }: { code: string; lang: string; line?: number | number[] }) {
  const html = useMemo(() => highlight(code, lang).split('\n'), [code, lang]); const on = new Set(line === undefined ? [] : Array.isArray(line) ? line : [line]);
  return <pre tabIndex={0} className="mt-4 lg:mt-0 overflow-x-auto text-[12px] leading-[1.65] font-mono rounded-lg border border-line py-2 self-start">{html.map((h, i) => <div key={i} className={cx('px-3 border-l-2 w-max min-w-full', on.has(i + 1) ? 'bg-accent-dim border-accent' : 'border-transparent')} dangerouslySetInnerHTML={{ __html: h || ' ' }} />)}</pre>;
}

export function Field({ label, value, onChange, width = 160, error }: { label: string; value: string; onChange: (v: string) => void; width?: number | string; error?: string }) { return <label className="text-[12px] text-ink2 block max-w-full" style={{ width }}>{label}<input value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off" className={cx(inputCls, 'h-9 mt-1 font-mono text-[13px]!', error && 'border-bad!')} aria-invalid={!!error} />{error && <span className="text-bad">{error}</span>}</label>; }
export function Pick<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: (T | [T, string])[] }) { return <label className="text-[12px] text-ink2 block">{label}<select value={value} onChange={(e) => onChange(e.target.value as T)} className={cx(inputCls, 'h-9 mt-1 pr-7 text-[13px]! w-auto block')}>{options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{t}</option>; })}</select></label>; }

/** Parse "1, 2 0x10" into numbers; returns an error for anything that isn't one. */
export function parseNums(s: string, o: { max?: number; lo?: number; hi?: number } = {}): { nums: number[]; error?: string } {
  const t = s.split(/[\s,]+/).filter(Boolean); const nums = t.map(Number); const bad = t.find((_, i) => !Number.isInteger(nums[i])); if (bad) return { nums: [], error: `"${bad}" is not an integer` };
  if (!nums.length) return { nums, error: 'Enter at least one number' }; if (o.max && nums.length > o.max) return { nums: [], error: `At most ${o.max} values` }; if (nums.some((n) => n < (o.lo ?? -999) || n > (o.hi ?? 9999))) return { nums: [], error: `Use ${o.lo ?? -999} to ${o.hi ?? 9999}` }; return { nums };
}
/** Keep showing the last valid input while the learner is mid-edit. */
export function useValid<T>(v: T, ok: boolean): T { const r = useRef(v); if (ok) r.current = v; return r.current; }
export const useReducedMotion = (): boolean => useStore((s) => s.settings.reducedMotion);
