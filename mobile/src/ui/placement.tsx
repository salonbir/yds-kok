import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { answerPlacement, PLACEMENT_MAX, placementQuestion, startPlacement } from '@/core/placement';
import type { Level } from '@/core/types';
import { useStore } from '@/data/store';

import { Button, Choice, Screen, Txt } from './components';
import { buzz } from './feedback';
import { Prompt } from './steps';

const RESULT: Record<Level, string> = {
  A1: 'En temelden başlıyoruz. Her kökte önce kolay kelimeler gelecek.',
  A2: 'A2 kelimelerinden başlıyoruz.',
  B1: 'B1 kelimelerinden başlıyoruz. Daha kolay olanlar kaybolmadı, en sona kaldı.',
  B2: 'B2 kelimelerinden başlıyoruz. Daha kolay olanlar kaybolmadı, en sona kaldı.',
  C1: 'C1 kelimelerinden başlıyoruz. Daha kolay olanlar kaybolmadı, en sona kaldı.',
  C2: 'C2 kelimelerinden başlıyoruz. Daha kolay olanlar kaybolmadı, en sona kaldı.',
};

/** The level test. Nothing in it is saved except the level, which `onDone` gets. */
export function PlacementTest({ onDone, doneLabel, leave, top }: { onDone: (level: Level) => void; doneLabel: string; leave: ReactNode; top?: boolean }) {
  const roots = useStore((s) => s.roots);
  const [test, setTest] = useState(() => startPlacement(roots));
  const [picked, setPicked] = useState<string | null>(null);
  const [asked, setAsked] = useState(1);
  const question = placementQuestion(test);

  if (test.level !== null || !question) {
    const level = test.level ?? 'A1';
    return (
      <Screen top={top} footer={<Button label={doneLabel} onPress={() => onDone(level)} />}>
        <Txt variant="title" accessibilityRole="header">{level === 'A1' ? 'Baştan başlıyoruz' : `Başlangıç seviyen ${level}`}</Txt>
        <Txt variant="soft" style={{ fontSize: 17, lineHeight: 26 }}>{RESULT[level]}</Txt>
        <Txt variant="soft">Bu kısa bir ölçüm, sınav puanın değil. İstersen Profil sayfasından yeniden yapabilirsin.</Txt>
      </Screen>
    );
  }
  const give = (option: string | null) => {
    setTest(answerPlacement(test, option === question.answer));
    setPicked(null);
    setAsked(asked + 1);
  };
  return (
    <Screen top={top} footer={(
      <View style={{ gap: 10 }}>
        <Button label="Sonraki" disabled={picked === null} onPress={() => give(picked)} />
        <Button kind="secondary" label="Bilmiyorum" onPress={() => give(null)} />
      </View>
    )}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Txt variant="small">{asked}. soru, en çok {PLACEMENT_MAX}</Txt>
        {leave}
      </View>
      <Prompt question={question} />
      <View style={{ gap: 10 }}>
        {question.options.map((option) => (
          <Choice key={`${question.key}-${option}`} reading neutral label={option} selected={option === picked} onPress={() => { buzz.tap(); setPicked(option); }} />
        ))}
      </View>
    </Screen>
  );
}
