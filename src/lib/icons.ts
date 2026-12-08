/** Icons a list or project can show instead of its colour dot (Ionicons names, without "-outline"). */
export const ICON_GROUPS: { name: string; icons: string[] }[] = [
  { name: 'School', icons: ['school', 'book', 'library', 'pencil', 'calculator', 'flask', 'code-slash', 'hardware-chip', 'language'] },
  { name: 'Work', icons: ['briefcase', 'laptop', 'document-text', 'mail', 'call', 'people', 'cash', 'stats-chart'] },
  { name: 'Home and life', icons: ['home', 'cart', 'restaurant', 'bed', 'car', 'paw', 'leaf', 'construct'] },
  {
    name: 'Health and fun',
    icons: ['barbell', 'heart', 'fitness', 'musical-notes', 'game-controller', 'airplane', 'camera', 'color-palette'],
  },
  { name: 'Goals', icons: ['rocket', 'trophy', 'star', 'flag', 'bulb', 'calendar', 'time', 'sparkles'] },
];

export const ICONS = ICON_GROUPS.flatMap((g) => g.icons);

/** A readable name for an icon, for screen readers ("code-slash" → "code slash"). */
export const iconLabel = (icon: string) => icon.replace(/-/g, ' ');
