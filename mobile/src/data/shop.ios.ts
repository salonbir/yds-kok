import {
  deepLinkToSubscriptions, fetchProducts, finishTransaction, getActiveSubscriptions, initConnection, isEligibleForIntroOfferIOS,
  isUserCancelledError, purchaseErrorListener, purchaseUpdatedListener, requestPurchase, restorePurchases,
  type ProductSubscriptionIOS, type Purchase,
} from 'expo-iap';

import { currentPlan, PLANS, type StorePlan } from '@/core/plans';

import type { Bought, Paid } from './shop';

export const SELLS: boolean = true;

const IDS = PLANS.map((plan) => plan.id as string);
const UNIT_DAYS = { day: 1, week: 7, month: 30, year: 365, unknown: 0 };

let arrived: () => Promise<void> = async () => undefined;
export const onPurchase = (callback: () => Promise<void>): void => {
  arrived = callback;
};

let waiting: { id: string; done: (result: Bought) => void; fail: (error: unknown) => void } | null = null;
function settle(finish: (now: NonNullable<typeof waiting>) => void) {
  const now = waiting;
  waiting = null;
  if (now) finish(now);
}

async function received(purchase: Purchase): Promise<void> {
  if (!IDS.includes(purchase.productId)) return;
  // A child's purchase waits for a parent; the store reports it again once it is approved.
  if (purchase.purchaseState === 'pending') return settle((now) => now.done('waiting'));
  await arrived();
  await finishTransaction({ purchase, isConsumable: false });
  settle((now) => now.done('bought'));
}
const failed = (error: unknown) => settle((now) => (isUserCancelledError(error) ? now.done('cancelled') : now.fail(error)));

let listening = false;
let connection: Promise<unknown> | null = null;
function connect(): Promise<unknown> {
  if (!listening) {
    listening = true;
    // If finishing fails, the store sends the purchase again at the next start.
    purchaseUpdatedListener((purchase) => void received(purchase).catch(failed));
    purchaseErrorListener(failed);
  }
  connection ??= initConnection().catch((error: unknown) => {
    connection = null;
    throw error;
  });
  return connection;
}

async function trialDays(product: ProductSubscriptionIOS): Promise<number> {
  const offer = product.subscriptionOffers?.find((item) => item.type === 'introductory' && item.paymentMode === 'free-trial');
  if (!offer?.period || !product.subscriptionGroupIdIOS) return 0;
  // Promising a free week to somebody who will be charged at once would be a lie, so without an answer there is none.
  if (!(await isEligibleForIntroOfferIOS(product.subscriptionGroupIdIOS).catch(() => false))) return 0;
  return UNIT_DAYS[offer.period.unit] * offer.period.value * (offer.periodCount ?? 1);
}

export async function loadPlans(): Promise<StorePlan[]> {
  await connect();
  const products = (await fetchProducts({ skus: IDS, type: 'subs' })) ?? [];
  return Promise.all(products
    .filter((product): product is ProductSubscriptionIOS => product.platform === 'ios' && product.type === 'subs' && typeof product.price === 'number')
    .map(async (product) => ({
      id: product.id, price: product.price!, currency: product.currency, displayPrice: product.displayPrice, trialDays: await trialDays(product),
    })));
}

export async function buy(id: string): Promise<Bought> {
  await connect();
  return new Promise<Bought>((done, fail) => {
    waiting = { id, done, fail };
    // The result comes through the listeners; only a refusal to start comes back here.
    requestPurchase({ type: 'subs', request: { apple: { sku: id } } }).catch(failed);
  });
}

export async function paid(): Promise<Paid | null> {
  await connect();
  return currentPlan(await getActiveSubscriptions(IDS), Date.now());
}

export async function restore(): Promise<void> {
  await connect();
  await restorePurchases();
}

export const manage = (): Promise<void> => deepLinkToSubscriptions({});
