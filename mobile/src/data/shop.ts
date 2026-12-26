import { Platform } from 'react-native';

import type { StorePlan } from '@/core/plans';

// Everything that talks to the store. The iPhone has the real one in shop.ios.ts. The web version is only used
// while developing and has a pretend store there. Android has no subscriptions in Google Play yet, so nothing is
// locked on it: add shop.android.ts before the Android app is released.

export const SELLS: boolean = Platform.OS === 'web';

let bought = false;
export async function loadPlans(): Promise<StorePlan[]> {
  if (!__DEV__) return [];
  const plan = (id: string, price: number, trialDays: number) => ({ id: `com.ydskok.app.${id}`, price, currency: 'TRY', displayPrice: `₺${price},00`, trialDays });
  return [plan('aylik', 10, 0), plan('altiaylik', 50, 7), plan('yillik', 90, 7)];
}

export type Bought = 'bought' | 'cancelled' | 'waiting';
export async function buy(_id: string): Promise<Bought> {
  bought = __DEV__;
  return bought ? 'bought' : 'cancelled';
}

/** Until when the subscription runs, in milliseconds, or null without one. Throws if the store cannot be asked. */
export const paidUntil = async (): Promise<number | null> => (bought ? Date.now() + 3_600_000 : null);
export async function restore(): Promise<void> {}
export async function manage(): Promise<void> {}
/** Calls back when a purchase arrives by itself: a renewal, or one a parent has approved. */
export const onPurchase = (_callback: () => Promise<void>): void => undefined;
