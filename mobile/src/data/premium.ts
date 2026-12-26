import { onPurchase, paidUntil, restore } from './shop';
import { getState, setPremiumUntil } from './store';

/** Asks the store. Without an answer everything stays as it was, so nobody loses access by being offline. */
export async function refreshPremium(): Promise<boolean> {
  setPremiumUntil(await paidUntil());
  return getState().premium;
}

export async function restorePremium(): Promise<boolean> {
  await restore();
  return refreshPremium();
}

export function startPremium(): void {
  onPurchase(async () => void (await refreshPremium()));
  checkPremium();
}

export const checkPremium = (): void => void refreshPremium().catch((error) => {
  if (__DEV__) console.warn('Store failed:', error);
});
