import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ColorField } from '@/components/color-field';
import { IconPicker } from '@/components/list-icon';
import { usePalette } from '@/constants/tally';
import type { List } from '@/lib/types';
import { useData } from '@/providers/data';

/** Rename a list and choose its colour. */
export function ListSettings({
  list,
  onClose,
  onDelete,
}: {
  list: List | null;
  onClose: () => void;
  onDelete: (list: List) => void;
}) {
  const c = usePalette();
  const { updateList } = useData();
  const [name, setName] = useState(list?.name ?? '');
  const [description, setDescription] = useState(list?.description ?? '');
  useEffect(() => {
    setName(list?.name ?? '');
    setDescription(list?.description ?? '');
  }, [list?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveName = () => {
    const n = name.trim();
    if (list && n && n !== list.name) updateList(list.id, { name: n });
    else if (list) setName(list.name);
  };
  const saveDescription = () => {
    const d = description.trim();
    if (list && d !== (list.description ?? '')) updateList(list.id, { description: d || undefined });
  };

  return (
    <Modal visible={!!list} transparent animationType="fade" onRequestClose={onClose}>
      {/* Modals render outside the app root, so the colour wheel's gestures need their own root view. */}
      <GestureHandlerRootView style={styles.fill}>
        <Pressable
          accessibilityRole="button"
          style={styles.scrim}
          onPress={onClose}
          accessibilityLabel="Close list settings"
        />
        {list && (
          <View style={[styles.card, { backgroundColor: c.panel }]} role="dialog" aria-modal aria-label="List settings">
            <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
              <Text style={[styles.h, { color: c.ink }]}>List settings</Text>
              <Text style={[styles.label, { color: c.muted }]}>Name</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                onBlur={saveName}
                onSubmitEditing={saveName}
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
                accessibilityLabel="List description"
                style={[styles.input, { color: c.ink, borderColor: c.line, backgroundColor: c.bg }]}
              />
              <Text style={[styles.label, { color: c.muted }]}>Colour</Text>
              <ColorField value={list.color} onChange={(color) => updateList(list.id, { color })} />
              <Text style={[styles.label, { color: c.muted }]}>Icon</Text>
              <IconPicker value={list.icon} color={list.color} onChange={(icon) => updateList(list.id, { icon })} />
              <View style={styles.foot}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    onClose();
                    onDelete(list);
                  }}
                  style={[styles.btn, { backgroundColor: c.warnSoft }]}>
                  <Text style={{ color: c.warn, fontWeight: '600' }}>Delete list</Text>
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
  // Absolute fill, not flex: 1 - react-native-web's Modal doesn't stretch its children.
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.35)' },
  card: { width: '100%', maxWidth: 400, maxHeight: '90%', borderRadius: 14 },
  body: { padding: 16, gap: 8 },
  h: { fontSize: 18, fontWeight: '700' },
  label: { fontSize: 13, marginTop: 8 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 8, fontSize: 15 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 8 },
  btn: { borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
});
