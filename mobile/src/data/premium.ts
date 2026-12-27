import { manage, onPurchase, paid, restore } from './shop';
import { getState, setPaid } from './store';

/** Asks the store. Without an answer everything stays as it was, so nobody loses access by being offline. */
export async function refreshPremium(): Promise<boolean> {
  setPaid(await paid());
  return getState().premium;
}

export async function restorePremium(): Promise<boolean> {
  await restore();
  return refreshPremium();
}

/** Apple's own page, where the plan is changed or cancelled. It opens over the app, so closing it does not count as coming back. */
export async function managePremium(): Promise<void> {
  await manage();
  checkPremium();
}

export function startPremium(): void {
  onPurchase(async () => void (await refreshPremium()));
  checkPremium();
}

export const checkPremium = (): void => void refreshPremium().catch((error) => {
  if (__DEV__) console.warn('Store failed:', error);
});
