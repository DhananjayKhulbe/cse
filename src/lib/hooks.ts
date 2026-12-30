import { useEffect, useRef, useState, type DependencyList } from 'react';
import type { StudyLog } from '@/db/schema';
import { logStudy } from '@/store';
import { dayKey, uid } from './util';
import type { BookId } from '@/content/types';

export function useAsync<T>(f: () => Promise<T>, deps: DependencyList): { data?: T; error?: Error; loading: boolean } {
  const [s, set] = useState<{ data?: T; error?: Error; loading: boolean }>({ loading: true });
  useEffect(() => { let live = true; set((x) => ({ ...x, loading: true })); f().then((data) => live && set({ data, loading: false }), (error) => live && set({ error, loading: false })); return () => { live = false; }; }, deps);
  return s;
}
/** Idle cutoff: time stops counting this long after the last touch, key or scroll. */
const IDLE = 150_000; let lastInput = Date.now();
if (typeof window !== 'undefined') for (const e of ['pointerdown', 'keydown', 'scroll', 'touchstart', 'mousemove']) addEventListener(e, () => { lastInput = Date.now(); }, { passive: true, capture: true });
export const isActive = (): boolean => !document.hidden && Date.now() - lastInput < IDLE;

/** Calls back with elapsed active milliseconds roughly every second, and on hide. */
export function useActiveTicker(on: boolean, tick: (ms: number) => void): void {
  const cb = useRef(tick); cb.current = tick;
  useEffect(() => {
    if (!on) return; lastInput = Date.now(); let t = performance.now();
    const step = () => { const n = performance.now(); const d = n - t; t = n; if (d > 0 && d < 5000 && isActive()) cb.current(d); };
    const h = setInterval(step, 1000); const v = () => { step(); t = performance.now(); }; document.addEventListener('visibilitychange', v);
    return () => { clearInterval(h); document.removeEventListener('visibilitychange', v); step(); };
  }, [on]);
}
/** Records study time, flushing to IndexedDB every 10 s and whenever the page is hidden or left. */
export function useStudyTimer(kind: StudyLog['kind'], book?: BookId, ref?: string, on = true): void {
  const row = useRef<StudyLog | null>(null); const dirty = useRef(0);
  const flush = () => { if (row.current && dirty.current > 0) { dirty.current = 0; void logStudy({ ...row.current }); } };
  useActiveTicker(on, (d) => { const day = dayKey(); if (!row.current || row.current.day !== day || row.current.ref !== ref) { flush(); row.current = { id: uid(), ts: Date.now(), day, kind, ...(book ? { book } : {}), ...(ref ? { ref } : {}), ms: 0 }; } row.current.ms += Math.round(d); dirty.current += d; if (dirty.current >= 10_000 || document.hidden) flush(); });
  useEffect(() => { const h = () => flush(); addEventListener('pagehide', h); return () => { removeEventListener('pagehide', h); setTimeout(flush, 0); }; }, []);
}
export function useMedia(q: string): boolean { const [m, set] = useState(() => matchMedia(q).matches); useEffect(() => { const l = matchMedia(q); const f = () => set(l.matches); l.addEventListener('change', f); return () => l.removeEventListener('change', f); }, [q]); return m; }
