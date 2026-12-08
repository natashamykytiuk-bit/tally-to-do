import { plansOf } from './plan';
import type { ActivityAction, ActivityEntry, ActivityValue, CompletionKind, DateStr, Item, List, Project } from './types';

/** An activity entry before it gets its server timestamp. */
export type ActivityDraft = Omit<ActivityEntry, 'id' | 'timestamp'>;

type Change = { action: ActivityAction; details: Record<string, ActivityValue | undefined> };

/** Firestore rejects undefined, so cleared values become null. */
const clean = (details: Record<string, ActivityValue | undefined>): Record<string, ActivityValue> =>
  Object.fromEntries(Object.entries(details).map(([k, v]) => [k, v === undefined ? null : v]));

/** Builds one entry for an item. `date` is the local day the change happened. */
export function itemActivity(
  item: Pick<Item, 'id' | 'title' | 'listId'>,
  lists: List[],
  action: ActivityAction,
  date: DateStr,
  details: Record<string, ActivityValue | undefined> = {},
): ActivityDraft {
  const list = item.listId ? lists.find((l) => l.id === item.listId) : undefined;
  return {
    itemId: item.id,
    itemTitle: item.title,
    listId: item.listId ?? null,
    listName: list?.name ?? null,
    action,
    date,
    details: clean(details),
  };
}

/** Builds one entry for a list-level change. */
export function listActivity(
  list: Pick<List, 'id' | 'name'> | null,
  action: ActivityAction,
  date: DateStr,
  details: Record<string, ActivityValue | undefined> = {},
): ActivityDraft {
  return {
    itemId: null,
    itemTitle: null,
    listId: list?.id ?? null,
    listName: list?.name ?? null,
    action,
    date,
    details: clean(details),
  };
}

/** Builds one entry for a project-level change. */
export function projectActivity(
  project: Pick<Project, 'id' | 'name'>,
  action: ActivityAction,
  date: DateStr,
  details: Record<string, ActivityValue | undefined> = {},
): ActivityDraft {
  return listActivity(null, action, date, { projectId: project.id, projectName: project.name, ...details });
}

/**
 * Checking off one occurrence of a recurring item. The entry is dated `today` (when it was
 * actually done); the occurrence it belongs to goes in details.scheduledDate.
 */
export function recurringCompletionActivity(
  item: Item,
  lists: List[],
  scheduledDate: DateStr,
  kind: CompletionKind,
  today: DateStr,
): ActivityDraft {
  return itemActivity(item, lists, 'completed', today, { scheduledDate, kind, late: kind === 'late' });
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The loggable changes in an updateItem patch (undefined in the patch means "cleared"). */
export function patchChanges(item: Item, patch: Partial<Item>): Change[] {
  const has = (k: keyof Item) => Object.prototype.hasOwnProperty.call(patch, k) && !same(item[k], patch[k]);
  const out: Change[] = [];
  if (has('title')) out.push({ action: 'renamed', details: { oldTitle: item.title, newTitle: patch.title } });
  if (has('due')) out.push({ action: 'due_changed', details: { oldDue: item.due, newDue: patch.due } });
  if (has('plans') || has('plan') || has('myDay')) {
    const next = { ...item, ...patch };
    const oldPlans = plansOf(item), newPlans = plansOf(next);
    if (!same(oldPlans, newPlans) || !same(item.myDay, next.myDay))
      out.push({ action: 'plan_changed', details: { oldPlans, newPlans, oldMyDay: item.myDay, newMyDay: next.myDay } });
  }
  if (has('progress'))
    out.push({ action: 'partially_completed', details: { oldPercent: item.progress, percent: patch.progress } });
  if (has('doneForDay'))
    out.push({ action: 'done_for_today', details: { forDate: patch.doneForDay, cleared: !patch.doneForDay } });
  if (has('notToday')) out.push({ action: 'not_today', details: { forDate: patch.notToday, cleared: !patch.notToday } });
  if (has('projectId')) out.push({ action: 'project_set', details: { oldProjectId: item.projectId, newProjectId: patch.projectId } });
  if (has('done')) out.push({ action: patch.done ? 'completed' : 'uncompleted', details: {} });
  return out;
}

/** Entries for an updateItem patch, labelled with the item as it is after the change. */
export const patchActivities = (item: Item, patch: Partial<Item>, lists: List[], date: DateStr): ActivityDraft[] =>
  patchChanges(item, patch).map((ch) => itemActivity({ ...item, ...patch }, lists, ch.action, date, ch.details));

/** Groups entries by date, newest day first; entries within a day newest first. */
export function groupByDate(entries: ActivityEntry[]): { date: DateStr; entries: ActivityEntry[] }[] {
  const ms = (e: ActivityEntry) => e.timestamp?.toMillis?.() ?? Number.MAX_SAFE_INTEGER; // pending = newest
  const byDate = new Map<DateStr, ActivityEntry[]>();
  for (const e of entries) (byDate.get(e.date) ?? byDate.set(e.date, []).get(e.date)!).push(e);
  return [...byDate.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, es]) => ({ date, entries: es.sort((a, b) => ms(b) - ms(a)) }));
}

const fmt = (v: ActivityValue | undefined): string =>
  v === null || v === undefined || (Array.isArray(v) && !v.length) ? 'none' : Array.isArray(v) ? v.join(', ') : String(v);

/** Human labels for the Activity view. */
export const ACTION_LABELS: Record<ActivityAction, string> = {
  completed: 'Completed',
  partially_completed: 'Partly done',
  uncompleted: 'Unchecked',
  step_ticked: 'Step',
  due_changed: 'Due date',
  plan_changed: 'Plan',
  renamed: 'Renamed',
  added: 'Added',
  deleted: 'Deleted',
  done_for_today: 'Done for today',
  not_today: 'Not today',
  list_added: 'List added',
  list_renamed: 'List renamed',
  list_reordered: 'Lists reordered',
  list_deleted: 'List deleted',
  project_added: 'Project added',
  project_changed: 'Project changed',
  project_deleted: 'Project deleted',
  project_set: 'Project',
};

/** One-line summary of old → new values, or '' when there's nothing to show. */
export function describeChange(e: ActivityEntry): string {
  const d = e.details;
  switch (e.action) {
    case 'renamed':
    case 'list_renamed':
      return `${fmt(d.oldTitle ?? d.oldName)} → ${fmt(d.newTitle ?? d.newName)}`;
    case 'due_changed':
      return `${fmt(d.oldDue)} → ${fmt(d.newDue)}`;
    case 'plan_changed':
      return `${fmt(d.oldPlans)} → ${fmt(d.newPlans)}` + (same(d.oldMyDay, d.newMyDay) ? '' : ` (My Day: ${fmt(d.newMyDay)})`);
    case 'partially_completed':
      return `${d.oldPercent == null ? '0' : d.oldPercent}% → ${d.percent == null ? 'cleared' : `${d.percent}%`}`;
    case 'step_ticked':
      return `${d.ticked ? '✓' : '✗'} ${fmt(d.stepTitle)}`;
    case 'completed':
    case 'uncompleted':
      return d.scheduledDate ? `for ${d.scheduledDate}${d.late ? ' (late)' : ''}` : '';
    case 'project_added':
    case 'project_deleted':
      return fmt(d.projectName);
    case 'project_changed':
      return `${fmt(d.projectName)}: ${fmt(d.field)} ${fmt(d.oldValue)} → ${fmt(d.newValue)}`;
    case 'project_set':
      return `${fmt(d.oldProjectName ?? d.oldProjectId)} → ${fmt(d.newProjectName ?? d.newProjectId)}`;
    case 'done_for_today':
    case 'not_today':
      return d.cleared ? 'cleared' : '';
    default:
      return '';
  }
}
