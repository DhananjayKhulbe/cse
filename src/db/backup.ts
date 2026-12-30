/** JSON backup: export, validation, merge and full restore. */
import type { Attempt, StackDB, UserTable } from './schema';
import { SCHEMA_VERSION, USER_TABLES } from './schema';
import { DEVICE_SETTINGS } from './settings';
import { dayKey, uid } from '@/lib/util';
import { applyAttempt, conceptOutcome } from '@/engine/srs';
import type { SrsCard } from './schema';

export interface Backup {
  app: 'stack'; format: 1; schema: number; exported: number; contentVersion: string; device: string;
  counts: Record<string, number>; checksum: string; data: Record<UserTable, any[]>;
}

/** Order-sensitive FNV-1a over the serialized data: catches truncation and hand-edits, not tampering. */
export function checksum(data: unknown): string {
  const s = JSON.stringify(data); let a = 0x811c9dc5; let b = 0x1000193;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) + 1; }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

export async function exportBackup(db: StackDB, contentVersion: string): Promise<Backup> {
  const data = {} as Record<UserTable, any[]>;
  await db.transaction('r', USER_TABLES.map((t) => db.table(t)), async () => { for (const t of USER_TABLES) data[t] = await db.table(t).toArray(); });
  const plain = JSON.parse(JSON.stringify(data));
  return {
    app: 'stack', format: 1, schema: SCHEMA_VERSION, exported: Date.now(), contentVersion, device: typeof navigator === 'undefined' ? 'unknown' : /iPhone|iPad|Android|Mac|Windows|Linux/.exec(navigator.userAgent)?.[0] ?? 'unknown',
    counts: Object.fromEntries(USER_TABLES.map((t) => [t, plain[t].length])), checksum: checksum(plain), data: plain,
  };
}

const KEY: Record<UserTable, string> = { attempts: 'id', sessions: 'id', lessons: 'id', studyLog: 'id', bookmarks: 'id', notes: 'id', highlights: 'id', mistakes: 'id', srs: 'id', snapshots: 'id', settings: 'key' };
const REQUIRED: Partial<Record<UserTable, [string, string][]>> = {
  attempts: [['id', 'string'], ['ts', 'number'], ['qid', 'string'], ['correct', 'boolean'], ['selected', 'number'], ['tags', 'object'], ['ms', 'number'], ['difficulty', 'number']],
  sessions: [['id', 'string'], ['items', 'object'], ['status', 'string']],
  lessons: [['id', 'string']], studyLog: [['id', 'string'], ['ts', 'number'], ['ms', 'number']],
  srs: [['id', 'string'], ['due', 'number'], ['stability', 'number']], notes: [['id', 'string'], ['text', 'string']], settings: [['key', 'string']],
};

export interface ValidationResult { ok: boolean; errors: string[]; warnings: string[]; backup?: Backup }
export function validateBackup(text: string): ValidationResult {
  const errors: string[] = []; const warnings: string[] = []; let b: any;
  try { b = JSON.parse(text); } catch { return { ok: false, errors: ['This is not a valid JSON file. It may have been cut off while saving.'], warnings }; }
  if (!b || typeof b !== 'object' || b.app !== 'stack' || !b.data) return { ok: false, errors: ['This file is not a Stack backup.'], warnings };
  if (typeof b.schema !== 'number') errors.push('The backup has no schema version.');
  else if (b.schema > SCHEMA_VERSION) errors.push(`This backup was made by a newer version of Stack (data version ${b.schema}; this app reads up to ${SCHEMA_VERSION}). Update the app first.`);
  for (const t of USER_TABLES) {
    const rows = b.data[t];
    if (rows === undefined) { if (b.schema >= SCHEMA_VERSION) warnings.push(`No "${t}" section; it will be treated as empty.`); b.data[t] = []; continue; }
    if (!Array.isArray(rows)) { errors.push(`"${t}" is not a list.`); continue; }
    let bad = 0;
    for (const r of rows) if (!r || typeof r !== 'object' || typeof r[KEY[t]] !== 'string' || (REQUIRED[t] ?? []).some(([k, ty]) => typeof r[k] !== ty)) bad++;
    if (bad) errors.push(`${bad} of ${rows.length} records in "${t}" are damaged.`);
  }
  if (!errors.length && b.checksum && b.schema === SCHEMA_VERSION) {
    const ordered = Object.fromEntries(USER_TABLES.map((t) => [t, b.data[t]]));
    if (checksum(ordered) !== b.checksum) warnings.push('The checksum does not match, so the file was edited or altered after export. Records look well-formed.');
  }
  return { ok: !errors.length, errors, warnings, backup: errors.length ? undefined : (b as Backup) };
}

/** Bring data from older schema versions up to date. Mirrors the Dexie upgrades. */
export function migrateBackup(b: Backup): Backup {
  if (b.schema < 2) for (const t of ['attempts', 'studyLog'] as const) for (const r of b.data[t]) if (!r.day) r.day = dayKey(r.ts);
  return { ...b, schema: SCHEMA_VERSION };
}

/** Attempt numbers are per device; after a merge, recompute them in time order. */
export function renumber(as: Attempt[]): Attempt[] {
  const seen = new Map<string, number>(); const changed: Attempt[] = [];
  for (const a of [...as].sort((x, y) => x.ts - y.ts)) { const k = `${a.qid}#${a.seed ?? ''}`; const n = (seen.get(k) ?? 0) + 1; seen.set(k, n); if (a.n !== n) changed.push({ ...a, n }); }
  return changed;
}

/** Rebuild concept schedules by replaying the attempt history. Used after a merge, when two histories interleave. */
export function replayConceptCards(as: Attempt[], expected: (a: Attempt) => number, retention: number): SrsCard[] {
  const cards = new Map<string, SrsCard>();
  for (const a of [...as].sort((x, y) => x.ts - y.ts)) for (const t of a.tags) {
    const id = `c:${t}`; const c = applyAttempt(cards.get(id), id, conceptOutcome(a, expected(a)), a.ts, retention); if (c) cards.set(id, c);
  }
  return [...cards.values()];
}

const stamp = (r: any): number => r.updated ?? r.last ?? r.ts ?? 0;
/** Field-wise merge of two versions of the same record. */
export function mergeRow(t: UserTable, a: any, b: any): any {
  if (t === 'attempts') return a;
  if (t === 'studyLog') return a.ms >= b.ms ? a : b;
  if (t === 'lessons') {
    const newer = (a.last ?? 0) >= (b.last ?? 0) ? a : b; const dones = [a.done, b.done].filter(Boolean);
    return { ...newer, opened: Math.min(a.opened, b.opened), opens: Math.max(a.opens, b.opens), read: Math.max(a.read, b.read), ...(dones.length ? { done: Math.min(...dones) } : {}) };
  }
  if (t === 'sessions') { const fin = (s: any) => (s.status === 'done' ? 1 : 0); if (fin(a) !== fin(b)) return fin(a) ? a : b; return a.updated >= b.updated ? a : b; }
  if (t === 'settings' && DEVICE_SETTINGS.includes(a.key)) return a;
  return stamp(a) >= stamp(b) ? a : b;
}

export interface ImportReport { mode: 'merge' | 'restore'; added: Record<string, number>; updated: Record<string, number>; safetyId: string }

/**
 * Apply a validated backup in one transaction: either all of it lands or none does.
 * A full copy of the current data is kept first so the import can be undone.
 */
export async function importBackup(db: StackDB, raw: Backup, mode: 'merge' | 'restore', contentVersion: string, expected: (a: Attempt) => number): Promise<ImportReport> {
  const b = migrateBackup(structuredClone(raw)); const safety = await exportBackup(db, contentVersion); const safetyId = uid();
  const added: Record<string, number> = {}; const updated: Record<string, number> = {};
  await db.safety.put({ id: safetyId, created: Date.now(), reason: mode, json: JSON.stringify(safety) });
  await db.transaction('rw', USER_TABLES.map((t) => db.table(t)), async () => {
    for (const t of USER_TABLES) {
      const table = db.table(t); const incoming = b.data[t] ?? []; added[t] = 0; updated[t] = 0;
      if (mode === 'restore') { await table.clear(); await table.bulkPut(incoming); added[t] = incoming.length; continue; }
      const local = new Map((await table.toArray()).map((r: any) => [r[KEY[t]], r])); const puts: any[] = [];
      for (const r of incoming) {
        const mine = local.get(r[KEY[t]]);
        if (!mine) { puts.push(r); added[t]++; continue; }
        const m = mergeRow(t, mine, r); if (JSON.stringify(m) !== JSON.stringify(mine)) { puts.push(m); updated[t]++; }
      }
      if (puts.length) await table.bulkPut(puts);
    }
    if (mode === 'merge' && (added.attempts || updated.srs)) {
      const all = await db.attempts.toArray(); const fixed = renumber(all); if (fixed.length) await db.attempts.bulkPut(fixed);
      const ret = Number((await db.settings.get('retention'))?.value ?? 0.9);
      await db.srs.bulkPut(replayConceptCards(await db.attempts.toArray(), expected, ret));
    }
  });
  // Keep the two most recent safety copies.
  const old = (await db.safety.orderBy('created').reverse().toArray()).slice(2); await db.safety.bulkDelete(old.map((o) => o.id));
  return { mode, added, updated, safetyId };
}
