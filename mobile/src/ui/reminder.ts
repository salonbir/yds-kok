import type { ReminderTime } from '@/core/reminder';

export const clock = ({ hour, minute }: ReminderTime) => `${String(hour).padStart(2, '0')}.${String(minute).padStart(2, '0')}`;
