/**
 * In-memory mirror of IndexedDB plus every write path. Rule: persist first, then update memory,
 * so nothing shown on screen can be lost by closing the app.
 */
import { create } from 'zustand';
import { db, type Attempt, type Bookmark, type Highlight, type LessonProgress, type MasterySnapshot, type MistakeMeta, type Mode, type Note, type Session, type SessionItem, type SrsCard, type StudyLog, type TargetType } from '@/db/schema';
import { DEFAULT_SETTINGS, type Settings } from '@/db/settings';
import { allMetas, books, concepts, conceptsOfLesson, lessonById, lessons, loadQuestion, metaById, metasByLesson } from '@/content';
import type { Question } from '@/content/types';
import { applyAttempt, conceptOutcome, review, type Outcome } from '@/engine/srs';
import { computeMastery, lessonCompletion, meanMastery, unitKey, type ConceptScore } from '@/engine/mastery';
import { questionStatus, type QStatus } from '@/engine/analytics';
import { dayKey, uid } from '@/lib/util';
import { hashSeed, makeRng } from '@/lib/rng';

export interface State {
  ready: boolean;
  error?: string;
  attempts: Attempt[];
  sessions: Map<string, Session>;
  progress: Map<string, LessonProgress>;
  studyLog: StudyLog[];
  bookmarks: Map<string, Bookmark>;
  notes: Map<string, Note>;
  highlights: Highlight[];
  mistakes: Map<string, MistakeMeta>;
  srs: Map<string, SrsCard>;
  snapshots: MasterySnapshot[];
  settings: Settings;
}
export const useStore = create<State>(() => ({
  ready: false, attempts: [], sessions: new Map(), progress: new Map(), studyLog: [], bookmarks: new Map(), notes: new Map(), highlights: [], mistakes: new Map(), srs: new Map(), snapshots: [], settings: DEFAULT_SETTINGS,
}));
const set = useStore.setState; const get = useStore.getState;

// ── loading and cross-tab sync ───────────────────────────────────────────────
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('stack-db') : null;
let tellTimer: ReturnType<typeof setTimeout> | undefined;
/** Let other open tabs know, coalescing bursts. */
const tell = () => { clearTimeout(tellTimer); tellTimer = setTimeout(() => channel?.postMessage('changed'), 400); };
if (channel) channel.onmessage = () => { void loadState(); };

const mapBy = <T extends { id: string }>(a: T[]) => new Map(a.map((x) => [x.id, x]));
export async function loadState(): Promise<void> {
  try {
    const [attempts, sessions, progress, studyLog, bookmarks, notes, highlights, mistakes, srs, snapshots, settings] = await Promise.all([
      db.attempts.orderBy('ts').toArray(), db.sessions.toArray(), db.lessons.toArray(), db.studyLog.orderBy('ts').toArray(), db.bookmarks.toArray(), db.notes.toArray(),
      db.highlights.toArray(), db.mistakes.toArray(), db.srs.toArray(), db.snapshots.toArray(), db.settings.toArray(),
    ]);
    set({
      ready: true, error: undefined, attempts, sessions: mapBy(sessions), progress: mapBy(progress), studyLog, bookmarks: mapBy(bookmarks.filter((b) => !b.deleted)),
      notes: mapBy(notes.filter((n) => !n.deleted)), highlights: highlights.filter((h) => !h.deleted), mistakes: mapBy(mistakes), srs: mapBy(srs), snapshots,
      settings: { ...DEFAULT_SETTINGS, ...Object.fromEntries(settings.map((s) => [s.key, s.value])) },
    });
  } catch (e) { set({ ready: true, error: `Your browser would not open the local database (${(e as Error).message}). Progress cannot be saved in this window — private browsing is the usual cause.` }); }
}

// ── derived data (memoized on input identity) ────────────────────────────────
function memo<A extends unknown[], R>(f: (...a: A) => R): (...a: A) => R {
  let last: A | undefined; let r: R;
  return (...a) => { if (!last || a.some((x, i) => x !== last![i])) { r = f(...a); last = a; } return r; };
}
const conceptIds = concepts.map((c) => c.id);
const masteryMemo = memo((attempts: Attempt[], srs: Map<string, SrsCard>) => computeMastery(attempts, srs, conceptIds, allMetas));
export const masteryOf = (s: State): Map<string, ConceptScore> => masteryMemo(s.attempts, s.srs);
const statusMemo = memo((attempts: Attempt[]) => questionStatus(attempts));
export const statusOf = (s: State): Map<string, QStatus> => statusMemo(s.attempts);

export interface Rollup { completion: number; mastery: number; accuracy: number | null; attempts: number; ms: number; lessonsRead: number; lessons: number; attempted: number; questions: number }
const attemptedIn = (lessonId: string, st: Map<string, QStatus>) => (metasByLesson.get(lessonId) ?? []).filter((q) => st.has(q.id)).length;
const rollupMemo = memo((attempts: Attempt[], progress: Map<string, LessonProgress>, srs: Map<string, SrsCard>, studyLog: StudyLog[]) => {
  const st = statusMemo(attempts); const m = masteryMemo(attempts, srs); const out = new Map<string, Rollup>();
  const perLesson = new Map<string, { n: number; c: number }>();
  for (const a of attempts) { const e = perLesson.get(a.lesson) ?? { n: 0, c: 0 }; e.n++; if (a.correct) e.c++; perLesson.set(a.lesson, e); }
  const time = new Map<string, number>();
  for (const l of studyLog) { if (l.book) time.set(l.book, (time.get(l.book) ?? 0) + l.ms); const le = l.ref && lessonById.get(l.ref); if (le) for (const k of [le.id, le.section, le.chapter]) time.set(k, (time.get(k) ?? 0) + l.ms); }
  const make = (id: string, ls: string[], cs: string[]): Rollup => {
    let n = 0; let c = 0; let comp = 0; let read = 0; let att = 0; let qs = 0;
    for (const l of ls) {
      const p = perLesson.get(l); if (p) { n += p.n; c += p.c; }
      const a = attemptedIn(l, st); const total = (metasByLesson.get(l) ?? []).length;
      comp += lessonCompletion(progress.get(l), a, total); att += a; qs += total; if (progress.get(l)?.done) read++;
    }
    const r = { completion: ls.length ? comp / ls.length : 0, mastery: meanMastery(cs, m), accuracy: n ? c / n : null, attempts: n, ms: time.get(id) ?? 0, lessonsRead: read, lessons: ls.length, attempted: att, questions: qs };
    out.set(id, r); return r;
  };
  for (const b of books) {
    const bl: string[] = []; const bc: string[] = [];
    for (const ch of b.chapters) {
      const cl = ch.sections.flatMap((s) => s.lessons); const cc: string[] = [];
      for (const s of ch.sections) { for (const l of s.lessons) { make(l, [l], conceptsOfLesson(l)); cc.push(...(lessonById.get(l)?.concepts ?? [])); } make(s.id, s.lessons, [...new Set(s.lessons.flatMap(conceptsOfLesson))]); }
      make(ch.id, cl, cc); bl.push(...cl); bc.push(...cc);
    }
    make(b.id, bl, bc);
  }
  return out;
});
export const rollups = (s: State): Map<string, Rollup> => rollupMemo(s.attempts, s.progress, s.srs, s.studyLog);

// ── settings ─────────────────────────────────────────────────────────────────
export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await db.settings.put({ key, value, updated: Date.now() }); set((s) => ({ settings: { ...s.settings, [key]: value } })); tell();
}

// ── sessions and attempts ────────────────────────────────────────────────────
export interface NewSession { mode: Mode; title: string; items: { qid: string; seed?: number }[]; exam?: boolean; limit?: number; book?: Session['book']; scope?: string; daily?: string; planStep?: string }
export async function createSession(o: NewSession): Promise<Session> {
  const id = uid(); const now = Date.now(); const items: SessionItem[] = [];
  for (const it of o.items) {
    const q = await loadQuestion(it.qid, it.seed); if (!q) continue;
    const order = makeRng(hashSeed(`${id}|${it.qid}|${it.seed ?? ''}`)).shuffle(q.choices.map((_, i) => i));
    items.push({ qid: it.qid, ...(it.seed === undefined ? {} : { seed: it.seed }), order, crossed: [], marked: false, hint: false, skipped: false, ms: 0, submitted: false });
  }
  if (!items.length) throw new Error('No questions match this selection.');
  const m = masteryOf(get()); const tags = new Set(items.flatMap((i) => metaById.get(i.qid)?.tags ?? []));
  const s: Session = {
    id, mode: o.mode, title: o.title, status: 'active', created: now, updated: now, items, index: 0, exam: !!o.exam, elapsed: 0,
    ...(o.limit ? { limit: o.limit } : {}), ...(o.book ? { book: o.book } : {}), ...(o.scope ? { scope: o.scope } : {}), ...(o.daily ? { daily: o.daily } : {}), ...(o.planStep ? { planStep: o.planStep } : {}),
    before: Object.fromEntries([...tags].map((t) => [t, Math.round(m.get(t)?.score ?? 0)])),
  };
  await saveSession(s); return s;
}
async function saveSession(s: Session): Promise<void> { await db.sessions.put(s); set((st) => ({ sessions: new Map(st.sessions).set(s.id, s) })); tell(); }

/** Apply a change to a session and persist it immediately. Writes are serialized per session. */
const chains = new Map<string, Promise<unknown>>();
export function updateSession(id: string, f: (s: Session) => Session): Promise<void> {
  const cur = get().sessions.get(id); if (!cur) return Promise.resolve();
  const next = { ...f(cur), updated: Date.now() };
  set((st) => ({ sessions: new Map(st.sessions).set(id, next) }));
  const p = (chains.get(id) ?? Promise.resolve()).then(() => db.sessions.put(get().sessions.get(id) ?? next)).then(() => {}); chains.set(id, p.catch(() => {})); return p;
}
export const updateItem = (id: string, i: number, patch: Partial<SessionItem>): Promise<void> =>
  updateSession(id, (s) => ({ ...s, items: s.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }));

function buildAttempt(s: Session, it: SessionItem, q: Question, ts: number, prior: number): Attempt {
  return {
    id: uid(), ts, day: dayKey(ts), qid: q.id, ...(it.seed === undefined ? {} : { seed: it.seed, params: q.params }), v: q.v, hash: q.hash, book: q.book, chapter: q.chapter, section: q.section, lesson: q.lesson,
    tags: q.tags, difficulty: q.difficulty, selected: it.selected!, answer: q.answer, selectedText: q.choices[it.selected!].text, answerText: q.choices[q.answer].text, correct: it.selected === q.answer,
    ms: it.ms, hint: it.hint, n: prior + 1, session: s.id, mode: s.mode,
  };
}
const nextSrs = (as: Attempt[], qs: Question[]): SrsCard[] => {
  const cards = new Map<string, SrsCard>(); const st = get();
  as.forEach((a, i) => { for (const t of a.tags) { const id = `c:${t}`; const c = applyAttempt(cards.get(id) ?? st.srs.get(id), id, conceptOutcome(a, qs[i].time), a.ts, st.settings.retention); if (c) cards.set(id, c); } });
  return [...cards.values()];
};

/** Grade items and write attempts, schedules and the session in one transaction. */
async function commit(id: string, idxs: number[], qs: Question[], finish: boolean): Promise<void> {
  const st = get(); const s = st.sessions.get(id)!; const now = Date.now(); const as: Attempt[] = []; const items = [...s.items];
  idxs.forEach((i, k) => {
    const it = items[i]; const key = unitKey(it); const prior = st.attempts.filter((a) => unitKey(a) === key).length + as.filter((a) => unitKey(a) === key).length;
    const a = buildAttempt(s, it, qs[k], now + k, prior); as.push(a); items[i] = { ...it, submitted: true, skipped: false, correct: a.correct, attempt: a.id };
  });
  const cards = nextSrs(as, qs);
  const next: Session = { ...s, items, updated: now, ...(finish ? { status: 'done' as const, finished: now } : {}) };
  await (chains.get(id) ?? Promise.resolve());
  await db.transaction('rw', db.attempts, db.srs, db.sessions, async () => { await db.attempts.bulkPut(as); await db.srs.bulkPut(cards); await db.sessions.put(next); });
  set((x) => { const srs = new Map(x.srs); for (const c of cards) srs.set(c.id, c); return { attempts: as.length ? [...x.attempts, ...as] : x.attempts, srs, sessions: new Map(x.sessions).set(id, next) }; });
  tell();
}
export async function submitAnswer(id: string, i: number): Promise<void> {
  const it = get().sessions.get(id)?.items[i]; if (!it || it.submitted || it.selected === undefined) return;
  const q = await loadQuestion(it.qid, it.seed); if (q) await commit(id, [i], [q], false);
}
export async function finishSession(id: string): Promise<void> {
  const s = get().sessions.get(id); if (!s || s.status !== 'active') return;
  const idx: number[] = []; const qs: Question[] = [];
  if (s.exam) for (let i = 0; i < s.items.length; i++) { const it = s.items[i]; if (it.selected === undefined || it.submitted) continue; const q = await loadQuestion(it.qid, it.seed); if (q) { idx.push(i); qs.push(q); } }
  await commit(id, idx, qs, true); await snapshot();
  if (s.planStep) await completePlanStep(s.planStep, id);
}
export const abandonSession = async (id: string): Promise<void> => { await updateSession(id, (s) => ({ ...s, status: s.items.some((i) => i.submitted) ? 'done' : 'abandoned', finished: Date.now() })); await snapshot(); };
export async function completePlanStep(step: string, session?: string): Promise<void> {
  const p = get().settings.plan; if (!p?.steps.some((x) => x.id === step)) return;
  await setSetting('plan', { ...p, steps: p.steps.map((x) => (x.id === step ? { ...x, done: true, session } : x)) });
}
/** One mastery point per book per day, for the mastery-over-time chart. */
export async function snapshot(): Promise<void> {
  const st = get(); const day = dayKey(); const r = rollups(st);
  const rows: MasterySnapshot[] = books.map((b) => ({ id: `${day}|${b.id}`, day, book: b.id, mastery: r.get(b.id)!.mastery, completion: 100 * r.get(b.id)!.completion }));
  await db.snapshots.bulkPut(rows); set((s) => ({ snapshots: [...s.snapshots.filter((x) => x.day !== day), ...rows] }));
}

// ── lessons ──────────────────────────────────────────────────────────────────
export async function touchLesson(id: string, patch: Partial<LessonProgress> = {}, open = false): Promise<void> {
  const now = Date.now(); const prev = get().progress.get(id);
  const next: LessonProgress = { id, opened: now, opens: 0, read: 0, block: 0, offset: 0, ...prev, ...patch, last: now };
  if (open) next.opens++;
  next.read = Math.max(prev?.read ?? 0, patch.read ?? 0);
  await db.lessons.put(next); set((s) => ({ progress: new Map(s.progress).set(id, next) }));
  if (open && get().settings.lastLesson !== id) await setSetting('lastLesson', id); tell();
}
export async function completeLesson(id: string): Promise<void> {
  if (get().progress.get(id)?.done) return;
  await touchLesson(id, { done: Date.now(), read: 1 }); await snapshot();
  const step = get().settings.plan?.steps.find((s) => s.kind === 'lesson' && s.lesson === id && !s.done); if (step) await completePlanStep(step.id);
}

export async function logStudy(row: StudyLog): Promise<void> {
  await db.studyLog.put(row);
  set((s) => { const i = s.studyLog.findLastIndex((l) => l.id === row.id); return { studyLog: i < 0 ? [...s.studyLog, row] : s.studyLog.with(i, row) }; }); tell();
}

// ── bookmarks, notes, highlights, mistakes, flashcards ───────────────────────
export const targetKey = (type: TargetType, target: string, seed?: number): string => `${type}:${target}${seed === undefined ? '' : `#${seed}`}`;
export async function toggleBookmark(type: TargetType, target: string, seed?: number): Promise<void> {
  const id = targetKey(type, target, seed); const now = Date.now(); const cur = get().bookmarks.get(id);
  const row: Bookmark = { id, type, target, ...(seed === undefined ? {} : { seed }), created: cur?.created ?? now, updated: now, ...(cur ? { deleted: true } : {}) };
  await db.bookmarks.put(row); set((s) => { const m = new Map(s.bookmarks); if (cur) m.delete(id); else m.set(id, row); return { bookmarks: m }; }); tell();
}
/** One note per lesson or question; saving empty text deletes it. */
export async function saveNote(type: TargetType, target: string, text: string, seed?: number): Promise<void> {
  const id = targetKey(type, target, seed); const now = Date.now(); const cur = get().notes.get(id); const empty = !text.trim(); if (!cur && empty) return;
  const row: Note = { id, type, target, ...(seed === undefined ? {} : { seed }), text, created: cur?.created ?? now, updated: now, ...(empty ? { deleted: true } : {}) };
  await db.notes.put(row); set((s) => { const m = new Map(s.notes); if (empty) m.delete(id); else m.set(id, row); return { notes: m }; }); tell();
}
export async function addHighlight(lesson: string, quote: string, start: number): Promise<void> {
  const now = Date.now(); const row: Highlight = { id: uid(), lesson, quote, start, created: now, updated: now }; await db.highlights.put(row); set((s) => ({ highlights: [...s.highlights, row] })); tell();
}
export async function removeHighlight(id: string): Promise<void> {
  const h = get().highlights.find((x) => x.id === id); if (!h) return;
  await db.highlights.put({ ...h, deleted: true, updated: Date.now() }); set((s) => ({ highlights: s.highlights.filter((x) => x.id !== id) })); tell();
}
export async function annotateMistake(attemptId: string, patch: Partial<MistakeMeta>): Promise<void> {
  const row: MistakeMeta = { ...get().mistakes.get(attemptId), ...patch, id: attemptId, updated: Date.now() }; await db.mistakes.put(row); set((s) => ({ mistakes: new Map(s.mistakes).set(attemptId, row) })); tell();
}
export async function gradeCard(cardId: string, outcome: Outcome): Promise<void> {
  const id = `f:${cardId}`; const c = review(get().srs.get(id), id, outcome, Date.now(), get().settings.retention); await db.srs.put(c); set((s) => ({ srs: new Map(s.srs).set(id, c) })); tell();
}
/** Finishing a lesson makes its flashcards available for review. */
export async function introduceCards(cardIds: string[]): Promise<void> {
  const now = Date.now(); const rows = cardIds.map((c) => `f:${c}`).filter((id) => !get().srs.has(id)).map((id): SrsCard => ({ id, due: now, stability: 0, difficulty: 0, reps: 0, lapses: 0, state: 0, scheduled: 0, wins: 0, updated: now }));
  if (!rows.length) return; await db.srs.bulkPut(rows); set((s) => { const m = new Map(s.srs); for (const r of rows) m.set(r.id, r); return { srs: m }; }); tell();
}
/** Lesson list, for callers that only need metadata. */
export const lessonList = lessons;
