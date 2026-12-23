import type { GrammarCategory } from '@/core/grammar';
import type { Root } from '@/core/types';

import grammar from './grammar.json';
import roots from './roots.json';

// What is inside the app itself. The files are written by the export-app command of the backend.
export const ROOTS = roots as unknown as Root[];
export const GRAMMAR = grammar as unknown as GrammarCategory[];
