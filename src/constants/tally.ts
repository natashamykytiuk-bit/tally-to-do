import { useColorScheme } from 'react-native';

import { usePrefs } from '@/providers/prefs';

const light = {
  bg: '#F3F5F9',
  side: '#E8ECF3',
  panel: '#FFFFFF',
  ink: '#1B2233',
  muted: '#667089',
  line: '#D9DEE8',
  accent: '#3354C4',
  accentSoft: '#E3E9FB',
  flame: '#D9682A',
  flameSoft: '#FBEBDF',
  warn: '#B4492F',
  warnSoft: '#F9E4DE',
};

const dark: typeof light = {
  bg: '#141821',
  side: '#1B202B',
  panel: '#202634',
  ink: '#E6E9F0',
  muted: '#9099AE',
  line: '#2E3544',
  accent: '#7D98F0',
  accentSoft: '#26304A',
  flame: '#F0955C',
  flameSoft: '#3A2A21',
  warn: '#EC8A72',
  warnSoft: '#3B2420',
};

export type Palette = typeof light;

/** Whether the app is currently dark, after applying the user's theme choice. */
import { readableAccent } from '@/lib/color';

export function useIsDark(): boolean {
  const system = useColorScheme();
  const { theme } = usePrefs().prefs;
  return theme === 'system' ? system === 'dark' : theme === 'dark';
}

/** The current colours: light or dark, with the user's accent colour if they picked one. */
export function usePalette(): Palette {
  const isDark = useIsDark();
  const { accent } = usePrefs().prefs;
  const base = isDark ? dark : light;
  // A soft tint of the accent for chips and selected states (hex + alpha).
  if (!accent) return base;
  // Lighten a dark accent in dark mode (darken a pale one in light mode) so it stays visible.
  const shown = readableAccent(accent, base.panel, isDark);
  return { ...base, accent: shown, accentSoft: shown + (isDark ? '38' : '24') };
}

/** Sidebar is permanent at or above this width, a drawer below it. */
export const WIDE_BREAKPOINT = 860;
