import type { Timestamp } from 'firebase/firestore';

/** Local calendar date, 'YYYY-MM-DD'. Never a UTC timestamp. */
export type DateStr = string;

/** `icon` is an Ionicons name from ICONS (shown instead of the colour dot). */
export type List = { id: string; name: string; color: string; order: number; icon?: string;
  /** Hidden from the sidebar's main lists; its tasks stay out of the smart views. */
  archived?: boolean;
  /** Short text shown under the list's name. */
  description?: string;
};

/** users/{uid}/projects/{id}: groups one-off tasks across lists, with its own due date. */
export type Project = { id: string; name: string; color: string; order: number; due?: DateStr; icon?: string; description?: string };

export type Rule =
  | { type: 'daily' }
  | { type: 'weekdays' }
  | { type: 'weekly'; days: number[]; interval?: number } // days 0=Sun … 6=Sat; every `interval` weeks (default 1)
  | { type: 'everyN'; interval: number } // counted from startDate
  | { type: 'monthly'; dom: number; interval?: number }; // clamps to last day of short months; every `interval` months (default 1)

/** A checklist entry inside a task. `done` is used for one-off tasks only. */
export type Step = { id: string; title: string; done?: boolean };

export type Item = {
  id: string;
  /** Missing when the task isn't in a list (added from My Day, Plan, Scheduled or Habits). */
  listId?: string;
  /** The project it belongs to (one-off tasks only), independent of its list. */
  projectId?: string;
  title: string;
  /** Ionicons name from ICONS; shown in the row's list label instead of the list's own icon. */
  icon?: string;
  notes?: string;
  /** Legacy (the Important list was removed); ignored. */
  important?: boolean;
  createdAt?: Timestamp;
  steps?: Step[];
  // one-off only
  due?: DateStr;
  myDay?: DateStr;
  /** Days the user plans to work on it (one-off only). Use plansOf() to read. */
  plans?: DateStr[];
  /** Older single work day; still read by plansOf(), cleared on the next change. */
  plan?: DateStr;
  done?: boolean;
  /** Manual partial progress, 1–99 (one-off only). */
  progress?: number;
  /** Set aside with "Done for today" on this date (one-off only). */
  doneForDay?: DateStr;
  completedAt?: Timestamp;
  // recurring only
  /** Skipped with "Not today" on this date. */
  notToday?: DateStr;
  rule?: Rule | null;
  startDate?: DateStr;
  endDate?: DateStr;
  missed?: 'carry' | 'skip';
};

export type CompletionKind = 'on' | 'late';

/** users/{uid}/completions/{itemId}_{date} */
/** `date` is the scheduled occurrence; `completedAt` is when it was actually checked off (missing on older docs). */
export type Completion = { itemId: string; date: DateStr; kind: CompletionKind; completedAt?: Timestamp };

/** One item's completions keyed by scheduled date. */
export type CompletionMap = Record<DateStr, CompletionKind>;

/** users/{uid}/progress/{itemId}_{date}: which steps are ticked for one occurrence of a recurring item. */
export type StepProgress = { itemId: string; date: DateStr; done: string[] };

export const ACTIVITY_ACTIONS = [
  'completed',
  'partially_completed',
  'uncompleted',
  'step_ticked',
  'due_changed',
  'plan_changed',
  'renamed',
  'added',
  'deleted',
  'done_for_today',
  'not_today',
  // List-level changes (itemId and itemTitle are null).
  'list_added',
  'list_renamed',
  'list_reordered',
  'list_deleted',
  // Project-level changes (itemId and itemTitle are null; project in details).
  'project_added',
  'project_changed',
  'project_deleted',
  // A task moved into or out of a project.
  'project_set',
] as const;

export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

/** A JSON-safe value. Cleared fields are stored as null (Firestore rejects undefined). */
export type ActivityValue = string | number | boolean | null | string[];

/**
 * users/{uid}/activity/{autoId}: one change, logged in the same batch as the change itself.
 * `date` is the local day the change actually happened (not the occurrence's scheduled date).
 */
export type ActivityEntry = {
  id?: string;
  itemId: string | null;
  itemTitle: string | null;
  listId: string | null;
  listName: string | null;
  action: ActivityAction;
  date: DateStr;
  /** serverTimestamp(); null in local snapshots until the server confirms. */
  timestamp?: Timestamp | null;
  details: Record<string, ActivityValue>;
};
