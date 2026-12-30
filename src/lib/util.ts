export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export const DAY = 86_400_000;

/** Local calendar day key, e.g. "2027-01-31". Stored with events so later timezone changes don't move them. */
export function dayKey(ts: number | Date = Date.now()): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function dayToDate(day: string): Date { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); }
/** Calendar-safe day arithmetic (immune to DST). */
export function addDays(day: string, n: number): string { const d = dayToDate(day); d.setDate(d.getDate() + n); return dayKey(d); }
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number); const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / DAY);
}
/** Monday of the week containing `day`. */
export function weekStart(day: string): string { const wd = (dayToDate(day).getDay() + 6) % 7; return addDays(day, -wd); }

export function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return s % 60 && m < 10 ? `${m}m ${s % 60}s` : `${m}m`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
}
export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, '0'); const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}
export const pct = (num: number, den: number): number => (den ? (100 * num) / den : 0);
export const fmtPct = (num: number, den: number): string => (den ? `${Math.round((100 * num) / den)}%` : '—');
export function fmtDay(day: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }): string { return dayToDate(day).toLocaleDateString(undefined, opts); }
export function fmtWhen(ts: number): string {
  const d = daysBetween(dayKey(ts), dayKey());
  const t = new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (d === 0) return `Today, ${t}`; if (d === 1) return `Yesterday, ${t}`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) + `, ${t}`;
}
export const cx = (...a: (string | false | null | undefined)[]): string => a.filter(Boolean).join(' ');
export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
export const sum = (a: number[]): number => a.reduce((s, x) => s + x, 0);
export function groupBy<T>(items: Iterable<T>, key: (t: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const it of items) { const k = key(it); const g = m.get(k); if (g) g.push(it); else m.set(k, [it]); }
  return m;
}
