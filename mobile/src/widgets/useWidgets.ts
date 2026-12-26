import { useEffect } from 'react';

import { widgetFamily, widgetWords } from '@/core/widget';
import { useSource, useStore } from '@/data/store';
import { rootColor } from '@/ui/theme';

import { showOnWidgets } from './show';

/** Several things change at once after an answer; the widgets are redrawn once for all of them. */
const WAIT = 600;

/** Keeps the widgets equal to what the user has learned. After "delete my data" they become empty too. */
export function useWidgets(): void {
  const hasGoal = useStore((s) => s.goal !== null);
  const roots = useStore((s) => s.roots);
  const progress = useStore((s) => s.progress);
  const source = useSource();
  useEffect(() => {
    const timer = setTimeout(() => {
      const now = new Date();
      const shown = hasGoal ? roots : [];
      const from = hasGoal ? source : { ...source, roots: [] };
      const colorOf = (key: string) => rootColor(roots, key);
      try {
        showOnWidgets(widgetWords(shown, progress, now, colorOf, from), widgetFamily(shown, progress, now, colorOf, from), now);
      } catch (error) {
        // A widget is an extra; a problem with it must never stop a lesson.
        console.warn('Widgets failed:', error);
      }
    }, WAIT);
    return () => clearTimeout(timer);
  }, [hasGoal, roots, progress, source]);
}
