import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { dayKey } from '@/core/days';
import { planReminders } from '@/core/reminder';
import { useStore } from '@/data/store';

import { schedule } from './phone';

/** Keeps the planned reminders right: they stop for today after studying and move two weeks ahead with every visit. */
export function useReminders(): void {
  const goal = useStore((s) => s.goal);
  const time = useStore((s) => s.reminder);
  const [today, setToday] = useState(() => dayKey(new Date()));
  const studied = useStore((s) => (s.days[today]?.answers ?? 0) > 0);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') setToday(dayKey(new Date()));
    });
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    // Never asked for, so there is nothing to plan or to take back.
    if (time === undefined && goal) return;
    schedule(goal && time ? planReminders(new Date(), time, goal, studied) : [])
      .catch((error) => console.warn('Reminders failed:', error));
  }, [goal, time, studied, today]);
}
