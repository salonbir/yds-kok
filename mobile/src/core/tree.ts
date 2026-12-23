import type { Word } from './types.ts';

export type Leaf = { wordKey: string; x: number; y: number; /** Degrees; 0 points right. */ angle: number };
export type Tree = { branches: string[]; leaves: Leaf[] };

export const TREE = { width: 320, height: 200 } as const;
const BASE = { x: TREE.width / 2, y: TREE.height };

/**
 * Draws a word family: one branch for every word made directly from the root, one leaf for every word.
 * The words made from a word sit on that word's branch.
 */
export function familyTree(words: Pick<Word, 'key' | 'parentKey'>[]): Tree {
  const below = (key: string): string[] =>
    words.filter((word) => word.parentKey === key).flatMap((word) => [word.key, ...below(word.key)]);
  const main = words.filter((word) => !word.parentKey);
  const spread = Math.min(80, main.length * 16);

  const branches: string[] = [];
  const leaves: Leaf[] = [];
  main.forEach((word, i) => {
    const turn = main.length === 1 ? 0 : -spread + (2 * spread * i) / (main.length - 1);
    const radians = (turn * Math.PI) / 180;
    // Every second branch is shorter, so neighbouring leaves do not cover each other.
    const reach = i % 2 === 0 ? 1 : 0.76;
    const end = { x: BASE.x + Math.sin(radians) * 134 * reach, y: BASE.y - 34 - Math.cos(radians) * 138 * reach };
    const bend = { x: BASE.x + (end.x - BASE.x) * 0.2, y: end.y + (BASE.y - end.y) * 0.4 };
    branches.push(`M${BASE.x} ${BASE.y} Q${bend.x.toFixed(1)} ${bend.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`);

    const place = (key: string, t: number, side: number) => {
      const u = 1 - t;
      const dx = 2 * u * (bend.x - BASE.x) + 2 * t * (end.x - bend.x);
      const dy = 2 * u * (bend.y - BASE.y) + 2 * t * (end.y - bend.y);
      leaves.push({
        wordKey: key,
        x: u * u * BASE.x + 2 * u * t * bend.x + t * t * end.x,
        y: u * u * BASE.y + 2 * u * t * bend.y + t * t * end.y,
        angle: (Math.atan2(dy, dx) * 180) / Math.PI + side * 48,
      });
    };
    place(word.key, 1, 0);
    const children = below(word.key);
    const step = Math.min(0.13, 0.5 / Math.max(children.length, 1));
    children.forEach((key, n) => place(key, 0.92 - n * step, n % 2 === 0 ? 1 : -1));
  });
  return { branches, leaves };
}
