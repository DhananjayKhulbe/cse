/**
 * User data only. Educational content is never stored here, so shipping new lessons or questions
 * cannot touch progress; everything links to content through permanent string IDs.
 *
 * Migration rules (see README › Data model):
 *  1. Never edit or delete an existing `this.version(n)` block.
 *  2. Add `version(n+1)` with the changed stores and an `.upgrade()` that only adds or back-fills.
 *  3. Bump SCHEMA_VERSION and extend `migrateBackup` in backup.ts the same way.
 */
import Dexie, { type Table } from 'dexie';
import type { BookId, Difficulty } from '@/content/types';
import { dayKey } from '@/lib/util';

export const SCHEMA_VERSION = 2;
export const DB_NAME = 'stack';

export type Mode = 'learn' | 'practice' | 'exam' | 'mistakes' | 'weakness' | 'bookmarked' | 'srs' | 'mixed' | 'daily' | 'custom' | 'plan';

export interface Attempt {
  id: string;
  ts: number;
  day: string;
  /** Content ID, or generator ID for generated questions. */
  qid: string;
  seed?: number;
  params?: Record<string, unknown>;
  v: number;
  hash: string;
  book: BookId;
  chapter: string;
  section: string;
  lesson: string;
  tags: string[];
  difficulty: Difficulty;
  /** Index into the question's canonical (unshuffled) choices. */
  selected: number;
  answer: number;
  selectedText: string;
  answerText: string;
  correct: boolean;
  ms: number;
  hint: boolean;
  /** 1 for the first attempt at this question (or this generated variation). */
  n: number;
  session: string;
  mode: Mode;
}

export interface SessionItem {
  qid: string;
  seed?: number;
  /** Permutation: display position → canonical choice index. */
  order: number[];
  selected?: number;
  crossed: number[];
  marked: boolean;
  hint: boolean;
  skipped: boolean;
  ms: number;
  submitted: boolean;
  correct?: boolean;
  attempt?: string;
}
export interface Session {
  id: string;
  mode: Mode;
  title: string;
  status: 'active' | 'done' | 'abandoned';
  created: number;
  updated: number;
  finished?: number;
  items: SessionItem[];
  index: number;
  /** Exam-style: feedback withheld until the end. */
  exam: boolean;
  /** Time limit in ms of on-screen time, if any. */
  limit?: number;
  elapsed: number;
  book?: BookId;
  scope?: string;
  daily?: string;
  planStep?: string;
  /** Mean concept mastery over this session's concepts when it began, for the improvement line in the report. */
  before?: Record<string, number>;
}

export interface LessonProgress {
  id: string;
  opened: number;
  last: number;
  opens: number;
  /** Furthest fraction read, 0–1. */
  read: number;
  /** Index of the content block at the top of the screen when last left, plus pixel offset. */
  block: number;
  offset: number;
  done?: number;
}
export interface StudyLog { id: string; ts: number; day: string; kind: 'lesson' | 'practice' | 'cards' | 'viz'; book?: BookId; ref?: string; ms: number }
export type TargetType = 'lesson' | 'question';
export interface Bookmark { id: string; type: TargetType; target: string; seed?: number; created: number; updated: number; deleted?: boolean }
export interface Note { id: string; type: TargetType; target: string; seed?: number; text: string; created: number; updated: number; deleted?: boolean }
export interface Highlight { id: string; lesson: string; quote: string; start: number; created: number; updated: number; deleted?: boolean }
export const MISTAKE_KINDS = {
  concept: 'Conceptual misunderstanding', calc: 'Calculation error', misread: 'Misread question', impl: 'Implementation error',
  forgot: 'Forgot information', guess: 'Guessed', other: 'Other',
} as const;
export type MistakeKind = keyof typeof MISTAKE_KINDS;
/** User annotations on a wrong attempt; the mistake itself is derived from `attempts`. */
export interface MistakeMeta { id: string; kind?: MistakeKind; note?: string; updated: number }
/** FSRS scheduling state for a concept (`c:<id>`) or flashcard (`f:<id>`). */
export interface SrsCard {
  id: string; due: number; stability: number; difficulty: number; reps: number; lapses: number; state: number; last?: number;
  scheduled: number;
  /** Count of successful reviews made on or after the due date, at least one day after the previous one. */
  wins: number; updated: number;
}
export interface MasterySnapshot { id: string; day: string; book: BookId | 'all'; mastery: number; completion: number }
export interface Setting { key: string; value: unknown; updated: number }
export interface SafetyCopy { id: string; created: number; reason: string; json: string }

export class StackDB extends Dexie {
  attempts!: Table<Attempt, string>;
  sessions!: Table<Session, string>;
  lessons!: Table<LessonProgress, string>;
  studyLog!: Table<StudyLog, string>;
  bookmarks!: Table<Bookmark, string>;
  notes!: Table<Note, string>;
  highlights!: Table<Highlight, string>;
  mistakes!: Table<MistakeMeta, string>;
  srs!: Table<SrsCard, string>;
  snapshots!: Table<MasterySnapshot, string>;
  settings!: Table<Setting, string>;
  safety!: Table<SafetyCopy, string>;

  constructor(name = DB_NAME) {
    super(name);
    this.version(1).stores({
      attempts: 'id, ts, qid, session',
      sessions: 'id, status, updated',
      lessons: 'id, last',
      studyLog: 'id, ts',
      bookmarks: 'id, type',
      notes: 'id, type, target',
      mistakes: 'id',
      srs: 'id, due',
      settings: 'key',
    });
    // v2: day keys on events, text highlights, mastery history, and pre-restore safety copies.
    this.version(2).stores({
      attempts: 'id, ts, day, qid, session',
      studyLog: 'id, ts, day',
      highlights: 'id, lesson',
      snapshots: 'id, day, book',
      safety: 'id, created',
    }).upgrade(async (tx) => {
      const fill = (r: { ts: number; day?: string }) => { if (!r.day) r.day = dayKey(r.ts); };
      await tx.table('attempts').toCollection().modify(fill);
      await tx.table('studyLog').toCollection().modify(fill);
    });
  }
}

/** Tables that make up a backup, in a fixed order. */
export const USER_TABLES = ['attempts', 'sessions', 'lessons', 'studyLog', 'bookmarks', 'notes', 'highlights', 'mistakes', 'srs', 'snapshots', 'settings'] as const;
export type UserTable = (typeof USER_TABLES)[number];

export const db = new StackDB();
