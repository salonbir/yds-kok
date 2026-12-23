// Gives phones the browser's localStorage API on top of SQLite; does nothing on the web.
import 'expo-sqlite/localStorage/install';

export function read<T>(key: string, fallback: T): T {
  const text = localStorage.getItem(key);
  if (text === null) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

export const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));
export const remove = (key: string) => localStorage.removeItem(key);

export function keys(prefix: string): string[] {
  const found: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) found.push(key);
  }
  return found;
}
