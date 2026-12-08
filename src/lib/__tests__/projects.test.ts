import { projectFinished, projectProgress, projectTasks, sortProjects } from '../projects';
import type { Item, Project } from '../types';

const t = (x: Partial<Item>): Item => ({ id: Math.random().toString(), title: 't', ...x });

test('projectTasks keeps one-offs in the project, never habits', () => {
  const items = [t({ projectId: 'p' }), t({ projectId: 'q' }), t({ projectId: 'p', rule: { type: 'daily' } })];
  expect(projectTasks(items, 'p')).toHaveLength(1);
});

test('projectProgress counts partial progress and steps for their share', () => {
  const items = [
    t({ projectId: 'p', done: true }),
    t({ projectId: 'p', done: true }),
    t({ projectId: 'p', progress: 50 }),
    t({ projectId: 'p' }),
    t({ listId: 'x' }),
  ];
  const r = projectProgress(items, 'p', {});
  expect(r.done).toBe(2);
  expect(r.total).toBe(4);
  expect(r.fraction).toBeCloseTo(0.625);
  const steps = [{ id: 'a', title: 'a', done: true }, { id: 'b', title: 'b' }];
  expect(projectProgress([t({ projectId: 'p', steps })], 'p', {}).fraction).toBe(0.5);
});

test('an empty project is 0% and not finished', () => {
  expect(projectProgress([], 'p', {})).toEqual({ done: 0, total: 0, fraction: 0 });
  expect(projectFinished([], 'p')).toBe(false);
  expect(projectFinished([t({ projectId: 'p', done: true })], 'p')).toBe(true);
});

test('sortProjects: soonest due first, undated last', () => {
  const p = (id: string, order: number, due?: string): Project => ({ id, name: id, color: '#000', order, due });
  expect(sortProjects([p('a', 0), p('b', 1, '2026-12-20'), p('c', 2, '2026-12-05')]).map((x) => x.id)).toEqual(['c', 'b', 'a']);
});

test('every picker icon exists in Ionicons as an outline glyph', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const glyphs = require('@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json');
  const { ICONS } = require('../icons');
  expect(ICONS).toHaveLength(41);
  for (const i of ICONS) expect(glyphs[`${i}-outline`]).toBeDefined();
});
