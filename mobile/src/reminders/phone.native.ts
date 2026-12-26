import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { PlannedReminder } from '@/core/reminder';

const CHANNEL = 'hatirlatma';

export async function askPermission(): Promise<boolean> {
  // Android 13 only shows its question once the app has a channel.
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Ders hatırlatması', importance: AndroidImportance.DEFAULT });
  const before = await Notifications.getPermissionsAsync();
  return before.granted || (await Notifications.requestPermissionsAsync()).granted;
}

// One after the other: two at once could leave reminders of both.
let work: Promise<void> = Promise.resolve();
export function schedule(reminders: PlannedReminder[]): Promise<void> {
  work = work.catch(() => undefined).then(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
    for (const { at, title, body } of reminders) {
      await Notifications.scheduleNotificationAsync({
        content: { title, body },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
      });
    }
  });
  return work;
}
