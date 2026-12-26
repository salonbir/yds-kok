import { router } from 'expo-router';

import { dailySession, isHalfway, testSession, type TestKind } from '@/core/session';
import type { Root } from '@/core/types';
import { getState, saveSession, sourceOf } from '@/data/store';

/** The one name of a test, the same on the test page, during the test and in the results. */
export const testName = (kind: TestKind, rootKey: string | undefined, roots: Root[]) =>
  kind === 'exam' ? 'Deneme' : kind === 'mistakes' ? 'Yanlışların' : `${roots.find((root) => root.key === rootKey)?.form ?? 'Kök'} ailesi`;

/** Prepares the next lesson. There is no limit to how many can be done in a day. */
export function newLesson(): boolean {
  const state = getState();
  const next = dailySession(state.roots, state.progress, Date.now(), Math.random, sourceOf(state));
  if (next) saveSession(next);
  return next !== null;
}

/** Opens the half-finished lesson, or a new one. */
export function openLesson(): void {
  if (isHalfway(getState().lesson) || newLesson()) router.push('/lesson');
}

/** Replaces a half-finished test without asking: its answers are already saved, and the test page says so. */
export function startTest(kind: TestKind, rootKey?: string): void {
  const { roots, progress } = getState();
  const session = testSession(kind, roots, progress, Math.random, rootKey);
  if (!session) return;
  saveSession(session);
  router.push('/exercise');
}
