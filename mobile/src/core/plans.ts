/** The subscriptions, by their ids in App Store Connect. Prices and free trials are set there and never written in the app. */
export const PLANS = [
  { id: 'com.ydskok.app.aylik', months: 1, name: 'Aylık' },
  { id: 'com.ydskok.app.altiaylik', months: 6, name: '6 aylık' },
  { id: 'com.ydskok.app.yillik', months: 12, name: 'Yıllık' },
] as const;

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
