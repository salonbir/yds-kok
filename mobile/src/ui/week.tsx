import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

import { dayKey, type Days } from '@/core/days';

import { Txt } from './components';
import { font, useColors } from './theme';

const NAMES = ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'];
const lastDays = (now: Date) => Array.from({ length: 7 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i, 12));

/** Which of the last seven days had any work. */
export function WeekDots({ days, now }: { days: Days; now: Date }) {
  const color = useColors();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {lastDays(now).map((date) => {
        const done = (days[dayKey(date)]?.answers ?? 0) > 0;
        const today = dayKey(date) === dayKey(now);
        return (
          <View key={dayKey(date)} accessible accessibilityLabel={`${NAMES[date.getDay()]}: ${done ? 'çalıştın' : 'çalışmadın'}`} style={{ alignItems: 'center', gap: 6 }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? color.green : color.card, borderWidth: today && !done ? 2 : 0, borderColor: color.green }}>
              {done ? <Ionicons name="checkmark" size={20} color={color.onGreen} /> : null}
            </View>
            <Txt variant="small" style={today && { color: color.ink, fontFamily: font.strong }}>{today ? 'Bugün' : NAMES[date.getDay()]}</Txt>
          </View>
        );
      })}
    </View>
  );
}

/** How many questions were answered on each of the last seven days. */
export function WeekBars({ days, now }: { days: Days; now: Date }) {
  const color = useColors();
  const week = lastDays(now).map((date) => ({ date, answers: days[dayKey(date)]?.answers ?? 0 }));
  const most = Math.max(...week.map((day) => day.answers), 1);
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 8 }}>
      {week.map(({ date, answers }) => (
        <View key={dayKey(date)} accessible accessibilityLabel={`${NAMES[date.getDay()]}: ${answers} soru`} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
          <Txt variant="small" style={{ color: color.ink, fontFamily: font.strong }}>{answers || ' '}</Txt>
          <View style={{ width: '100%', maxWidth: 34, height: answers ? 14 + 76 * (answers / most) : 6, borderRadius: 8, backgroundColor: answers ? color.green : color.line }} />
          <Txt variant="small">{NAMES[date.getDay()]}</Txt>
        </View>
      ))}
    </View>
  );
}
