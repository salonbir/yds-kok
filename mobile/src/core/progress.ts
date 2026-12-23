import type { ProgressMap, QueuedAnswer, Stage, WordProgress } from './types.ts';

// The same rule as WordProgress.cs on the server, so lessons work offline. The server's result always
// replaces this one after a sync. Both are tested with shared/progress-cases.json.
const HOUR = 60 * 60 * 1000;
const STAGES: Stage[] = ['learning', 'reinforcing', 'learned'];
export const AFTER_WRONG = 20 * HOUR;
const AFTER_CORRECT: Record<Stage, number> = {
  learning: 20 * HOUR,
  reinforcing: (3 * 24 - 4) * HOUR,
  learned: (14 * 24 - 4) * HOUR,
};

type Answer = Pick<QueuedAnswer, 'wordKey' | 'isCorrect' | 'answeredAt'>;

export function applyAnswer(before: WordProgress | undefined, answer: Answer): WordProgress {
  const at = Date.parse(answer.answeredAt);
  const index = before ? STAGES.indexOf(before.stage) : -1;
  const next = {
    wordKey: answer.wordKey,
    correctCount: (before?.correctCount ?? 0) + (answer.isCorrect ? 1 : 0),
    wrongCount: (before?.wrongCount ?? 0) + (answer.isCorrect ? 0 : 1),
    lastAnsweredAt: answer.answeredAt,
  };

  if (!answer.isCorrect) {
    return { ...next, stage: STAGES[Math.max(index - 1, 0)], dueAt: new Date(at + AFTER_WRONG).toISOString() };
  }
  // Repeating a word before it is due counts, but is not proof of learning.
  if (before && at < Date.parse(before.dueAt)) {
    return { ...next, stage: before.stage, dueAt: before.dueAt };
  }
  const stage = STAGES[Math.min(index + 1, STAGES.length - 1)];
  return { ...next, stage, dueAt: new Date(at + AFTER_CORRECT[stage]).toISOString() };
}

/**
 * True until a word that was answered wrongly is known again on its next review. Knowing it right after
 * reading the answer does not count: that shows short-term memory, not that the word was learned.
 */
export const isOpenMistake = (state: WordProgress): boolean =>
  state.wrongCount > 0 && (state.stage === 'learning' || Math.abs(Date.parse(state.dueAt) - Date.parse(state.lastAnsweredAt) - AFTER_WRONG) < 1000);

/** What the user should see now: the server's last known state plus answers it has not confirmed yet. */
export function withQueue(server: ProgressMap, queue: QueuedAnswer[]): ProgressMap {
  const result = { ...server };
  const ordered = [...queue].sort((a, b) => Date.parse(a.answeredAt) - Date.parse(b.answeredAt));
  for (const answer of ordered) result[answer.wordKey] = applyAnswer(result[answer.wordKey], answer);
  return result;
}
