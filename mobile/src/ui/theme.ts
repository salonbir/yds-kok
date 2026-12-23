import { useColorScheme } from 'react-native';

import type { Root } from '@/core/types';
import { useStore } from '@/data/store';

const light = {
  page: '#EDF2EE',
  card: '#FFFFFF',
  sunk: '#F2F6F3',
  ink: '#13211A',
  soft: '#526158',
  line: '#D3DDD6',
  green: '#0B6B4F',
  onGreen: '#FFFFFF',
  link: '#07503B',
  mark: '#FFCF99',
  onMark: '#13211A',
  right: '#DAF1E3',
  wrong: '#FCE2DD',
  wrongInk: '#9C2B1C',
  flame: '#B24A00',
  flameBack: '#FFE8D1',
};
export type Colors = typeof light;

const dark: Colors = {
  page: '#0D1411',
  card: '#18221D',
  sunk: '#212E27',
  ink: '#E8F0EB',
  soft: '#A6B7AD',
  line: '#33443B',
  green: '#5BC59C',
  onGreen: '#06251A',
  link: '#8AD9B9',
  mark: '#F0B77C',
  onMark: '#13211A',
  right: '#163A2B',
  wrong: '#472019',
  wrongInk: '#FFA596',
  flame: '#FFB26B',
  flameBack: '#3E2A17',
};

export const useColors = (): Colors => (useColorScheme() === 'dark' ? dark : light);

/** Colours on the deep panels. The panels, and so these, are the same in both themes. */
export const onDeep = { ink: '#FFFFFF', soft: 'rgba(255,255,255,0.82)', faint: 'rgba(255,255,255,0.26)', seen: '#FFCF99', learned: '#C2F284' } as const;
export const BRAND = '#0B5D46';

/** Every root family has its own colour, so a word can be recognised by its family everywhere in the app. */
const ROOT_COLORS = [BRAND, '#8A3A1D', '#22497F', '#6E2C5E', '#5B5414', '#0F5B6B', '#8E2747', '#4A3F92', '#3D5E1E', '#7A4312',
  '#1F5F8B', '#9C2F2F', '#2E6B4F', '#7B3F8C', '#5A4632', '#2B5AA8', '#A03A6B', '#00646A', '#4F5B66', '#5C4BB0',
  '#7F3A12', '#1D4E89', '#7A2E5D', '#3B6420', '#6A3FA0', '#126457', '#8A2F3E', '#3F4C7A', '#6B5210', '#8C3370'];
export const rootColor = (roots: Pick<Root, 'key'>[], rootKey: string | undefined): string =>
  ROOT_COLORS[Math.max(0, roots.findIndex((root) => root.key === rootKey)) % ROOT_COLORS.length];
export const useRootColor = (rootKey: string | undefined): string => useStore((s) => rootColor(s.roots, rootKey));

/** Builds a style sheet for each theme once and returns a hook that gives the current one. */
export function themed<T>(make: (color: Colors) => T): () => T {
  const sheets = { light: make(light), dark: make(dark) };
  return function useThemed() {
    return useColorScheme() === 'dark' ? sheets.dark : sheets.light;
  };
}

/** Literata, a book typeface, is only for English words; everything the app itself says is in Figtree. */
export const font = {
  text: 'Figtree_500Medium', strong: 'Figtree_700Bold', title: 'Figtree_800ExtraBold',
  word: 'Literata_600SemiBold', reading: 'Literata_400Regular',
} as const;
