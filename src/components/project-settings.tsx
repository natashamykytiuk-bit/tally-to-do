import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ColorField } from '@/components/color-field';
import { IconPicker } from '@/components/list-icon';
import { DateField } from '@/components/date-field';
import { usePalette } from '@/constants/tally';
import type { Project } from '@/lib/types';
import { useData } from '@/providers/data';

/** Rename a project, set its due date and colour, or delete it (its tasks stay). */
export function ProjectSettings({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const c = usePalette();
  const { updateProject, deleteProject } = useData();
  const [name, setName] = useState(project?.name ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    setName(project?.name ?? '');
    setDescription(project?.description ?? '');
    setConfirm(false);
  }, [project?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveName = () => {
    const n = name.trim();
    if (project && n && n !== project.name) updateProject(project.id, { name: n });
    else if (project) setName(project.name);
  };
  const saveDescription = () => {
    const d = description.trim();
    if (project && d !== (project.description ?? '')) updateProject(project.id, { description: d || undefined });
  };

  return (
    <Modal visible={!!project} transparent animationType="fade" onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.fill}>
        <Pressable accessibilityRole="button" style={styles.scrim} onPress={onClose} accessibilityLabel="Close project settings" />
        {project && (
          <View style={[styles.card, { backgroundColor: c.panel }]} role="dialog" aria-modal aria-label="Project settings">
            <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
              <Text style={[styles.h, { color: c.ink }]}>Project settings</Text>
              <Text style={[styles.label, { color: c.muted }]}>Name</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                onBlur={saveName}
                onSubmitEditing={saveName}
                accessibilityLabel="Project name"
                style={[styles.input, { color: c.ink, borderColor: c.line, backgroundColor: c.bg }]}
              />
              <Text style={[styles.label, { color: c.muted }]}>Description</Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                onBlur={saveDescription}
                onSubmitEditing={saveDescription}
                maxLength={150}
                placeholder="Optional"
                placeholderTextColor={c.muted}
                accessibilityLabel="Project description"
                style={[styles.input, { color: c.ink, borderColor: c.line, backgroundColor: c.bg }]}
              />
              <Text style={[styles.label, { color: c.muted }]}>Due date</Text>
              <View style={styles.row}>
                <DateField value={project.due} onChange={(due) => updateProject(project.id, { due })} placeholder="Pick a date" />
                {project.due && (
                  <Pressable accessibilityRole="button" onPress={() => updateProject(project.id, { due: undefined })} hitSlop={8}>
                    <Text style={{ color: c.warn }}>Remove</Text>
                  </Pressable>
                )}
              </View>
              <Text style={[styles.label, { color: c.muted }]}>Colour</Text>
              <ColorField value={project.color} onChange={(color) => updateProject(project.id, { color })} />
              <Text style={[styles.label, { color: c.muted }]}>Icon</Text>
              <IconPicker value={project.icon} color={project.color} onChange={(icon) => updateProject(project.id, { icon })} />
              {confirm && (
                <Text style={{ color: c.warn, fontSize: 13, marginTop: 8 }} role="alert">
                  Delete “{project.name}”? Its tasks stay in their lists.
                </Text>
              )}
              <View style={styles.foot}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (!confirm) return setConfirm(true);
                    onClose();
                    deleteProject(project.id);
                  }}
                  style={[styles.btn, { backgroundColor: c.warnSoft }]}>
                  <Text style={{ color: c.warn, fontWeight: '600' }}>{confirm ? 'Yes, delete' : 'Delete project'}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    saveName();
                    saveDescription();
                    onClose();
                  }}
                  style={[styles.btn, { backgroundColor: c.accent }]}>
                  <Text style={{ color: '#fff', fontWeight: '600' }}>Done</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        )}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', padding: 16 },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.35)' },
  card: { width: '100%', maxWidth: 400, maxHeight: '90%', borderRadius: 14 },
  body: { padding: 16, gap: 8 },
  h: { fontSize: 18, fontWeight: '700' },
  label: { fontSize: 13, marginTop: 8 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 8, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 8 },
  btn: { borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
});
