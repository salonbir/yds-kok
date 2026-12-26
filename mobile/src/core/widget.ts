import { dayKey } from './days.ts';
import { allWords, nextNew, type Source } from './session.ts';
import type { ProgressMap, Root, Word } from './types.ts';

// What the phone's home and lock screen show. The widgets run outside the app and cannot read its data,
// so everything they need is prepared here as plain values.

export type WidgetWord = {
  key: string;
  /** The word in three parts, so the root in the middle can have its own colour. */
  before: string;
  root: string;
  after: string;
  meaning: string;
  formation: string;
  /** "sist = durmak" */
  rootLine: string;
  color: string;
};
export type WidgetFamily = { key: string; form: string; meaning: string; color: string; seen: number; total: number; rows: WidgetWord[] };

export const HOUR = 60 * 60 * 1000;
export const WORD_LIMIT = 12;
export const FAMILY_PAGE = 4;
const FAMILY_LIMIT = FAMILY_PAGE * 4;
/** Nobody reads a widget at night, and iOS keeps a limited number of planned changes. */
const WAKE_HOUR = 7;
const MAX_ENTRIES = 48;

const rootOf = (roots: Root[], word: Word) => roots.find((root) => root.words.some((w) => w.key === word.key))!;

function toWidgetWord(root: Root, word: Word, color: string): WidgetWord {
  const at = Math.max(0, word.lemma.toLowerCase().indexOf(word.highlight.toLowerCase()));
  const end = at + word.highlight.length;
  return {
    key: word.key,
    before: word.lemma.slice(0, at),
    root: word.lemma.slice(at, end),
    after: word.lemma.slice(end),
    meaning: word.meaningsTr[0],
    formation: word.formationTr,
    rootLine: `${root.form} = ${root.meaningTr}`,
    color,
  };
}

/**
 * Words the user worked on today and words that are due take turns; after those come the words that are due
 * soonest. Someone who has not started yet sees the words of the first lesson.
 */
export function pickWords(roots: Root[], progress: ProgressMap, now: Date, limit = WORD_LIMIT, source: Source = { roots, level: 'A1' }): Word[] {
  const seen = allWords(roots).filter((word) => word.key in progress);
  if (seen.length === 0) {
    return nextNew(source, progress).words.slice(0, 4);
  }
  const time = (word: Word, field: 'dueAt' | 'lastAnsweredAt') => Date.parse(progress[word.key][field]);
  const isToday = (word: Word) => dayKey(new Date(time(word, 'lastAnsweredAt'))) === dayKey(now);
  const today = seen.filter(isToday).sort((a, b) => time(b, 'lastAnsweredAt') - time(a, 'lastAnsweredAt'));
  const others = seen.filter((word) => !isToday(word)).sort((a, b) => time(a, 'dueAt') - time(b, 'dueAt'));
  const due = others.filter((word) => time(word, 'dueAt') <= now.getTime());
  const later = others.filter((word) => time(word, 'dueAt') > now.getTime());

  const picked: Word[] = [];
  for (let i = 0; i < Math.max(today.length, due.length); i++) {
    if (i < today.length) picked.push(today[i]);
    if (i < due.length) picked.push(due[i]);
  }
  return [...picked, ...later].slice(0, limit);
}

export function widgetWords(roots: Root[], progress: ProgressMap, now: Date, colorOf: (rootKey: string) => string, source?: Source): WidgetWord[] {
  return pickWords(roots, progress, now, WORD_LIMIT, source).map((word) => {
    const root = rootOf(roots, word);
    return toWidgetWord(root, word, colorOf(root.key));
  });
}

/** The family of the word the user worked on last. Only words already taught are listed; the count shows how many are left. */
export function widgetFamily(roots: Root[], progress: ProgressMap, now: Date, colorOf: (rootKey: string) => string, source?: Source): WidgetFamily | null {
  const words = pickWords(roots, progress, now, allWords(roots).length, source);
  if (words.length === 0) return null;
  const root = rootOf(roots, words[0]);
  const color = colorOf(root.key);
  return {
    key: root.key,
    form: root.form,
    meaning: root.meaningTr,
    color,
    seen: root.words.filter((word) => word.key in progress).length,
    total: root.words.length,
    rows: words.filter((word) => root.words.includes(word)).slice(0, FAMILY_LIMIT).map((word) => toWidgetWord(root, word, color)),
  };
}

/** The moments at which an iPhone widget changes: now, then every full hour of the day for about three days. */
export function changeTimes(now: Date, count = MAX_ENTRIES): Date[] {
  const times = [now];
  const next = new Date(now);
  next.setMinutes(0, 0, 0);
  while (times.length < count) {
    next.setHours(next.getHours() + 1);
    if (next.getHours() >= WAKE_HOUR) times.push(new Date(next));
  }
  return times;
}

export function pages<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}
