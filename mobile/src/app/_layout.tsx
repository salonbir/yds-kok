import { Figtree_500Medium, Figtree_700Bold, Figtree_800ExtraBold } from '@expo-google-fonts/figtree';
import { Literata_400Regular, Literata_600SemiBold, useFonts } from '@expo-google-fonts/literata';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, View } from 'react-native';

import { checkPremium, startPremium } from '@/data/premium';
import { refreshContent, sync, useStore } from '@/data/store';
import { useReminders } from '@/reminders/useReminders';
import { Button, Txt } from '@/ui/components';
import { DialogHost } from '@/ui/dialog';
import { font, useColors } from '@/ui/theme';
import { useWidgets } from '@/widgets/useWidgets';

void SplashScreen.preventAutoHideAsync();
const RETRY = 30_000;

/** If a page breaks, the user gets a way on instead of a blank or technical screen. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const color = useColors();
  useEffect(() => {
    console.error(error);
    void SplashScreen.hideAsync();
  }, [error]);
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: color.page }}>
      <Txt variant="title">Bu sayfa açılamadı</Txt>
      <Txt variant="soft">Cevapların kayıtlı, bir şey kaybetmedin. Yeniden dene; düzelmezse uygulamayı kapatıp aç.</Txt>
      <Button label="Yeniden dene" onPress={() => void retry()} />
    </View>
  );
}

export default function Layout() {
  const color = useColors();
  const [fontsLoaded, fontError] = useFonts({ ...Ionicons.font, Figtree_500Medium, Figtree_700Bold, Figtree_800ExtraBold, Literata_400Regular, Literata_600SemiBold });
  const hasGoal = useStore((s) => s.goal !== null);
  const failed = useStore((s) => s.sync === 'failed');
  const ready = fontsLoaded || fontError !== null;
  useWidgets();
  useReminders();

  useEffect(() => {
    void refreshContent();
    sync();
    startPremium();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      sync();
      checkPremium();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!failed) return;
    const timer = setInterval(sync, RETRY);
    return () => clearInterval(timer);
  }, [failed]);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.page }, headerTitleStyle: { color: color.ink, fontFamily: font.strong }, headerStyle: { backgroundColor: color.page }, headerShadowVisible: false }}>
        <Stack.Protected guard={hasGoal}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="lesson" options={{ gestureEnabled: false }} />
          <Stack.Screen name="exercise" options={{ gestureEnabled: false }} />
          <Stack.Screen name="goal" options={{ headerShown: true, title: 'Hedefim', headerBackTitle: 'Geri', headerTintColor: color.link }} />
          <Stack.Screen name="root/[key]" />
          <Stack.Screen name="word/[key]" />
          <Stack.Screen name="grammar/[key]" />
          <Stack.Screen name="topic/[key]" />
          <Stack.Screen name="grammar-mistakes" options={{ headerShown: true, title: 'Gramer yanlışlarım', headerBackTitle: 'Geri', headerTintColor: color.link }} />
          <Stack.Screen name="notes" options={{ headerShown: true, title: 'Notlarım', headerBackTitle: 'Geri', headerTintColor: color.link }} />
          <Stack.Screen name="premium" />
          <Stack.Screen name="reminder" options={{ headerShown: true, title: 'Hatırlatma', headerBackTitle: 'Geri', headerTintColor: color.link }} />
          <Stack.Screen name="placement" options={{ headerShown: true, title: 'Seviye testi', headerBackTitle: 'Geri', headerTintColor: color.link }} />
          <Stack.Screen name="legal/[page]" options={{ headerShown: true, title: '', headerBackTitle: 'Geri', headerTintColor: color.link }} />
          <Stack.Screen name="widget" options={{ headerShown: true, title: 'Ekranında kelime', headerBackTitle: 'Geri', headerTintColor: color.link }} />
        </Stack.Protected>
        <Stack.Protected guard={!hasGoal}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
      </Stack>
      <DialogHost />
    </>
  );
}
