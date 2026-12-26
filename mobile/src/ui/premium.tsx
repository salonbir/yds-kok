import { router } from 'expo-router';
import { View } from 'react-native';

import { FREE_CATEGORIES, FREE_ROOTS } from '@/core/access';
import { useStore } from '@/data/store';

import { Button, Card, IconBadge, Txt } from './components';

export const openPremium = () => router.push('/premium');

/** "3 kök ve Zamanlar bölümü": what is free, always from the content itself. */
export function useFreePart(): string {
  const grammar = useStore((s) => s.grammar);
  return `${FREE_ROOTS} kök ve ${grammar.slice(0, FREE_CATEGORIES).map((category) => category.title).join(', ')} bölümü`;
}

/** Stands where closed content would be, and says what is behind it. */
export function PremiumCard({ title, text }: { title: string; text: string }) {
  return (
    <Card style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <IconBadge name="lock-closed" />
        <Txt variant="heading" accessibilityRole="header" style={{ flex: 1 }}>{title}</Txt>
      </View>
      <Txt variant="soft">{text}</Txt>
      <Button label="Aboneliğe bak" onPress={openPremium} />
    </Card>
  );
}
