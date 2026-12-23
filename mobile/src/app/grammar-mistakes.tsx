import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { grammarMistakes, type GrammarMistake } from '@/core/grammar';
import { getState, useStore } from '@/data/store';
import { Button, Card, Screen, Txt } from '@/ui/components';
import { GrammarQuestionView, openTopic } from '@/ui/grammar';
import { useColors } from '@/ui/theme';

const ROUND = 10;
const waiting = (seen: string[]): GrammarMistake[] =>
  grammarMistakes(getState().grammar, getState().myGrammar).filter(({ question }) => !seen.includes(question.key));

export default function GrammarMistakes() {
  // The round stays as it was at the start: a question must not vanish the moment it is answered.
  const [round, setRound] = useState(() => waiting([]).slice(0, ROUND));
  const [seen, setSeen] = useState<string[]>([]);
  const next = () => {
    const before = [...seen, ...round.map(({ question }) => question.key)];
    setSeen(before);
    setRound(waiting(before).slice(0, ROUND));
  };
  return <Round key={seen.length} round={round} seen={seen} onNext={next} />;
}

function Round({ round, seen, onNext }: { round: GrammarMistake[]; seen: string[]; onNext: () => void }) {
  const color = useColors();
  const [results, setResults] = useState<boolean[]>([]);
  const mine = useStore((s) => s.myGrammar);
  const right = results.filter(Boolean).length;
  const closed = round.filter(({ question }) => !mine.results[question.key]?.mistakeAt).length;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/test'));

  if (round.length === 0) {
    return (
      <Screen top={false}>
        <Txt variant="soft">Düzeltilecek gramer yanlışın yok.</Txt>
        <Button label="Test sayfasına dön" onPress={back} />
      </Screen>
    );
  }
  const finished = results.length === round.length;
  const more = finished ? waiting([...seen, ...round.map(({ question }) => question.key)]).length : 0;
  return (
    <Screen top={false}>
      <Txt variant="soft">Daha önce bilemediğin sorular. Takıldığında sorunun altından konusunu aç.</Txt>
      {round.map(({ question, topic }, i) => (
        <View key={question.key} style={{ gap: 4 }}>
          <GrammarQuestionView question={question} number={i + 1} onAnswer={(isCorrect) => setResults((before) => [...before, isCorrect])} />
          <Pressable accessibilityRole="link" onPress={() => openTopic(topic)} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, opacity: pressed ? 0.6 : 1 })}>
            <Txt variant="strong" style={{ color: color.link }}>Konuyu aç: {topic.title}</Txt>
          </Pressable>
        </View>
      ))}
      {finished ? (
        <Card style={{ gap: 12 }}>
          <Txt variant="heading">{round.length} sorunun {right} tanesini bildin</Txt>
          <Txt variant="soft">
            {closed > 0 ? `${closed} yanlışın kapandı. ` : ''}
            {closed < round.length ? 'Kalanlar listede duruyor; ertesi gün de bilirsen çıkar.' : ''}
          </Txt>
          {more > 0 ? <Button icon="play" label={`Kalan ${more} soruya geç`} onPress={onNext} /> : null}
          <Button kind={more > 0 ? 'secondary' : 'primary'} label="Bitir" onPress={back} />
        </Card>
      ) : null}
    </Screen>
  );
}
