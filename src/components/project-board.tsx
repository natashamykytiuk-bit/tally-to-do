import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { ListIcon } from "@/components/list-icon";
import { ReorderList } from "@/components/reorder-list";
import { usePalette } from "@/constants/tally";
import { prettyDate } from "@/lib/dates";
import {
  projectFinished,
  projectProgress,
  projectTasks,
  sortProjects,
} from "@/lib/projects";
import type { Item, Project } from "@/lib/types";
import { mergeOrder, sortRows } from "@/lib/reorder";
import { visibleItems, type Row } from "@/lib/views";
import { useData } from "@/providers/data";
import { usePrefs } from "@/providers/prefs";

type Props = {
  renderRow: (row: Row) => React.ReactNode;
  onEdit: (projectId: string) => void;
  /** A task is being dragged (the screen stops scrolling meanwhile). */
  onDragging: (dragging: boolean) => void;
};

/** The Projects view: each project is an outlined box with its due date, progress bar and tasks. */
export function ProjectBoard({ renderRow, onEdit, onDragging }: Props) {
  const c = usePalette();
  const { projects, lists, items: allItems, progress, today, addItem } = useData();
  const items = visibleItems('projects', allItems, lists);
  const [showDone, setShowDone] = useState(false);
  const { prefs, setPrefs } = usePrefs();

  const sorted = sortProjects(projects);
  const active = sorted.filter((p) => !projectFinished(items, p.id));
  const finished = sorted.filter((p) => projectFinished(items, p.id));

  if (!projects.length)
    return (
      <Text style={[styles.empty, { color: c.muted }]} role="status">
        Start your first project above. Then add tasks here, or pick a project
        from any task’s details.
      </Text>
    );

  const box = (p: Project) => (
    <ProjectBox
      key={p.id}
      project={p}
      tasks={projectTasks(items, p.id)}
      prog={projectProgress(items, p.id, progress)}
      today={today}
      renderRow={renderRow}
      order={prefs.projectOrder?.[p.id] ?? []}
      onReorder={(keys) =>
        setPrefs({
          projectOrder: {
            ...prefs.projectOrder,
            [p.id]: mergeOrder(prefs.projectOrder?.[p.id] ?? [], keys),
          },
        })
      }
      onDragging={onDragging}
      collapsed={!!prefs.projectCollapsed?.includes(p.id)}
      onCollapse={(on) =>
        setPrefs({
          projectCollapsed: on
            ? [...(prefs.projectCollapsed ?? []), p.id]
            : (prefs.projectCollapsed ?? []).filter((id) => id !== p.id),
        })
      }
      onEdit={() => onEdit(p.id)}
      onAdd={(title) => addItem({ title, projectId: p.id })}
    />
  );

  return (
    <View style={styles.gap}>
      {active.map(box)}
      {finished.length > 0 && (
        <>
          <Pressable
            onPress={() => setShowDone(!showDone)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showDone }}
            accessibilityLabel={`Completed projects, ${finished.length}`}
          >
            <Text style={[styles.group, { color: c.muted }]}>
              {showDone ? "▾" : "▸"} COMPLETED PROJECTS {finished.length}
            </Text>
          </Pressable>
          {showDone && finished.map(box)}
        </>
      )}
    </View>
  );
}

function ProjectBox({
  project,
  tasks,
  prog,
  today,
  renderRow,
  order,
  onReorder,
  onDragging,
  collapsed,
  onCollapse,
  onEdit,
  onAdd,
}: {
  project: Project;
  tasks: Item[];
  prog: { done: number; total: number; fraction: number };
  today: string;
  renderRow: (row: Row) => React.ReactNode;
  order: string[];
  onReorder: (keys: string[]) => void;
  onDragging: (dragging: boolean) => void;
  collapsed: boolean;
  onCollapse: (collapsed: boolean) => void;
  onEdit: () => void;
  onAdd: (title: string) => void;
}) {
  const c = usePalette();
  const [draft, setDraft] = useState("");
  const pct = Math.round(prog.fraction * 100);
  const overdue =
    !!project.due && project.due < today && prog.done < prog.total;
  // Open tasks in your dragged order (ones you haven't placed go after, soonest due first);
  // finished ones greyed out at the bottom, not draggable.
  const byDue = [...tasks].sort((a, b) =>
    (a.due ?? "9").localeCompare(b.due ?? "9"),
  );
  const open = sortRows(
    byDue
      .filter((i) => !i.done)
      .map((item) => ({ key: item.id, title: item.title, item })),
    "custom",
    order,
  );
  const finished = byDue.filter((i) => i.done);
  const add = () => {
    const t = draft.trim();
    if (!t) return;
    setDraft("");
    onAdd(t);
  };

  return (
    <View
      style={[styles.box, { borderColor: c.line }]}
      role="group"
      aria-label={`Project: ${project.name}`}
    >
      <View style={styles.head}>
        {/* Clicking the icon or name folds the box down to its header. */}
        <Pressable
          onPress={() => onCollapse(!collapsed)}
          accessibilityRole="button"
          accessibilityLabel={`${collapsed ? "Show" : "Hide"} tasks in ${project.name}`}
          accessibilityState={{ expanded: !collapsed }}
          style={styles.toggle}
        >
          <ListIcon icon={project.icon} color={project.color} size={18} />
          <Text
            style={[styles.name, { color: c.ink }]}
            role="heading"
            aria-level={2}
            numberOfLines={1}
          >
            {project.name}
          </Text>
          <Text aria-hidden style={{ color: c.muted, fontSize: 12 }}>
            {collapsed ? "▸" : "▾"}
          </Text>
        </Pressable>
        {project.due && (
          <Text style={{ color: overdue ? c.warn : c.muted, fontSize: 13 }}>
            Due {project.due === today ? "today" : prettyDate(project.due)}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${project.name}`}
          onPress={onEdit}
          hitSlop={8}
          style={({ hovered }) => [
            styles.edit,
            { backgroundColor: hovered ? c.accentSoft : "transparent" },
          ]}
        >
          <Text style={{ color: c.accent, fontSize: 13, fontWeight: "600" }}>
            Edit
          </Text>
        </Pressable>
      </View>
      {!!project.description && (
        <Text style={{ color: c.muted }}>{project.description}</Text>
      )}
      <View
        style={[styles.track, { backgroundColor: c.line }]}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${project.name} progress`}
      >
        <View
          style={[
            styles.fillBar,
            { width: `${pct}%`, backgroundColor: project.color },
          ]}
        />
      </View>
      <Text style={[styles.meta, { color: c.muted }]}>
        {prog.total
          ? `${pct}% · ${prog.done} of ${prog.total} done`
          : "No tasks yet"}
      </Text>
      {!collapsed && (
        <>
          <ReorderList
            entries={open.map((o) => ({
              key: o.key,
              render: () =>
                renderRow({ item: o.item, date: null, late: false }),
            }))}
            onReorder={onReorder}
            onDragging={onDragging}
          />
          {finished.map((item) => renderRow({ item, date: null, late: false }))}
          <TextInput
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={add}
            submitBehavior="submit"
            placeholder="+ Add a task"
            accessibilityLabel={`New task in ${project.name}`}
            placeholderTextColor={c.muted}
            style={[styles.add, { color: c.ink }]}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  empty: { textAlign: "center", paddingVertical: 32 },
  group: {
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.7,
    marginTop: 8,
    marginHorizontal: 4,
  },
  box: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  toggle: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  name: { flexShrink: 1, fontSize: 17, fontWeight: "600" },
  edit: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  track: { height: 5, borderRadius: 3, overflow: "hidden", marginTop: 2 },
  fillBar: { height: "100%", borderRadius: 3 },
  meta: { fontSize: 12, fontVariant: ["tabular-nums"] },
  add: { fontSize: 14, paddingHorizontal: 4, paddingVertical: 6 },
});
