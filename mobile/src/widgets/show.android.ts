import { requireOptionalNativeModule } from 'expo';

import { FAMILY_PAGE, type WidgetFamily, type WidgetWord } from '@/core/widget';

export function showOnWidgets(words: WidgetWord[], family: WidgetFamily | null, now: Date): void {
  // Expo Go has no widgets, and loading them there would stop the whole app.
  if (!requireOptionalNativeModule('ExpoWidgets')) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the phone has widgets.
  const { WordWidget, FamilyWidget } = require('./words') as typeof import('./words.android');
  const start = now.getTime();
  WordWidget.updateSnapshot({ words, start, skipped: 0 });
  FamilyWidget.updateSnapshot({ family, pageSize: FAMILY_PAGE, start });
}
