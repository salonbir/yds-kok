import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { dayKey, daysUntil } from '@/core/days';
import { allWords } from '@/core/session';
import { useStore } from '@/data/store';
import { Button, Card, RoundButton, Screen, Section, STAGE, StageDots, Txt } from '@/ui/components';
import { useRootColor } from '@/ui/theme';
import { WordBody, WordHero, WordRow } from '@/ui/word';

export default function WordScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const roots = useStore((s) => s.roots);
  const state = useStore((s) => s.progress[key]);
  const [today] = useState(() => new Date());
  const back = () => (router.canGoBack() ? router.back() : router.replace('/roots'));
  const root = roots.find((r) => r.words.some((word) => word.key === key));
  const word = allWords(roots).find((w) => w.key === key);
  const deep = useRootColor(root?.key);
  if (!root || !word) return <Screen><Txt>Bu kelime bulunamadı.</Txt><Button label="Geri dön" onPress={back} /></Screen>;

  const parent = root.words.find((w) => w.key === word.parentKey);
  const children = root.words.filter((w) => w.parentKey === word.key);
  const days = state ? daysUntil(dayKey(new Date(state.dueAt)), today) : 0;
  return (
    <Screen heroColor={deep} hero={<WordHero word={word} rootKey={root.key} bar={<RoundButton icon="chevron-back" label="Geri" onPress={back} />} />}>
      <WordBody word={word} />
      {state ? (
        <Card style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <StageDots stage={state.stage} />
            <Txt variant="strong">{STAGE[state.stage]}</Txt>
          </View>
          <Txt variant="soft">{state.correctCount} doğru, {state.wrongCount} yanlış cevap verdin. {days <= 0 ? 'Bir sonraki dersinde tekrar sorulacak.' : days === 1 ? 'Yarın tekrar sorulacak.' : `${days} gün sonra tekrar sorulacak.`}</Txt>
        </Card>
      ) : null}
      {parent || children.length > 0 ? (
        <Section title="Yakın akrabaları">
          <Card style={{ paddingVertical: 8 }}>
            {[...(parent ? [parent] : []), ...children].map((relative) => <WordRow key={relative.key} word={relative} />)}
          </Card>
        </Section>
      ) : null}
      <Button kind="secondary" label={`${root.form} ailesinin tamamı`} onPress={() => router.push({ pathname: '/root/[key]', params: { key: root.key } })} />
    </Screen>
  );
}
