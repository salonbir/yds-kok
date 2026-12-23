export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type Stage = 'learning' | 'reinforcing' | 'learned';

export type Question = {
  key: string;
  type: 'vocabulary' | 'preposition';
  prompt: string;
  options: string[];
  answer: string;
  explanationTr: string;
};

export type Word = {
  key: string;
  parentKey: string | null;
  lemma: string;
  partOfSpeech: 'noun' | 'verb' | 'adjective' | 'adverb';
  level: Level;
  highlight: string;
  /** Path of the recording on the server. Missing in lessons saved by an older version of the app. */
  audio?: string | null;
  formationTr: string;
  literalTr: string | null;
  meaningsTr: string[];
  examples: { en: string; tr: string; audio?: string | null }[];
  questions: Question[];
};

export type Root = {
  key: string;
  form: string;
  meaningTr: string;
  origin: string;
  lookalikes: { word: string; reasonTr: string }[];
  words: Word[];
};

export type WordProgress = {
  wordKey: string;
  stage: Stage;
  correctCount: number;
  wrongCount: number;
  lastAnsweredAt: string;
  dueAt: string;
};

export type ProgressMap = Record<string, WordProgress>;

/** An answer waiting on the phone until the server confirms it. */
export type QueuedAnswer = {
  id: string;
  questionKey: string;
  wordKey: string;
  selected: string | null;
  isCorrect: boolean;
  durationMs: number;
  answeredAt: string;
};

export type Goal = { exam: 'yds' | 'yokdil'; examDate: string };
