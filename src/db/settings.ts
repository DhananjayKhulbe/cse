export interface Settings {
  dailyQuestions: number;
  dailyMinutes: number;
  weeklyQuestions: number;
  weeklyMinutes: number;
  fontScale: number;
  showTimer: boolean;
  reducedMotion: boolean;
  autoAdvance: boolean;
  backupReminderDays: number;
  /** FSRS target retention. */
  retention: number;
  sidebarCollapsed: boolean;
  lastBackup: number;
  backupSnoozed: number;
  lastLesson: string;
  plan: StudyPlan | null;
  highlights: boolean;
}
export interface PlanStep {
  id: string; kind: 'srs' | 'cards' | 'mistakes' | 'lesson' | 'practice' | 'weakness'; title: string; reason: string; minutes: number;
  lesson?: string; count?: number; concepts?: string[]; qids?: string[]; done?: boolean; session?: string;
}
export interface StudyPlan { id: string; day: string; minutes: number; created: number; steps: PlanStep[] }

export const DEFAULT_SETTINGS: Settings = {
  dailyQuestions: 15, dailyMinutes: 30, weeklyQuestions: 80, weeklyMinutes: 180,
  fontScale: 1, showTimer: true, reducedMotion: false, autoAdvance: false,
  backupReminderDays: 7, retention: 0.9, sidebarCollapsed: false, lastBackup: 0, backupSnoozed: 0, lastLesson: '', plan: null, highlights: true,
};
/** Settings that describe this device rather than the learner; a merge keeps the local copy. */
export const DEVICE_SETTINGS: (keyof Settings)[] = ['fontScale', 'sidebarCollapsed', 'lastBackup', 'backupSnoozed', 'reducedMotion'];
