import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isTopicOpen } from '@/core/access';
import { isLearned, nextTopic, topicScore, type GrammarTopic } from '@/core/grammar';
import { markTopic, useStore } from '@/data/store';
import { Button, Card, LearnedTick, RoundButton, Screen, Section, Txt } from '@/ui/components';
import { GrammarCardView, GrammarQuestionView } from '@/ui/grammar';
import { PremiumCard, useFreePart } from '@/ui/premium';
import { stopSpeaking } from '@/ui/sound';
import { BRAND, onDeep } from '@/ui/theme';

const back = () => (router.canGoBack() ? router.back() : router.replace('/grammar'));

export default function TopicScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const topic = useStore((s) => s.grammar.flatMap((c) => c.topics).find((t) => t.key === key));
  if (!topic) return <Screen><Txt>Bu konu bulunamadı.</Txt><Button label="Geri dön" onPress={back} /></Screen>;
  // The key gives the next topic a fresh page: at the top, with unanswered questions.
  return <Topic key={topic.key} topic={topic} />;
}

function Topic({ topic }: { topic: GrammarTopic }) {
  const insets = useSafeAreaInsets();
  const grammar = useStore((s) => s.grammar);
  const mine = useStore((s) => s.myGrammar);
  const open = useStore((s) => isTopicOpen(s.grammar, s.premium, topic.key));
  const free = useFreePart();
  const [results, setResults] = useState<boolean[]>([]);
  useEffect(() => stopSpeaking, []);

  const category = grammar.find((c) => c.topics.includes(topic));
  const learned = isLearned(mine, topic);
  const next = nextTopic(grammar, mine, topic.key);
  const right = results.filter(Boolean).length;
  const { answered, right: rightNow, mistakes } = topicScore(mine, topic);
  const finished = results.length === topic.questions.length;
  const hero = (
      <View style={{ backgroundColor: BRAND, paddingTop: insets.top + 14, paddingBottom: 26, paddingHorizontal: 18, gap: 14 }}>
        <RoundButton icon="chevron-back" label="Geri" onPress={back} />
        <View style={{ gap: 4 }}>
          {category ? <Txt variant="strong" style={{ color: onDeep.soft }}>{category.title}</Txt> : null}
          <Txt variant="title" accessibilityRole="header" style={{ color: onDeep.ink }}>{topic.title}</Txt>
          <Txt style={{ color: onDeep.soft }}>{topic.summaryTr}</Txt>
        </View>
      </View>
  );
  if (!open) {
    return (
      <Screen heroColor={BRAND} hero={hero}>
        <PremiumCard title="Bu konu abonelikle açılır" text={`İçinde ${topic.cards.length} kart ve ${topic.questions.length} soru var. Ücretsiz olarak ${free} açık.`} />
      </Screen>
    );
  }
  return (
    <Screen heroColor={BRAND} hero={hero}>
      {topic.cards.map((card, i) => <GrammarCardView key={card.key} card={card} number={i + 1} total={topic.cards.length} />)}
      <Section title="Kendini dene" text={answered > 0 ? `Son durumun: ${answered} soruda ${rightNow} doğru. İstersen yeniden çöz.` : 'Cevabı ve nedenini hemen görürsün.'}>
        {topic.questions.map((question, i) => (
          <GrammarQuestionView key={question.key} question={question} number={i + 1} onAnswer={(isCorrect) => setResults((before) => [...before, isCorrect])} />
        ))}
      </Section>
      <Card style={{ gap: 12, marginTop: 6 }}>
        {learned ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <LearnedTick size={28} />
              <Txt variant="heading" style={{ flex: 1 }}>Bu konuyu öğrendin</Txt>
            </View>
            {mistakes > 0 ? <Txt variant="soft">Ama {mistakes} soruyu bilememiştin. Kartlara bir daha bak; bu sorular Test sayfasında seni bekliyor.</Txt> : null}
            {next ? <Button icon="arrow-forward" label={`Sıradaki: ${next.title}`} onPress={() => router.replace({ pathname: '/topic/[key]', params: { key: next.key } })} /> : null}
            <Button kind="secondary" label="Tiki kaldır, tekrar bakacağım" onPress={() => markTopic(topic.key, false)} />
          </>
        ) : (
          <>
            <Txt variant="heading">{finished ? `${topic.questions.length} sorunun ${right} tanesini bildin` : 'Konu oturdu mu?'}</Txt>
            <Txt variant="soft">{finished && right < topic.questions.length ? 'Bilemediklerin Test sayfasında birikir. Kartlara bir daha bak, hazır olunca tiki koy.' : 'Kartları anladıysan yeşil tiki koy. İstediğin zaman geri dönebilirsin.'}</Txt>
            <Button icon="checkmark" label="Öğrendim" onPress={() => markTopic(topic.key, true)} />
          </>
        )}
      </Card>
    </Screen>
  );
}
