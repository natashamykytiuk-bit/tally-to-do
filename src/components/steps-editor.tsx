import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { usePalette } from '@/constants/tally';
import { occursOn } from '@/lib/recurrence';
import { useConfetti } from '@/components/confetti';
import { completesTask, isStepDone } from '@/lib/steps';
import type { Item } from '@/lib/types';
import { GestureDetector } from 'react-native-gesture-handler';

import { markDragged, rowDrag, rowTouchAction } from '@/lib/drag';
import { dropIndex, moveIndex } from '@/lib/reorder';
import { useData } from '@/providers/data';

/** Checklist for a task. Recurring tasks tick steps for today's occurrence. */
export function StepsEditor({ item }: { item: Item }) {
  const c = usePalette();
  const { today, progress, addStep, renameStep, removeStep, reorderSteps, toggleStep } = useData();
  const confetti = useConfetti();
  const [draft, setDraft] = useState('');
  const steps = item.steps ?? [];
  const date = item.rule ? (occursOn(item, today) ? today : null) : null;
  const canTick = !item.rule || !!date;

  // Dragging a step by its grip. Other steps shift to make room, like the sidebar's lists.
  const [drag, setDrag] = useState<{ id: string; start: number; dy: number } | null>(null);
  const dragRef = useRef(drag);
  useEffect(() => {
    dragRef.current = drag;
  }, [drag]);
  const [stride, setStride] = useState(28);
  const ids = steps.map((s) => s.id);
  const target = drag ? dropIndex(drag.start, drag.dy, stride, ids.length) : 0;
  const shown = drag ? moveIndex(ids, drag.start, target) : ids;
  const dragGesture = (id: string, index: number) =>
    rowDrag()
      .onStart(() => setDrag({ id, start: index, dy: 0 }))
      .onUpdate((e) => setDrag((d) => d && { ...d, dy: e.translationY }))
      .onEnd(() => {
        markDragged();
        const d = dragRef.current;
        if (!d) return;
        const to = dropIndex(d.start, d.dy, stride, ids.length);
        if (to !== d.start) reorderSteps(item, moveIndex(ids, d.start, to));
      })
      .onFinalize(() => setDrag(null));

  const add = () => {
    const t = draft.trim();
    if (!t) return;
    setDraft('');
    addStep(item, t);
  };

  return (
    <>
      <Text style={[styles.label, { color: c.muted }]}>Steps</Text>
      {shown.map((id, i) => {
        const st = steps.find((s) => s.id === id)!;
        const on = isStepDone(item, st, date, progress);
        const dragging = drag?.id === id;
        return (
          <View
            key={st.id}
            onLayout={i === 0 ? (e) => setStride(e.nativeEvent.layout.height + 8) : undefined}
            style={[
              styles.row,
              dragging && {
                transform: [{ translateY: drag.dy - (target - drag.start) * stride }],
                zIndex: 10,
                opacity: 0.9,
                backgroundColor: c.panel,
              },
            ]}>
            {steps.length > 1 && (
              <GestureDetector touchAction={rowTouchAction} gesture={dragGesture(id, ids.indexOf(id))}>
                <View
                  accessibilityLabel={`Drag to reorder step ${st.title}`}
                  style={[styles.grip, { cursor: dragging ? 'grabbing' : 'grab' } as object]}>
                  <Ionicons name="reorder-two" size={14} color={c.muted} />
                </View>
              </GestureDetector>
            )}
            <Pressable
              onPress={(e) => {
                const { pageX, pageY } = e?.nativeEvent ?? {};
                if (!item.done && completesTask(item, st.id, date, progress) && (pageX || pageY)) confetti(pageX, pageY);
                toggleStep(item, st.id, date);
              }}
              disabled={!canTick}
              hitSlop={6}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: !canTick }}
              style={[
                styles.box,
                { borderColor: on ? c.accent : c.muted, backgroundColor: on ? c.accent : 'transparent' },
                !canTick && { opacity: 0.4 },
              ]}>
              {on && <Text style={styles.tick}>✓</Text>}
            </Pressable>
            <StepTitle
              title={st.title}
              done={on}
              onSave={(t) => (t ? renameStep(item, st.id, t) : removeStep(item, st.id))}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => removeStep(item, st.id)}
              hitSlop={8}
              accessibilityLabel={`Remove step ${st.title}`}>
              <Text style={{ color: c.muted, fontSize: 16 }}>×</Text>
            </Pressable>
          </View>
        );
      })}
      <View style={styles.row}>
        <Text style={{ color: c.accent, fontSize: 16, width: 18, textAlign: 'center' }}>+</Text>
        <TextInput
          accessibilityLabel={steps.length ? 'Next step' : 'Add a step'}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={add}
          submitBehavior="submit"
          placeholder={steps.length ? 'Next step' : 'Add a step'}
          placeholderTextColor={c.muted}
          style={[styles.input, { color: c.ink }]}
        />
      </View>
      {item.rule && steps.length > 0 && (
        <Text style={[styles.hint, { color: c.muted }]}>
          {date ? 'Steps reset for each occurrence.' : 'Not scheduled today, so steps can’t be ticked here.'} Ticking
          the last step checks off the task.
        </Text>
      )}
    </>
  );
}

function StepTitle({ title, done, onSave }: { title: string; done: boolean; onSave: (t: string) => void }) {
  const c = usePalette();
  const [v, setV] = useState(title);
  const save = () => v.trim() !== title && onSave(v.trim());
  return (
    <TextInput
      value={v}
      onChangeText={setV}
      onBlur={save}
      onSubmitEditing={save}
      style={[styles.input, { color: done ? c.muted : c.ink }, done && { textDecorationLine: 'line-through' }]}
    />
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  box: { width: 16, height: 16, borderRadius: 5, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#fff', fontSize: 11, fontWeight: '700' },
  input: { flex: 1, minWidth: 0, fontSize: 14, paddingVertical: 4 },
  hint: { fontSize: 12 },
  grip: { width: 14, alignItems: 'center', marginLeft: -4 },
});
