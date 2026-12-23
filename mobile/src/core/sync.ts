import type { GrammarChanges, GrammarOnServer } from './grammar.ts';
import type { Goal, QueuedAnswer, WordProgress } from './types.ts';

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

export type SubmitResult = {
  accepted: string[];
  duplicates: string[];
  rejected: { id: string; reason: string }[];
  updatedWords: WordProgress[];
};

export type Api = {
  createGuest(): Promise<{ token: string }>;
  submit(token: string, answers: QueuedAnswer[]): Promise<SubmitResult>;
  progress(token: string): Promise<WordProgress[]>;
  saveGoal(token: string, goal: Goal): Promise<void>;
  grammar(token: string): Promise<GrammarOnServer>;
  saveGrammar(token: string, changes: GrammarChanges): Promise<void>;
};

export type LocalData = {
  getToken(): Promise<string | null>;
  setToken(token: string | null): Promise<void>;
  queue(): QueuedAnswer[];
  /** Saves the server's word states and forgets the confirmed answers. */
  confirm(ids: string[], words: WordProgress[]): void;
  replaceProgress(words: WordProgress[]): void;
  unsavedGoal(): Goal | null;
  goalSaved(goal: Goal): void;
  unsentGrammar(): GrammarChanges | null;
  grammarSent(changes: GrammarChanges): void;
  replaceGrammar(server: GrammarOnServer): void;
  /** The server account is gone, so everything it knew must be sent or fetched again. */
  accountLost(): void;
};

const BATCH = 100;

/**
 * Sends everything that is waiting. An answer leaves the phone's queue only after the server has named
 * its id, so a lost connection at any point can cause a resend but never a loss.
 */
export async function syncOnce(api: Api, local: LocalData): Promise<void> {
  try {
    await run(api, local);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    await local.setToken(null);
    local.accountLost();
    await run(api, local);
  }
}

async function run(api: Api, local: LocalData): Promise<void> {
  let token = await local.getToken();
  if (!token) {
    token = (await api.createGuest()).token;
    await local.setToken(token);
  }

  const goal = local.unsavedGoal();
  if (goal) {
    await api.saveGoal(token, goal);
    local.goalSaved(goal);
  }

  for (let queue = local.queue(); queue.length > 0; queue = local.queue()) {
    const batch = queue.slice(0, BATCH);
    const result = await api.submit(token, batch);
    const done = [...result.accepted, ...result.duplicates, ...result.rejected.map((answer) => answer.id)];
    // Without this check a server that ignores an answer would keep us sending it forever.
    if (!batch.every((answer) => done.includes(answer.id))) throw new Error('The server did not confirm every answer.');
    local.confirm(done, result.updatedWords);
  }
  local.replaceProgress(await api.progress(token));

  for (let changes = local.unsentGrammar(); changes; changes = local.unsentGrammar()) {
    await api.saveGrammar(token, changes);
    local.grammarSent(changes);
  }
  local.replaceGrammar(await api.grammar(token));
}
