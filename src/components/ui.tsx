import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router';
import { X, type LucideIcon } from 'lucide-react';
import { cx } from '@/lib/util';
import { md } from '@/lib/markdown';
import { DIFFICULTY_NAMES, type BookId, type Difficulty } from '@/content/types';
import { LEVEL_NAMES, LEVELS, type Level } from '@/engine/mastery';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const V: Record<Variant, string> = {
  primary: 'bg-accent text-[#0b0c1a] hover:bg-[#939dfa] font-semibold', secondary: 'bg-raised text-ink border border-line hover:border-line2',
  ghost: 'text-ink2 hover:text-ink hover:bg-raised', danger: 'bg-bad-dim text-bad border border-[#4a2327] hover:border-bad',
};
export const btn = (v: Variant = 'secondary', size: 'sm' | 'md' | 'lg' = 'md', extra = ''): string =>
  cx('inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors select-none disabled:opacity-40 whitespace-nowrap', V[v], size === 'sm' ? 'h-8 px-3 text-[13px]' : size === 'lg' ? 'h-12 px-5 text-[15px]' : 'h-10 px-4 text-[14px]', extra);
export function Button({ variant, size, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg' }) { return <button type="button" {...p} className={btn(variant, size, className)} />; }
export function IconButton({ label, icon: I, active, className, size = 18, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon; active?: boolean; size?: number }) {
  return <button type="button" aria-label={label} title={label} aria-pressed={active} {...p} className={cx('inline-flex items-center justify-center h-10 w-10 rounded-lg transition-colors hover:bg-raised disabled:opacity-35 shrink-0', active ? 'text-accent' : 'text-ink2 hover:text-ink', className)}><I size={size} fill={active ? 'currentColor' : 'none'} /></button>;
}
export const Card = ({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) => <div {...p} className={cx('bg-card border border-line rounded-xl', className)}>{children}</div>;
export const LinkCard = ({ to, className, children }: { to: string; className?: string; children: ReactNode }) => <Link to={to} className={cx('block bg-card border border-line rounded-xl hover:border-line2 transition-colors', className)}>{children}</Link>;

export function PageHead({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return <header className="flex items-start justify-between gap-4 mb-5"><div className="min-w-0"><h1 className="text-[22px] font-semibold tracking-[-0.018em] leading-tight">{title}</h1>{sub && <p className="text-ink2 mt-1 text-[14px]">{sub}</p>}</div>{right && <div className="flex gap-2 shrink-0">{right}</div>}</header>;
}
export const H2 = ({ children, right }: { children: ReactNode; right?: ReactNode }) => <div className="flex items-center justify-between gap-3 mb-3 min-h-6"><h2 className="text-[14px] font-semibold text-ink">{children}</h2>{right}</div>;
export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'good' | 'bad' | 'warn'; className?: string }) {
  const t = { neutral: 'bg-raised text-ink2 border-line', accent: 'bg-accent-dim text-[#b3baff] border-[#343962]', good: 'bg-good-dim text-good border-[#1d4736]', bad: 'bg-bad-dim text-bad border-[#4a2327]', warn: 'bg-warn-dim text-warn border-[#4a3b16]' }[tone];
  return <span className={cx('inline-flex items-center gap-1 h-6 px-2 rounded-md border text-[12px] font-medium whitespace-nowrap', t, className)}>{children}</span>;
}
export const DifficultyBadge = ({ d }: { d: Difficulty }) => (
  <span className="inline-flex items-center gap-1.5 h-6 px-2 rounded-md border border-line bg-raised text-[12px] font-medium text-ink2 whitespace-nowrap" title={`Difficulty ${d} of 5`}>
    <span className="flex items-end gap-[2px]" aria-hidden>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={cx('w-[3px] rounded-[1px]', i <= d ? 'bg-accent' : 'bg-line2')} style={{ height: 3 + i * 1.6 }} />)}</span>{DIFFICULTY_NAMES[d]}
  </span>);
const LEVEL_TONE: Record<Level, string> = { unseen: 'bg-line2', learning: 'bg-[#4a4f8f]', developing: 'bg-[#6169c4]', proficient: 'bg-[#818cf8]', mastered: 'bg-[#d3d8ff]' };
export const LEVEL_HEX: Record<Level, string> = { unseen: '#3a3a42', learning: '#4a4f8f', developing: '#6169c4', proficient: '#818cf8', mastered: '#d3d8ff' };
export const LevelBadge = ({ level, score }: { level: Level; score?: number }) => <span className="inline-flex items-center gap-1.5 text-[12px] text-ink2 whitespace-nowrap"><i className={cx('w-2 h-2 rounded-full', LEVEL_TONE[level])} />{LEVEL_NAMES[level]}{score !== undefined && level !== 'unseen' && <span className="tnum text-ink">{Math.round(score)}%</span>}</span>;
export const LevelLegend = () => <div className="flex flex-wrap gap-x-4 gap-y-1">{LEVELS.map((l) => <LevelBadge key={l} level={l} />)}</div>;
export const BOOK_HEX: Record<BookId, string> = { sys: '#818cf8', dsa: '#00a888', cpp: '#e76624' };
export const BookDot = ({ book }: { book: BookId }) => <i className="inline-block w-2 h-2 rounded-[3px] shrink-0" style={{ background: BOOK_HEX[book] }} />;

export function Bar({ value, className, tone = 'bg-accent', label }: { value: number; className?: string; tone?: string; label?: string }) { const v = Math.max(0, Math.min(1, value || 0)); return <div role="progressbar" aria-label={label} aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100} className={cx('h-1.5 rounded-full bg-line overflow-hidden', className)}><div className={cx('h-full rounded-full transition-[width] duration-300', tone)} style={{ width: `${v * 100}%` }} /></div>; }
export function Ring({ value, size = 56, stroke = 5, children, color = '#818cf8' }: { value: number; size?: number; stroke?: number; children?: ReactNode; color?: string }) {
  const r = (size - stroke) / 2; const c = 2 * Math.PI * r; const v = Math.max(0, Math.min(1, value || 0));
  return <div className="relative shrink-0" style={{ width: size, height: size }}><svg width={size} height={size} className="-rotate-90" aria-hidden><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#29292e" strokeWidth={stroke} /><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={v > 0 ? color : 'none'} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} /></svg><div className="absolute inset-0 grid place-items-center text-[12px] font-semibold tnum">{children}</div></div>;
}
export const Stat = ({ label, value, sub, className }: { label: string; value: ReactNode; sub?: ReactNode; className?: string }) => <div className={cx('min-w-0', className)}><div className="text-[12px] text-ink2 truncate">{label}</div><div className="text-[20px] font-semibold tracking-[-0.015em] leading-7 truncate">{value}</div>{sub && <div className="text-[12px] text-ink3 truncate">{sub}</div>}</div>;

export function Segmented<T extends string>({ value, onChange, options, label, full }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; full?: boolean }) {
  return <div role="radiogroup" aria-label={label} className={cx('inline-flex p-0.5 rounded-lg bg-raised border border-line overflow-x-auto noscroll max-w-full', full && 'flex w-full')}>{options.map((o) => <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={cx('h-8 px-3 rounded-md text-[13px] font-medium whitespace-nowrap transition-colors', full && 'flex-1', value === o.value ? 'bg-[#34343b] text-ink' : 'text-ink2 hover:text-ink')}>{o.label}</button>)}</div>;
}
export const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => <button type="button" aria-pressed={on} onClick={onClick} className={cx('h-8 px-3 rounded-full border text-[13px] transition-colors text-left max-w-full truncate', on ? 'bg-accent-dim border-accent text-[#c7ccff]' : 'border-line text-ink2 hover:border-line2 hover:text-ink')}>{children}</button>;
export function Toggle({ on, onChange, label, sub }: { on: boolean; onChange: (v: boolean) => void; label: string; sub?: string }) {
  return <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="w-full flex items-center justify-between gap-4 py-3 text-left"><span><span className="block text-[14px]">{label}</span>{sub && <span className="block text-[13px] text-ink2">{sub}</span>}</span><span className={cx('w-11 h-6.5 rounded-full p-0.5 transition-colors shrink-0', on ? 'bg-accent' : 'bg-line2')}><span className={cx('block w-5.5 h-5.5 rounded-full bg-white transition-transform', on && 'translate-x-4.5')} /></span></button>;
}
export const inputCls = 'h-10 rounded-lg bg-raised border border-line px-3 text-ink placeholder:text-ink3 focus:border-accent outline-none w-full';
export function Select<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; className?: string }) { return <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} className={cx(inputCls, 'pr-8', className)}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>; }

export function Empty({ icon: I, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) { return <Card className="px-6 py-10 text-center"><I className="mx-auto text-ink3 mb-3" size={24} strokeWidth={1.6} /><div className="font-medium">{title}</div>{children && <div className="text-ink2 mt-1 max-w-md mx-auto text-[14px]">{children}</div>}{action && <div className="mt-4 flex justify-center gap-2">{action}</div>}</Card>; }
export const Spinner = () => <div className="py-20 grid place-items-center" data-spinner role="status" aria-label="Loading"><div className="w-5 h-5 border-2 border-line2 border-t-accent rounded-full animate-spin" /></div>;

/** Centered dialog on desktop, bottom sheet on phones. */
export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const prev = document.activeElement as HTMLElement | null; ref.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }; document.addEventListener('keydown', k, true); document.body.style.overflow = 'hidden'; return () => { document.removeEventListener('keydown', k, true); document.body.style.overflow = ''; prev?.focus?.(); }; }, [open]);
  if (!open) return null;
  return <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65" onClick={onClose}><div ref={ref} tabIndex={-1} role="dialog" aria-modal aria-label={title} onClick={(e) => e.stopPropagation()} className={cx('sheet bg-card border border-line w-full rounded-t-2xl md:rounded-xl max-h-[88dvh] flex flex-col outline-none', wide ? 'md:max-w-3xl' : 'md:max-w-md')}><div className="flex items-center justify-between pl-5 pr-2 h-14 border-b border-line shrink-0"><h2 className="font-semibold text-[15px]">{title}</h2><IconButton label="Close" icon={X} onClick={onClose} /></div><div className="p-5 overflow-y-auto" style={{ paddingBottom: 'calc(20px + var(--sab))' }}>{children}</div></div></div>;
}
/** Bundled Markdown, inline or block. */
export const Inline = ({ text, className }: { text: string; className?: string }) => <span className={cx('inline-prose', className)} dangerouslySetInnerHTML={{ __html: md(text) }} />;
export const Prose = ({ text, className }: { text: string; className?: string }) => <div className={cx('prose', className)} dangerouslySetInnerHTML={{ __html: md(text) }} />;
export const Kbd = ({ children }: { children: ReactNode }) => <kbd className="inline-block min-w-5 text-center px-1.5 py-0.5 rounded border border-line2 bg-raised text-[11px] font-mono text-ink2">{children}</kbd>;
