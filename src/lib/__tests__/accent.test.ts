import { contrast, readableAccent } from '../color';

const DARK_PANEL = '#202634';
const LIGHT_PANEL = '#FFFFFF';

test('a dark accent is lightened in dark mode until it stands out', () => {
  const out = readableAccent('#3C4250', DARK_PANEL, true);
  expect(out).not.toBe('#3C4250');
  expect(contrast(out, DARK_PANEL)).toBeGreaterThanOrEqual(3);
});

test('the same dark accent is left alone in light mode', () => {
  expect(readableAccent('#3C4250', LIGHT_PANEL, false)).toBe('#3C4250');
});

test('a pale accent is darkened in light mode', () => {
  const out = readableAccent('#F5E663', LIGHT_PANEL, false);
  expect(contrast(out, LIGHT_PANEL)).toBeGreaterThanOrEqual(3);
});
