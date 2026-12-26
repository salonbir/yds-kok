import { Stack, useLocalSearchParams } from 'expo-router';
import { Linking } from 'react-native';

import { APPLE_TERMS, PRIVACY, SUPPORT_EMAIL, TERMS } from '@/content/legal';
import { Button, Card, Screen, Txt } from '@/ui/components';
import { openMail } from '@/ui/mail';

export default function LegalScreen() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const text = page === 'kosullar' ? TERMS : PRIVACY;
  return (
    <Screen top={false}>
      <Stack.Screen options={{ title: text.title }} />
      <Txt variant="soft">Son güncelleme: {text.updated}</Txt>
      {text.parts.map((part) => (
        <Card key={part.title} style={{ gap: 6 }}>
          <Txt variant="heading" accessibilityRole="header">{part.title}</Txt>
          <Txt variant="soft">{part.text}</Txt>
        </Card>
      ))}
      {text === TERMS ? <Button kind="secondary" label="Apple’ın koşullarını aç" onPress={() => void Linking.openURL(APPLE_TERMS)} /> : null}
      {SUPPORT_EMAIL ? <Button kind="secondary" label="Bize yaz" onPress={openMail} /> : null}
    </Screen>
  );
}
