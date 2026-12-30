import { create } from 'zustand';

export interface OfflineState {
  supported: boolean; phase: 'unsupported' | 'checking' | 'downloading' | 'ready' | 'incomplete' | 'error';
  done: number; total: number; bytes: number; update: boolean; online: boolean; persisted: boolean | null; message?: string;
}
export const useOffline = create<OfflineState>(() => ({
  supported: 'serviceWorker' in navigator, phase: 'serviceWorker' in navigator ? 'checking' : 'unsupported', done: 0, total: 0, bytes: 0, update: false, online: navigator.onLine, persisted: null,
}));
const set = useOffline.setState; let waiting: ServiceWorker | null = null; let reloading = false;

/** Ask the worker to check every precached file is really present. This is what "Ready offline" is based on. */
export async function verifyOffline(): Promise<void> {
  const reg = await navigator.serviceWorker?.getRegistration(); const sw = reg?.active; if (!sw) return;
  const r = await new Promise<{ total: number; cached: number; bytes: number } | null>((res) => { const ch = new MessageChannel(); const t = setTimeout(() => res(null), 15000); ch.port1.onmessage = (e) => { clearTimeout(t); res(e.data); }; sw.postMessage({ type: 'STATUS' }, [ch.port2]); });
  if (r) set({ phase: r.cached === r.total ? 'ready' : 'incomplete', done: r.cached, total: r.total, bytes: r.bytes });
}
export async function initPwa(): Promise<void> {
  addEventListener('online', () => set({ online: true })); addEventListener('offline', () => set({ online: false }));
  try { set({ persisted: (await navigator.storage?.persisted?.()) ?? null }); } catch { /* unsupported */ }
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) { set({ phase: 'unsupported', message: import.meta.env.PROD ? undefined : 'Offline mode is disabled in development.' }); return; }
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'PRECACHE_PROGRESS' && useOffline.getState().phase !== 'ready') set({ phase: 'downloading', done: e.data.done, total: e.data.total });
    if (e.data?.type === 'ACTIVATED') void verifyOffline();
  });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) location.reload(); });
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    const watch = (sw: ServiceWorker | null) => { if (!sw) return; const on = () => { if (sw.state === 'installed' && navigator.serviceWorker.controller) { waiting = sw; set({ update: true }); } if (sw.state === 'redundant' && !reg.active) set({ phase: 'error', message: 'The offline download was interrupted. Reload while online to retry.' }); if (sw.state === 'activated') void verifyOffline(); }; on(); sw.addEventListener('statechange', on); };
    if (reg.waiting && navigator.serviceWorker.controller) { waiting = reg.waiting; set({ update: true }); }
    watch(reg.installing); reg.addEventListener('updatefound', () => watch(reg.installing));
    if (reg.active) void verifyOffline(); else set({ phase: 'downloading' });
    // Look for a new version when the app returns to the foreground, at most hourly.
    let last = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && navigator.onLine && Date.now() - last > 3_600_000) { last = Date.now(); void reg.update().catch(() => {}); } });
  } catch (e) { set({ phase: navigator.onLine ? 'error' : 'checking', message: (e as Error).message }); }
}
export function applyUpdate(): void { if (!waiting) return; reloading = true; waiting.postMessage({ type: 'SKIP_WAITING' }); setTimeout(() => location.reload(), 3000); }
export async function requestPersistence(): Promise<boolean> { try { const ok = (await navigator.storage?.persist?.()) ?? false; set({ persisted: ok }); return ok; } catch { return false; } }
