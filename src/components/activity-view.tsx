import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { usePalette } from '@/constants/tally';
import { ACTION_LABELS, describeChange, groupByDate } from '@/lib/activity';
import { watchActivity } from '@/lib/activity-store';
import { prettyDate } from '@/lib/dates';
import type { ActivityEntry } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useData } from '@/providers/data';

const PAGE = 300;

/** Every logged change, grouped by the day it happened, newest first. */
export function ActivityView({ onMenu, menuLabel }: { onMenu?: () => void; menuLabel: string }) {
  const c = usePalette();
  const { user } = useAuth();
  const { lists } = useData();
  const [max, setMax] = useState(PAGE);
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null);

  useEffect(() => {
    if (!user) return;
    return watchActivity(user.uid, max, setEntries);
  }, [user, max]);

  const groups = groupByDate(entries ?? []);
  const listColor = (id: string | null) => lists.find((l) => l.id === id)?.color ?? c.muted;

  return (
    <View style={styles.wrap}>
      <View style={styles.main}>
        <View style={styles.head}>
          {onMenu && (
            <Pressable onPress={onMenu} hitSlop={10} accessibilityRole="button" accessibilityLabel={menuLabel} style={styles.menu}>
              <Text style={{ color: c.ink, fontSize: 22 }}>☰</Text>
            </Pressable>
          )}
          <View style={{ flex: 1 }}>
            <Text style={[styles.h1, { color: c.ink }]} role="heading" aria-level={1}>
              Activity
            </Text>
            <Text style={{ color: c.muted, marginTop: 2 }}>Everything you changed, by the day you changed it.</Text>
          </View>
        </View>
        {entries === null ? (
          <ActivityIndicator color={c.accent} style={{ marginTop: 40 }} />
        ) : (
          <ScrollView contentContainerStyle={styles.list}>
            {groups.length === 0 && (
              <Text style={[styles.empty, { color: c.muted }]}>No activity yet. Changes you make will show up here.</Text>
            )}
            {groups.map((g) => (
              <View key={g.date}>
                <Text style={[styles.group, { color: c.muted }]} role="heading" aria-level={2}>
                  {prettyDate(g.date).toUpperCase()}
                </Text>
                {g.entries.map((e) => {
                  const change = describeChange(e);
                  return (
                    <View key={e.id} style={[styles.row, { backgroundColor: c.panel }]}>
                      <View style={styles.rowTop}>
                        <Text style={[styles.action, { color: c.accent, backgroundColor: c.accentSoft }]}>
                          {ACTION_LABELS[e.action] ?? e.action}
                        </Text>
                        <Text style={[styles.title, { color: c.ink }]} numberOfLines={1}>
                          {e.itemTitle ?? e.listName ?? ''}
                        </Text>
                      </View>
                      <View style={styles.rowTop}>
                        {e.itemId && e.listName && (
                          <Text style={{ color: listColor(e.listId), fontSize: 12 }}>● {e.listName}</Text>
                        )}
                        {!!change && <Text style={{ color: c.muted, fontSize: 13, flexShrink: 1 }}>{change}</Text>}
                        {e.timestamp && (
                          <Text style={{ color: c.muted, fontSize: 12, marginLeft: 'auto' }}>
                            {e.timestamp.toDate().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                          </Text>
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>
            ))}
            {entries.length >= max && (
              <Pressable accessibilityRole="button" onPress={() => setMax(max + PAGE)} style={styles.more}>
                <Text style={{ color: c.accent, fontWeight: '600' }}>Show older</Text>
              </Pressable>
            )}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center' },
  main: { flex: 1, width: '100%', maxWidth: 900, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  menu: { paddingTop: 4 },
  h1: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  list: { paddingTop: 12, paddingBottom: 24, gap: 4 },
  group: { fontSize: 12, fontWeight: '600', letterSpacing: 0.7, marginTop: 12, marginBottom: 4, marginHorizontal: 4 },
  row: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, gap: 4, marginBottom: 4 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  action: { fontSize: 11.5, fontWeight: '600', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  title: { fontSize: 15, flexShrink: 1 },
  empty: { textAlign: 'center', paddingVertical: 40 },
  more: { alignSelf: 'center', padding: 12 },
});
