import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { GrammarCategory, GrammarOnServer } from '@/core/grammar';
import { ApiError, type Api, type SubmitResult } from '@/core/sync';
import type { Root, WordProgress } from '@/core/types';

const TIMEOUT = 15_000;

/**
 * Off in builds made to run without a server (eas.json). Answers then wait on the phone, exactly as they do
 * without a connection, so a later version with a server sends everything collected until then.
 */
export const HAS_SERVER = process.env.EXPO_PUBLIC_OFFLINE !== '1';

function baseUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL;
  // In development the API runs on the same computer as Expo, which the phone already knows.
  const host = Platform.OS === 'web' ? window.location.hostname : Constants.expoConfig?.hostUri?.split(':')[0];
  if (__DEV__ && host) return `http://${host}:5119`;
  throw new Error('EXPO_PUBLIC_API_URL is not set.');
}

/** Full address of a file the server gave as a path. */
export const serverUrl = (path: string) => `${baseUrl()}${path}`;

async function request<T>(method: string, path: string, options: { token?: string; body?: unknown } = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const response = await fetch(`${baseUrl()}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        ...(options.body !== undefined && { 'Content-Type': 'application/json' }),
        ...(options.token && { Authorization: `Bearer ${options.token}` }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    if (!response.ok) throw new ApiError(response.status);
    return (response.status === 204 ? undefined : await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const api: Api = {
  createGuest: () => request('POST', '/v1/auth/guest'),
  submit: (token, answers) =>
    request<SubmitResult>('POST', '/v1/me/answers', {
      token,
      body: {
        answers: answers.map(({ id, questionKey, selected, durationMs, answeredAt }) => ({ id, questionKey, selected, durationMs, answeredAt })),
      },
    }),
  progress: (token) => request<WordProgress[]>('GET', '/v1/me/progress', { token }),
  saveGoal: (token, goal) => request('PUT', '/v1/me/goal', { token, body: { exam: goal.exam, examDate: goal.examDate } }),
  grammar: (token) => request<GrammarOnServer>('GET', '/v1/me/grammar', { token }),
  saveGrammar: (token, changes) => request('POST', '/v1/me/grammar', { token, body: changes }),
};

export const deleteAccount = (token: string) => request<void>('DELETE', '/v1/me', { token });

export const fetchGrammar = () => request<GrammarCategory[]>('GET', '/v1/grammar');

export async function fetchRoots(): Promise<Root[]> {
  const list = await request<{ key: string }[]>('GET', '/v1/roots');
  return Promise.all(list.map((root) => request<Root>('GET', `/v1/roots/${root.key}`)));
}
