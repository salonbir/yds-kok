import Ionicons from '@expo/vector-icons/Ionicons';
import { createContext, use, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown, FadeInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { shuffle, type Slot } from '@/core/session';
import type { Question, Root, Word } from '@/core/types';
import { answerQuestion, nextStep, previousStep, useStore } from '@/data/store';

import { Button, Card, Choice, Lemma, Screen, SpeakButton, Txt } from './components';
import { buzz } from './feedback';
import { font, onDeep, useColors, useRootColor } from './theme';
import { WordBody, WordHero } from './word';

/** Which of the two open sessions the steps on screen belong to. */
export const SlotContext = createContext<Slot>('lesson');

// Reanimated skips this by itself when the phone is set to reduce motion.
const ENTER = FadeInRight.duration(220);

/** Root meanings too close to tell apart in a guess: "görmek" must not be wrong when the answer is "bakmak". */
const CLOSE = [['bakmak', 'görmek'], ['tutmak', 'korumak, saklamak', 'almak'], ['çekmek', 'germek, uzatmak'], ['gelmek', 'gitmek, ilerlemek', 'adım atmak, yürümek', 'hareket etmek'],
  ['göndermek', 'atmak'], ['kurmak, inşa etmek', 'yapmak']];

/** Guessing first, even wrongly, makes the meaning easier to remember. */
export function RootStep({ root, header }: { root: Root; header: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const deep = useRootColor(root.key);
  const slot = use(SlotContext);
  const [guess, setGuess] = useState<string | null>(null);
  const roots = useStore((s) => s.roots);
  // Wrong options are the meanings of other roots, each used once, so only one option is right.
  const options = useMemo(() => {
    const others = [...new Set(roots.map((other) => other.meaningTr))].filter((meaning) => meaning !== root.meaningTr && !CLOSE.some((group) => group.includes(meaning) && group.includes(root.meaningTr)));
    return shuffle([root.meaningTr, ...shuffle(others).slice(0, 3)]);
  }, [root, roots]);
  const samples = root.words.filter((word) => !word.parentKey).slice(0, 3);
  return (
    <Screen footer={guess ? <Button label="Aileyle tanış" onPress={() => nextStep(slot)} /> : null} heroColor={deep} hero={(
      <View style={{ backgroundColor: deep, paddingTop: insets.top + 14, paddingBottom: 24, paddingHorizontal: 18, gap: 14 }}>
        {header}
        <View style={{ alignItems: 'center' }}>
          <Txt variant="soft" style={{ color: onDeep.soft }}>Yeni kök</Txt>
          <Txt accessibilityRole="header" style={{ fontFamily: font.word, textAlign: 'center', fontSize: root.form.length > 12 ? 34 : 54, lineHeight: root.form.length > 12 ? 48 : 74, color: onDeep.ink }}>{root.form}</Txt>
          {guess ? <Txt variant="heading" style={{ color: onDeep.seen }}>{root.meaningTr}</Txt> : null}
          {guess ? <Txt variant="soft" style={{ textAlign: 'center', color: onDeep.soft, marginTop: 6 }}>{root.origin}</Txt> : null}
        </View>
      </View>
    )}>
      <Txt variant="heading">Bu kelimelerin ortak anlamı ne olabilir?</Txt>
      <Card style={{ gap: 6 }}>
        {samples.map((word) => (
          <View key={word.key} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12 }}>
            <Lemma word={word} size={21} />
            <Txt variant="soft">{word.meaningsTr[0]}</Txt>
          </View>
        ))}
      </Card>
      <View style={{ gap: 10 }}>
        {options.map((option) => (
          <Choice key={option} label={option} disabled={guess !== null} onPress={() => { buzz.tap(); setGuess(option); }}
            result={guess === null ? undefined : option === root.meaningTr ? 'right' : option === guess ? 'wrong' : undefined} />
        ))}
      </View>
      {guess ? null : <Txt variant="small" style={{ textAlign: 'center' }}>Bu bir tahmin, yanlış sayılmaz.</Txt>}
    </Screen>
  );
}

export function LearnStep({ word, rootKey, parent, header }: { word: Word; rootKey: string | undefined; parent?: Word; header: React.ReactNode }) {
  const deep = useRootColor(rootKey);
  const slot = use(SlotContext);
  return (
    <Screen footer={(
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ width: 62 }}><Button kind="secondary" icon="arrow-back" label="" hint="Önceki karta dön" onPress={() => previousStep(slot)} /></View>
        <View style={{ flex: 1 }}><Button label="Anladım, devam" onPress={() => nextStep(slot)} /></View>
      </View>
    )} heroColor={deep} hero={<WordHero word={word} rootKey={rootKey} bar={header} />}>
      <Animated.View entering={ENTER} style={{ gap: 14 }}>
        {parent ? <Txt variant="soft" style={{ textAlign: 'center' }}><Txt style={{ fontFamily: font.word }}>{parent.lemma}</Txt> kelimesinden türüyor.</Txt> : null}
        <WordBody word={word} />
      </Animated.View>
    </Screen>
  );
}

type Side = 'word' | 'meaning';

/** Either side can be touched first. */
export function MatchStep({ words, header }: { words: Word[]; header: React.ReactNode }) {
  const slot = use(SlotContext);
  const meanings = useMemo(() => shuffle(words), [words]);
  const [picked, setPicked] = useState<{ side: Side; key: string } | null>(null);
  const [miss, setMiss] = useState<{ side: Side; key: string } | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const choose = (side: Side, key: string) => {
    setMiss(null);
    if (!picked || picked.side === side) {
      buzz.tap();
      setPicked({ side, key });
    } else if (key === picked.key) {
      buzz.right();
      setDone([...done, key]);
      setPicked(null);
    } else {
      buzz.wrong();
      setMiss({ side, key });
    }
  };
  const column = (side: Side, items: Word[]) => (
    <View style={{ flex: 1, gap: 10 }}>
      {items.map((word) => (
        <Choice key={word.key} reading={side === 'word'} label={side === 'word' ? word.lemma : word.meaningsTr[0]} disabled={done.includes(word.key)}
          selected={picked?.side === side && picked.key === word.key}
          result={done.includes(word.key) ? 'right' : miss?.side === side && miss.key === word.key ? 'wrong' : undefined} onPress={() => choose(side, word.key)} />
      ))}
    </View>
  );
  return (
    <Screen footer={done.length === words.length ? <Button label="Sorulara geç" onPress={() => nextStep(slot)} />
      : <Button kind="secondary" icon="arrow-back" label="Kelimelere bir daha bak" onPress={() => previousStep(slot)} />}>
      {header}
      <View>
        <Txt variant="title">Eşleştir</Txt>
        <Txt variant="soft">Kelimeye ve anlamına sırayla dokun.</Txt>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {column('word', words)}
        {column('meaning', meanings)}
      </View>
    </Screen>
  );
}

export const Prompt = ({ question }: { question: Question }) => (
  <Card style={{ gap: 6 }}>
    <Txt variant="small">Boşluğa hangisi gelmeli?</Txt>
    <Txt variant="reading" accessibilityLanguage="en" style={{ fontSize: 20, lineHeight: 31 }}>{question.prompt}</Txt>
  </Card>
);

/** As in the exam: the choice can be changed until the next question, and nothing tells whether it was right. */
export function ExamStep({ word, question, last, header }: { word: Word; question: Question; last: boolean; header: React.ReactNode }) {
  const slot = use(SlotContext);
  const [picked, setPicked] = useState<string | null>(null);
  const shownAt = useRef<number | null>(null);
  const give = (option: string | null) => {
    answerQuestion(slot, word.key, question, option, shownAt.current);
    nextStep(slot);
  };
  return (
    <Screen footer={(
      <View style={{ gap: 10 }}>
        <Button label={last ? 'Denemeyi bitir' : 'Sonraki soru'} disabled={picked === null} onPress={() => give(picked)} />
        <Button kind="secondary" label="Bilmiyorum" onPress={() => give(null)} />
      </View>
    )}>
      <View onLayout={() => { shownAt.current ??= Date.now(); }}>{header}</View>
      <Animated.View entering={ENTER} style={{ gap: 16 }}>
        <Prompt question={question} />
        <View style={{ gap: 10 }}>
          {question.options.map((option) => (
            <Choice key={option} reading neutral label={option} selected={option === picked} onPress={() => { buzz.tap(); setPicked(option); }} />
          ))}
        </View>
      </Animated.View>
    </Screen>
  );
}

export function QuestionStep({ word, question, retry, header }: { word: Word; question: Question; retry?: boolean; header: React.ReactNode }) {
  const color = useColors();
  const slot = use(SlotContext);
  const answer = useStore((s) => s[slot]?.answer ?? null);
  const shownAt = useRef<number | null>(null);
  const answered = answer !== null;
  const isRight = answer?.selected === question.answer;
  const choose = (option: string) => {
    if (option === question.answer) buzz.right();
    else buzz.wrong();
    answerQuestion(slot, word.key, question, option, shownAt.current);
  };
  // The explanation sits with the button, so it is seen without scrolling on small phones.
  const result = (
    <Animated.View key="result" entering={FadeInDown.duration(220)} style={{ gap: 14, padding: 18, borderRadius: 24, backgroundColor: isRight ? color.right : color.wrong }}>
      <ScrollView style={{ maxHeight: 220 }} contentContainerStyle={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name={isRight ? 'checkmark-circle' : 'close-circle'} size={24} color={isRight ? color.green : color.wrongInk} />
          <Txt variant="heading" accessibilityLiveRegion="polite">{isRight ? 'Doğru' : `Doğru cevap: ${question.answer}`}</Txt>
        </View>
        <Txt>{question.explanationTr}</Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Txt style={{ flex: 1 }}><Txt style={{ fontFamily: font.word }}>{word.lemma}</Txt>: {word.meaningsTr.join('; ')}</Txt>
          <SpeakButton text={word.lemma} audio={word.audio} />
        </View>
      </ScrollView>
      <Button label="Devam" onPress={() => nextStep(slot)} />
    </Animated.View>
  );
  return (
    <Screen footer={answered ? result : null}>
      <View onLayout={() => { shownAt.current ??= Date.now(); }}>{header}</View>
      <Animated.View entering={ENTER} style={{ gap: 16 }}>
        {retry ? <Txt variant="strong">Bunu az önce kaçırdın, bir daha dene.</Txt> : null}
        <Prompt question={question} />
        <View style={{ gap: 10 }}>
          {question.options.map((option) => (
            <Choice key={option} reading label={option} disabled={answered}
              result={!answered ? undefined : option === question.answer ? 'right' : option === answer.selected ? 'wrong' : undefined}
              onPress={() => choose(option)} />
          ))}
        </View>
      </Animated.View>
    </Screen>
  );
}
