import { dayKey, daysUntil } from './days.ts';
import type { Goal } from './types.ts';

export type ReminderTime = { hour: number; minute: number };
export type PlannedReminder = { at: Date; title: string; body: string };

/** Somebody who has not come back for two weeks is left alone. */
export const REMINDER_DAYS = 14;

/** One reminder a day, but none for a day on which the user has already studied. */
export function planReminders(now: Date, time: ReminderTime, goal: Goal, studiedToday: boolean): PlannedReminder[] {
  return Array.from({ length: REMINDER_DAYS }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, time.hour, time.minute))
    .filter((at) => at > now && !(studiedToday && dayKey(at) === dayKey(now)))
    .map((at) => {
      const left = daysUntil(goal.examDate, at);
      return {
        at,
        title: left > 0 ? `Sınava ${left} gün kaldı` : left === 0 ? 'Bugün sınav günü' : 'Bugünkü dersin hazır',
        body: left > 0 ? 'Bugünkü dersin hazır. Birkaç dakikan yeter.' : left === 0 ? 'Başarılar! Bildiklerine güven.' : 'Kelimelerini unutmamak için kısa bir ders yap.',
      };
    });
}
