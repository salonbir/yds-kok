import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { familyTree, TREE } from '@/core/tree';
import type { ProgressMap, Word } from '@/core/types';

import { Txt } from './components';
import { onDeep } from './theme';

const LEAF = 'M0 0 Q7 -9 19 0 Q7 9 0 0';
const ROOTS = ['M160 200 Q150 214 122 219', 'M160 200 Q158 216 148 228', 'M160 200 Q164 216 176 227', 'M160 200 Q172 213 200 218'];

/** The signature picture of the app: a family as a tree whose leaves gain colour as its words are learned. */
export function FamilyTree({ words, progress, height }: { words: Pick<Word, 'key' | 'parentKey'>[]; progress: ProgressMap; height: number }) {
  const tree = useMemo(() => familyTree(words), [words]);
  const colorOf = (key: string) => {
    const stage = progress[key]?.stage;
    return stage === 'learned' ? onDeep.learned : stage ? onDeep.seen : onDeep.faint;
  };
  const known = words.filter((word) => progress[word.key]).length;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Kelime ağacı: ${words.length} yaprağın ${known} tanesi renkli`} style={{ height, width: '100%' }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${TREE.width} ${TREE.height + 32}`}>
        {ROOTS.map((d) => <Path key={d} d={d} stroke={onDeep.seen} strokeWidth={3} strokeLinecap="round" fill="none" />)}
        {tree.branches.map((d) => <Path key={d} d={d} stroke="rgba(255,255,255,0.5)" strokeWidth={2.4} strokeLinecap="round" fill="none" />)}
        {tree.leaves.map((leaf) => (
          <Path key={leaf.wordKey} d={LEAF} fill={colorOf(leaf.wordKey)} transform={`translate(${leaf.x.toFixed(1)} ${leaf.y.toFixed(1)}) rotate(${leaf.angle.toFixed(0)})`} />
        ))}
      </Svg>
    </View>
  );
}

export function TreeLegend() {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16, rowGap: 4 }}>
      {([['Yeni', onDeep.faint], ['Çalışıyorsun', onDeep.seen], ['Öğrendin', onDeep.learned]] as const).map(([label, color]) => (
        <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Svg width={16} height={14} viewBox="0 -7 19 14"><Path d={LEAF} fill={color} /></Svg>
          <Txt variant="small" style={{ color: onDeep.soft }}>{label}</Txt>
        </View>
      ))}
    </View>
  );
}
