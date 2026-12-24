import { requireOptionalNativeModule } from 'expo';

import { changeTimes, FAMILY_PAGE, pages, type WidgetFamily, type WidgetWord } from '@/core/widget';

/** Gives iOS the plan for the coming days, so the words also change while the app is closed. */
export function showOnWidgets(words: WidgetWord[], family: WidgetFamily | null, now: Date): void {
  // Expo Go has no widgets, and loading them there would stop the whole app.
  if (!requireOptionalNativeModule('ExpoWidgets')) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the phone has widgets.
  const { WordWidget, FamilyWidget } = require('./words') as typeof import('./words.ios');
  const times = changeTimes(now);
  if (words.length > 1) WordWidget.updateTimeline(times.map((date, i) => ({ date, props: { word: words[i % words.length] } })));
  else WordWidget.updateSnapshot(words.length > 0 ? { word: words[0] } : {});

  const lists = family ? pages(family.rows, FAMILY_PAGE) : [];
  if (family && lists.length > 1) FamilyWidget.updateTimeline(times.map((date, i) => ({ date, props: { family: { ...family, rows: lists[i % lists.length] } } })));
  else FamilyWidget.updateSnapshot(family ? { family } : {});
}
