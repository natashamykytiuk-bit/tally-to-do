import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ListIcon } from '@/components/list-icon';
import { usePalette } from '@/constants/tally';
import { prettyDate } from '@/lib/dates';
import { projectFinished, projectProgress, projectTasks, sortProjects } from '@/lib/projects';
import type { Item, Project } from '@/lib/types';
import type { Row } from '@/lib/views';
import { useData } from '@/providers/data';

type Props = {
  renderRow: (row: Row) => React.ReactNode;
  onEdit: (projectId: string) => void;
};

/** The Projects view: each project is an outlined box with its due date, progress bar and tasks. */
export function ProjectBoard({ renderRow, onEdit }: Props) {
  const c = usePalette();
  const { projects, items, progress, today, addItem } = useData();
  const [showDone, setShowDone] = useState(false);

  const sorted = sortProjects(projects);
  const active = sorted.filter((p) => !projectFinished(items, p.id));
  const finished = sorted.filter((p) => projectFinished(items, p.id));

  if (!projects.length)
    return (
      <Text style={[styles.empty, { color: c.muted }]} role="status">
        Start your first project above. Then add tasks here, or pick a project from any task’s details.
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
            accessibilityLabel={`Completed projects, ${finished.length}`}>
            <Text style={[styles.group, { color: c.muted }]}>
              {showDone ? '▾' : '▸'} COMPLETED PROJECTS {finished.length}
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
  onEdit,
  onAdd,
}: {
  project: Project;
  tasks: Item[];
  prog: { done: number; total: number; fraction: number };
  today: string;
  renderRow: (row: Row) => React.ReactNode;
  onEdit: () => void;
  onAdd: (title: string) => void;
}) {
  const c = usePalette();
  const [draft, setDraft] = useState('');
  const pct = Math.round(prog.fraction * 100);
  const overdue = !!project.due && project.due < today && prog.done < prog.total;
  // Open tasks first (soonest due first), finished ones greyed out at the bottom.
  const ordered = [...tasks].sort(
    (a, b) => Number(!!a.done) - Number(!!b.done) || (a.due ?? '9').localeCompare(b.due ?? '9'),
  );
  const add = () => {
    const t = draft.trim();
    if (!t) return;
    setDraft('');
    onAdd(t);
  };

  return (
    <View style={[styles.box, { borderColor: c.line }]} role="group" aria-label={`Project: ${project.name}`}>
      <View style={styles.head}>
        <ListIcon icon={project.icon} color={project.color} size={18} />
        <Text style={[styles.name, { color: c.ink }]} role="heading" aria-level={2} numberOfLines={1}>
          {project.name}
        </Text>
        {project.due && (
          <Text style={{ color: overdue ? c.warn : c.muted, fontSize: 13 }}>
            Due {project.due === today ? 'today' : prettyDate(project.due)}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Edit ${project.name}`}
          onPress={onEdit}
          hitSlop={8}
          style={({ hovered }) => [styles.edit, { backgroundColor: hovered ? c.accentSoft : 'transparent' }]}>
          <Text style={{ color: c.accent, fontSize: 13, fontWeight: '600' }}>Edit</Text>
        </Pressable>
      </View>
      <View
        style={[styles.track, { backgroundColor: c.line }]}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${project.name} progress`}>
        <View style={[styles.fillBar, { width: `${pct}%`, backgroundColor: project.color }]} />
      </View>
      <Text style={[styles.meta, { color: c.muted }]}>
        {prog.total ? `${pct}% · ${prog.done} of ${prog.total} done` : 'No tasks yet'}
      </Text>
      <View style={styles.gap}>{ordered.map((item) => renderRow({ item, date: null, late: false }))}</View>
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
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  empty: { textAlign: 'center', paddingVertical: 32 },
  group: { fontSize: 12, fontWeight: '600', letterSpacing: 0.7, marginTop: 8, marginHorizontal: 4 },
  box: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  name: { flex: 1, fontSize: 17, fontWeight: '600' },
  edit: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  track: { height: 5, borderRadius: 3, overflow: 'hidden', marginTop: 2 },
  fillBar: { height: '100%', borderRadius: 3 },
  meta: { fontSize: 12, fontVariant: ['tabular-nums'] },
  add: { fontSize: 14, paddingHorizontal: 4, paddingVertical: 6 },
});
