import { isOpenMistake } from './progress.ts';
import type { Level, ProgressMap, Root, Word } from './types.ts';

export type Step =
  | { type: 'root'; rootKey: string }
  | { type: 'learn'; wordKey: string }
  | { type: 'match'; wordKeys: string[] }
  /** `retry` marks a question asked again in the same session after a wrong answer. */
  | { type: 'question'; wordKey: string; questionKey: string; retry?: true };

/**
 * `exam` measures: answers are shown only at the end and nothing is asked twice.
 * `mistakes` and `root` are practice: the answer and the reason come at once.
 */
export type TestKind = 'exam' | 'mistakes' | 'root';
export type SessionKind = 'daily' | TestKind;

/** A lesson and a test can both be half-finished; neither may wipe out the other. */
export type Slot = 'lesson' | 'test';
export const slotOf = (kind: SessionKind): Slot => (kind === 'daily' ? 'lesson' : 'test');

/** Plain data, so it can be saved after every step and continued if the app is closed. */
export type Session = {
  kind: SessionKind;
  /** Only for a test of one root. */
  rootKey?: string;
  steps: Step[];
  index: number;
  /** Set once the current question is answered. */
  answer: { selected: string | null } | null;
  correct: number;
  wrong: number;
  /** Words answered wrongly at first sight. */
  missed: string[];
  /** The chosen option for each step, for the review after an exam. Null means "I don't know". */
  given: Record<number, string | null>;
};

/** Moves on. A question answered wrongly comes back once at the end, while the explanation is still fresh. */
export function advance(session: Session, wasWrong: boolean): Session {
  const step = session.steps[session.index];
  const missed = wasWrong && step?.type === 'question' && !step.retry;
  const again = missed && session.kind !== 'exam';
  return {
    ...session,
    steps: again ? [...session.steps, { ...step, retry: true }] : session.steps,
    missed: missed ? [...session.missed, step.wordKey] : session.missed,
    index: session.index + 1,
    answer: null,
  };
}

/** Back to the word card before this one, for a tap that came too soon. A question cannot be returned to. */
export function stepBack(session: Session): Session | null {
  const [before, step] = [session.steps[session.index - 1], session.steps[session.index]];
  const canReturn = (step?.type === 'learn' && (before?.type === 'learn' || before?.type === 'root')) || (step?.type === 'match' && before?.type === 'learn');
  return canReturn ? { ...session, index: session.index - 1 } : null;
}

export const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
/** The size of one lesson, not of a day: the user may take as many lessons as they like. */
export const LESSON = { review: 20, fresh: 6 } as const;
export const TEST_SIZE = 10;
const MATCH_SIZE = 4;

export type Random = () => number;

export function shuffle<T>(items: readonly T[], random: Random = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export const allWords = (roots: Root[]) => roots.flatMap((root) => root.words);

/** How much of a family is learned. The root itself is learned when all its words are. */
export function rootProgress(root: Root, progress: ProgressMap): { seen: number; learned: number; done: boolean } {
  const seen = root.words.filter((word) => progress[word.key]).length;
  const learned = root.words.filter((word) => progress[word.key]?.stage === 'learned').length;
  return { seen, learned, done: root.words.length > 0 && learned === root.words.length };
}

/** Words whose review time has come, longest waiting first. */
export function dueWords(roots: Root[], progress: ProgressMap, now: number): Word[] {
  return allWords(roots)
    .filter((word) => progress[word.key] && Date.parse(progress[word.key].dueAt) <= now)
    .sort((a, b) => Date.parse(progress[a.key].dueAt) - Date.parse(progress[b.key].dueAt));
}

const isBelow = (word: Word, level: Level) => LEVELS.indexOf(word.level) < LEVELS.indexOf(level);
const isFresh = (word: Word, progress: ProgressMap, level: Level) => !(word.key in progress) && !isBelow(word, level);

/** What new words are taken from: the families the user may open, and the level the user starts at. */
export type Source = { roots: Root[]; level: Level };

/** The level to teach now. Words below the user's level come last, the harder of them first. */
export function teachingLevel({ roots, level }: Source, progress: ProgressMap): Level {
  const words = allWords(roots);
  return LEVELS.slice(0, LEVELS.indexOf(level) + 1).reverse().find((from) => words.some((word) => isFresh(word, progress, from))) ?? 'A1';
}

/** Easier words first, but never a derived word before the word it comes from. Words below `level` count as known. */
export function nextNewWords(root: Root, progress: ProgressMap, limit: number, level: Level = 'A1'): Word[] {
  const picked: Word[] = [];
  const known = (key: string) => key in progress || picked.some((word) => word.key === key)
    || root.words.some((word) => word.key === key && isBelow(word, level));
  while (picked.length < limit) {
    const candidates = root.words.filter((word) => !known(word.key) && (!word.parentKey || known(word.parentKey)));
    if (candidates.length === 0) break;
    picked.push(candidates.reduce((best, word) => (LEVELS.indexOf(word.level) < LEVELS.indexOf(best.level) ? word : best)));
  }
  return picked;
}

/** A review takes about half a minute; a new word is read, matched and asked. */
export const lessonMinutes = (review: number, fresh: number) => Math.max(1, Math.round(review * 0.5 + fresh * 1.5));

/** The same word all day, for everyone; families take turns, so neighbours in a family are weeks apart. */
export function wordOfTheDay(roots: Root[], now: Date): { root: Root; word: Word } | null {
  if (roots.length === 0) return null;
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
  const root = roots[day % roots.length];
  return root.words.length > 0 ? { root, word: root.words[Math.floor(day / roots.length) % root.words.length] } : null;
}

/** The root to study: one already started if there is any, otherwise the next untouched one. */
export function currentRoot(roots: Root[], progress: ProgressMap, level: Level = 'A1'): Root | undefined {
  const unfinished = roots.filter((root) => root.words.some((word) => isFresh(word, progress, level)));
  return unfinished.find((root) => root.words.some((word) => word.key in progress)) ?? unfinished[0];
}

/** The family and the words of the next lesson, for the lesson itself and for the page that announces it. */
export function nextNew(source: Source, progress: ProgressMap): { root: Root | undefined; words: Word[] } {
  const level = teachingLevel(source, progress);
  const root = currentRoot(source.roots, progress, level);
  return { root, words: root ? nextNewWords(root, progress, LESSON.fresh, level) : [] };
}

/** "project" the noun and "project" the verb look the same on a card, so only one of them can be matched. */
const matchable = (words: Word[]): Word[] =>
  words.filter((word, i) => !words.slice(0, i).some((other) => other.lemma === word.lemma || other.meaningsTr[0] === word.meaningsTr[0]));

const questionSteps = (words: Word[], random: Random): Step[] =>
  words
    .filter((word) => word.questions.length > 0)
    .map((word) => ({
      type: 'question',
      wordKey: word.key,
      questionKey: word.questions[Math.floor(random() * word.questions.length)].key,
    }));

function start(kind: SessionKind, steps: Step[]): Session | null {
  return steps.length === 0 ? null : { kind, steps, index: 0, answer: null, correct: 0, wrong: 0, missed: [], given: {} };
}

/** Words that were taught are always reviewed; `source` only says where new ones come from. */
export function dailySession(
  roots: Root[], progress: ProgressMap, now: number, random: Random = Math.random, source: Source = { roots, level: 'A1' },
): Session | null {
  const steps = questionSteps(dueWords(roots, progress, now).slice(0, LESSON.review), random);

  const { root, words } = nextNew(source, progress);
  if (root) {
    if (!root.words.some((word) => word.key in progress)) steps.push({ type: 'root', rootKey: root.key });
    steps.push(...words.map((word): Step => ({ type: 'learn', wordKey: word.key })));
    const pairs = matchable(words);
    if (pairs.length >= 3) steps.push({ type: 'match', wordKeys: pairs.slice(0, MATCH_SIZE).map((word) => word.key) });
    steps.push(...questionSteps(shuffle(words, random), random));
  }
  return start('daily', steps);
}

/** Tests only use words that were already taught; a test must not replace the lesson. */
export function testSession(
  kind: TestKind, roots: Root[], progress: ProgressMap, random: Random = Math.random, rootKey?: string,
): Session | null {
  const from = rootKey ? roots.filter((root) => root.key === rootKey) : roots;
  const session = start(kind, questionSteps(shuffle(testWords(kind, from, progress), random).slice(0, TEST_SIZE), random));
  return session && rootKey ? { ...session, rootKey } : session;
}

export const isUnfinished = (session: Session | null): session is Session => session !== null && session.index < session.steps.length;

/** Unfinished and with work in it. One that was only opened is not worth offering again. */
export const isHalfway = (session: Session | null): session is Session => isUnfinished(session) && (session.index > 0 || session.answer !== null);

export function testWords(kind: TestKind, roots: Root[], progress: ProgressMap): Word[] {
  return allWords(roots).filter((word) => {
    const state = progress[word.key];
    return state && (kind !== 'mistakes' || isOpenMistake(state));
  });
}

const DAY = 24 * 60 * 60 * 1000;
export const EXAM_EVERY_DAYS = 7;

/** The test that helps most now: mistakes whose review time has come, then a weekly exam, then practice by family. */
export function suggestedTest(roots: Root[], progress: ProgressMap, lastExamAt: string | undefined, now: number): TestKind {
  if (testWords('mistakes', roots, progress).some((word) => Date.parse(progress[word.key].dueAt) <= now)) return 'mistakes';
  return !lastExamAt || now - Date.parse(lastExamAt) >= EXAM_EVERY_DAYS * DAY ? 'exam' : 'root';
}

/** False if content changed since the session was saved and a step no longer exists. */
export function isPlayable(session: Session, roots: Root[]): boolean {
  const words = new Map(allWords(roots).map((word) => [word.key, word]));
  return session.steps.every((step) => {
    if (step.type === 'root') return roots.some((root) => root.key === step.rootKey);
    if (step.type === 'match') return step.wordKeys.every((key) => words.has(key));
    if (step.type === 'learn') return words.has(step.wordKey);
    return words.get(step.wordKey)?.questions.some((question) => question.key === step.questionKey) ?? false;
  });
}
