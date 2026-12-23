import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isLearned } from '@/core/grammar';
import { useStore } from '@/data/store';
import { Bar, Button, RoundButton, Screen, Txt } from '@/ui/components';
import { TopicRow } from '@/ui/grammar';
import { BRAND, onDeep } from '@/ui/theme';

export default function CategoryScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const insets = useSafeAreaInsets();
  const category = useStore((s) => s.grammar.find((c) => c.key === key));
  const mine = useStore((s) => s.myGrammar);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/grammar'));
  if (!category) return <Screen><Txt>Bu bölüm bulunamadı.</Txt><Button label="Geri dön" onPress={back} /></Screen>;

  const learned = category.topics.filter((topic) => isLearned(mine, topic)).length;
  return (
    <Screen heroColor={BRAND} hero={(
      <View style={{ backgroundColor: BRAND, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingTop: insets.top + 14, paddingBottom: 26, paddingHorizontal: 18, gap: 14 }}>
        <RoundButton icon="chevron-back" label="Geri" onPress={back} />
        <View style={{ gap: 4 }}>
          <Txt variant="title" accessibilityRole="header" style={{ color: onDeep.ink }}>{category.title}</Txt>
          <Txt style={{ color: onDeep.soft }}>{category.summaryTr}</Txt>
        </View>
        <Bar value={learned / category.topics.length} label="Öğrenilen konular" fill={onDeep.learned} track={onDeep.faint} />
        <Txt variant="strong" style={{ color: onDeep.ink }}>{learned} / {category.topics.length} konu öğrendin</Txt>
      </View>
    )}>
      {category.topics.map((topic) => <TopicRow key={topic.key} topic={topic} />)}
    </Screen>
  );
}
