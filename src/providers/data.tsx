import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useRealToday } from '@/hooks/use-today';
import { itemActivity, listActivity, patchActivities, projectActivity, recurringCompletionActivity, type ActivityDraft } from '@/lib/activity';
import { PRESET_COLORS } from '@/lib/color';
import { toLocalDateString } from '@/lib/dates';
import { db } from '@/lib/firebase';
import type { ImportedTask } from '@/lib/import';
import { completionKind } from '@/lib/recurrence';
import { completesTask, toggledIds, type AllProgress } from '@/lib/steps';
import type { Completion, DateStr, Item, List, Project, StepProgress } from '@/lib/types';
import type { AllCompletions } from '@/lib/views';
import { useAuth } from '@/providers/auth';


// New lists cycle through the original six colours.
const LIST_COLORS = PRESET_COLORS.slice(0, 6);

type Data = {
  ready: boolean;
  lists: List[];
  projects: Project[];
  items: Item[];
  completions: AllCompletions;
  progress: AllProgress;
  today: DateStr;
  addList: (name: string) => Promise<string>;
  updateList: (id: string, patch: Partial<Omit<List, 'id'>>) => Promise<void>;
  /**
   * Adds imported tasks. Lists are matched by name (ignoring case) and created if missing;
   * tasks without a list get no list. Returns how many tasks and lists were added.
   */
  importTasks: (tasks: ImportedTask[]) => Promise<{ tasks: number; lists: number }>;
  /** Saves a new list order (ids top to bottom). */
  reorderLists: (ids: string[]) => Promise<void>;
  /** Deletes the list, its tasks, and their completions and step progress. */
  deleteList: (id: string) => Promise<void>;
  addProject: (name: string) => Promise<string>;
  updateProject: (id: string, patch: Partial<Omit<Project, 'id'>>) => Promise<void>;
  /** Deletes the project; its tasks stay, just without a project. */
  deleteProject: (id: string) => Promise<void>;
  addItem: (fields: Partial<Item> & { title: string }) => Promise<string>;
  updateItem: (id: string, patch: Partial<Item>) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  /** One-off: toggles done. Recurring: toggles the completion for `date`. */
  toggle: (item: Item, date: DateStr | null) => Promise<void>;
  addStep: (item: Item, title: string) => Promise<void>;
  renameStep: (item: Item, stepId: string, title: string) => Promise<void>;
  removeStep: (item: Item, stepId: string) => Promise<void>;
  /** Saves the steps in the order of `ids`. */
  reorderSteps: (item: Item, ids: string[]) => Promise<void>;
  /** Ticks a step (per occurrence for recurring items); ticking the last one checks off the task. */
  toggleStep: (item: Item, stepId: string, date: DateStr | null) => Promise<void>;
};

const DataContext = createContext<Data | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const today = useRealToday();
  const [lists, setLists] = useState<List[] | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [completions, setCompletions] = useState<AllCompletions>({});
  const [progress, setProgress] = useState<AllProgress>({});

  const uid = user?.uid;
  const col = (name: string) => collection(db!, 'users', uid!, name);
  /** Adds an activity entry to the same batch as the change it describes. */
  const log = (batch: WriteBatch, entry: ActivityDraft) =>
    batch.set(doc(col('activity')), { ...entry, timestamp: serverTimestamp() });
  /** The local day a change happens on, read at write time (not the cached `today`). */
  const now = () => toLocalDateString(new Date());

  useEffect(() => {
    if (!db || !uid) return;
    const unsubs = [
      onSnapshot(col('lists'), (s) => {
        const ls = s.docs.map((d) => ({ ...(d.data() as Omit<List, 'id'>), id: d.id }));
        setLists(ls.sort((a, b) => a.order - b.order));
      }),
      onSnapshot(col('projects'), (s) => {
        const ps = s.docs.map((d) => ({ ...(d.data() as Omit<Project, 'id'>), id: d.id }));
        setProjects(ps.sort((a, b) => a.order - b.order));
      }),
      onSnapshot(col('items'), (s) => setItems(s.docs.map((d) => ({ ...(d.data() as Omit<Item, 'id'>), id: d.id })))),
      onSnapshot(col('completions'), (s) => {
        const all: AllCompletions = {};
        for (const d of s.docs) {
          const c = d.data() as Completion;
          (all[c.itemId] ??= {})[c.date] = c.kind;
        }
        setCompletions(all);
      }),
      onSnapshot(col('progress'), (s) => {
        const all: AllProgress = {};
        for (const d of s.docs) {
          const p = d.data() as StepProgress;
          (all[p.itemId] ??= {})[p.date] = p.done;
        }
        setProgress(all);
      }),
    ];
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);


  const value = useMemo<Data>(() => {
    const ls = lists ?? [];
    return {
      ready: lists !== null && items !== null,
      lists: ls,
      projects,
      items: items ?? [],
      completions,
      progress,
      today,
      addList: async (name) => {
        const order = ls.length ? Math.max(...ls.map((l) => l.order)) + 1 : 0;
        const ref = doc(col('lists'));
        const batch = writeBatch(db!);
        batch.set(ref, { name, color: LIST_COLORS[ls.length % LIST_COLORS.length], order });
        log(batch, listActivity({ id: ref.id, name }, 'list_added', now()));
        await batch.commit();
        return ref.id;
      },
      updateList: async (id, patch) => {
        const old = ls.find((l) => l.id === id);
        const batch = writeBatch(db!);
        // undefined means "clear this field", e.g. removing an icon.
        batch.update(
          doc(col('lists'), id),
          Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === undefined ? deleteField() : v])),
        );
        if (old && patch.name !== undefined && patch.name !== old.name)
          log(batch, listActivity({ id, name: patch.name }, 'list_renamed', now(), { oldName: old.name, newName: patch.name }));
        await batch.commit();
      },
      importTasks: async (tasks) => {
        // Map each list name (lower-case) to its id, creating lists that don't exist yet.
        const byName = new Map(ls.map((l) => [l.name.trim().toLowerCase(), l.id]));
        type Write = [ReturnType<typeof doc>, object];
        const writes: Write[][] = []; // groups that must land in the same batch
        const date = now();
        const known: List[] = [...ls];
        const entry = (e: ActivityDraft): Write => [doc(col('activity')), { ...e, timestamp: serverTimestamp() }];
        let order = ls.length ? Math.max(...ls.map((l) => l.order)) + 1 : 0;
        let newLists = 0;
        for (const t of tasks) {
          const key = t.list?.trim().toLowerCase();
          if (!key || byName.has(key)) continue;
          const ref = doc(col('lists'));
          byName.set(key, ref.id);
          const list: List = { id: ref.id, name: t.list!.trim(), color: LIST_COLORS[(ls.length + newLists) % LIST_COLORS.length], order: order++ };
          known.push(list);
          const { id: _id, ...fields } = list;
          writes.push([[ref, fields], entry(listActivity(list, 'list_added', date, { imported: true }))]);
          newLists++;
        }
        for (const t of tasks) {
          const listId = t.list ? byName.get(t.list.trim().toLowerCase()) : undefined;
          const ref = doc(col('items'));
          writes.push([
            [ref, { title: t.title, listId, due: t.due, notes: t.notes, createdAt: serverTimestamp() }],
            entry(itemActivity({ id: ref.id, title: t.title, listId }, known, 'added', date, { due: t.due, imported: true })),
          ]);
        }
        // Firestore allows 500 writes per batch; never split a change from its activity entry.
        let batch = writeBatch(db!), n = 0;
        for (const group of writes) {
          if (n + group.length > 450) {
            await batch.commit();
            batch = writeBatch(db!);
            n = 0;
          }
          group.forEach(([ref, data]) => batch.set(ref, data));
          n += group.length;
        }
        if (n) await batch.commit();
        return { tasks: tasks.length, lists: newLists };
      },
      reorderLists: async (ids) => {
        setLists((cur) => cur && ids.map((id, order) => ({ ...cur.find((l) => l.id === id)!, order }))); // instant
        const batch = writeBatch(db!);
        ids.forEach((id, order) => batch.update(doc(col('lists'), id), { order }));
        log(batch, listActivity(null, 'list_reordered', now(), {
          oldOrder: ls.map((l) => l.id),
          newOrder: ids,
          newOrderNames: ids.map((id) => ls.find((l) => l.id === id)?.name ?? id),
        }));
        await batch.commit();
      },
      deleteList: async (id) => {
        const batch = writeBatch(db!);
        batch.delete(doc(col('lists'), id));
        const gone = (items ?? []).filter((i) => i.listId === id);
        log(batch, listActivity(ls.find((l) => l.id === id) ?? { id, name: '' }, 'list_deleted', now(), {
          itemIds: gone.map((i) => i.id),
          itemTitles: gone.map((i) => i.title),
        }));
        for (const it of gone) {
          batch.delete(doc(col('items'), it.id));
          for (const date of Object.keys(completions[it.id] ?? {})) batch.delete(doc(col('completions'), `${it.id}_${date}`));
          for (const date of Object.keys(progress[it.id] ?? {})) batch.delete(doc(col('progress'), `${it.id}_${date}`));
        }
        await batch.commit();
      },
      addProject: async (name) => {
        const order = projects.length ? Math.max(...projects.map((p) => p.order)) + 1 : 0;
        const ref = doc(col('projects'));
        const batch = writeBatch(db!);
        batch.set(ref, { name, color: LIST_COLORS[projects.length % LIST_COLORS.length], order });
        log(batch, projectActivity({ id: ref.id, name }, 'project_added', now()));
        await batch.commit();
        return ref.id;
      },
      updateProject: async (id, patch) => {
        const old = projects.find((p) => p.id === id);
        const batch = writeBatch(db!);
        batch.update(
          doc(col('projects'), id),
          Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === undefined ? deleteField() : v])),
        );
        if (old)
          for (const field of ['name', 'due'] as const)
            if (field in patch && patch[field] !== old[field])
              log(batch, projectActivity({ id, name: patch.name ?? old.name }, 'project_changed', now(), {
                field,
                oldValue: old[field],
                newValue: patch[field],
              }));
        await batch.commit();
      },
      deleteProject: async (id) => {
        const batch = writeBatch(db!);
        batch.delete(doc(col('projects'), id));
        const kept = (items ?? []).filter((i) => i.projectId === id);
        for (const it of kept) batch.update(doc(col('items'), it.id), { projectId: deleteField() });
        log(batch, projectActivity(projects.find((p) => p.id === id) ?? { id, name: '' }, 'project_deleted', now(), {
          itemIds: kept.map((i) => i.id),
        }));
        await batch.commit();
      },
      addItem: async (fields) => {
        const ref = doc(col('items'));
        const batch = writeBatch(db!);
        batch.set(ref, { ...fields, createdAt: serverTimestamp() });
        log(batch, itemActivity({ ...fields, id: ref.id }, ls, 'added', now(), {
          due: fields.due,
          plans: fields.plans,
          recurring: !!fields.rule,
          startDate: fields.startDate,
        }));
        await batch.commit();
        return ref.id;
      },
      // undefined means "clear this field" (Firestore needs deleteField() for that).
      updateItem: async (id, patch) => {
        const batch = writeBatch(db!);
        batch.update(
          doc(col('items'), id),
          Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === undefined ? deleteField() : v])),
        );
        const old = (items ?? []).find((i) => i.id === id);
        const pname = (pid?: string) => projects.find((p) => p.id === pid)?.name;
        if (old)
          patchActivities(old, patch, ls, now()).forEach((e) =>
            log(batch, e.action === 'project_set'
              ? { ...e, details: { ...e.details, oldProjectName: pname(old.projectId) ?? null, newProjectName: pname(patch.projectId) ?? null } }
              : e),
          );
        await batch.commit();
      },
      deleteItem: async (id) => {
        const batch = writeBatch(db!);
        batch.delete(doc(col('items'), id));
        const old = (items ?? []).find((i) => i.id === id);
        if (old) log(batch, itemActivity(old, ls, 'deleted', now(), { recurring: !!old.rule, due: old.due }));
        for (const date of Object.keys(completions[id] ?? {})) batch.delete(doc(col('completions'), `${id}_${date}`));
        for (const date of Object.keys(progress[id] ?? {})) batch.delete(doc(col('progress'), `${id}_${date}`));
        await batch.commit();
      },
      toggle: async (item, date) => {
        if (!item.rule) {
          const done = !item.done;
          // Checking off a task ticks all its steps too; unchecking leaves them as they are.
          const steps = done && item.steps?.length ? { steps: item.steps.map((s) => ({ ...s, done: true })) } : {};
          const batch = writeBatch(db!);
          batch.update(doc(col('items'), item.id), { done, completedAt: done ? serverTimestamp() : null, ...steps });
          log(batch, itemActivity(item, ls, done ? 'completed' : 'uncompleted', now(), { due: item.due, percent: item.progress }));
          return batch.commit();
        }
        if (!date) return;
        const ref = doc(col('completions'), `${item.id}_${date}`);
        const batch = writeBatch(db!);
        const prev = completions[item.id]?.[date];
        if (prev) {
          batch.delete(ref);
          log(batch, itemActivity(item, ls, 'uncompleted', now(), { scheduledDate: date, kind: prev }));
          return batch.commit();
        }
        const kind = completionKind(date, today);
        batch.set(ref, { itemId: item.id, date, kind, completedAt: serverTimestamp() });
        // Dated the day it was actually done; a late check-off keeps its scheduled date in details.
        log(batch, recurringCompletionActivity(item, ls, date, kind, now()));
        if (item.steps?.length) {
          const p: StepProgress = { itemId: item.id, date, done: item.steps.map((s) => s.id) };
          batch.set(doc(col('progress'), `${item.id}_${date}`), p);
        }
        return batch.commit();
      },
      addStep: (item, title) =>
        updateDoc(doc(col('items'), item.id), {
          steps: [...(item.steps ?? []), { id: doc(col('items')).id, title }],
        }),
      renameStep: (item, stepId, title) =>
        updateDoc(doc(col('items'), item.id), {
          steps: (item.steps ?? []).map((s) => (s.id === stepId ? { ...s, title } : s)),
        }),
      removeStep: (item, stepId) =>
        updateDoc(doc(col('items'), item.id), { steps: (item.steps ?? []).filter((s) => s.id !== stepId) }),
      reorderSteps: (item, ids) => {
        const byId = new Map((item.steps ?? []).map((s) => [s.id, s]));
        return updateDoc(doc(col('items'), item.id), { steps: ids.map((id) => byId.get(id)!).filter(Boolean) });
      },
      toggleStep: async (item, stepId, date) => {
        const finish = completesTask(item, stepId, date, progress);
        const batch = writeBatch(db!);
        const step = item.steps?.find((s) => s.id === stepId);
        const day = now();
        if (!item.rule) {
          const steps = (item.steps ?? []).map((s) => (s.id === stepId ? { ...s, done: !s.done } : s));
          batch.update(doc(col('items'), item.id), finish && !item.done ? { steps, done: true, completedAt: serverTimestamp() } : { steps });
          log(batch, itemActivity(item, ls, 'step_ticked', day, { stepId, stepTitle: step?.title, ticked: !step?.done }));
          if (finish && !item.done) log(batch, itemActivity(item, ls, 'completed', day, { viaStep: stepId, due: item.due }));
        } else {
          if (!date) return;
          const p: StepProgress = { itemId: item.id, date, done: toggledIds(progress[item.id]?.[date] ?? [], stepId) };
          batch.set(doc(col('progress'), `${item.id}_${date}`), p);
          log(batch, itemActivity(item, ls, 'step_ticked', day, {
            stepId,
            stepTitle: step?.title,
            ticked: p.done.includes(stepId),
            scheduledDate: date,
          }));
          if (finish && !completions[item.id]?.[date]) {
            const kind = completionKind(date, today);
            batch.set(doc(col('completions'), `${item.id}_${date}`), { itemId: item.id, date, kind, completedAt: serverTimestamp() });
            log(batch, recurringCompletionActivity(item, ls, date, kind, day));
          }
        }
        await batch.commit();
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lists, projects, items, completions, progress, today, uid]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): Data {
  const d = useContext(DataContext);
  if (!d) throw new Error('useData must be used inside <DataProvider>');
  return d;
}
