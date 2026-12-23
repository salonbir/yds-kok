export type Day = { answers: number; correct: number; lessonDone: boolean };
export type Days = Record<string, Day>;

export const EMPTY_DAY: Day = { answers: 0, correct: 0, lessonDone: false };

/** The calendar day on the user's own clock, e.g. 2027-02-28. */
export function dayKey(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Days in a row with at least one answer. Today only counts once something is done, but does not break the streak. */
export function streak(days: Days, today: Date): number {
  // Noon avoids skipping a day when clocks change.
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  const active = () => (days[dayKey(cursor)]?.answers ?? 0) > 0;
  if (!active()) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  for (; active(); count++) cursor.setDate(cursor.getDate() - 1);
  return count;
}

export function daysUntil(date: string, today: Date): number {
  const [year, month, day] = date.split('-').map(Number);
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())) / 86_400_000);
}
