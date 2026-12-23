import { router } from 'expo-router';
import { useState } from 'react';

import { setGoal, useStore } from '@/data/store';
import { Button, Screen, Txt } from '@/ui/components';
import { ExamPicker } from '@/ui/goal';

export default function GoalScreen() {
  const [goal, change] = useState(useStore((s) => s.goal));
  if (!goal) return null;
  return (
    <Screen top={false} footer={<Button label="Kaydet" onPress={() => { setGoal(goal); router.back(); }} />}>
      <Txt variant="soft">Hazırlandığın sınavı seç. Değiştirince ilerlemen silinmez, yalnızca kalan gün ve önerilen tempo değişir.</Txt>
      <ExamPicker value={goal} onChange={change} />
    </Screen>
  );
}
