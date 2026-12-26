import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { parseFormation } from '@/core/formation';
import { isWordOpen } from '@/core/access';
import type { Root, Word } from '@/core/types';
import { useStore } from '@/data/store';

import { Card, Lemma, LearnedTick, POS, SpeakButton, StageDots, Txt } from './components';
import { font, onDeep, useColors, useRootColor } from './theme';

/** The coloured top of the word page and of a lesson's word card. */
export function WordHero({ word, rootKey, bar }: { word: Word; rootKey: string | undefined; bar: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const deep = useRootColor(rootKey);
  return (
    <View style={{ backgroundColor: deep, paddingTop: insets.top + 14, paddingBottom: 28, paddingHorizontal: 18, gap: 20 }}>
      {bar}
      <View style={{ alignItems: 'center', gap: 8 }}>
        {/* Long words get smaller letters instead of breaking in the middle. */}
        <Lemma word={word} deep size={word.lemma.length > 13 ? 32 : 42} />
        <Txt style={{ color: onDeep.soft }}>{POS[word.partOfSpeech]} · {word.level} seviyesi</Txt>
        <View style={{ marginTop: 8 }}><SpeakButton big text={word.lemma} audio={word.audio} /></View>
      </View>
    </View>
  );
}

export function WordBody({ word }: { word: Word }) {
  const color = useColors();
  const { parts, note } = parseFormation(word.formationTr);
  return (
    <>
      <Card style={{ gap: 4 }}>
        <Txt variant="small">Anlamı</Txt>
        <Txt style={{ fontFamily: font.title, fontSize: 24, lineHeight: 31 }}>{word.meaningsTr[0]}</Txt>
        {word.meaningsTr.length > 1 ? <Txt variant="soft">{word.meaningsTr.slice(1).join(', ')}</Txt> : null}
      </Card>
      <Card style={{ gap: 12 }}>
        <Txt variant="small">Nasıl oluşmuş?</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          {parts.map((part, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {i > 0 ? <Txt variant="heading" style={{ color: color.soft }}>+</Txt> : null}
              <View style={{ alignItems: 'center', backgroundColor: color.sunk, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8 }}>
                <Txt style={{ fontFamily: font.word, fontSize: 19 }}>{part.text}</Txt>
                {part.meaning ? <Txt variant="small">{part.meaning}</Txt> : null}
              </View>
            </View>
          ))}
        </View>
        {note ? <Txt variant="soft">{note}</Txt> : null}
        {word.literalTr ? <Txt variant="soft">Kelimesi kelimesine: {word.literalTr}</Txt> : null}
      </Card>
      <Card style={{ gap: 18 }}>
        <Txt variant="small">Cümle içinde</Txt>
        {word.examples.map((example) => (
          <View key={example.en} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="reading" accessibilityLanguage="en">{example.en}</Txt>
              <Txt variant="soft">{example.tr}</Txt>
            </View>
            <SpeakButton text={example.en} audio={example.audio} />
          </View>
        ))}
      </Card>
    </>
  );
}

export const openWord = (word: Word) => router.push({ pathname: '/word/[key]', params: { key: word.key } });

/** A word in a list. `depth` shows how many steps it is away from the first word of its branch. */
export function WordRow({ word, depth = 0, note }: { word: Word; depth?: number; note?: string }) {
  const color = useColors();
  const stage = useStore((s) => s.progress[word.key]?.stage);
  const open = useStore((s) => isWordOpen(s.roots, s.premium, s.progress, word.key));
  return (
    <Pressable accessibilityRole="link" onPress={() => openWord(word)}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8, paddingLeft: depth * 18, opacity: pressed ? 0.6 : 1 })}>
      {depth > 0 ? <Ionicons name="return-down-forward" size={18} color={color.soft} /> : null}
      <View style={{ flex: 1 }}>
        <Lemma word={word} size={20} />
        <Txt variant="soft" numberOfLines={1}>{word.level} · {word.meaningsTr[0]}</Txt>
      </View>
      {!open ? <Ionicons name="lock-closed" size={18} color={color.soft} accessibilityLabel="Abonelikle açılır" /> : note ? <Txt variant="small">{note}</Txt> : stage === 'learned' ? <LearnedTick /> : <StageDots stage={stage} />}
      <Ionicons name="chevron-forward" size={18} color={color.soft} />
    </Pressable>
  );
}

/** The root on its own colour, used wherever a family is named. */
export function RootTile({ root, size = 20 }: { root: Pick<Root, 'key' | 'form'>; size?: number }) {
  const deep = useRootColor(root.key);
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: deep, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 6 }}>
      <Txt style={{ fontFamily: font.word, fontSize: size, lineHeight: size * 1.4, color: onDeep.ink }}>{root.form}</Txt>
    </View>
  );
}
