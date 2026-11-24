import {
  describeChange,
  groupByDate,
  itemActivity,
  listActivity,
  patchActivities,
  recurringCompletionActivity,
} from '../activity';
import { completionKind } from '../recurrence';
import { ACTIVITY_ACTIONS, type ActivityEntry, type Item, type List } from '../types';

const lists: List[] = [{ id: 'l1', name: 'Biology', color: '#000', order: 0 }];
const task: Item = { id: 'i1', title: 'Read ch. 3', listId: 'l1', due: '2026-11-20' };
const habit: Item = { id: 'h1', title: 'Stretch', rule: { type: 'daily' }, startDate: '2026-11-01' };

describe('activity entry shape', () => {
  it('has every required field, with list name resolved', () => {
    const e = itemActivity(task, lists, 'completed', '2026-11-24');
    expect(Object.keys(e).sort()).toEqual(['action', 'date', 'details', 'itemId', 'itemTitle', 'listId', 'listName']);
    expect(e).toMatchObject({ itemId: 'i1', itemTitle: 'Read ch. 3', listId: 'l1', listName: 'Biology', date: '2026-11-24' });
    expect(ACTIVITY_ACTIONS).toContain(e.action);
  });

  it('uses null, never undefined, for missing list and cleared values (Firestore rejects undefined)', () => {
    const e = itemActivity(habit, lists, 'due_changed', '2026-11-24', { oldDue: '2026-11-20', newDue: undefined });
    expect(e.listId).toBeNull();
    expect(e.listName).toBeNull();
    expect(e.details).toEqual({ oldDue: '2026-11-20', newDue: null });
    expect(JSON.stringify(e)).not.toContain('undefined');
  });

  it('list entries have null item fields', () => {
    expect(listActivity(lists[0], 'list_renamed', '2026-11-24', { oldName: 'Bio', newName: 'Biology' })).toMatchObject({
      itemId: null,
      itemTitle: null,
      listId: 'l1',
      listName: 'Biology',
    });
  });
});

describe('late completion date', () => {
  it('dates the entry on the day it was actually done and keeps the scheduled date in details', () => {
    const today = '2026-11-24';
    const scheduled = '2026-11-21';
    const kind = completionKind(scheduled, today);
    expect(kind).toBe('late');
    const e = recurringCompletionActivity(habit, lists, scheduled, kind, today);
    expect(e.date).toBe(today);
    expect(e.action).toBe('completed');
    expect(e.details).toEqual({ scheduledDate: scheduled, kind: 'late', late: true });
  });

  it('on-time completion has the same date and scheduled date', () => {
    const e = recurringCompletionActivity(habit, lists, '2026-11-24', completionKind('2026-11-24', '2026-11-24'), '2026-11-24');
    expect(e.date).toBe('2026-11-24');
    expect(e.details).toMatchObject({ scheduledDate: '2026-11-24', kind: 'on', late: false });
  });
});

describe('patchActivities', () => {
  const at = '2026-11-24';
  it('logs due changes with old and new values', () => {
    const [e] = patchActivities(task, { due: '2026-11-30' }, lists, at);
    expect(e).toMatchObject({ action: 'due_changed', details: { oldDue: '2026-11-20', newDue: '2026-11-30' } });
  });
  it('logs renames with the new title on the entry', () => {
    const [e] = patchActivities(task, { title: 'Read ch. 4' }, lists, at);
    expect(e).toMatchObject({ action: 'renamed', itemTitle: 'Read ch. 4', details: { oldTitle: 'Read ch. 3', newTitle: 'Read ch. 4' } });
  });
  it('logs manual partial progress and its clearing', () => {
    expect(patchActivities(task, { progress: 50 }, lists, at)[0]).toMatchObject({
      action: 'partially_completed',
      details: { oldPercent: null, percent: 50 },
    });
    expect(patchActivities({ ...task, progress: 50 }, { progress: undefined }, lists, at)[0].details).toEqual({
      oldPercent: 50,
      percent: null,
    });
  });
  it('logs plan changes, done for today and not today', () => {
    expect(patchActivities(task, { plans: ['2026-11-25'], plan: undefined }, lists, at)).toEqual([
      expect.objectContaining({ action: 'plan_changed', details: expect.objectContaining({ oldPlans: [], newPlans: ['2026-11-25'] }) }),
    ]);
    expect(patchActivities(task, { doneForDay: at }, lists, at)[0].action).toBe('done_for_today');
    expect(patchActivities(habit, { notToday: at }, lists, at)[0].action).toBe('not_today');
  });
  it('ignores unchanged and unlogged fields', () => {
    expect(patchActivities(task, { due: '2026-11-20', notes: 'x', plan: undefined }, lists, at)).toEqual([]);
  });
});

describe('groupByDate', () => {
  const e = (date: string, ms: number): ActivityEntry => ({
    ...itemActivity(task, lists, 'completed', date),
    id: `${date}-${ms}`,
    timestamp: { toMillis: () => ms } as ActivityEntry['timestamp'],
  });
  it('groups newest day first, newest entry first', () => {
    const g = groupByDate([e('2026-11-22', 1), e('2026-11-24', 5), e('2026-11-24', 9)]);
    expect(g.map((x) => x.date)).toEqual(['2026-11-24', '2026-11-22']);
    expect(g[0].entries.map((x) => x.id)).toEqual(['2026-11-24-9', '2026-11-24-5']);
  });
  it('describes old → new', () => {
    expect(describeChange({ ...e('2026-11-24', 1), action: 'due_changed', details: { oldDue: '2026-11-20', newDue: null } })).toBe(
      '2026-11-20 → none',
    );
  });
});
