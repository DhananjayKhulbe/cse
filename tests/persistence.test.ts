import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { SCHEMA_VERSION, StackDB, USER_TABLES } from '@/db/schema';
import { exportBackup, importBackup, mergeRow, migrateBackup, renumber, validateBackup } from '@/db/backup';
import { dayKey } from '@/lib/util';
import { attempt, DAY, T0 } from './helpers';

let n = 0; let db: StackDB;
beforeEach(() => { db = new StackDB(`t${++n}`); });
const exp = () => 60;
const fill = async (d: StackDB) => {
  await d.attempts.bulkPut([attempt({ id: 'x1', qid: 'q1', correct: false }), attempt({ id: 'x2', qid: 'q1', ts: T0 + DAY, n: 2 })]);
  await d.notes.put({ id: 'n1', type: 'lesson', target: 'sys-1.1', text: 'hello', created: T0, updated: T0 });
  await d.lessons.put({ id: 'sys-1.1', opened: T0, last: T0, opens: 1, read: 0.5, block: 3, offset: 0 }); await d.settings.put({ key: 'goalQuestions', value: 30, updated: T0 });
};

describe('schema upgrade', () => {
  it('v1 → v2 keeps every record and back-fills day keys', async () => {
    const name = 'legacy'; const old = new Dexie(name);
    old.version(1).stores({ attempts: 'id, ts, qid, session', sessions: 'id, status, updated', lessons: 'id, last', studyLog: 'id, ts', bookmarks: 'id, type', notes: 'id, type, target', mistakes: 'id', srs: 'id, due', settings: 'key' });
    const { day: _d, ...a } = attempt({ id: 'old', qid: 'q' }); await old.table('attempts').put(a); await old.table('notes').put({ id: 'n', type: 'lesson', target: 'l', text: 'keep me', created: 1, updated: 1 }); await old.table('studyLog').put({ id: 's', ts: T0, kind: 'lesson', ms: 5 }); old.close();
    const now = new StackDB(name); expect(await now.attempts.get('old')).toMatchObject({ qid: 'q', day: dayKey(T0) }); expect((await now.notes.get('n'))!.text).toBe('keep me'); expect((await now.studyLog.get('s'))!.day).toBe(dayKey(T0)); expect(await now.highlights.count()).toBe(0); expect(now.verno).toBe(SCHEMA_VERSION); now.close();
  });
});

describe('backup', () => {
  it('round-trips through JSON into an empty database', async () => {
    await fill(db); const text = JSON.stringify(await exportBackup(db, 'c1')); const v = validateBackup(text); expect(v).toMatchObject({ ok: true, errors: [], warnings: [] });
    const other = new StackDB('other'); await importBackup(other, v.backup!, 'restore', 'c1', exp);
    for (const t of USER_TABLES) expect(await other.table(t).toArray(), t).toEqual(await db.table(t).toArray());
  });
  it('rejects files that are not intact backups', async () => {
    await fill(db); const good = await exportBackup(db, 'c1'); const text = JSON.stringify(good);
    expect(validateBackup(text.slice(0, -40)).ok).toBe(false); expect(validateBackup('{}').ok).toBe(false); expect(validateBackup('[1]').ok).toBe(false); expect(validateBackup('null').ok).toBe(false);
    expect(validateBackup(JSON.stringify({ ...good, schema: 99 })).errors[0]).toMatch(/newer version/);
    const bad = structuredClone(good) as any; bad.data.attempts[0].correct = 'yes'; expect(validateBackup(JSON.stringify(bad)).errors[0]).toMatch(/1 of 2 records/);
    const edited = structuredClone(good) as any; edited.data.notes[0].text = 'changed'; expect(validateBackup(JSON.stringify(edited))).toMatchObject({ ok: true, warnings: [expect.stringMatching(/checksum/)] });
  });
  it('merges two devices without losing or duplicating anything, and is idempotent', async () => {
    await fill(db); const b = new StackDB('phone'); await b.attempts.bulkPut([attempt({ id: 'x1', qid: 'q1', correct: false }), attempt({ id: 'y1', qid: 'q1', ts: T0 + 1000 }), attempt({ id: 'y2', qid: 'q2' })]);
    await b.notes.put({ id: 'n1', type: 'lesson', target: 'sys-1.1', text: 'newer', created: T0, updated: T0 + 5 }); await b.lessons.put({ id: 'sys-1.1', opened: T0 - 5, last: T0 - 1, opens: 4, read: 0.9, block: 9, offset: 0, done: T0 - 1 });
    const file = await exportBackup(b, 'c1'); await importBackup(db, file, 'merge', 'c1', exp);
    const as = await db.attempts.orderBy('ts').toArray(); expect(as.map((a) => a.id).sort()).toEqual(['x1', 'x2', 'y1', 'y2']); expect(as.filter((a) => a.qid === 'q1').map((a) => [a.id, a.n])).toEqual([['x1', 1], ['y1', 2], ['x2', 3]]);
    expect((await db.notes.get('n1'))!.text).toBe('newer'); expect(await db.lessons.get('sys-1.1')).toMatchObject({ read: 0.9, done: T0 - 1, block: 3, opened: T0 - 5, opens: 4 }); expect(await db.srs.get('c:t')).toBeTruthy();
    const once = (await exportBackup(db, 'c1')).data; await importBackup(db, file, 'merge', 'c1', exp); expect((await exportBackup(db, 'c1')).data).toEqual(once);
  });
  it('keeps an undo copy, so a restore can be reversed', async () => {
    await fill(db); const before = await exportBackup(db, 'c1'); const empty = await exportBackup(new StackDB('empty'), 'c1'); const r = await importBackup(db, empty, 'restore', 'c1', exp); expect(await db.attempts.count()).toBe(0);
    const undo = validateBackup((await db.safety.get(r.safetyId))!.json); expect(undo.ok).toBe(true); await importBackup(db, undo.backup!, 'restore', 'c1', exp); expect((await exportBackup(db, 'c1')).data).toEqual(before.data);
  });
  it('leaves the data untouched if the import fails half-way', async () => {
    await fill(db); const bad = structuredClone(await exportBackup(db, 'c1')); bad.data.attempts = []; (bad.data.settings as any[]).push({ value: 'no key' });
    await expect(importBackup(db, bad, 'restore', 'c1', exp)).rejects.toThrow(); expect(await db.attempts.count()).toBe(2);
  });
  it('upgrades backups made with an older schema', async () => { const b = await exportBackup(db, 'c1'); const { day: _d, ...old } = attempt({ qid: 'q' }); const m = migrateBackup({ ...b, schema: 1, data: { ...b.data, attempts: [old] } }); expect(m.data.attempts[0].day).toBe(dayKey(T0)); expect(m.schema).toBe(SCHEMA_VERSION); });
  it('respects deletions and finished sessions when merging', () => { expect(mergeRow('bookmarks', { id: 'b', updated: 1 }, { id: 'b', updated: 2, deleted: true }).deleted).toBe(true); expect(mergeRow('sessions', { id: 's', status: 'done', updated: 1 }, { id: 's', status: 'active', updated: 9 }).status).toBe('done'); expect(renumber([attempt({ qid: 'z', n: 1 })])).toEqual([]); });
});
