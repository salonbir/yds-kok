// Grammar cards come from the server and never change on the phone. What the user adds to them, a tick on a
// topic, notes on cards and answers, is saved here first and sent to the server later.
import { AFTER_WRONG } from './progress.ts';

export type GrammarExample = { en: string; tr: string; audio?: string | null };
export type GrammarCard = {
  key: string;
  title: string;
  /** The structure as a formula: "have / has + V3". Different forms are on their own lines. */
  pattern: string | null;
  textTr: string | null;
  points: string[];
  examples: GrammarExample[];
  warningTr: string | null;
};
export type GrammarQuestion = { key: string; prompt: string; options: string[]; answer: string; explanationTr: string };
export type GrammarTopic = { key: string; title: string; summaryTr: string; cards: GrammarCard[]; questions: GrammarQuestion[] };
export type GrammarCategory = { key: string; title: string; summaryTr: string; topics: GrammarTopic[] };

/** `unsent` until the server has confirmed it. */
type Saved<T> = { value: T; updatedAt: string; unsent?: true };
/** Where the user stands on a question. `mistakeAt` is the wrong answer that is still open. */
export type GrammarResult = { questionKey: string; isCorrect: boolean; answeredAt: string; mistakeAt: string | null };
type GrammarAnswer = { id: string; questionKey: string; selected: string; isCorrect: boolean; answeredAt: string };
export type MyGrammar = {
  learned: Record<string, Saved<boolean>>;
  notes: Record<string, Saved<string>>;
  /** By question, with the waiting answers already counted. */
  results: Record<string, GrammarResult>;
  /** Answers the server has not confirmed yet. */
  answers: GrammarAnswer[];
};
export const EMPTY_GRAMMAR: MyGrammar = { learned: {}, notes: {}, results: {}, answers: [] };

/** What the server has. */
export type GrammarOnServer = Omit<GrammarChanges, 'answers'> & { results: GrammarResult[] };
/** What is sent to it. */
export type GrammarChanges = {
  topics: { topicKey: string; learned: boolean; updatedAt: string }[];
  notes: { cardKey: string; text: string; updatedAt: string }[];
  answers: Omit<GrammarAnswer, 'isCorrect'>[];
};

export const NOTE_LIMIT = 2000;
/** Notes can be long, and the server accepts requests up to a certain size. */
const BATCH = 25;

/** Later than the change before it, even if the phone's clock was set back in between. */
const stamp = (before: string | undefined, now: number) => new Date(before ? Math.max(now, Date.parse(before) + 1) : now).toISOString();

export const setLearned = (mine: MyGrammar, topicKey: string, value: boolean, now: number): MyGrammar =>
  ({ ...mine, learned: { ...mine.learned, [topicKey]: { value, updatedAt: stamp(mine.learned[topicKey]?.updatedAt, now), unsent: true } } });

export function setNote(mine: MyGrammar, cardKey: string, text: string, now: number): MyGrammar {
  // Cutting at the limit can split an emoji in two, and the server refuses half a character.
  const value = text.slice(0, NOTE_LIMIT).replace(/[\uD800-\uDBFF]$/, '');
  return { ...mine, notes: { ...mine.notes, [cardKey]: { value, updatedAt: stamp(mine.notes[cardKey]?.updatedAt, now), unsent: true } } };
}

/** The same rule as GrammarResult in Grammar.cs on the server; both are tested with shared/grammar-cases.json. */
function withAnswers(results: Record<string, GrammarResult>, answers: Omit<GrammarAnswer, 'id' | 'selected'>[]): Record<string, GrammarResult> {
  const next = { ...results };
  for (const { questionKey, isCorrect, answeredAt } of [...answers].sort((a, b) => Date.parse(a.answeredAt) - Date.parse(b.answeredAt))) {
    const open = next[questionKey]?.mistakeAt ?? null;
    // Knowing it on a later day closes a mistake; right after reading the explanation it proves nothing.
    const stillOpen = open !== null && Date.parse(answeredAt) < Date.parse(open) + AFTER_WRONG ? open : null;
    next[questionKey] = { questionKey, isCorrect, answeredAt, mistakeAt: isCorrect ? stillOpen : answeredAt };
  }
  return next;
}

export function answerGrammar(mine: MyGrammar, id: string, question: GrammarQuestion, selected: string, now: number): MyGrammar {
  const answer = { id, questionKey: question.key, selected, isCorrect: selected === question.answer, answeredAt: stamp(mine.results[question.key]?.answeredAt, now) };
  return { ...mine, results: withAnswers(mine.results, [answer]), answers: [...mine.answers, answer] };
}

/** How the user did on a topic's questions, by the latest answer to each. */
export function topicScore(mine: MyGrammar, topic: GrammarTopic): { answered: number; right: number; mistakes: number } {
  const results = topic.questions.map((question) => mine.results[question.key]).filter((result) => result !== undefined);
  return { answered: results.length, right: results.filter((r) => r.isCorrect).length, mistakes: results.filter((r) => r.mistakeAt !== null).length };
}

export type GrammarMistake = { topic: GrammarTopic; question: GrammarQuestion };
/** Open mistakes, the longest waiting first: those are the ones that can be closed now. */
export function grammarMistakes(grammar: GrammarCategory[], mine: MyGrammar): GrammarMistake[] {
  const at = ({ question }: GrammarMistake) => Date.parse(mine.results[question.key].mistakeAt!);
  return allTopics(grammar).flatMap((topic) => topic.questions.map((question) => ({ topic, question })))
    .filter(({ question }) => mine.results[question.key]?.mistakeAt)
    .sort((a, b) => at(a) - at(b));
}

export const isLearned = (mine: MyGrammar, topic: Pick<GrammarTopic, 'key'>) => mine.learned[topic.key]?.value === true;
/** An empty note is a deleted one. */
export const noteOf = (mine: MyGrammar, cardKey: string): string => mine.notes[cardKey]?.value ?? '';

/** The next part to send, or null when the server has everything. */
export function unsentGrammar(mine: MyGrammar): GrammarChanges | null {
  const topics = Object.entries(mine.learned).filter(([, item]) => item.unsent).slice(0, BATCH)
    .map(([topicKey, { value, updatedAt }]) => ({ topicKey, learned: value, updatedAt }));
  const notes = Object.entries(mine.notes).filter(([, item]) => item.unsent).slice(0, BATCH)
    .map(([cardKey, { value, updatedAt }]) => ({ cardKey, text: value, updatedAt }));
  const answers = mine.answers.slice(0, BATCH).map(({ id, questionKey, selected, answeredAt }) => ({ id, questionKey, selected, answeredAt }));
  return topics.length + notes.length + answers.length > 0 ? { topics, notes, answers } : null;
}

const mapValues = <T, R>(items: Record<string, T>, change: (item: T, key: string) => R): Record<string, R> =>
  Object.fromEntries(Object.entries(items).map(([key, item]) => [key, change(item, key)]));

/** Marks what was sent as safe, except items the user has changed again in the meantime. */
export function grammarSent(mine: MyGrammar, sent: GrammarChanges): MyGrammar {
  const times = new Map<string, string>([...sent.topics.map((t) => [`t:${t.topicKey}`, t.updatedAt] as const), ...sent.notes.map((n) => [`n:${n.cardKey}`, n.updatedAt] as const)]);
  const settle = <T>(kind: string) => (item: Saved<T>, key: string): Saved<T> =>
    (times.get(`${kind}:${key}`) === item.updatedAt ? { value: item.value, updatedAt: item.updatedAt } : item);
  const ids = new Set(sent.answers.map((answer) => answer.id));
  return {
    ...mine,
    learned: mapValues(mine.learned, settle<boolean>('t')),
    notes: mapValues(mine.notes, settle<string>('n')),
    answers: mine.answers.filter((answer) => !ids.has(answer.id)),
  };
}

/** The server's copy, with whatever is still waiting on this phone on top of it. */
export function withUnsent(server: GrammarOnServer, mine: MyGrammar): MyGrammar {
  const waiting = <T>(items: Record<string, Saved<T>>) => Object.fromEntries(Object.entries(items).filter(([, item]) => item.unsent));
  return {
    learned: { ...Object.fromEntries(server.topics.map((t) => [t.topicKey, { value: t.learned, updatedAt: t.updatedAt }])), ...waiting(mine.learned) },
    notes: { ...Object.fromEntries(server.notes.map((n) => [n.cardKey, { value: n.text, updatedAt: n.updatedAt }])), ...waiting(mine.notes) },
    results: withAnswers(Object.fromEntries(server.results.map((result) => [result.questionKey, result])), mine.answers),
    answers: mine.answers,
  };
}

/** After the account is lost, everything still on the phone has to be sent to the new one. Confirmed answers were only on the server. */
export function allUnsent(mine: MyGrammar): MyGrammar {
  const mark = <T>(item: Saved<T>): Saved<T> => ({ ...item, unsent: true });
  return { learned: mapValues(mine.learned, mark<boolean>), notes: mapValues(mine.notes, mark<string>), results: withAnswers({}, mine.answers), answers: mine.answers };
}

export const allTopics = (grammar: GrammarCategory[]): GrammarTopic[] => grammar.flatMap((category) => category.topics);

/** The first topic after `from` that is not learned yet; starts again at the top when the end is reached. */
export function nextTopic(grammar: GrammarCategory[], mine: MyGrammar, from?: string): GrammarTopic | undefined {
  const topics = allTopics(grammar);
  const at = topics.findIndex((topic) => topic.key === from) + 1;
  return [...topics.slice(at), ...topics.slice(0, at)].find((topic) => topic.key !== from && !isLearned(mine, topic));
}

/** Topics that mention the text in a title, a formula, a point, an English example or the user's own note. */
export function searchTopics(grammar: GrammarCategory[], mine: MyGrammar, query: string): GrammarTopic[] {
  // English words must also match when a Turkish keyboard capitalises them ("If" and "İf").
  const forms = [query.trim().toLocaleLowerCase('tr'), query.trim().toLowerCase()];
  const has = (text: string | null) => text !== null && forms.some((form) => text.toLocaleLowerCase('tr').includes(form) || text.toLowerCase().includes(form));
  const inTitle = (topic: GrammarTopic) => has(topic.title) || has(topic.summaryTr) || topic.cards.some((card) => has(card.title));
  const inside = (topic: GrammarTopic) => topic.cards.some((card) =>
    has(card.pattern) || card.points.some(has) || has(noteOf(mine, card.key)) || card.examples.some((example) => has(plain(example.en))));
  const topics = allTopics(grammar);
  // What is named after the search comes before what only mentions it.
  return [...topics.filter(inTitle), ...topics.filter((topic) => !inTitle(topic) && inside(topic))];
}

/** "She *has lived* here" in parts; every second part is marked. */
export const markedParts = (text: string): string[] => text.split('*');
export const plain = (text: string): string => text.replaceAll('*', '');
