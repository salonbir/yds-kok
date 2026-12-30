/// <reference types="node" />
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { FREE_ROOTS, isRootOpen, isTopicOpen, isWordOpen, openRoots } from './access.ts';
import { ARCHIVE_FROM, loadPacked, QUEUE, unpack, type Rows } from './archive.ts';
import { answerPlacement, placementQuestion, startPlacement } from './placement.ts';
import { currentPlan, planName, planNote, PLANS, shownPlans, type ActivePlan } from './plans.ts';
import { planReminders, REMINDER_DAYS } from './reminder.ts';
import { dayKey, daysUntil, streak, type Days } from './days.ts';
import { applyAnswer, isOpenMistake, withQueue } from './progress.ts';
import {
  allTopics, allUnsent, answerGrammar, EMPTY_GRAMMAR, grammarMistakes, grammarSent, isLearned, markedParts, nextTopic, noteOf, NOTE_LIMIT, plain, searchTopics, setLearned, setNote, topicScore, unsentGrammar, withUnsent,
  type GrammarCategory, type GrammarChanges, type GrammarQuestion, type MyGrammar,
} from './grammar.ts';
import { parseFormation } from './formation.ts';
import { advance, currentRoot, dailySession, isPlayable, isHalfway, isUnfinished, LESSON, LEVELS, nextNew, nextNewWords, rootProgress, stepBack, suggestedTest, testSession, wordOfTheDay } from './session.ts';
import { ApiError, syncOnce, type Api, type LocalData } from './sync.ts';
import { familyTree, TREE } from './tree.ts';
import { changeTimes, FAMILY_PAGE, pages, pickWords, widgetFamily, widgetWords, WORD_LIMIT } from './widget.ts';
import type { Goal, ProgressMap, QueuedAnswer, Root, WordProgress } from './types.ts';

const repo = new URL('../../../', import.meta.url);
const json = (path: string) => JSON.parse(readFileSync(new URL(path, repo), 'utf8'));
const sist: Root = json('content/roots/sist.json');
for (const word of sist.words) word.parentKey ??= null;

const T0 = Date.UTC(2027, 0, 10, 18);
const at = (hours: number) => new Date(T0 + hours * 3_600_000).toISOString();
const answer = (id: string, hours: number, isCorrect = true, wordKey = 'assist-verb'): QueuedAnswer => ({
  id, wordKey, questionKey: `${wordKey}-q1`, selected: null, isCorrect, durationMs: 1, answeredAt: at(hours),
});
const seen = (...keys: string[]): ProgressMap =>
  Object.fromEntries(keys.map((key) => [key, applyAnswer(undefined, answer('x', 0, true, key))]));

test('learning rule matches the cases shared with the server', () => {
  for (const c of json('shared/progress-cases.json')) {
    const result: WordProgress = c.answers.reduce(
      (p: WordProgress | undefined, [hours, ok]: [number, boolean]) => applyAnswer(p, answer('x', hours, ok)), undefined);
    assert.deepEqual(
      [c.name, result.stage, result.correctCount, result.wrongCount, result.dueAt],
      [c.name, c.stage, c.correct, c.wrong, at(c.dueHours)]);
  }
});

test('queued answers are applied by time, not by order in the queue', () => {
  const answers = [answer('b', 24), answer('a', 0)];
  assert.equal(withQueue({}, answers)['assist-verb'].stage, 'reinforcing');
});

test('new words start easy and follow the word they come from', () => {
  const all = nextNewWords(sist, {}, 100);
  assert.equal(all.length, sist.words.length);
  all.forEach((word, i) => {
    if (word.parentKey) assert.ok(all.findIndex((w) => w.key === word.parentKey) < i, word.key);
  });
  assert.equal(all[0].level, 'A2');
});

test('first lesson introduces the root, teaches, matches and asks each new word', () => {
  const lesson = dailySession([sist], {}, T0)!;
  const count = (type: string) => lesson.steps.filter((step) => step.type === type).length;
  assert.deepEqual([count('root'), count('learn'), count('match'), count('question')], [1, 6, 1, 6]);
  assert.equal(lesson.steps[0].type, 'root');
  assert.ok(isPlayable(lesson, [sist]));
  assert.ok(!isPlayable(lesson, []));
});

test('words that look the same or mean the same are never in one matching step', () => {
  const [a, b, c, d, e] = sist.words;
  const words = [a, { ...b, parentKey: null, lemma: a.lemma }, { ...c, parentKey: null, meaningsTr: [a.meaningsTr[0]] }, { ...d, parentKey: null }, { ...e, parentKey: null }]
    .map((word) => ({ ...word, level: 'A2' as const }));
  const match = dailySession([{ ...sist, words }], {}, T0)!.steps.find((step) => step.type === 'match');
  assert.deepEqual(match, { type: 'match', wordKeys: [a.key, d.key, e.key] });
});

test('later lessons review due words first, within the limit', () => {
  const progress = seen(...sist.words.map((word) => word.key));
  assert.equal(dailySession([sist], progress, T0), null);
  const lesson = dailySession([sist], progress, T0 + 48 * 3_600_000)!;
  assert.equal(lesson.steps.length, LESSON.review);
  assert.ok(lesson.steps.every((step) => step.type === 'question'));
});

test('one lesson can follow another on the same day until every word is seen', () => {
  let progress: ProgressMap = {};
  let lessons = 0;
  for (let lesson = dailySession([sist], progress, T0); lesson; lesson = dailySession([sist], progress, T0)) {
    progress = { ...progress, ...seen(...lesson.steps.flatMap((step) => (step.type === 'learn' ? [step.wordKey] : []))) };
    lessons++;
  }
  assert.deepEqual([lessons, Object.keys(progress).length], [Math.ceil(sist.words.length / LESSON.fresh), sist.words.length]);
});

test('a root is learned only when every word in it is', () => {
  const progress = seen(...sist.words.map((word) => word.key));
  assert.deepEqual(rootProgress(sist, progress), { seen: sist.words.length, learned: 0, done: false });
  for (const word of sist.words) progress[word.key] = { ...progress[word.key], stage: 'learned' };
  assert.deepEqual(rootProgress(sist, progress), { seen: sist.words.length, learned: sist.words.length, done: true });
  progress['assist-verb'] = { ...progress['assist-verb'], stage: 'reinforcing' };
  assert.equal(rootProgress(sist, progress).done, false);
});

test('a started root is finished before a new one begins', () => {
  const other: Root = { ...sist, key: 'other', words: sist.words.map((w) => ({ ...w, key: `o-${w.key}`, parentKey: null })) };
  assert.equal(currentRoot([other, sist], seen('assist-verb'))?.key, 'sist');
  assert.equal(currentRoot([other, sist], {})?.key, 'other');
});

test('a wrong answer is asked again once, at the end', () => {
  let lesson = dailySession([sist], seen(...sist.words.map((word) => word.key)), T0 + 48 * 3_600_000)!;
  const first = lesson.steps[0];
  lesson = advance(lesson, true);
  assert.deepEqual([lesson.index, lesson.steps.length, lesson.steps[LESSON.review]], [1, LESSON.review + 1, { ...first, retry: true }]);
  assert.equal(advance(lesson, false).steps.length, LESSON.review + 1);
  assert.equal(advance({ ...lesson, index: LESSON.review }, true).steps.length, LESSON.review + 1);
});

test('tests only use words that were taught', () => {
  assert.equal(testSession('exam', [sist], {}), null);
  const progress = { ...seen('assist-verb'), 'insist-verb': applyAnswer(undefined, answer('x', 0, false, 'insist-verb')) };
  assert.equal(testSession('exam', [sist], progress)!.steps.length, 2);
  assert.deepEqual(testSession('mistakes', [sist], progress)!.steps.map((s) => s.type === 'question' && s.wordKey), ['insist-verb']);
});

test('streak continues from yesterday and stops at a gap', () => {
  const day = { answers: 1, correct: 1, lessonDone: true };
  const days: Days = { '2027-02-27': day, '2027-02-28': day, '2027-03-01': day, '2027-02-20': day };
  assert.equal(streak(days, new Date(2027, 2, 1, 23)), 3);
  assert.equal(streak(days, new Date(2027, 2, 2, 1)), 3);
  assert.equal(streak(days, new Date(2027, 2, 3)), 0);
  assert.equal(dayKey(new Date(2027, 1, 3)), '2027-02-03');
  assert.equal(daysUntil('2027-07-25', new Date(2027, 6, 24, 23, 59)), 1);
});

function fakePhone(queue: QueuedAnswer[]) {
  const phone = { token: null as string | null, queue, progress: {} as ProgressMap, goal: null as Goal | null, grammar: EMPTY_GRAMMAR };
  const local: LocalData = {
    getToken: async () => phone.token,
    setToken: async (token) => void (phone.token = token),
    queue: () => phone.queue,
    confirm: (ids, words) => {
      for (const word of words) phone.progress[word.wordKey] = word;
      phone.queue = phone.queue.filter((a) => !ids.includes(a.id));
    },
    replaceProgress: (words) => void (phone.progress = Object.fromEntries(words.map((w) => [w.wordKey, w]))),
    unsavedGoal: () => phone.goal,
    goalSaved: () => void (phone.goal = null),
    unsentGrammar: () => unsentGrammar(phone.grammar),
    grammarSent: (changes) => void (phone.grammar = grammarSent(phone.grammar, changes)),
    replaceGrammar: (server) => void (phone.grammar = withUnsent(server, phone.grammar)),
    accountLost: () => {
      phone.progress = {};
      phone.grammar = allUnsent(phone.grammar);
    },
  };
  return { phone, local };
}

const QUESTION: GrammarQuestion = { key: 'q', prompt: '', options: ['a', 'b'], answer: 'a', explanationTr: '' };
const resultsOf = (answers: GrammarChanges['answers']) =>
  withUnsent({ topics: [], notes: [], results: [] }, { ...EMPTY_GRAMMAR, answers: answers.map((a) => ({ ...a, isCorrect: a.selected === 'a' })) }).results;

function fakeServer() {
  const saved = new Map<string, QueuedAnswer>();
  const grammar = { topics: {} as Record<string, GrammarChanges['topics'][number]>, notes: {} as Record<string, GrammarChanges['notes'][number]>, answers: new Map<string, GrammarChanges['answers'][number]>() };
  let guests = 0;
  const words = () => Object.values(withQueue({}, [...saved.values()]));
  const api: Api = {
    createGuest: async () => ({ token: `t${++guests}` }),
    submit: async (_token, answers) => {
      const accepted = answers.filter((a) => !saved.has(a.id)).map((a) => a.id);
      const duplicates = answers.filter((a) => saved.has(a.id)).map((a) => a.id);
      answers.forEach((a) => saved.set(a.id, a));
      return { accepted, duplicates, rejected: [], updatedWords: words() };
    },
    progress: async () => words(),
    saveGoal: async () => {},
    grammar: async () => ({ topics: Object.values(grammar.topics), notes: Object.values(grammar.notes), results: Object.values(resultsOf([...grammar.answers.values()])) }),
    saveGrammar: async (_token, changes) => {
      for (const topic of changes.topics) grammar.topics[topic.topicKey] = topic;
      for (const note of changes.notes) grammar.notes[note.cardKey] = note;
      for (const answer of changes.answers) grammar.answers.set(answer.id, answer);
    },
  };
  return { api, saved, grammar };
}

test('sync sends a long queue in batches and empties it', async () => {
  const { phone, local } = fakePhone(Array.from({ length: 250 }, (_, i) => answer(`a${i}`, i)));
  const { api, saved } = fakeServer();
  await syncOnce(api, local);
  assert.deepEqual([saved.size, phone.queue.length, phone.token], [250, 0, 't1']);
});

test('a reply lost on the way keeps the answers, and the resend counts once', async () => {
  const { phone, local } = fakePhone([answer('a', 0)]);
  const { api, saved } = fakeServer();
  const flaky: Api = { ...api, submit: async (t, a) => { await api.submit(t, a); throw new TypeError('Network request failed'); } };
  await assert.rejects(syncOnce(flaky, local));
  assert.equal(phone.queue.length, 1);
  await syncOnce(api, local);
  assert.deepEqual([phone.queue.length, saved.size, phone.progress['assist-verb'].correctCount], [0, 1, 1]);
});

test('an answer given during a sync is sent too', async () => {
  const { phone, local } = fakePhone([answer('a', 0)]);
  const { api, saved } = fakeServer();
  let once = true;
  await syncOnce({ ...api, submit: async (t, a) => {
    if (once) { once = false; phone.queue = [...phone.queue, answer('b', 1)]; }
    return api.submit(t, a);
  } }, local);
  assert.deepEqual([phone.queue.length, saved.size], [0, 2]);
});

test('an unknown token gets a new guest once, without losing the queue', async () => {
  const { phone, local } = fakePhone([answer('a', 0)]);
  phone.token = 'old';
  const { api, saved } = fakeServer();
  await syncOnce({ ...api, submit: async (t, a) => { if (t === 'old') throw new ApiError(401); return api.submit(t, a); } }, local);
  assert.deepEqual([phone.token, saved.size], ['t1', 1]);
  await assert.rejects(syncOnce({ ...api, progress: async () => { throw new ApiError(401); } }, local));
});

test('an answer the server does not mention stops the sync and stays', async () => {
  const { phone, local } = fakePhone([answer('a', 0)]);
  const { api } = fakeServer();
  await assert.rejects(syncOnce({ ...api, submit: async () => ({ accepted: [], duplicates: [], rejected: [], updatedWords: [] }) }, local));
  assert.equal(phone.queue.length, 1);
});

test('a word is taken apart into blocks', () => {
  assert.deepEqual(parseFormation('ad- (yanına) + sist (durmak)').parts, [{ text: 'ad-', meaning: 'yanına' }, { text: 'sist', meaning: 'durmak' }]);
  assert.deepEqual(parseFormation('object + -ive; bir not'), { parts: [{ text: 'object', meaning: null }, { text: '-ive', meaning: null }], note: 'bir not' });
});

test('the tree of every family has one leaf for each word and stays inside its frame', () => {
  for (const key of ['sist', 'ven', 'duc', 'fer', 'mit', 'spect', 'tain', 'struct', 'ject', 'tract']) {
    const { words }: Root = json(`content/roots/${key}.json`);
    const { leaves } = familyTree(words);
    assert.deepEqual(new Set(leaves.map((leaf) => leaf.wordKey)), new Set(words.map((word) => word.key)));
    assert.ok(leaves.every(({ x, y }) => x > 15 && x < TREE.width - 15 && y > 15 && y < TREE.height), key);
  }
});

test('a test of one root asks only its words, and missed words are known at the end', () => {
  const other: Root = { ...sist, key: 'other', words: [{ ...sist.words[0], key: 'other-verb', parentKey: null }] };
  const progress = seen('assist-verb', 'insist-verb', 'other-verb');
  let session = testSession('root', [sist, other], progress, Math.random, 'other')!;
  assert.deepEqual([session.rootKey, session.steps.length], ['other', 1]);
  session = advance(advance(session, true), false);
  assert.equal(isUnfinished(session), false);
  assert.deepEqual(session.missed, ['other-verb']);
});

test('an exam does not ask a missed question again', () => {
  let exam = testSession('exam', [sist], seen('assist-verb', 'insist-verb'))!;
  assert.equal(isHalfway(exam), false);
  exam = advance(exam, true);
  assert.equal(isHalfway(exam), true);
  assert.deepEqual([exam.steps.length, exam.missed.length], [2, 1]);
});

test('a mistake stays open until the word is known on its next review', () => {
  const run = (...answers: [number, boolean][]) => answers.reduce((p: WordProgress | undefined, [hours, ok]) => applyAnswer(p, answer('x', hours, ok)), undefined)!;
  assert.equal(isOpenMistake(run([0, true])), false);
  assert.equal(isOpenMistake(run([0, false])), true);
  assert.equal(isOpenMistake(run([0, false], [0.1, true])), true);
  assert.equal(isOpenMistake(run([0, false], [24, true])), false);
  // A learned word that is forgotten goes back one stage, and is a mistake again.
  const forgotten: [number, boolean][] = [[0, true], [24, true], [100, true], [500, false]];
  assert.equal(run(...forgotten).stage, 'reinforcing');
  assert.equal(isOpenMistake(run(...forgotten)), true);
  assert.equal(isOpenMistake(run(...forgotten, [524, true])), false);
});

test('the suggested test follows what the user needs now', () => {
  const wrong = { 'insist-verb': applyAnswer(undefined, answer('x', 0, false, 'insist-verb')) };
  const later = T0 + 24 * 3_600_000;
  assert.equal(suggestedTest([sist], wrong, undefined, T0), 'exam');
  assert.equal(suggestedTest([sist], wrong, undefined, later), 'mistakes');
  assert.equal(suggestedTest([sist], seen('assist-verb'), at(0), later), 'root');
  assert.equal(suggestedTest([sist], seen('assist-verb'), at(0), T0 + 8 * 24 * 3_600_000), 'exam');
});

test('the widget shows today\'s words and due words in turn, then the ones due soonest', () => {
  // 'now' is noon two days later; the day is local, so it does not depend on the time zone of the computer.
  const now = new Date(2027, 0, 12, 12);
  const row = (wordKey: string, answered: Date, due: Date): WordProgress => ({
    wordKey, stage: 'learning', correctCount: 1, wrongCount: 0, lastAnsweredAt: answered.toISOString(), dueAt: due.toISOString(),
  });
  const day = (date: number, hour: number) => new Date(2027, 0, date, hour);
  const rows = [
    row('assist-verb', day(10, 9), day(20, 9)), row('insist-verb', day(10, 9), day(15, 9)),
    row('resist-verb', day(10, 9), day(11, 9)), row('exist-verb', day(10, 9), day(12, 9)),
    row('consist-verb', day(12, 10), day(13, 6)), row('persist-verb', day(12, 11), day(13, 7)),
  ];
  const progress = Object.fromEntries(rows.map((r) => [r.wordKey, r]));
  assert.deepEqual(pickWords([sist], progress, now).map((w) => w.lemma), ['persist', 'resist', 'consist', 'exist', 'insist', 'assist']);
  const family = widgetFamily([sist], progress, now, () => '#000');
  assert.deepEqual([family?.form, family?.seen, family?.total, family?.rows.length], ['sist', 6, 27, 6]);
});

test('before the first lesson the widget shows its words, and nothing without content', () => {
  const now = new Date(T0);
  assert.deepEqual(pickWords([sist], {}, now).map((w) => w.key), nextNewWords(sist, {}, 4).map((w) => w.key));
  assert.deepEqual(widgetWords([], {}, now, () => '#000'), []);
  assert.equal(widgetFamily([], {}, now, () => '#000'), null);
});

test('every word is split around its root for the widget', () => {
  const now = new Date(T0 + 1000);
  const all = seen(...sist.words.map((w) => w.key));
  assert.equal(widgetWords([sist], all, now, () => '#000').length, WORD_LIMIT);
  for (const word of sist.words) {
    const [shown] = widgetWords([{ ...sist, words: [{ ...word, parentKey: null }] }], {}, now, () => '#123456');
    assert.equal(shown.before + shown.root + shown.after, word.lemma);
    assert.equal(shown.root.toLowerCase(), word.highlight.toLowerCase());
    assert.equal(shown.color, '#123456');
  }
});

test('the iPhone plan starts now, moves on every hour and skips the night', () => {
  const now = new Date(2027, 0, 12, 21, 40);
  const times = changeTimes(now);
  assert.equal(times.length, 48);
  assert.equal(times[0], now);
  assert.deepEqual(times.slice(1, 5).map((t) => [t.getDate(), t.getHours(), t.getMinutes()]), [[12, 22, 0], [12, 23, 0], [13, 7, 0], [13, 8, 0]]);
  assert.deepEqual(pages([1, 2, 3, 4, 5], FAMILY_PAGE), [[1, 2, 3, 4], [5]]);
});

const grammar: GrammarCategory[] = readdirSync(new URL('content/grammar/', repo)).map((file) => json(`content/grammar/${file}`))
  .sort((a, b) => a.order - b.order)
  .map((category) => ({ ...category, topics: category.topics.map((topic: { cards: object[] }) => ({
    ...topic, cards: topic.cards.map((card) => ({ pattern: null, textTr: null, points: [], warningTr: null, ...card })),
  })) }));

test('grammar notes and ticks reach the server, and a lost account gets them again', async () => {
  const { phone, local } = fakePhone([]);
  let { api, grammar: server } = fakeServer();
  for (let i = 0; i < 60; i++) phone.grammar = setNote(phone.grammar, `card-${i}`, `not ${i}`, T0);
  phone.grammar = setLearned(phone.grammar, 'topic', true, T0);
  await syncOnce(api, local);
  assert.deepEqual([Object.keys(server.notes).length, server.topics.topic.learned, unsentGrammar(phone.grammar)], [60, true, null]);

  ({ api, grammar: server } = fakeServer());
  phone.token = 'gone';
  await syncOnce({ ...api, progress: async (t) => { if (t === 'gone') throw new ApiError(401); return []; } }, local);
  assert.deepEqual([Object.keys(server.notes).length, noteOf(phone.grammar, 'card-7')], [60, 'not 7']);
});

test('a note changed while it is being sent is sent again', async () => {
  const { phone, local } = fakePhone([]);
  const { api, grammar: server } = fakeServer();
  phone.grammar = setNote(phone.grammar, 'card', 'ilk', T0);
  let once = true;
  await syncOnce({ ...api, saveGrammar: async (token, changes) => {
    // The clock was set back in between; the new text must still count as newer.
    if (once) { once = false; phone.grammar = setNote(phone.grammar, 'card', 'son', T0 - 1000); }
    return api.saveGrammar(token, changes);
  } }, local);
  assert.deepEqual([server.notes.card.text, noteOf(phone.grammar, 'card'), unsentGrammar(phone.grammar)], ['son', 'son', null]);
});

test('a note that cannot be sent stays on the phone', async () => {
  const { phone, local } = fakePhone([]);
  const { api } = fakeServer();
  phone.grammar = setNote(phone.grammar, 'card', 'metin', T0);
  await assert.rejects(syncOnce({ ...api, saveGrammar: async () => { throw new TypeError('Network request failed'); } }, local));
  assert.equal(unsentGrammar(withUnsent({ topics: [], notes: [], results: [] }, phone.grammar))?.notes[0].text, 'metin');
  const long = setNote(EMPTY_GRAMMAR, 'card', `${'a'.repeat(NOTE_LIMIT - 1)}😀`, T0);
  assert.equal(noteOf(long, 'card'), 'a'.repeat(NOTE_LIMIT - 1));
});

test('grammar mistakes follow the cases shared with the server', () => {
  for (const c of json('shared/grammar-cases.json')) {
    const result = resultsOf(c.answers.map(([hours, ok]: [number, boolean], i: number) => ({ id: `${i}`, questionKey: 'q', selected: ok ? 'a' : 'b', answeredAt: at(hours) }))).q;
    assert.deepEqual([c.name, result.isCorrect, result.mistakeAt], [c.name, c.correct, c.mistakeHours === null ? null : at(c.mistakeHours)]);
  }
});

test('grammar answers wait on the phone, arrive once and keep their result', async () => {
  const { phone, local } = fakePhone([]);
  const { api, grammar: server } = fakeServer();
  for (let i = 0; i < 60; i++) phone.grammar = answerGrammar(phone.grammar, `id${i}`, { ...QUESTION, key: `q${i}` }, i % 2 ? 'a' : 'b', T0);
  // The server saves the first part, but its reply is lost.
  await assert.rejects(syncOnce({ ...api, saveGrammar: async (token, changes) => { await api.saveGrammar(token, changes); throw new TypeError('Network request failed'); } }, local));
  assert.equal(phone.grammar.answers.length, 60);
  await syncOnce(api, local);
  assert.deepEqual([server.answers.size, phone.grammar.answers.length, Object.keys(phone.grammar.results).length], [60, 0, 60]);
  assert.deepEqual([phone.grammar.results.q0.mistakeAt, phone.grammar.results.q1.mistakeAt], [new Date(T0).toISOString(), null]);
});

test('an answer given during a sync is not lost', async () => {
  const { phone, local } = fakePhone([]);
  const { api } = fakeServer();
  await syncOnce({ ...api, grammar: async (token) => {
    const server = await api.grammar(token);
    phone.grammar = answerGrammar(phone.grammar, 'id', QUESTION, 'b', T0);
    return server;
  } }, local);
  assert.deepEqual([phone.grammar.answers.length, phone.grammar.results.q.isCorrect], [1, false]);
});

test('grammar mistakes are listed by topic question, the oldest first', () => {
  const [first, second] = allTopics(grammar);
  const wrong = (mine: MyGrammar, question: GrammarQuestion, now: number) =>
    answerGrammar(mine, `${question.key}${now}`, question, question.options.find((o) => o !== question.answer)!, now);
  let mine = wrong(wrong(EMPTY_GRAMMAR, first.questions[0], T0 + 1000), second.questions[0], T0);
  mine = answerGrammar(mine, 'x', first.questions[1], first.questions[1].answer, T0);
  assert.deepEqual(grammarMistakes(grammar, mine).map(({ question }) => question.key), [second.questions[0].key, first.questions[0].key]);
  assert.deepEqual(topicScore(mine, first), { answered: 2, right: 1, mistakes: 1 });
  mine = answerGrammar(mine, 'y', second.questions[0], second.questions[0].answer, T0 + 24 * 3_600_000);
  assert.equal(grammarMistakes(grammar, mine).length, 1);
});

test('the next grammar topic is the first one not learned after the current one', () => {
  const topics = allTopics(grammar);
  const all = (except: string[]) => topics.filter((t) => !except.includes(t.key)).reduce((mine, t) => setLearned(mine, t.key, true, T0), EMPTY_GRAMMAR);
  assert.equal(nextTopic(grammar, EMPTY_GRAMMAR)?.key, topics[0].key);
  assert.equal(nextTopic(grammar, EMPTY_GRAMMAR, topics[0].key)?.key, topics[1].key);
  assert.equal(nextTopic(grammar, all([topics[3].key]), topics.at(-1)!.key)?.key, topics[3].key);
  assert.equal(nextTopic(grammar, all([topics[3].key]), topics[3].key), undefined);
  assert.ok(!isLearned(setLearned(all([]), topics[0].key, false, T0), topics[0]));
});

test('grammar search finds structures, Turkish words and notes', () => {
  const keys = (query: string, mine = EMPTY_GRAMMAR) => searchTopics(grammar, mine, query).map((topic) => topic.key);
  assert.equal(keys('unless')[0], 'conditional-links');
  assert.ok(keys('EDAT').length > 3 && keys('İnversion').includes('inversion') && keys('INVERSION').includes('inversion'));
  assert.ok(keys('has lived').length > 0);
  assert.deepEqual(keys('zxq'), []);
  assert.deepEqual(keys('zxq', setNote(EMPTY_GRAMMAR, 'present-simple', 'zxq', T0)), ['present-tenses']);
});

test('every grammar example has a marked part in the middle of plain text', () => {
  for (const example of allTopics(grammar).flatMap((topic) => topic.cards).flatMap((card) => card.examples)) {
    const parts = markedParts(example.en);
    assert.ok(parts.length >= 3 && parts.length % 2 === 1 && parts.filter((_, i) => i % 2).every(Boolean), example.en);
    assert.ok(!plain(example.en).includes('*'));
  }
});

test('the content inside the app is up to date and every recording is there', () => {
  const inside = json('mobile/src/content/roots.json') as Root[];
  const files = readdirSync(new URL('content/roots/', repo)).map((file) => json(`content/roots/${file}`));
  const questions = (roots: { words: { questions: { prompt: string }[] }[] }[]) => roots.flatMap((r) => r.words).flatMap((w) => w.questions).map((q) => q.prompt).sort();
  assert.deepEqual(questions(inside), questions(files), 'Run export-app in the backend.');
  const topics = json('mobile/src/content/grammar.json') as GrammarCategory[];
  const plainContent = (categories: object[]) => JSON.parse(JSON.stringify(categories, (key, value) => (key === 'audio' || key === 'order' ? undefined : value)));
  assert.deepEqual(plainContent(topics), plainContent(grammar), 'Run export-app in the backend.');

  const recordings = new Set(readdirSync(new URL('mobile/assets/audio/', repo)));
  const index = readFileSync(new URL('mobile/src/content/recordings.ts', repo), 'utf8');
  const audio = [...inside.flatMap((r) => r.words).flatMap((w) => [w.audio, ...w.examples.map((e) => e.audio)]),
    ...allTopics(topics).flatMap((t) => t.cards).flatMap((c) => c.examples).map((e) => e.audio)];
  assert.equal(audio.length, 902 + 1804 + 455);
  for (const path of audio) assert.ok(path && index.includes(`'${path}'`) && recordings.has(path.split('/').at(-1)!), `no recording: ${path}`);
});

test('a word card can be returned to, a question cannot', () => {
  const session = dailySession([sist], {}, T0, () => 0.5)!;
  const on = (index: number) => stepBack({ ...session, index })?.index ?? null;
  assert.equal(on(0), null);
  assert.deepEqual([on(1), on(2)], [0, 1]);
  const match = session.steps.findIndex((step) => step.type === 'match');
  assert.deepEqual([on(match), on(match + 1), on(match + 2)], [match - 1, null, null]);
});

test('the word of the day stays all day and does not repeat soon', () => {
  const roots: Root[] = readdirSync(new URL('content/roots', repo)).map((file) => json(`content/roots/${file}`));
  const on = (day: number, hour: number) => wordOfTheDay(roots, new Date(2027, 0, day, hour))!.word.key;
  assert.equal(on(5, 0), on(5, 23));
  assert.equal(new Set(Array.from({ length: 200 }, (_, i) => on(i + 1, 12))).size, 200);
  assert.equal(wordOfTheDay([], new Date()), null);
});

const allRoots = (): Root[] => json('mobile/src/content/roots.json');

test('without a subscription only the first families give new words, and nothing studied is ever closed', () => {
  const roots = allRoots();
  const source = { roots: openRoots(roots, false), level: 'A1' as const };
  let progress: ProgressMap = {};
  for (let i = 0; i < 100; i++) {
    const { words } = nextNew(source, progress);
    if (words.length === 0) break;
    progress = { ...progress, ...seen(...words.map((word) => word.key)) };
  }
  const free = roots.slice(0, FREE_ROOTS).flatMap((root) => root.words.map((word) => word.key));
  assert.deepEqual(Object.keys(progress).sort(), [...free].sort());

  const closed = roots[FREE_ROOTS].words[0].key;
  assert.equal(isWordOpen(roots, false, {}, closed), false);
  assert.equal(isWordOpen(roots, true, {}, closed), true);
  assert.equal(isWordOpen(roots, false, seen(closed), closed), true);
  assert.equal(isRootOpen(roots, false, roots[FREE_ROOTS].key), false);
  // A word studied before the subscription ended still comes up for review.
  const review = dailySession(roots, seen(closed), T0 + 48 * 3_600_000, () => 0, { roots: [], level: 'A1' })!;
  assert.deepEqual(review.steps.map((step) => step.type === 'question' && step.wordKey), [closed]);

  const topics = json('mobile/src/content/grammar.json') as GrammarCategory[];
  assert.equal(isTopicOpen(topics, false, topics[0].topics[0].key), true);
  assert.equal(isTopicOpen(topics, false, topics[1].topics[0].key), false);
});

test('a higher start level puts easier words last, and every word is still taught once', () => {
  const roots = allRoots();
  for (const level of LEVELS) {
    let progress: ProgressMap = {};
    const order: string[] = [];
    for (;;) {
      const { words } = nextNew({ roots, level }, progress);
      if (words.length === 0) break;
      order.push(...words.map((word) => word.key));
      progress = { ...progress, ...seen(...words.map((word) => word.key)) };
    }
    assert.equal(new Set(order).size, 902);
    assert.equal(order.length, 902);
    const levelOf = new Map(roots.flatMap((root) => root.words).map((word) => [word.key, LEVELS.indexOf(word.level)]));
    const start = LEVELS.indexOf(level);
    const firstEasy = order.findIndex((key) => levelOf.get(key)! < start);
    if (firstEasy >= 0) assert.ok(order.slice(firstEasy).every((key) => levelOf.get(key)! < start));
  }
});

test('the level test stops at the level that is too hard', () => {
  const roots = allRoots();
  const run = (answers: boolean[]) => {
    let test = startPlacement(roots, () => 0.4);
    for (const answer of answers) {
      assert.equal(test.level, null);
      assert.ok(placementQuestion(test));
      test = answerPlacement(test, answer);
    }
    return test.level;
  };
  const [yes, no] = [true, false];
  assert.equal(run([no, no]), 'A1');
  assert.equal(run([yes, no, yes, no, no]), 'B1');
  assert.equal(run([yes, yes, yes, yes, no, yes, no]), 'B2');
  assert.equal(run([yes, yes, yes, yes, yes, yes, no, no]), 'C1');
  assert.equal(run([yes, yes, yes, yes, yes, yes, yes, yes]), 'C1');
  assert.equal(run([yes, yes, yes]), null);
  for (let i = 0; i < 200; i++) {
    const { questions } = startPlacement(roots);
    assert.deepEqual(questions.map((block) => block.length), [3, 3, 3, 3]);
    assert.equal(new Set(questions.flat().map((question) => question.key)).size, 12);
  }
});

test('reminders skip a day already studied and count down to the exam', () => {
  const goal: Goal = { exam: 'yds', examDate: '2027-03-28' };
  const now = new Date(2027, 2, 27, 10);
  const plan = planReminders(now, { hour: 21, minute: 0 }, goal, false);
  assert.equal(plan.length, REMINDER_DAYS);
  assert.deepEqual(plan.slice(0, 3).map((item) => item.title), ['Sınava 1 gün kaldı', 'Bugün sınav günü', 'Bugünkü dersin hazır']);
  assert.ok(plan.every((item) => item.at > now && item.at.getHours() === 21));
  assert.equal(dayKey(planReminders(now, { hour: 21, minute: 0 }, goal, true)[0].at), '2027-03-28');
  assert.equal(dayKey(planReminders(now, { hour: 8, minute: 0 }, goal, false)[0].at), '2027-03-28');
});

test('old answers are packed without changing the progress or losing one, also when the app dies halfway', () => {
  const rows = (map: Map<string, string>, dieAfter = Infinity): Rows => {
    let left = dieAfter;
    const change = (work: () => void) => {
      if (left-- <= 0) throw new Error('died');
      work();
    };
    return {
      keys: (prefix) => [...map.keys()].filter((key) => key.startsWith(prefix)),
      read: (key, fallback) => (map.has(key) ? JSON.parse(map.get(key)!) : fallback),
      write: (key, value) => change(() => map.set(key, JSON.stringify(value))),
      remove: (key) => change(() => map.delete(key)),
    };
  };
  const words = sist.words.map((word) => word.key);
  const answers = Array.from({ length: 450 }, (_, i) => answer(`a${i}`, i * 5, i % 7 !== 0, words[i % words.length]));
  const expected = withQueue({}, answers);
  const add = (map: Map<string, string>, from: number, to: number) => answers.slice(from, to).forEach((item) => map.set(QUEUE + item.id, JSON.stringify(item)));

  for (const dieAfter of [0, 1, 2, 100, 210, 211, Infinity]) {
    const map = new Map<string, string>();
    add(map, 0, 210);
    loadPacked(rows(map), {});
    add(map, 210, 430);
    try {
      loadPacked(rows(map, dieAfter), {});
    } catch (error) {
      assert.equal((error as Error).message, 'died');
    }
    add(map, 430, 450);
    const { progress, queue } = loadPacked(rows(map), {});
    assert.deepEqual(withQueue(progress, queue), expected);
    assert.ok(queue.length < ARCHIVE_FROM);
    const all = unpack(rows(map));
    assert.deepEqual(all.map((item) => item.id).sort(), answers.map((item) => item.id).sort());
    assert.deepEqual(withQueue({}, all), expected);
  }
});

test('plans are shown in order with an honest saving', () => {
  const plan = (id: string, price: number) => ({ id, price, currency: 'TRY', displayPrice: `₺${price}`, trialDays: 0 });
  const [month, half, year] = PLANS.map((item) => item.id);
  const shown = shownPlans([plan(year, 449.99), plan('other', 1), plan(month, 99.99), plan(half, 299.99)]);
  assert.deepEqual(shown.map((item) => [item.name, item.saving]), [['Aylık', 0], ['6 aylık', 49], ['Yıllık', 62]]);
  assert.equal(shown[0].perMonth, null);
  assert.match(shown[1].perMonth!, /50,00/);
  assert.equal(shownPlans([plan(half, 299.99)])[0].saving, 0);
});

test('the plan follows every change made in the store', () => {
  const now = Date.UTC(2027, 0, 10);
  const day = 86_400_000;
  const [month, half, year] = PLANS.map((item) => item.id);
  const sub = (productId: string, days: number, willAutoRenew = true, pendingUpgradeProductId: string | null = null, isActive = true): ActivePlan =>
    ({ productId, isActive, expirationDateIOS: now + days * day, renewalInfoIOS: { willAutoRenew, pendingUpgradeProductId } });
  const seen = (...subscriptions: ActivePlan[]) => {
    const found = currentPlan(subscriptions, now);
    return found && [planName(found.plan.id), planNote(found.plan, (at) => `${(at - now) / day}. gün`), (found.until - now) / day];
  };
  assert.equal(seen(), null);
  assert.deepEqual(seen(sub(month, 30)), ['Aylık', '30. gün tarihinde yenilenecek.', 30]);
  // A longer plan starts at once, whatever order the store lists the two in.
  const longer = ['Yıllık', '365. gün tarihinde yenilenecek.', 365];
  assert.deepEqual(seen(sub(month, 20), sub(year, 365)), longer);
  assert.deepEqual(seen(sub(year, 365), sub(month, 20)), longer);
  // A shorter one waits for the end of the paid time.
  assert.deepEqual(seen(sub(year, 200, true, month)), ['Yıllık', '200. gün tarihinde aylık plana geçecek.', 200]);
  assert.deepEqual(seen(sub(half, 90, true, half)), ['6 aylık', '90. gün tarihinde yenilenecek.', 90]);
  // Cancelled: open until the end of the paid time, even if a change was waiting.
  assert.deepEqual(seen(sub(half, 90, false, month)), ['6 aylık', 'Yenilenmeyecek. 90. gün tarihine kadar açık.', 90]);
  assert.deepEqual(seen({ productId: month, isActive: true, expirationDateIOS: now + 5 * day }), ['Aylık', '5. gün tarihine kadar açık.', 5]);
  // Ended or refunded, and then bought again.
  assert.equal(seen(sub(month, -1, false, null, false)), null);
  assert.deepEqual(seen(sub(year, -1, false, null, false), sub(month, 30)), ['Aylık', '30. gün tarihinde yenilenecek.', 30]);
  // Apple keeps it open while it retries a payment.
  assert.deepEqual(seen(sub(month, -2)), ['Aylık', null, 1]);
});
