import { View } from 'react-native';

import { daysUntil } from '@/core/days';
import type { Goal } from '@/core/types';

import { Choice } from './components';

// From the published 2027 ÖSYM calendar. Check against osym.gov.tr before each release.
const EXAMS: { exam: Goal['exam']; examDate: string; label: string }[] = [
  { exam: 'yokdil', examDate: '2027-02-28', label: 'YÖKDİL/1' },
  { exam: 'yds', examDate: '2027-03-28', label: 'YDS/1' },
  { exam: 'yokdil', examDate: '2027-07-25', label: 'YÖKDİL/2' },
  { exam: 'yds', examDate: '2027-11-21', label: 'YDS/2' },
];

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export function longDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

export const examLabel = (goal: Goal) =>
  EXAMS.find((e) => e.exam === goal.exam && e.examDate === goal.examDate)?.label ?? goal.exam.toUpperCase();

export function ExamPicker({ value, onChange }: { value: Goal | null; onChange: (goal: Goal) => void }) {
  const today = new Date();
  return (
    <View style={{ gap: 10 }}>
      {EXAMS.filter((e) => daysUntil(e.examDate, today) >= 0).map(({ exam, examDate, label }) => (
        <Choice key={examDate} label={label} detail={`${longDate(examDate)} · ${daysUntil(examDate, today)} gün var`}
          selected={value?.exam === exam && value.examDate === examDate} onPress={() => onChange({ exam, examDate })} />
      ))}
    </View>
  );
}
