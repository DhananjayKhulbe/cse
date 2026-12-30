export type BookId = 'sys' | 'dsa' | 'cpp';
export type Difficulty = 1 | 2 | 3 | 4 | 5;
export const DIFFICULTY_NAMES = ['', 'Easy', 'Medium', 'Hard', 'Very Hard', 'Challenge'] as const;
export const DIFFICULTY_KEYS = ['', 'easy', 'medium', 'hard', 'veryhard', 'challenge'] as const;
/** Default expected solving time in seconds, indexed by difficulty. */
export const DEFAULT_TIME = [0, 45, 75, 110, 150, 210] as const;

export const QUESTION_TYPES = {
  concept: 'Conceptual understanding',
  trace: 'Code tracing',
  output: 'Predict the output',
  ub: 'Undefined behavior',
  debug: 'Debugging',
  complexity: 'Time complexity',
  memory: 'Memory layout',
  calc: 'Calculation',
  select: 'Algorithm selection',
  proof: 'Proof reasoning',
  diagram: 'Diagram interpretation',
  edge: 'Edge-case analysis',
  scenario: 'Engineering scenario',
  asm: 'Assembly reading',
} as const;
export type QuestionType = keyof typeof QUESTION_TYPES;

export interface DiagramRef {
  name: string;
  props: Record<string, unknown>;
}

export interface Choice {
  text: string;
  /** Why this choice is right / wrong. */
  why: string;
}

export interface Question {
  id: string;
  /** Explicit author-bumped version. */
  v: number;
  /** Hash of stem+choices; detects revisions between an attempt and today. */
  hash: string;
  book: BookId;
  chapter: string;
  section: string;
  lesson: string;
  type: QuestionType;
  difficulty: Difficulty;
  tags: string[];
  prereqs: string[];
  time: number;
  stem: string;
  choices: Choice[];
  answer: number;
  explanation: string;
  hint?: string;
  diagram?: DiagramRef;
  /** Present only on instances produced by a generator. */
  seed?: number;
  params?: Record<string, unknown>;
}

export interface Formula { name: string; body: string; note?: string }
export interface Flashcard { id: string; front: string; back: string; lesson: string }

export interface LessonContent {
  id: string;
  objectives: string[];
  body: string;
  takeaways: string[];
  formulas: Formula[];
  flashcards: Flashcard[];
}

export interface RelatedLink { lesson: string; why: string }

export interface LessonMeta {
  id: string;
  book: BookId;
  chapter: string;
  section: string;
  title: string;
  ref: string;
  minutes: number;
  concepts: string[];
  related: RelatedLink[];
  questions: number;
}

export interface SectionMeta { id: string; number: string; title: string; optional?: boolean; lessons: string[] }
export interface ChapterMeta { id: string; number: number; title: string; blurb: string; book: BookId; sections: SectionMeta[] }
export interface BookMeta { id: BookId; title: string; subtitle: string; blurb: string; note?: string; chapters: ChapterMeta[] }
export interface ConceptMeta { id: string; name: string; def: string; lesson: string; book: BookId; chapter: string; prereqs: string[] }

/** Compact per-question metadata kept in the eagerly loaded index. */
export interface QuestionMeta {
  id: string;
  lesson: string;
  difficulty: Difficulty;
  type: QuestionType;
  time: number;
  tags: string[];
}

export interface ContentIndex {
  version: string;
  books: BookMeta[];
  lessons: LessonMeta[];
  concepts: ConceptMeta[];
  questions: [id: string, lesson: string, difficulty: Difficulty, type: QuestionType, time: number, tags: string[]][];
}

export interface ChapterContent {
  id: string;
  lessons: LessonContent[];
  questions: Question[];
}
