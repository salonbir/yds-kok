import { LEVELS, shuffle, type Random } from './session.ts';
import type { Level, Question, Root } from './types.ts';

// A short test that finds where to start: three questions a level, from easy to hard, until one level is too hard.
const TESTED: Level[] = ['A2', 'B1', 'B2', 'C1'];
const PER_LEVEL = 3;
const TO_PASS = 2;
export const PLACEMENT_MAX = TESTED.length * PER_LEVEL;

/** `level` is set once the test is over. */
export type Placement = { questions: Question[][]; block: number; right: number; wrong: number; level: Level | null };

/** Every question comes from another family, so knowing one family well does not decide the result. */
export function startPlacement(roots: Root[], random: Random = Math.random): Placement {
  const used = new Set<string>();
  // The hardest level has the fewest words, so it chooses its families first.
  const questions = [...TESTED].reverse().map((level) => {
    const picked: Question[] = [];
    for (const root of shuffle(roots, random)) {
      if (picked.length === PER_LEVEL) break;
      const from = root.words.filter((word) => word.level === level).flatMap((word) => word.questions).filter((question) => question.type === 'vocabulary');
      if (used.has(root.key) || from.length === 0) continue;
      used.add(root.key);
      picked.push(from[Math.floor(random() * from.length)]);
    }
    return picked;
  }).reverse();
  return { questions, block: 0, right: 0, wrong: 0, level: null };
}

export const placementQuestion = (test: Placement): Question | undefined =>
  test.level === null ? test.questions[test.block]?.[test.right + test.wrong] : undefined;

export function answerPlacement(test: Placement, isCorrect: boolean): Placement {
  const right = test.right + (isCorrect ? 1 : 0);
  const wrong = test.wrong + (isCorrect ? 0 : 1);
  if (right >= TO_PASS) {
    const last = test.block === TESTED.length - 1;
    return last ? { ...test, right, wrong, level: TESTED[test.block] } : { ...test, block: test.block + 1, right: 0, wrong: 0 };
  }
  // Whoever fails the first level starts at the very beginning.
  if (wrong > PER_LEVEL - TO_PASS) return { ...test, right, wrong, level: test.block === 0 ? LEVELS[0] : TESTED[test.block] };
  return { ...test, right, wrong };
}
