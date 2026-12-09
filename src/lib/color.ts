/** Preset list colours: the original six first, then a few more. */
export const PRESET_COLORS = [
  '#3354C4', '#2A9D8F', '#D9682A', '#8A4FC7', '#C43D6B', '#5E8C2F',
  '#0E7FA8', '#C99A06', '#B4492F', '#4B5563', '#1B7A5A', '#D0558A',
];

/** Normalises '#abc', 'abc', '#AABBCC' or 'aabbcc' to '#AABBCC'; null if it isn't a hex colour. */
export function normalizeHex(input: string): string | null {
  const v = input.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(v)) return '#' + [...v].map((ch) => ch + ch).join('').toUpperCase();
  if (/^[0-9a-f]{6}$/i.test(v)) return '#' + v.toUpperCase();
  return null;
}

const lum = (hex: string): number => {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = ch.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast ratio between two '#RRGGBB' colours. */
export const contrast = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

/** Mixes '#RRGGBB' toward `to` by t (0–1). */
const mix = (hex: string, to: string, t: number): string =>
  '#' +
  [1, 3, 5]
    .map((i) => {
      const a = parseInt(hex.slice(i, i + 2), 16), b = parseInt(to.slice(i, i + 2), 16);
      return Math.round(a + (b - a) * t).toString(16).padStart(2, '0');
    })
    .join('')
    .toUpperCase();

/**
 * The user's accent, adjusted so it stands out on `surface` (3:1): lightened toward white on a dark
 * surface, darkened toward black on a light one. Colours that already stand out come back unchanged.
 */
export function readableAccent(accent: string, surface: string, isDark: boolean): string {
  const target = isDark ? '#FFFFFF' : '#000000';
  for (let t = 0; t <= 1; t += 0.05) {
    const c = t === 0 ? accent.toUpperCase() : mix(accent, target, t);
    if (contrast(c, surface) >= 3) return c;
  }
  return target;
}
