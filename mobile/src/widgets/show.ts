import type { WidgetFamily, WidgetWord } from '@/core/widget';

/** A browser has no widgets. Phones use show.ios.ts and show.android.ts. */
export function showOnWidgets(_words: WidgetWord[], _family: WidgetFamily | null, _now: Date): void {}
