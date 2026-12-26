import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { applyAnswer } from '@/core/progress';
import type { Goal, Level, ProgressMap } from '@/core/types';
import { setGoal, setLevel } from '@/data/store';
import { Button, Lemma, Screen, Txt } from '@/ui/components';
import { ExamPicker } from '@/ui/goal';
import { PlacementTest } from '@/ui/placement';
import { BRAND } from '@/ui/theme';
import { FamilyTree } from '@/ui/tree';

const FAMILY = ['assist', 'insist', 'consist', 'persist', 'resist'];
// A picture of what the tree looks like after a while; it is not anybody's progress.
const SAMPLE = FAMILY.flatMap((key) => [{ key, parentKey: null }, { key: `${key}-1`, parentKey: key }, { key: `${key}-2`, parentKey: key }]);
const SAMPLE_PROGRESS: ProgressMap = Object.fromEntries(SAMPLE.filter((_, i) => i % 3 !== 2).map(({ key }) => {
  const seen = applyAnswer(undefined, { wordKey: key, isCorrect: true, answeredAt: '2027-01-01T00:00:00Z' });
  return [key, key.length % 2 === 0 ? { ...seen, stage: 'learned' as const } : seen];
}));

export default function Onboarding() {
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState(0);
  const [exam, setExam] = useState<Goal | null>(null);

  if (page === 0) {
    return (
      <Screen footer={<Button label="Başlayalım" onPress={() => setPage(1)} />} heroColor={BRAND} hero={(
        <View style={{ backgroundColor: BRAND, paddingTop: insets.top + 24, paddingBottom: 24, paddingHorizontal: 18, gap: 14 }}>
          <FamilyTree words={SAMPLE} progress={SAMPLE_PROGRESS} height={230} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 18, rowGap: 8 }}>
            {FAMILY.map((lemma) => <Lemma key={lemma} deep word={{ lemma, highlight: 'sist' }} size={26} />)}
          </View>
        </View>
      )}>
        <Txt variant="title">Bir kök öğren, bütün ailesini tanı.</Txt>
        <Txt variant="soft" style={{ fontSize: 17, lineHeight: 26 }}>“sist” durmak demek. Bunu bilince beş kelimeyi tek tek ezberlemen gerekmez. YDS ve YÖKDİL kelimelerini böyle, aile aile çalışacaksın.</Txt>
      </Screen>
    );
  }
  // The goal is set last: it closes these pages.
  const start = (level: Level) => {
    if (!exam) return;
    setLevel(level);
    setGoal(exam);
  };
  if (page === 3) return <PlacementTest leave={null} doneLabel="İlk dersi hazırla" onDone={start} />;
  if (page === 2) {
    return (
      <Screen footer={(
        <View style={{ gap: 10 }}>
          <Button label="Seviyemi ölç" onPress={() => setPage(3)} />
          <Button label="En baştan başla" kind="secondary" onPress={() => start('A1')} />
        </View>
      )}>
        <Txt variant="title">Nereden başlayalım?</Txt>
        <Txt variant="soft" style={{ fontSize: 17, lineHeight: 26 }}>En çok 12 soruyla seviyeni bulayım. Zaten bildiğin kolay kelimelerle vakit kaybetme.</Txt>
        <Txt variant="soft">İngilizceye yeni başlıyorsan ölçmeden, en baştan başlayabilirsin.</Txt>
      </Screen>
    );
  }
  return (
    <Screen footer={(
      <View style={{ gap: 10 }}>
        <Button label="Devam" disabled={!exam} onPress={() => setPage(2)} />
        <Button label="Geri" kind="secondary" onPress={() => setPage(0)} />
      </View>
    )}>
      <Txt variant="title">Hangi sınava hazırlanıyorsun?</Txt>
      <Txt variant="soft">Kalan günü sayacağım. Günlük sınır yok: her gün istediğin kadar ders yap.</Txt>
      <ExamPicker value={exam} onChange={setExam} />
    </Screen>
  );
}
