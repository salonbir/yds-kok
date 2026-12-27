import { Platform } from 'react-native';

import type { MyPlan, StorePlan } from '@/core/plans';

// Everything that talks to the store. The iPhone has the real one in shop.ios.ts. The web version is only used
// while developing and has a pretend store there. Android has no subscriptions in Google Play yet, so nothing is
// locked on it: add shop.android.ts before the Android app is released.

export const SELLS: boolean = Platform.OS === 'web';

let bought: string | null = null;
export async function loadPlans(): Promise<StorePlan[]> {
  if (!__DEV__) return [];
  const plan = (id: string, price: number, trialDays: number) => ({ id: `com.ydskok.app.${id}`, price, currency: 'TRY', displayPrice: `₺${price},00`, trialDays });
  return [plan('aylik', 10, 0), plan('altiaylik', 50, 7), plan('yillik', 90, 7)];
}

export type Bought = 'bought' | 'cancelled' | 'waiting';
export async function buy(id: string): Promise<Bought> {
  bought = __DEV__ ? id : null;
  return bought ? 'bought' : 'cancelled';
}

export type Paid = { plan: MyPlan; until: number };
/** The running subscription and until when it opens everything, or null without one. Throws if the store cannot be asked. */
export async function paid(): Promise<Paid | null> {
  const until = Date.now() + 3_600_000;
  return bought ? { plan: { id: bought, endsAt: until, renews: true, next: null }, until } : null;
}
export async function restore(): Promise<void> {}
export async function manage(): Promise<void> {}
/** Calls back when a purchase arrives by itself: a renewal, or one a parent has approved. */
export const onPurchase = (_callback: () => Promise<void>): void => undefined;
