import * as Haptics from 'expo-haptics';

// Vibration is a bonus: a phone without it, or with it turned off, must not cause an error.
const quietly = (effect: Promise<void>) => void effect.catch(() => undefined);
export const buzz = {
  tap: () => quietly(Haptics.selectionAsync()),
  right: () => quietly(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  wrong: () => quietly(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
