import { fractionOf, overallProgress } from './progress';
import type { AllProgress } from './steps';
import type { Item, Project } from './types';

/** One-off tasks in a project (habits can't belong to one). */
export const projectTasks = (items: Item[], projectId: string): Item[] =>
  items.filter((i) => !i.rule && i.projectId === projectId);

/** How far along a project is: each task counts 0–1, partial progress and ticked steps for their share. */
export const projectProgress = (items: Item[], projectId: string, progress: AllProgress) =>
  overallProgress(projectTasks(items, projectId).map((i) => fractionOf(i, null, !!i.done, progress)));

/** Finished: has tasks and every one is done. */
export const projectFinished = (items: Item[], projectId: string): boolean => {
  const ts = projectTasks(items, projectId);
  return ts.length > 0 && ts.every((i) => i.done);
};

/** Open projects first by due date (undated last), then by creation order. */
export const sortProjects = (projects: Project[]): Project[] =>
  [...projects].sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9') || a.order - b.order);
