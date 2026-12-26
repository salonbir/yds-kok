import { router } from 'expo-router';
import { Linking, View } from 'react-native';

import type { ReminderTime } from '@/core/reminder';
import { setReminder, useStore } from '@/data/store';
import { askPermission } from '@/reminders/phone';
import { Choice, Screen, Txt } from '@/ui/components';
import { confirmAction } from '@/ui/notify';
import { clock } from '@/ui/reminder';

const TIMES: { time: ReminderTime; name: string }[] = [
  { time: { hour: 8, minute: 0 }, name: 'Sabah' },
  { time: { hour: 12, minute: 30 }, name: 'Öğle arası' },
  { time: { hour: 18, minute: 30 }, name: 'İş ya da okul çıkışı' },
  { time: { hour: 21, minute: 0 }, name: 'Akşam' },
];

export default function ReminderScreen() {
  const now = useStore((s) => s.reminder);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  const pick = async (time: ReminderTime) => {
    if (await askPermission().catch(() => false)) {
      setReminder(time);
      leave();
    } else {
      confirmAction('Bildirim izni kapalı', 'Hatırlatma için telefonunun ayarlarından Kök’e bildirim izni ver, sonra saati yeniden seç.', 'Ayarları aç', () => void Linking.openSettings());
    }
  };
  return (
    <Screen top={false}>
      <Txt variant="soft">Günde bir kez, seçtiğin saatte hatırlatırım. O gün çalıştıysan rahatsız etmem.</Txt>
      <View style={{ gap: 10 }}>
        {TIMES.map(({ time, name }) => (
          <Choice key={name} label={clock(time)} detail={name} selected={now?.hour === time.hour && now.minute === time.minute} onPress={() => void pick(time)} />
        ))}
        <Choice label="Hatırlatma istemiyorum" selected={now === null} onPress={() => { setReminder(null); leave(); }} />
      </View>
    </Screen>
  );
}
