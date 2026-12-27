/** The subscriptions, by their ids in App Store Connect. Prices and free trials are set there and never written in the app. */
export const PLANS = [
  { id: 'com.ydskok.app.aylik', months: 1, name: 'Aylık' },
  { id: 'com.ydskok.app.altiaylik', months: 6, name: '6 aylık' },
  { id: 'com.ydskok.app.yillik', months: 12, name: 'Yıllık' },
] as const;

/** What the store reports about one running subscription; the names are those of expo-iap. */
export type ActivePlan = {
  productId: string;
  isActive: boolean;
  expirationDateIOS?: number | null;
  renewalInfoIOS?: { willAutoRenew: boolean; pendingUpgradeProductId?: string | null } | null;
};
/** The subscription the user has now. `endsAt` is null once that date has passed. `renews` is null when the store did not say; `next` is the plan it changes to when it renews. */
export type MyPlan = { id: string; endsAt: number | null; renews: boolean | null; next: string | null };

const DAY = 86_400_000;

/** After moving to a longer plan the store can still list the old one for a moment, so the one that ends last counts. */
export function currentPlan(subscriptions: ActivePlan[], now: number): { plan: MyPlan; until: number } | null {
  const active = subscriptions.filter((item) => item.isActive).sort((a, b) => (b.expirationDateIOS ?? 0) - (a.expirationDateIOS ?? 0));
  if (active.length === 0) return null;
  const { productId, expirationDateIOS, renewalInfoIOS } = active[0];
  const renews = renewalInfoIOS?.willAutoRenew ?? null;
  const next = renews ? renewalInfoIOS?.pendingUpgradeProductId ?? null : null;
  return {
    plan: { id: productId, endsAt: expirationDateIOS && expirationDateIOS > now ? expirationDateIOS : null, renews, next: next === productId ? null : next },
    // Active after its end date means a payment problem Apple is still solving; look again tomorrow.
    until: Math.max(now + DAY, expirationDateIOS ?? 0),
  };
}

export const planName = (id: string): string | null => PLANS.find((plan) => plan.id === id)?.name ?? null;

/** What happens to the subscription next. `date` is its end date as text. */
export function planNote({ endsAt, renews, next }: MyPlan, date: (at: number) => string): string | null {
  if (endsAt === null) return null;
  const nextName = next && planName(next);
  if (nextName) return `${date(endsAt)} tarihinde ${nextName.toLowerCase()} plana geçecek.`;
  if (renews) return `${date(endsAt)} tarihinde yenilenecek.`;
  return `${renews === false ? 'Yenilenmeyecek. ' : ''}${date(endsAt)} tarihine kadar açık.`;
}

/** As the store gave it; `trialDays` is 0 when there is no free trial or this user has already had one. */
export type StorePlan = { id: string; price: number; currency: string; displayPrice: string; trialDays: number };
export type ShownPlan = StorePlan & { name: string; months: number; perMonth: string | null; saving: number };

/** In the order of PLANS. `saving` is in percent, against paying monthly for the same time. */
export function shownPlans(plans: StorePlan[]): ShownPlan[] {
  const monthly = plans.find((plan) => plan.id === PLANS[0].id)?.price;
  return PLANS.flatMap(({ id, months, name }) => {
    const plan = plans.find((item) => item.id === id);
    if (!plan) return [];
    const each = plan.price / months;
    return [{
      ...plan, name, months,
      perMonth: months > 1 ? new Intl.NumberFormat('tr-TR', { style: 'currency', currency: plan.currency }).format(each) : null,
      // Rounded down: a saving must never look bigger than it is.
      saving: monthly && months > 1 ? Math.max(0, Math.floor(100 * (1 - each / monthly))) : 0,
    }];
  });
}
