import { withQueue } from './progress.ts';
import type { ProgressMap, QueuedAnswer } from './types.ts';

// Without a server nothing ever collects the answers, and reading thousands of single rows makes the app open
// slowly. So older answers are put together in one row, with the progress they led to. None is thrown away:
// a later version with a server can still send them all.

export type Rows = {
  keys: (prefix: string) => string[];
  read: <T>(key: string, fallback: T) => T;
  write: (key: string, value: unknown) => void;
  remove: (key: string) => void;
};
type Archive = { answers: QueuedAnswer[]; progress?: ProgressMap };

export const QUEUE = 'queue:';
export const ARCHIVE = 'archive:';
export const ARCHIVE_FROM = 200;

const archives = (rows: Rows) => rows.keys(ARCHIVE).map((key) => Number(key.slice(ARCHIVE.length))).sort((a, b) => a - b);
const single = (rows: Rows) => rows.keys(QUEUE).map((key) => rows.read<QueuedAnswer | null>(key, null)).filter((answer) => answer !== null);

/** The progress to start from and the answers that are not part of it yet. */
export function loadPacked(rows: Rows, base: ProgressMap): { progress: ProgressMap; queue: QueuedAnswer[] } {
  const numbers = archives(rows);
  const last = numbers.at(-1);
  const newest = last === undefined ? null : rows.read<Archive | null>(ARCHIVE + last, null);
  const progress = newest?.progress ?? base;
  // The app may have been closed after the archive was written and before the single rows were removed.
  const packed = new Set(newest?.answers.map((answer) => answer.id));
  const queue: QueuedAnswer[] = [];
  for (const answer of single(rows)) {
    if (packed.has(answer.id)) rows.remove(QUEUE + answer.id);
    else queue.push(answer);
  }
  if (queue.length < ARCHIVE_FROM) return { progress, queue };

  // Answers and progress go into the same row: either both are saved or neither is.
  const next: Archive = { answers: queue, progress: withQueue(progress, queue) };
  rows.write(ARCHIVE + ((last ?? 0) + 1), next);
  queue.forEach((answer) => rows.remove(QUEUE + answer.id));
  if (newest) rows.write(ARCHIVE + last, { answers: newest.answers });
  return { progress: next.progress!, queue: [] };
}

/** For a version with a server: every answer waits on its own again, to be sent. */
export function unpack(rows: Rows): QueuedAnswer[] {
  for (const number of archives(rows)) {
    for (const answer of rows.read<Archive>(ARCHIVE + number, { answers: [] }).answers) rows.write(QUEUE + answer.id, answer);
    rows.remove(ARCHIVE + number);
  }
  return single(rows);
}
