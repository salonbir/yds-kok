import type { GrammarCategory } from './grammar.ts';
import type { ProgressMap, Root } from './types.ts';

// What can be used without a subscription. Only new material is closed: whatever the user has already
// studied stays open for good, also after a subscription ends.
export const FREE_ROOTS = 3;
export const FREE_CATEGORIES = 1;

export const openRoots = (roots: Root[], premium: boolean): Root[] => (premium ? roots : roots.slice(0, FREE_ROOTS));

export const isRootOpen = (roots: Root[], premium: boolean, rootKey: string): boolean =>
  openRoots(roots, premium).some((root) => root.key === rootKey);

let last: { roots: Root[]; free: Set<string> } | null = null;
export function isWordOpen(roots: Root[], premium: boolean, progress: ProgressMap, wordKey: string): boolean {
  if (premium || wordKey in progress) return true;
  // Asked for every row of a list, so it is worked out once.
  if (last?.roots !== roots) last = { roots, free: new Set(openRoots(roots, false).flatMap((root) => root.words.map((word) => word.key))) };
  return last.free.has(wordKey);
}

export const isTopicOpen = (grammar: GrammarCategory[], premium: boolean, topicKey: string): boolean =>
  premium || grammar.slice(0, FREE_CATEGORIES).some((category) => category.topics.some((topic) => topic.key === topicKey));
