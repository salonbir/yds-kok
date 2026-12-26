import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isRootOpen } from '@/core/access';
import { rootProgress, TEST_SIZE } from '@/core/session';
import type { Word } from '@/core/types';
import { useStore } from '@/data/store';
import { Bar, Button, Card, LearnedTick, RoundButton, Screen, Section, Txt } from '@/ui/components';
import { PremiumCard, useFreePart } from '@/ui/premium';
import { startTest } from '@/ui/start';
import { font, onDeep, useColors, useRootColor } from '@/ui/theme';
import { FamilyTree, TreeLegend } from '@/ui/tree';
import { WordRow } from '@/ui/word';

export default function RootScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const insets = useSafeAreaInsets();
  const color = useColors();
  const deep = useRootColor(key);
  const root = useStore((s) => s.roots.find((r) => r.key === key));
  const progress = useStore((s) => s.progress);
  const open = useStore((s) => isRootOpen(s.roots, s.premium, key));
  const free = useFreePart();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/roots'));
  if (!root) return <Screen><Txt>Bu kök bulunamadı.</Txt><Button label="Geri dön" onPress={back} /></Screen>;

  const { seen, learned, done } = rootProgress(root, progress);
  const branch = (word: Word, depth: number): { word: Word; depth: number }[] =>
    [{ word, depth }, ...root.words.filter((child) => child.parentKey === word.key).flatMap((child) => branch(child, depth + 1))];
  return (
    <Screen heroColor={deep} hero={(
      <View style={{ backgroundColor: deep, paddingTop: insets.top + 14, paddingBottom: 24, paddingHorizontal: 18, gap: 8 }}>
        <RoundButton icon="chevron-back" label="Geri" onPress={back} />
        <FamilyTree words={root.words} progress={progress} height={210} />
        <View style={{ alignItems: 'center' }}>
          <Txt accessibilityRole="header" style={{ fontFamily: font.word, textAlign: 'center', fontSize: root.form.length > 12 ? 31 : 40, lineHeight: root.form.length > 12 ? 44 : 56, color: onDeep.ink }}>{root.form}</Txt>
          <Txt variant="heading" style={{ color: onDeep.ink }}>{root.meaningTr}</Txt>
          <Txt variant="soft" style={{ color: onDeep.soft, textAlign: 'center', marginVertical: 8 }}>{root.origin}</Txt>
        </View>
        <TreeLegend />
      </View>
    )}>
      {seen > 0 ? <Button icon="flash" label={`Bu aileden ${Math.min(seen, TEST_SIZE)} soru çöz`} onPress={() => startTest('root', root.key)} /> : null}
      {open ? null : <PremiumCard title="Bu aile abonelikle açılır" text={`Aşağıda aileyi görebilirsin. Kelimelerin nasıl oluştuğu, cümleleri ve dersleri abonelikle açılır. Ücretsiz olarak ${free} açık.`} />}
      <Section title={`${root.words.length} kelimelik aile`} text="Türeyen kelimeler, türedikleri kelimenin altında. Ayrıntı için kelimeye dokun.">
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Txt variant="strong" style={{ flex: 1 }}>{done ? 'Bütün aileyi öğrendin' : `${learned} / ${root.words.length} kelime öğrendin`}</Txt>
            {done ? <LearnedTick /> : null}
          </View>
          <Bar value={learned / root.words.length} label="Öğrenilen kelimeler" />
          {done ? null : <Txt variant="soft">Bir kelimeyi farklı günlerde üç kez doğru bilince noktaları dolar ve yeşil tik alır. Hepsi tik alınca kök de tik alır.</Txt>}
        </Card>
        {root.words.filter((word) => !word.parentKey).map((word) => (
          <Card key={word.key} style={{ paddingVertical: 8 }}>
            {branch(word, 0).map((item) => <WordRow key={item.word.key} {...item} />)}
          </Card>
        ))}
      </Section>
      {root.lookalikes.length > 0 ? (
        <Section title="Bunlara aldanma" text="Benziyorlar ama bu kökten gelmiyorlar.">
          <Card style={{ gap: 12 }}>
            {root.lookalikes.map((item) => (
              <View key={item.word}>
                <Txt style={{ fontFamily: font.word, fontSize: 19, color: color.wrongInk }}>{item.word}</Txt>
                <Txt variant="soft">{item.reasonTr}</Txt>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}
