import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { IconName } from '@/ui/components';
import { font, useColors } from '@/ui/theme';

const icon = (on: IconName, off: IconName) =>
  function TabIcon({ focused }: { focused: boolean }) {
    const color = useColors();
    return <Ionicons name={focused ? on : off} size={25} color={focused ? color.green : color.soft} />;
  };

export default function TabsLayout() {
  const color = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarLabelStyle: { fontSize: 12, fontFamily: font.strong }, tabBarActiveTintColor: color.green, tabBarInactiveTintColor: color.soft, tabBarStyle: { height: 64 + insets.bottom, paddingTop: 6, backgroundColor: color.card, borderTopWidth: 0 } }}>
      <Tabs.Screen name="index" options={{ title: 'Bugün', tabBarIcon: icon('leaf', 'leaf-outline') }} />
      <Tabs.Screen name="roots" options={{ title: 'Kökler', tabBarIcon: icon('library', 'library-outline') }} />
      <Tabs.Screen name="grammar" options={{ title: 'Gramer', tabBarIcon: icon('book', 'book-outline') }} />
      <Tabs.Screen name="test" options={{ title: 'Test', tabBarIcon: icon('flash', 'flash-outline') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil', tabBarIcon: icon('person', 'person-outline') }} />
    </Tabs>
  );
}
