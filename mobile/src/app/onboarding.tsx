import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { applyAnswer } from '@/core/progress';
import type { Goal, ProgressMap } from '@/core/types';
import { setGoal } from '@/data/store';
import { Button, Lemma, Screen, Txt } from '@/ui/components';
import { ExamPicker } from '@/ui/goal';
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
        <View style={{ backgroundColor: BRAND, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingTop: insets.top + 24, paddingBottom: 24, paddingHorizontal: 18, gap: 14 }}>
          <FamilyTree words={SAMPLE} progress={SAMPLE_PROGRESS} height={230} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 18 }}>
            {FAMILY.map((lemma) => <Lemma key={lemma} deep word={{ lemma, highlight: 'sist' }} size={26} />)}
          </View>
        </View>
      )}>
        <Txt variant="title">Bir kök öğren, bütün ailesini tanı.</Txt>
        <Txt variant="soft" style={{ fontSize: 17, lineHeight: 26 }}>“sist” durmak demek. Bunu bilince beş kelimeyi tek tek ezberlemen gerekmez. YDS ve YÖKDİL kelimelerini böyle, aile aile çalışacaksın.</Txt>
      </Screen>
    );
  }
  return (
    <Screen footer={(
      <View style={{ gap: 10 }}>
        <Button label="İlk dersi hazırla" disabled={!exam} onPress={() => { if (exam) setGoal(exam); }} />
        <Button label="Geri" kind="secondary" onPress={() => setPage(0)} />
      </View>
    )}>
      <Txt variant="title">Hangi sınava hazırlanıyorsun?</Txt>
      <Txt variant="soft">Kalan günü sayacağım. Günlük sınır yok: her gün istediğin kadar ders yap.</Txt>
      <ExamPicker value={exam} onChange={setExam} />
    </Screen>
  );
}
