import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { usePalette } from '@/constants/tally';
import { ICON_GROUPS, iconLabel } from '@/lib/icons';

type Glyph = keyof typeof Ionicons.glyphMap;

/** A list's or project's mark: its icon in its colour, or a colour dot when it has no icon. `filled` uses the solid glyph. */
export function ListIcon({
  icon,
  color,
  size = 16,
  filled,
  style,
}: { icon?: string; color: string; size?: number; filled?: boolean; style?: TextStyle }) {
  if (icon) return <Ionicons aria-hidden name={(filled ? icon : `${icon}-outline`) as Glyph} size={size} color={color} style={style} />;
  const d = Math.round(size * 0.625);
  return <View aria-hidden style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: color }} />;
}

/** Grid of icons to pick from, plus "None" to go back to the dot. */
export function IconPicker({ value, color, onChange }: { value?: string; color: string; onChange: (icon?: string) => void }) {
  const c = usePalette();
  const cell = (on: boolean) => [
    styles.cell,
    { borderColor: on ? c.accent : c.line, borderWidth: on ? 2 : 1, backgroundColor: c.bg },
  ];
  return (
    <View role="radiogroup" aria-label="Icon" style={styles.wrap}>
      <Pressable
        accessibilityRole="radio"
        accessibilityLabel="No icon"
        accessibilityState={{ checked: !value }}
        onPress={() => onChange(undefined)}
        style={[cell(!value), styles.none]}>
        <ListIcon color={color} size={18} />
        <Text style={{ color: c.muted, fontSize: 12 }}>None</Text>
      </Pressable>
      {ICON_GROUPS.map((g) => (
        <View key={g.name} style={styles.group}>
          <Text style={{ color: c.muted, fontSize: 12 }}>{g.name}</Text>
          <View style={styles.grid}>
            {g.icons.map((icon) => (
              <Pressable
                key={icon}
                accessibilityRole="radio"
                accessibilityLabel={iconLabel(icon)}
                accessibilityState={{ checked: value === icon }}
                onPress={() => onChange(icon)}
                style={cell(value === icon)}>
                <ListIcon icon={icon} color={value === icon ? color : c.ink} size={20} />
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  group: { gap: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: { width: 38, height: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  none: { flexDirection: 'row', width: 'auto', alignSelf: 'flex-start', paddingHorizontal: 10, gap: 6 },
});
