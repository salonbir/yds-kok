import { router } from 'expo-router';
import { useState } from 'react';

import { setGoal, useStore } from '@/data/store';
import { Button, Screen } from '@/ui/components';
import { ExamPicker } from '@/ui/goal';

export default function GoalScreen() {
  const [goal, change] = useState(useStore((s) => s.goal));
  if (!goal) return null;
  return (
    <Screen top={false} footer={<Button label="Kaydet" onPress={() => { setGoal(goal); router.back(); }} />}>
      <ExamPicker value={goal} onChange={change} />
    </Screen>
  );
}
