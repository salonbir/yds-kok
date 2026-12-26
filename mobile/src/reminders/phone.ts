import type { PlannedReminder } from '@/core/reminder';

/** Browsers have no reminders; phones use phone.native.ts. In development every permission is given, to see the pages. */
export const askPermission = async (): Promise<boolean> => __DEV__;
export async function schedule(_reminders: PlannedReminder[]): Promise<void> {}
