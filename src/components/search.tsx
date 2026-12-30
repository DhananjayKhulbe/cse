import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { BookOpen, CircleHelp, Quote, Search, Sigma, X } from 'lucide-react';
import { search, type Doc, type HitKind } from '@/lib/search';
import { cx } from '@/lib/util';
import { BookDot, Chip, IconButton } from './ui';

const ICON = { lesson: BookOpen, definition: Quote, formula: Sigma, question: CircleHelp };
const snippet = (d: Doc, q: string) => { const w = q.toLowerCase().split(/\s+/)[0]; const i = d.text.toLowerCase().indexOf(w); return i < 0 ? d.text.slice(0, 120) : (i > 40 ? '…' : '') + d.text.slice(Math.max(0, i - 40), i + 100); };
export function SearchPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState(''); const [kind, setKind] = useState<HitKind | 'all'>('all'); const [hits, setHits] = useState<Doc[]>([]); const [sel, setSel] = useState(0); const [busy, setBusy] = useState(false); const nav = useNavigate(); const inp = useRef<HTMLInputElement>(null); const list = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) { inp.current?.focus(); inp.current?.select(); document.body.style.overflow = 'hidden'; } return () => { document.body.style.overflow = ''; }; }, [open]);
  useEffect(() => { let live = true; if (!q.trim()) { setHits([]); return; } setBusy(true); const t = setTimeout(() => { void search(q, kind).then((h) => { if (live) { setHits(h); setSel(0); setBusy(false); } }); }, 90); return () => { live = false; clearTimeout(t); }; }, [q, kind]);
  useEffect(() => { list.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  if (!open) return null; const go = (d?: Doc) => { if (d) { onClose(); nav(d.to); } };
  return <div className="fixed inset-0 z-50 bg-black/65 md:pt-[11vh]" onClick={onClose}><div role="dialog" aria-modal aria-label="Search" onClick={(e) => e.stopPropagation()} className="bg-card border border-line md:rounded-xl h-dvh md:h-auto md:max-h-[70vh] md:max-w-[620px] mx-auto flex flex-col" style={{ paddingTop: 'var(--sat)' }} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(hits.length - 1, s + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); } if (e.key === 'Enter') { e.preventDefault(); go(hits[sel]); } }}>
    <div className="flex items-center gap-2 px-3 border-b border-line h-14 shrink-0"><Search size={18} className="text-ink2 ml-1" /><input ref={inp} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search lessons, definitions, formulas, questions" aria-label="Search everything" className="flex-1 min-w-0 bg-transparent outline-none text-[16px]!" /><IconButton label="Close search" icon={X} onClick={onClose} /></div>
    <div className="flex gap-1.5 px-3 py-2 border-b border-line overflow-x-auto noscroll shrink-0">{(['all', 'lesson', 'definition', 'formula', 'question'] as const).map((k) => <Chip key={k} on={kind === k} onClick={() => setKind(k)}>{k === 'all' ? 'Everything' : k[0].toUpperCase() + k.slice(1) + 's'}</Chip>)}</div>
    <div ref={list} className="overflow-y-auto p-2 flex-1" style={{ paddingBottom: 'calc(8px + var(--sab))' }}>{hits.map((d, i) => { const I = ICON[d.kind]; return <button type="button" key={d.id} data-i={i} onClick={() => go(d)} onMouseMove={() => setSel(i)} className={cx('w-full text-left flex gap-3 px-3 py-2.5 rounded-lg', i === sel && 'bg-raised')}><I size={16} className="text-ink3 mt-0.5 shrink-0" /><span className="min-w-0 flex-1"><span className="block font-medium truncate">{d.title}</span><span className="block text-[13px] text-ink2 truncate">{d.kind === 'question' ? '' : snippet(d, q)}</span><span className="flex items-center gap-1.5 text-[12px] text-ink3 mt-0.5"><BookDot book={d.book} />{d.where}</span></span></button>; })}
      {!hits.length && <div className="px-4 py-10 text-center text-ink2 text-[14px]">{q.trim() ? (busy ? 'Searching…' : `Nothing matches "${q}". Try a single concept, such as "stack frame".`) : 'Search runs on your device and works offline.'}</div>}</div>
  </div></div>;
}
