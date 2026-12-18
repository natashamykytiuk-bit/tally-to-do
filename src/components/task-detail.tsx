import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { IconPicker, ListIcon } from '@/components/list-icon';
import { PlanDaysField } from '@/components/plan-days-field';
import { RepeatEditor } from '@/components/repeat-editor';
import { StepsEditor } from '@/components/steps-editor';
import { usePalette } from '@/constants/tally';
import { addDaysStr, dow, prettyDate } from '@/lib/dates';
import { markedToday, markTodayPatch, plansOf, plansPatch, togglePlanDay } from '@/lib/plan';
import { isDoneForToday } from '@/lib/progress';
import { projectFinished } from '@/lib/projects';
import type { Item } from '@/lib/types';
import { useData } from '@/providers/data';

/** Edit panel for one task. Rendered as a side panel (wide) or bottom sheet (phone) by the screen. */
export function TaskDetail({ item, onClose }: { item: Item; onClose: () => void }) {
  const c = usePalette();
  const { lists, projects, items, today, completions, updateItem, deleteItem } = useData();
  // Finished projects fold away under a toggle, except the one this task is already in.
  const [showFinished, setShowFinished] = useState(false);
  const finishedIds = new Set(projects.filter((p) => p.id !== item.projectId && projectFinished(items, p.id)).map((p) => p.id));
  const activeProjects = projects.filter((p) => !finishedIds.has(p.id));
  const finishedProjects = projects.filter((p) => finishedIds.has(p.id));
  const [title, setTitle] = useState(item.title);
  const [notes, setNotes] = useState(item.notes ?? '');
  useEffect(() => {
    setTitle(item.title);
    setNotes(item.notes ?? '');
  }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch: Partial<Item>) => updateItem(item.id, patch);
  const restingToday = isDoneForToday(item, today);
  const skippedToday = item.notToday === today;
  const saveTitle = () => {
    const t = title.trim();
    if (t && t !== item.title) set({ title: t });
    else setTitle(item.title);
  };
  const saveNotes = () => notes !== (item.notes ?? '') && set({ notes: notes || undefined });

  // Next Monday, or a week out if today is Monday.
  const nextWeek = addDaysStr(today, (8 - dow(today)) % 7 || 7);
  const quick: [string, string][] = [
    ['Today', today],
    ['Tomorrow', addDaysStr(today, 1)],
    ['Next week', nextWeek],
  ];

  const card = [styles.card, { backgroundColor: c.panel, shadowColor: c.ink }];
  const label = [styles.label, { color: c.muted }];
  const chip = (on: boolean) => [
    styles.chip,
    { borderColor: on ? c.accent : c.line, backgroundColor: on ? c.accent : c.bg },
  ];
  const chipText = (on: boolean) => ({ color: on ? '#fff' : c.ink, fontSize: 13 });
  const projectChip = (p: (typeof projects)[number], finished = false) => {
    const on = p.id === item.projectId;
    return (
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel={`Project: ${p.name}${finished ? ', finished' : ''}`}
        accessibilityState={{ checked: on }}
        key={p.id}
        onPress={() => set({ projectId: p.id })}
        style={[chip(on), finished && { opacity: 0.6 }]}>
        <ListIcon icon={p.icon} color={on ? '#fff' : p.color} size={14} />
        <Text style={[chipText(on), finished && { textDecorationLine: 'line-through' }]}>{p.name}</Text>
      </Pressable>
    );
  };

  return (
    <ScrollView
      contentContainerStyle={styles.wrap}
      keyboardShouldPersistTaps="handled"
      role="region"
      aria-label={`Details: ${item.title}`}>
      <View style={styles.top}>
        <TextInput
          value={title}
          onChangeText={setTitle}
          onBlur={saveTitle}
          onSubmitEditing={saveTitle}
          style={[styles.title, { color: c.ink }]}
          accessibilityLabel="Task title"
        />
      </View>

      <View style={card}>
        <StepsEditor item={item} />
      </View>

      <View style={card}>
        <Text style={label}>List</Text>
        <View style={styles.chips} role="radiogroup" aria-label="List">
          <Pressable
            accessibilityRole="radio"
            accessibilityLabel="No list"
            accessibilityState={{ checked: !item.listId }}
            onPress={() => set({ listId: undefined })}
            style={chip(!item.listId)}>
            <Text style={chipText(!item.listId)}>None</Text>
          </Pressable>
          {lists.map((l) => (
            <Pressable
              accessibilityRole="radio"
              accessibilityLabel={`List: ${l.name}`}
              accessibilityState={{ checked: l.id === item.listId }}
              key={l.id}
              onPress={() => set({ listId: l.id })}
              style={chip(l.id === item.listId)}>
              <ListIcon icon={l.icon} color={l.id === item.listId ? '#fff' : l.color} size={14} />
              <Text style={chipText(l.id === item.listId)}>{l.name}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {!item.rule && (
        <View style={card}>
          <View style={styles.labelRow}>
            <Text style={label}>Project</Text>
            {finishedProjects.length > 0 && (
              <Pressable
                onPress={() => setShowFinished(!showFinished)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityState={{ expanded: showFinished }}
                style={({ hovered }) => [styles.finishedToggle, hovered && { opacity: 1 }]}>
                <Text style={[styles.finishedLabel, { color: c.muted }]}>
                  {showFinished ? 'Hide finished' : `Show finished (${finishedProjects.length})`}
                </Text>
              </Pressable>
            )}
          </View>
          <View style={styles.chips} role="radiogroup" aria-label="Project">
            <Pressable
              accessibilityRole="radio"
              accessibilityLabel="No project"
              accessibilityState={{ checked: !item.projectId }}
              onPress={() => set({ projectId: undefined })}
              style={chip(!item.projectId)}>
              <Text style={chipText(!item.projectId)}>None</Text>
            </Pressable>
            {activeProjects.map((p) => projectChip(p))}
          </View>
          {showFinished && finishedProjects.length > 0 && (
            <>
              <View style={[styles.divider, { backgroundColor: c.line }]} />
              <View style={styles.chips} role="radiogroup" aria-label="Finished projects">
                {finishedProjects.map((p) => projectChip(p, true))}
              </View>
            </>
          )}
          {!projects.length && (
            <Text style={[styles.hint, { color: c.muted }]}>Create a project in the Projects view to group tasks toward a goal.</Text>
          )}
        </View>
      )}

      <View style={card}>
        <Text style={label}>Icon</Text>
        <IconPicker
          value={item.icon}
          color={lists.find((l) => l.id === item.listId)?.color ?? c.muted}
          onChange={(icon) => set({ icon })}
        />
        <Text style={[styles.hint, { color: c.muted }]}>
          Shows next to the list name on the task. With no icon, the list’s own icon shows there.
        </Text>
      </View>

      {!!item.rule && (
        <View style={card}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.ink, fontSize: 15 }}>{skippedToday ? '✓ Not today' : 'Not today'}</Text>
              <Text style={[styles.hint, { color: c.muted }]}>
                {skippedToday
                  ? 'Hidden from My Day and left out of today’s count.'
                  : 'Skip it today: hides it from My Day and takes it out of today’s count.'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => set({ notToday: skippedToday ? undefined : today })}
              accessibilityLabel={skippedToday ? 'Undo not today' : 'Not today'}
              style={[styles.btn, { backgroundColor: skippedToday ? c.accentSoft : c.accent }]}>
              <Text style={{ color: skippedToday ? c.accent : '#fff', fontWeight: '600' }}>
                {skippedToday ? 'Undo' : 'Not today'}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {!item.rule && !item.done && (
        <View style={card}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.ink, fontSize: 15 }}>{restingToday ? '✓ Done for today' : 'Done for today'}</Text>
              <Text style={[styles.hint, { color: c.muted }]}>
                {restingToday
                  ? 'Set aside until tomorrow. It comes back on its next work day or while it’s due.'
                  : 'Worked on it enough today? Set it aside until tomorrow without finishing it.'}
                {item.progress ? ` Progress: ${item.progress}%.` : ''}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => set({ doneForDay: restingToday ? undefined : today })}
              accessibilityLabel={restingToday ? 'Undo done for today' : 'Done for today'}
              style={[styles.btn, { backgroundColor: restingToday ? c.accentSoft : c.accent }]}>
              <Text style={{ color: restingToday ? c.accent : '#fff', fontWeight: '600' }}>
                {restingToday ? 'Undo' : 'Done for today'}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {!item.rule && (
        <View style={card}>
          <View style={styles.row}>
            <Text style={{ color: c.ink, fontSize: 15 }}>☀ Add to My Day</Text>
            <Switch
              accessibilityLabel="Add to My Day"
              value={markedToday(item, today)}
              onValueChange={(on) => set(markTodayPatch(item, today, on))}
              trackColor={{ true: c.accent }}
            />
          </View>
          <Text style={[styles.hint, { color: c.muted }]}>Shows in My Day today only; tomorrow you start fresh.</Text>

          <Text style={[label, { marginTop: 8 }]}>Due date</Text>
          <View style={styles.chips}>
            {quick.map(([name, d]) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Due ${name.toLowerCase()}`}
                accessibilityState={{ selected: item.due === d }}
                key={name}
                onPress={() => set({ due: d })}
                style={chip(item.due === d)}>
                <Text style={chipText(item.due === d)}>{name}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <DateField value={item.due} onChange={(d) => set({ due: d })} placeholder="Pick a date" />
            {item.due && (
              <Pressable accessibilityRole="button" onPress={() => set({ due: undefined })} hitSlop={8}>
                <Text style={{ color: c.warn }}>Remove</Text>
              </Pressable>
            )}
          </View>
          {item.due && (
            <Text style={[styles.hint, { color: c.muted }]}>
              Due {item.due === today ? 'today' : prettyDate(item.due)}. Shows in Scheduled, and in My Day once it’s
              due.
            </Text>
          )}

          <Text style={[label, { marginTop: 8 }]}>Work on</Text>
          <View style={styles.chips}>
            {plansOf(item).map((d) => (
              <View key={d} style={[styles.chip, { borderColor: c.accent, backgroundColor: c.accentSoft }]}>
                <Text style={{ color: c.ink, fontSize: 13 }}>{d === today ? 'Today' : prettyDate(d)}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => set(plansPatch(togglePlanDay(plansOf(item), d)))}
                  hitSlop={8}
                  accessibilityLabel={`Remove ${prettyDate(d)}`}>
                  <Text style={{ color: c.muted, fontSize: 15 }}>×</Text>
                </Pressable>
              </View>
            ))}
            <PlanDaysField days={plansOf(item)} onChange={(days) => set(plansPatch(days))} />
          </View>
          <Text style={[styles.hint, { color: c.muted }]}>
            {plansOf(item).length
              ? 'Shows in My Day on each of these days, and stays until it’s done.'
              : 'Pick one or more days to work on it before it’s due. They show in My Day and in Plan.'}
          </Text>
        </View>
      )}

      <View style={card}>
        <RepeatEditor item={item} today={today} completions={completions} set={set} />
      </View>

      <View style={card}>
        <Text style={label}>Notes</Text>
        <TextInput
          accessibilityLabel="Add notes"
          value={notes}
          onChangeText={setNotes}
          onBlur={saveNotes}
          multiline
          placeholder="Add notes"
          placeholderTextColor={c.muted}
          style={[styles.notes, { color: c.ink, borderColor: c.line, backgroundColor: c.bg }]}
        />
      </View>

      <View style={styles.foot}>
        <Pressable accessibilityRole="button" onPress={onClose} style={[styles.btn, { backgroundColor: c.accentSoft }]}>
          <Text style={{ color: c.accent, fontWeight: '600' }}>Close</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onClose();
            deleteItem(item.id);
          }}
          style={[styles.btn, { backgroundColor: c.warnSoft }]}>
          <Text style={{ color: c.warn, fontWeight: '600' }}>Delete</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: 16, gap: 16 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, minWidth: 0, fontSize: 18, fontWeight: '600', paddingVertical: 4 },
  card: {
    borderRadius: 10,
    padding: 16,
    gap: 8,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  label: { fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  finishedToggle: { opacity: 0.85 },
  finishedLabel: { fontSize: 12.5 },
  divider: { height: 1, marginVertical: 4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  hint: { fontSize: 12 },
  notes: { borderWidth: 1, borderRadius: 8, padding: 8, minHeight: 80, textAlignVertical: 'top', fontSize: 14 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  btn: { borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
});
