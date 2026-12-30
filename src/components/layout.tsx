import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { BarChart3, Bookmark, BookOpen, CircleAlert, CloudOff, Database, Download, FlaskConical, House, Library, ListFilter, Menu, NotebookPen, PanelLeft, Repeat2, Search, Settings, Sigma, Target, type LucideIcon } from 'lucide-react';
import { cx, dayKey, daysBetween } from '@/lib/util';
import { applyUpdate, useOffline } from '@/pwa';
import { setSetting, useStore } from '@/store';
import { dueCards, dueConcepts } from '@/engine/select';
import { Button, IconButton, Kbd } from './ui';
import { SearchPalette } from './search';

const NAV: { to: string; label: string; icon: LucideIcon; group?: number }[] = [
  { to: '/', label: 'Dashboard', icon: House }, { to: '/library', label: 'Library', icon: Library }, { to: '/practice', label: 'Practice', icon: Target }, { to: '/bank', label: 'Question Bank', icon: ListFilter },
  { to: '/review', label: 'Review', icon: Repeat2, group: 1 }, { to: '/mistakes', label: 'Mistakes', icon: CircleAlert, group: 1 }, { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark, group: 1 }, { to: '/notes', label: 'Notes', icon: NotebookPen, group: 1 },
  { to: '/analytics', label: 'Analytics', icon: BarChart3, group: 2 }, { to: '/lab', label: 'Simulations', icon: FlaskConical, group: 2 }, { to: '/reference', label: 'Reference', icon: Sigma, group: 2 }, { to: '/settings', label: 'Settings', icon: Settings, group: 3 },
];
const TABS = [{ to: '/', label: 'Home', icon: House }, { to: '/library', label: 'Learn', icon: BookOpen }, { to: '/practice', label: 'Practice', icon: Target }, { to: '/analytics', label: 'Analytics', icon: BarChart3 }, { to: '/more', label: 'More', icon: Menu }];
export const MORE = NAV.filter((n) => !['/', '/library', '/practice', '/analytics'].includes(n.to));

export const Logo = ({ size = 22 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden><rect x="3" y="15.5" width="18" height="4.5" rx="1.4" fill="#4a4f8f" /><rect x="3" y="9.75" width="18" height="4.5" rx="1.4" fill="#6169c4" /><rect x="3" y="4" width="18" height="4.5" rx="1.4" fill="#aab2ff" /></svg>;
const tabRoot = (p: string) => (p === '/' ? '/' : /^\/(library|book|chapter|lesson)/.test(p) ? '/library' : /^\/(practice|session)/.test(p) ? '/practice' : p.startsWith('/analytics') ? '/analytics' : '/more');

export function OfflineDot({ full }: { full?: boolean }) {
  const o = useOffline(); const [c, t] = o.phase === 'ready' ? ['bg-good', o.online ? 'Ready offline' : 'Offline, everything available'] : o.phase === 'downloading' ? ['bg-warn', o.total ? `Downloading ${o.done}/${o.total}` : 'Downloading for offline'] : o.phase === 'checking' ? ['bg-ink3', 'Checking offline files'] : o.phase === 'unsupported' ? ['bg-ink3', 'Offline mode unavailable'] : ['bg-bad', 'Offline copy incomplete'];
  return <span className="inline-flex items-center gap-2 text-[12px] text-ink2" role="status" title={o.message ?? t}><i className={cx('w-2 h-2 rounded-full shrink-0', c, o.phase === 'downloading' && 'animate-pulse')} />{full !== false && t}</span>;
}

function Banner({ icon: I, children, action }: { icon: LucideIcon; children: ReactNode; action?: ReactNode }) { return <div className="fade mb-4 rounded-xl border border-line bg-raised px-4 py-3 flex flex-wrap items-center gap-3 text-[14px]"><I size={17} className="text-accent shrink-0" /><div className="flex-1 min-w-52">{children}</div><div className="flex gap-2">{action}</div></div>; }
function Banners() {
  const o = useOffline(); const s = useStore((x) => x.settings); const n = useStore((x) => x.attempts.length); const nav = useNavigate(); const last = Math.max(s.lastBackup, s.backupSnoozed); const days = last ? daysBetween(dayKey(last), dayKey()) : 999;
  return <>{o.update && <Banner icon={Download} action={<Button size="sm" variant="primary" onClick={applyUpdate}>Update now</Button>}>A new version is downloaded. Your progress is stored separately and is not affected.</Banner>}
    {s.backupReminderDays > 0 && n >= 20 && days >= s.backupReminderDays && <Banner icon={Database} action={<><Button size="sm" onClick={() => void setSetting('backupSnoozed', Date.now())}>Later</Button><Button size="sm" variant="primary" onClick={() => nav('/settings?tab=data')}>Back up</Button></>}>{s.lastBackup ? `Last backup was ${daysBetween(dayKey(s.lastBackup), dayKey())} days ago.` : 'You have not backed up yet.'} Progress lives only in this browser.</Banner>}</>;
}

export function Shell() {
  const loc = useLocation(); const nav = useNavigate(); const col = useStore((s) => s.settings.sidebarCollapsed); const srs = useStore((s) => s.srs); const err = useStore((s) => s.error); const online = useOffline((s) => s.online); const [search, setSearch] = useState(false); const now = Date.now(); const due = dueConcepts(srs, now).length + dueCards(srs, now).length; const main = useRef<HTMLElement>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => { const typing = (e.target as HTMLElement).matches?.('input,textarea,select'); if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearch(true); } else if (e.key === '/' && !typing) { e.preventDefault(); setSearch(true); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  useEffect(() => { setSearch(false); if (!loc.pathname.startsWith('/lesson/')) scrollTo(0, 0); }, [loc.pathname]);
  const root = tabRoot(loc.pathname);
  return <div className="min-h-dvh md:flex">
    <a href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus(); }} className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:top-2 focus:left-2 focus:bg-raised focus:px-3 focus:py-2 focus:rounded-lg">Skip to content</a>
    <aside className={cx('hidden md:flex flex-col sticky top-0 h-dvh bg-side border-r border-line shrink-0 transition-[width] duration-150', col ? 'w-[60px]' : 'w-[224px]')} style={{ paddingTop: 'var(--sat)', paddingLeft: 'var(--sal)' }}>
      <div className={cx('flex items-center h-14 px-3', col ? 'justify-center' : 'justify-between')}>{!col && <NavLink to="/" className="flex items-center gap-2 pl-1.5"><Logo /><span className="font-semibold text-[15px] tracking-[-0.01em]">Stack</span></NavLink>}<IconButton label={col ? 'Expand sidebar' : 'Collapse sidebar'} icon={PanelLeft} size={17} onClick={() => void setSetting('sidebarCollapsed', !col)} className="h-8! w-8!" /></div>
      <div className="px-2.5 mb-2"><button type="button" onClick={() => setSearch(true)} aria-label="Search" className={cx('w-full h-9 rounded-lg border border-line bg-card text-ink2 hover:border-line2 flex items-center gap-2 text-[13px]', col ? 'justify-center' : 'px-2.5')}><Search size={15} />{!col && <><span className="flex-1 text-left">Search</span><Kbd>/</Kbd></>}</button></div>
      <nav className="flex-1 overflow-y-auto px-2.5 pb-3" aria-label="Main">{NAV.map((n, i) => <NavLink key={n.to} to={n.to} end={n.to === '/'} title={col ? n.label : undefined} aria-label={n.label} className={() => { const on = n.to === '/' ? loc.pathname === '/' : n.to === '/library' ? root === '/library' : loc.pathname.startsWith(n.to); return cx('flex items-center gap-2.5 h-9 rounded-lg text-[13.5px] font-medium mb-px', col ? 'justify-center' : 'px-2.5', i > 0 && n.group !== NAV[i - 1].group && 'mt-3.5', on ? 'bg-[#222226] text-ink' : 'text-ink2 hover:text-ink hover:bg-raised'); }}><n.icon size={17} strokeWidth={1.8} />{!col && <span className="flex-1">{n.label}</span>}{!col && n.to === '/review' && due > 0 && <span className="text-[11.5px] tnum text-[#b3baff] bg-accent-dim px-1.5 rounded-md">{due}</span>}</NavLink>)}</nav>
      <div className={cx('px-4 py-3 border-t border-line', col && 'flex justify-center px-0')}><OfflineDot full={!col} /></div>
    </aside>
    <div className="flex-1 min-w-0">
      <header className="md:hidden sticky top-0 z-30 bg-bg/95 border-b border-line" style={{ paddingTop: 'var(--sat)' }}><div className="h-12 flex items-center justify-between pl-4 pr-1"><button type="button" onClick={() => nav('/')} className="flex items-center gap-2"><Logo size={20} /><span className="font-semibold text-[15px]">Stack</span></button><div className="flex items-center gap-1">{!online && <CloudOff size={16} className="text-ink2 mr-1" aria-label="Offline" />}<OfflineDot full={false} /><IconButton label="Search" icon={Search} onClick={() => setSearch(true)} /></div></div></header>
      <main id="main" ref={main} tabIndex={-1} className="outline-none mx-auto w-full max-w-[1080px] px-4 md:px-8 pt-5 md:pt-8 pb-[calc(var(--tabbar)+var(--sab)+28px)] md:pb-14" style={{ paddingLeft: 'max(1rem, var(--sal))', paddingRight: 'max(1rem, var(--sar))' }}>{err && <div role="alert" className="mb-4 rounded-xl border border-bad bg-bad-dim px-4 py-3">{err}</div>}<Banners /><Outlet /></main>
    </div>
    <nav aria-label="Main" className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-side border-t border-line grid grid-cols-5" style={{ paddingBottom: 'var(--sab)' }}>{TABS.map((t) => { const on = root === t.to; return <NavLink key={t.to} to={t.to} aria-current={on ? 'page' : undefined} className={cx('relative flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium', on ? 'text-accent' : 'text-ink2')} style={{ height: 'var(--tabbar)' }}><t.icon size={21} strokeWidth={on ? 2.1 : 1.7} />{t.label}{t.to === '/more' && due > 0 && <i className="absolute top-2 right-[calc(50%-15px)] w-2 h-2 rounded-full bg-accent border-2 border-side box-content" aria-label={`${due} reviews due`} />}</NavLink>; })}</nav>
    <SearchPalette open={search} onClose={() => setSearch(false)} />
  </div>;
}
