import * as Crypto from 'expo-crypto';
import { useMemo, useSyncExternalStore } from 'react';

import { GRAMMAR, ROOTS } from '@/content';
import { loadPacked, QUEUE, unpack, type Rows } from '@/core/archive';
import { openRoots } from '@/core/access';
import { dayKey, EMPTY_DAY, type Days } from '@/core/days';
import {
  allUnsent, answerGrammar, EMPTY_GRAMMAR, grammarSent, setLearned, setNote, unsentGrammar, withUnsent,
  type GrammarCategory, type GrammarQuestion, type MyGrammar,
} from '@/core/grammar';
import { withQueue } from '@/core/progress';
import type { MyPlan } from '@/core/plans';
import type { ReminderTime } from '@/core/reminder';
import { advance, allWords, isPlayable, slotOf, stepBack, type Session, type Slot, type Source, type TestKind } from '@/core/session';
import { ApiError, syncOnce, type LocalData } from '@/core/sync';
import type { Goal, Level, ProgressMap, Question, QueuedAnswer, Root } from '@/core/types';

import { api, deleteAccount, fetchGrammar, fetchRoots, HAS_SERVER } from './api';
import { SELLS, type Paid } from './shop';
import { keys, read, remove, write } from './storage';
import { getToken, setToken } from './token';

export type TestResult = { at: string; kind: TestKind; rootKey?: string; correct: number; total: number };
const KEEP_TESTS = 20;

export type State = {
  goal: Goal | null;
  roots: Root[];
  grammar: GrammarCategory[];
  /** The user's own ticks, notes and answers in the grammar pages. */
  myGrammar: MyGrammar;
  /** Server state plus unsent answers: what the screens show. */
  progress: ProgressMap;
  lesson: Session | null;
  test: Session | null;
  days: Days;
  /** Newest first. */
  tests: TestResult[];
  waiting: number;
  sync: 'idle' | 'busy' | 'failed';
  /** Where new words start, from the level test. */
  level: Level;
  /** Null when the user wants none, undefined when never asked. */
  reminder: ReminderTime | null | undefined;
  /** True while everything is open. */
  premium: boolean;
  /** The running subscription as the store last described it. */
  plan: MyPlan | null;
};

const rows: Rows = { keys, read, write, remove };
let serverProgress = read<ProgressMap>('progress', {});
let queue: QueuedAnswer[];
if (HAS_SERVER) queue = unpack(rows);
else ({ progress: serverProgress, queue } = loadPacked(rows, serverProgress));
/** Until when the store last said the subscription runs, so everything stays open without a connection. */
const PREMIUM = 'premium-until';
const PLAN = 'premium-plan';
let state: State = load();

function readSession(slot: Slot, roots: Root[]): Session | null {
  const session = read<Session | null>(slot, null);
  return session && isPlayable(session, roots) ? session : null;
}

function load(): State {
  // Downloaded lessons replace the ones inside the app. Without a server only an app update can bring new ones.
  const roots = HAS_SERVER ? read<Root[]>('roots', ROOTS) : ROOTS;
  return {
    goal: read<Goal | null>('goal', null),
    roots,
    grammar: HAS_SERVER ? read<GrammarCategory[]>('grammar', GRAMMAR) : GRAMMAR,
    // An earlier version saved it without answers.
    myGrammar: { ...EMPTY_GRAMMAR, ...read<Partial<MyGrammar>>('my-grammar', {}) },
    progress: withQueue(serverProgress, queue),
    lesson: readSession('lesson', roots),
    test: readSession('test', roots),
    days: read<Days>('days', {}),
    tests: read<TestResult[]>('tests', []),
    waiting: queue.length,
    sync: 'idle',
    level: read<Level>('level', 'A1'),
    reminder: read<ReminderTime | null | undefined>('reminder', undefined),
    premium: !SELLS || read<number>(PREMIUM, 0) > Date.now(),
    plan: read<MyPlan | null>(PLAN, null),
  };
}

const listeners = new Set<() => void>();
function set(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The selector must return a value that is already in the state, not a new object. */
export function useStore<T>(selector: (state: State) => T): T {
  const snapshot = () => selector(state);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** For code that runs on a tap; screens use useStore. */
export const getState = (): Readonly<State> => state;

/** The source of new words for this user. */
export const sourceOf = ({ roots, premium, level }: Pick<State, 'roots' | 'premium' | 'level'>): Source => ({ roots: openRoots(roots, premium), level });
export function useSource(): Source {
  const roots = useStore((s) => s.roots);
  const premium = useStore((s) => s.premium);
  const level = useStore((s) => s.level);
  return useMemo(() => sourceOf({ roots, premium, level }), [roots, premium, level]);
}

export function setLevel(level: Level): void {
  write('level', level);
  set({ level });
}

export function setReminder(reminder: ReminderTime | null): void {
  write('reminder', reminder);
  set({ reminder });
}

export function setPaid(paid: Paid | null): void {
  if (paid) {
    write(PREMIUM, paid.until);
    write(PLAN, paid.plan);
  } else {
    remove(PREMIUM);
    remove(PLAN);
  }
  set({ premium: !SELLS || (paid?.until ?? 0) > Date.now(), plan: paid?.plan ?? null });
}

function progressChanged() {
  write('progress', serverProgress);
  set({ progress: withQueue(serverProgress, queue), waiting: queue.length });
}

function saveMyGrammar(myGrammar: MyGrammar) {
  write('my-grammar', myGrammar);
  set({ myGrammar });
}

const local: LocalData = {
  getToken,
  setToken,
  queue: () => queue,
  confirm(ids, words) {
    const done = new Set(ids);
    serverProgress = { ...serverProgress, ...Object.fromEntries(words.map((word) => [word.wordKey, word])) };
    queue = queue.filter((answer) => !done.has(answer.id));
    // Progress is written first: if the app dies in between, the answer is resent and recognised.
    progressChanged();
    ids.forEach((id) => remove(QUEUE + id));
  },
  replaceProgress(words) {
    serverProgress = Object.fromEntries(words.map((word) => [word.wordKey, word]));
    progressChanged();
  },
  unsavedGoal: () => (read('goal-unsaved', false) ? state.goal : null),
  goalSaved(goal) {
    // It may have been changed again while the request was on its way.
    if (goal === state.goal) remove('goal-unsaved');
  },
  unsentGrammar: () => unsentGrammar(state.myGrammar),
  grammarSent: (changes) => saveMyGrammar(grammarSent(state.myGrammar, changes)),
  replaceGrammar: (server) => saveMyGrammar(withUnsent(server, state.myGrammar)),
  accountLost() {
    saveMyGrammar(allUnsent(state.myGrammar));
    if (state.goal) write('goal-unsaved', true);
    serverProgress = {};
    progressChanged();
  },
};

// Account work never overlaps: two syncs at once could create two guests.
let accountWork: Promise<unknown> = Promise.resolve();
function exclusive<T>(work: () => Promise<T>): Promise<T> {
  const result = accountWork.then(work, work);
  accountWork = result.catch(() => undefined);
  return result;
}

let syncWaiting = false;
export function sync(): void {
  if (!HAS_SERVER || syncWaiting) return;
  syncWaiting = true;
  void exclusive(async () => {
    syncWaiting = false;
    // Nobody gets an account by only opening the app.
    if (!state.goal) return;
    set({ sync: 'busy' });
    try {
      await syncOnce(api, local);
      set({ sync: 'idle' });
    } catch (error) {
      if (__DEV__) console.warn('Sync failed:', error);
      set({ sync: 'failed' });
    }
  });
}

export async function refreshContent(): Promise<void> {
  if (!HAS_SERVER) return;
  try {
    const [roots, grammar] = await Promise.all([fetchRoots(), fetchGrammar()]);
    write('grammar', grammar);
    write('roots', roots);
    const lesson = readSession('lesson', roots);
    const test = readSession('test', roots);
    if (!lesson) remove('lesson');
    if (!test) remove('test');
    set({ roots, grammar, lesson, test });
  } catch (error) {
    if (__DEV__) console.warn('Content failed:', error);
  }
}

export function setGoal(goal: Goal): void {
  write('goal', goal);
  write('goal-unsaved', true);
  set({ goal });
  sync();
}

export function markTopic(topicKey: string, learned: boolean): void {
  saveMyGrammar(setLearned(state.myGrammar, topicKey, learned, Date.now()));
  sync();
}

export function answerGrammarQuestion(question: GrammarQuestion, selected: string): void {
  saveMyGrammar(answerGrammar(state.myGrammar, Crypto.randomUUID(), question, selected, Date.now()));
  updateToday((day) => ({ ...day, answers: day.answers + 1, correct: day.correct + (selected === question.answer ? 1 : 0) }));
  sync();
}

/** Saved on the phone with every letter; the screen calls `sync` once the user has finished writing. */
export const writeNote = (cardKey: string, text: string): void => saveMyGrammar(setNote(state.myGrammar, cardKey, text, Date.now()));

export function saveSession(session: Session): void {
  const slot = slotOf(session.kind);
  write(slot, session);
  set({ [slot]: session });
}

export function closeSession(slot: Slot): void {
  remove(slot);
  set({ [slot]: null });
}

function updateToday(change: (day: Days[string]) => Days[string]) {
  const key = dayKey(new Date());
  const days = { ...state.days, [key]: change(state.days[key] ?? EMPTY_DAY) };
  write('days', days);
  set({ days });
}

export function answerQuestion(slot: Slot, wordKey: string, question: Question, selected: string | null, shownAt: number | null): void {
  const session = state[slot];
  if (!session || session.answer) return;
  const step = session.steps[session.index];
  const retry = step?.type === 'question' && step.retry === true;
  const answer: QueuedAnswer = {
    id: Crypto.randomUUID(),
    wordKey,
    questionKey: question.key,
    selected,
    isCorrect: selected === question.answer,
    durationMs: shownAt === null ? 0 : Date.now() - shownAt,
    answeredAt: new Date().toISOString(),
  };
  // Each answer has its own row, so saving one can never damage another.
  write(QUEUE + answer.id, answer);
  queue = [...queue, answer];
  saveSession({
    ...session,
    answer: { selected },
    given: { ...session.given, [session.index]: selected },
    // The result shows what the user knew at first sight, so a second try does not change it.
    correct: session.correct + (!retry && answer.isCorrect ? 1 : 0),
    wrong: session.wrong + (!retry && !answer.isCorrect ? 1 : 0),
  });
  updateToday((day) => ({ ...day, answers: day.answers + 1, correct: day.correct + (answer.isCorrect ? 1 : 0) }));
  progressChanged();
  sync();
}

export function nextStep(slot: Slot): void {
  const session = state[slot];
  if (!session) return;
  const step = session.steps[session.index];
  const question = step?.type === 'question'
    ? allWords(state.roots).find((word) => word.key === step.wordKey)?.questions.find((q) => q.key === step.questionKey)
    : undefined;
  const next = advance(session, session.answer !== null && session.answer.selected !== question?.answer);
  saveSession(next);
  if (next.index < next.steps.length) return;
  if (next.kind === 'daily') {
    updateToday((day) => ({ ...day, lessonDone: true }));
    return;
  }
  const result: TestResult = { at: new Date().toISOString(), kind: next.kind, rootKey: next.rootKey, correct: next.correct, total: next.correct + next.wrong };
  const tests = [result, ...state.tests].slice(0, KEEP_TESTS);
  write('tests', tests);
  set({ tests });
}

export function previousStep(slot: Slot): void {
  const session = state[slot] && stepBack(state[slot]);
  if (session) saveSession(session);
}

/** Deletes the account on the server first; if that fails nothing on the phone is touched. */
export function deleteEverything(): Promise<void> {
  return exclusive(async () => {
    const token = await getToken();
    if (token && HAS_SERVER) {
      try {
        await deleteAccount(token);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
      }
    }
    await setToken(null);
    // The subscription belongs to the Apple account, not to what is deleted here.
    keys('').filter((key) => key !== 'roots' && key !== 'grammar' && key !== PREMIUM && key !== PLAN).forEach(remove);
    serverProgress = {};
    queue = [];
    set({ ...load(), roots: state.roots, grammar: state.grammar });
  });
}
