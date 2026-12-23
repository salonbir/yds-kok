import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dayKey, daysUntil, streak } from '@/core/days';
import { allWords, currentRoot, dueWords, isHalfway, LESSON, nextNewWords, testWords } from '@/core/session';
import { useStore } from '@/data/store';
import { Bar, Button, Card, ContentGate, IconBadge, Screen, Section, Txt, type IconName } from '@/ui/components';
import { examLabel, longDate } from '@/ui/goal';
import { openLesson } from '@/ui/start';
import { BRAND, font, onDeep, useColors, useRootColor } from '@/ui/theme';
import { FamilyTree } from '@/ui/tree';
import { WeekDots } from '@/ui/week';

export default function Today() {
  const color = useColors();
  const insets = useSafeAreaInsets();
  const goal = useStore((s) => s.goal);
  const roots = useStore((s) => s.roots);
  const progress = useStore((s) => s.progress);
  const lesson = useStore((s) => s.lesson);
  const days = useStore((s) => s.days);
  const waiting = useStore((s) => (s.sync === 'idle' ? 0 : s.waiting));
  // The clock moves while the app is in the background, so it is read again on every visit.
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(useCallback(() => setNow(new Date()), []));
  const root = currentRoot(roots, progress);
  const rootColor = useRootColor(root?.key);
  const deep = root ? rootColor : BRAND;
  if (!goal) return null;

  const left = daysUntil(goal.examDate, now);
  const due = dueWords(roots, progress, now.getTime()).slice(0, LESSON.review);
  const fresh = root ? nextNewWords(root, progress, LESSON.fresh) : [];
  const started = root?.words.some((word) => progress[word.key]) ?? false;
  const resume = isHalfway(lesson) ? lesson : null;
  const doneToday = days[dayKey(now)]?.lessonDone ?? false;
  const words = allWords(roots);
  const seen = words.filter((word) => progress[word.key]).length;
  const perDay = Math.ceil((words.length - seen) / Math.max(left, 1));
  const nothingLeft = !resume && due.length + fresh.length === 0;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2).getTime();
  const dueTomorrow = dueWords(roots, progress, tomorrow - 1).length;
  const row = streak(days, now);

  const mistakes = testWords('mistakes', roots, progress).length;

  return (
    <Screen heroColor={deep} hero={(
      <View style={[styles.hero, { backgroundColor: deep, paddingTop: insets.top + 16 }]}>
        <View style={styles.top}>
          <View style={{ flex: 1 }}>
            <Txt variant="title" accessibilityRole="header" style={{ color: onDeep.ink }}>{left < 0 ? 'Sınavın geçti' : left === 0 ? 'Sınavın bugün' : `${left} gün kaldı`}</Txt>
            <Txt variant="soft" style={{ color: onDeep.soft }}>{examLabel(goal)} · {longDate(goal.examDate)}</Txt>
          </View>
          {row > 0 ? (
            <View accessible accessibilityLabel={`${row} gündür çalışıyorsun`} style={styles.streak}>
              <Ionicons name="flame" size={20} color={onDeep.seen} />
              <Txt variant="strong" style={{ color: onDeep.ink }}>{row} gün</Txt>
            </View>
          ) : null}
        </View>
        {root ? (
          <>
            <FamilyTree words={root.words} progress={progress} height={190} />
            <View style={{ alignItems: 'center' }}>
              <Txt style={styles.root}>{root.form}</Txt>
              {/* The lesson asks the user to guess the meaning, so it is not given away here. */}
              <Txt variant="strong" style={{ color: onDeep.soft }}>
                {started ? `${root.meaningTr} · ${root.words.filter((word) => progress[word.key]).length} / ${root.words.length} kelime` : `Yeni kök: ${root.words.length} kelimelik bir aile`}
              </Txt>
            </View>
          </>
        ) : null}
        {roots.length > 0 && !nothingLeft ? (
          <Button kind="light" icon="play" label={resume ? 'Derse devam et' : doneToday ? 'Bir ders daha yap' : 'Bugünkü derse başla'} onPress={openLesson} />
        ) : null}
      </View>
    )}>
      <ContentGate>
        {left < 0 ? <Button kind="secondary" label="Yeni sınav seç" onPress={() => router.push('/goal')} /> : null}
        {doneToday && !resume ? (
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <IconBadge name="checkmark-done" />
            <View style={{ flex: 1 }}>
              <Txt variant="strong">Bugün çalıştın, tamam</Txt>
              <Txt variant="soft">{dueTomorrow > 0 ? `Yarın ${dueTomorrow} kelimeyi unutmadan önce tekrar soracağım.` : 'Yarın yeni kelimelerle devam ediyoruz.'}</Txt>
            </View>
          </Card>
        ) : null}
        {doneToday && !resume ? (
          <Pressable accessibilityRole="link" onPress={() => router.navigate('/test')} style={({ pressed }) => pressed && { opacity: 0.8 }}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <IconBadge name="speedometer" />
              <View style={{ flex: 1 }}>
                <Txt variant="strong">{mistakes > 0 ? `${mistakes} yanlışın seni bekliyor` : 'Aklında ne kaldı, bak'}</Txt>
                <Txt variant="soft">Vaktin varsa Test sayfasına geç.</Txt>
              </View>
              <Ionicons name="chevron-forward" size={20} color={color.soft} />
            </Card>
          </Pressable>
        ) : null}
        {nothingLeft ? <Txt variant="soft">Şu an sana verecek yeni kelime ya da tekrar yok.</Txt> : resume ? (
          <Card style={{ gap: 10 }}>
            <Txt variant="strong">Dersin yarım kaldı</Txt>
            <Bar value={resume.index / resume.steps.length} label="Dersin biten kısmı" />
            <Txt variant="soft">{resume.steps.length} adımın {resume.index} tanesini bitirdin. Kaldığın yerden devam edersin.</Txt>
          </Card>
        ) : (
          <Section title={doneToday ? 'Bir ders daha yaparsan' : 'Bugünkü derste'} text={`Sırayla ${due.length > 0 && fresh.length > 0 ? 'üç' : 'iki'} bölüm. İstediğin yerde çık, kaldığın yer saklanır.`}>
            <Card style={{ gap: 18 }}>
              {due.length > 0 ? <PlanRow icon="refresh" title={`Hatırla: ${due.length} kelime`} text="Unutmak üzere olduklarını tam zamanında tekrar et." /> : null}
              {fresh.length > 0 ? <PlanRow icon="leaf" title={`Öğren: ${fresh.length} yeni kelime`} text={fresh.map((word) => word.lemma).join(', ')} /> : null}
              <PlanRow icon="help" title={fresh.length > 0 ? `Dene: ${fresh.length} soru` : 'Yeni kelime yok'} text={fresh.length > 0 ? 'Yeni kelimeleri hemen cümle içinde kullan.' : 'Bugün yalnızca tekrar var.'} />
            </Card>
          </Section>
        )}
        <Section title="Bu hafta">
          <Card><WeekDots days={days} now={now} /></Card>
        </Section>
        <Section title="Sınava kadar">
          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Txt variant="strong">{seen} kelime gördün</Txt>
              <Txt variant="soft">toplam {words.length}</Txt>
            </View>
            <Bar value={words.length ? seen / words.length : 0} label="Görülen kelimeler" />
            {seen < words.length && left > 0 ? (
              <Txt variant="soft">Sınava kadar hepsini görmek için günde {perDay} yeni kelime yeter. Bir derste {LESSON.fresh} yeni kelime var; istediğin kadar ders yapabilirsin.</Txt>
            ) : null}
          </Card>
        </Section>
      </ContentGate>
      {waiting > 0 ? <Txt variant="small" style={{ textAlign: 'center' }}>{waiting} cevap telefonda kayıtlı. Bağlantı gelince gönderilecek.</Txt> : null}
    </Screen>
  );
}

function PlanRow({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <IconBadge name={icon} />
      <View style={{ flex: 1 }}>
        <Txt variant="strong">{title}</Txt>
        <Txt variant="soft">{text}</Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingHorizontal: 18, paddingBottom: 22, gap: 16 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 12, borderRadius: 19, backgroundColor: 'rgba(0,0,0,0.22)' },
  root: { fontFamily: font.word, fontSize: 40, lineHeight: 52, color: onDeep.ink },
});
