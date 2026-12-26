import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dayKey, daysUntil, streak } from '@/core/days';
import { parseFormation } from '@/core/formation';
import { allTopics, isLearned, nextTopic } from '@/core/grammar';
import { allWords, dueWords, isHalfway, LESSON, lessonMinutes, nextNew, rootProgress, testWords, wordOfTheDay } from '@/core/session';
import type { ProgressMap, Root, Word } from '@/core/types';
import { getState, useSource, useStore } from '@/data/store';
import { Bar, Button, Card, Lemma, POS, Screen, SpeakButton, Txt } from '@/ui/components';
import { examLabel, longDate } from '@/ui/goal';
import { openTopic } from '@/ui/grammar';
import { openPremium } from '@/ui/premium';
import { openLesson } from '@/ui/start';
import { BRAND, font, onDeep, rootColor, useColors, useRootColor } from '@/ui/theme';
import { FamilyTree } from '@/ui/tree';
import { WeekDots } from '@/ui/week';
import { openWord } from '@/ui/word';

const SHELF = 8;
const PAGE_SIDE = 18;

export default function Today() {
  const color = useColors();
  const insets = useSafeAreaInsets();
  const goal = useStore((s) => s.goal);
  const roots = useStore((s) => s.roots);
  const grammar = useStore((s) => s.grammar);
  const mine = useStore((s) => s.myGrammar);
  const progress = useStore((s) => s.progress);
  const days = useStore((s) => s.days);
  const waiting = useStore((s) => (s.sync === 'idle' ? 0 : s.waiting));
  // The clock moves while the app is in the background, so it is read again on every visit.
  const [now, setNow] = useState(() => new Date());
  // Coming back from a lesson starts at the top again, where the next step is.
  const [visit, setVisit] = useState(0);
  useFocusEffect(useCallback(() => {
    setNow(new Date());
    setVisit(Object.values(getState().days).reduce((sum, day) => sum + day.answers, 0));
  }, []));
  const { root, words: fresh } = nextNew(useSource(), progress);
  const rootDeep = useRootColor(root?.key);
  const deep = root ? rootDeep : BRAND;
  if (!goal) return null;

  const left = daysUntil(goal.examDate, now);
  const row = streak(days, now);
  const words = allWords(roots);
  const seen = words.filter((word) => progress[word.key]).length;
  const topics = allTopics(grammar);
  const daily = wordOfTheDay(roots, now);
  const topic = nextTopic(grammar, mine);
  const mistakes = testWords('mistakes', roots, progress);
  const ready = mistakes.filter((word) => Date.parse(progress[word.key].dueAt) <= now.getTime()).length;
  const week = Array.from({ length: 7 }, (_, i) => days[dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 12))]);
  const answers = week.reduce((sum, day) => sum + (day?.answers ?? 0), 0);
  const correct = week.reduce((sum, day) => sum + (day?.correct ?? 0), 0);

  return (
    <Screen key={visit} heroColor={deep} hero={(
      <View style={{ backgroundColor: deep, paddingTop: insets.top + 14, overflow: 'hidden' }}>
        <View style={styles.hero}>
          <View style={styles.top}>
            <Pressable accessibilityRole="button" accessibilityHint="Sınavını değiştirir" onPress={() => router.push('/goal')} style={{ flex: 1 }}>
              <Txt variant="heading" accessibilityRole="header" style={{ color: onDeep.ink }}>{left < 0 ? 'Sınavın geçti, yenisini seç' : left === 0 ? 'Sınavın bugün' : `Sınava ${left} gün kaldı`}</Txt>
              <Txt variant="small" style={{ color: onDeep.soft }}>{examLabel(goal)}, {longDate(goal.examDate)}</Txt>
            </Pressable>
            {row > 0 ? (
              <View accessible accessibilityLabel={`${row} gündür üst üste çalışıyorsun`} style={styles.streak}>
                <Ionicons name="flame" size={18} color={onDeep.seen} />
                <Txt variant="strong" style={{ color: onDeep.ink }}>{row} gün</Txt>
              </View>
            ) : null}
          </View>
          <LessonPanel root={root} fresh={fresh} now={now} />
        </View>
      </View>
    )}>
      <View>
        <Head title="Bu hafta" side={answers > 0 ? `${answers} soru, %${Math.round((100 * correct) / answers)} doğru` : undefined} />
        <WeekDots days={days} now={now} />
        {mistakes.length > 0 ? (
          <Pressable accessibilityRole="link" onPress={() => router.navigate('/test')} style={({ pressed }) => [styles.line, { borderColor: color.line, opacity: pressed ? 0.6 : 1 }]}>
            <Txt style={{ flex: 1 }}><Txt variant="strong">{ready || mistakes.length} kelimede</Txt> yanıldın. {ready > 0 ? 'Düzeltme zamanı geldi.' : 'Zamanı gelince yeniden soracağım.'}</Txt>
            <Ionicons name="chevron-forward" size={18} color={color.soft} />
          </Pressable>
        ) : null}
      </View>

      {daily ? <DailyWord {...daily} /> : null}

      <View>
        <Head title="Kök rafın" side={`${roots.length} kökün hepsi`} onPress={() => router.navigate('/roots')} />
        <Shelf roots={roots} current={root} progress={progress} />
      </View>

      {topic ? (
        <View>
          <Head title="Sıradaki gramer konusu" side="Bütün konular" onPress={() => router.navigate('/grammar')} />
          <Pressable accessibilityRole="link" onPress={() => openTopic(topic)} style={({ pressed }) => pressed && { opacity: 0.8 }}>
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              {topic.cards[0]?.pattern ? (
                <View style={{ backgroundColor: color.right, paddingHorizontal: 18, paddingVertical: 14 }}>
                  <Txt style={{ fontFamily: font.word, fontSize: 18, lineHeight: 27, color: color.link }} numberOfLines={2}>{topic.cards[0].pattern}</Txt>
                </View>
              ) : null}
              <View style={{ padding: 18, gap: 2 }}>
                <Txt variant="heading">{topic.title}</Txt>
                <Txt variant="soft">{topic.summaryTr}</Txt>
                <Txt variant="small" style={{ marginTop: 6 }}>{topic.cards.length} kart, {topic.questions.length} soru</Txt>
              </View>
            </Card>
          </Pressable>
        </View>
      ) : null}

      <View>
        <Head title="Sınava kadar" />
        <Card style={{ gap: 16 }}>
          <Goal name="Kelime" done={seen} total={words.length} verb="gördün" />
          <Goal name="Gramer" done={topics.filter((item) => isLearned(mine, item)).length} total={topics.length} verb="konu öğrendin" />
          {seen < words.length && left > 0 ? <Txt variant="soft">{pace(words.length - seen, left)}</Txt> : null}
        </Card>
      </View>
      {waiting > 0 ? <Txt variant="small" style={{ textAlign: 'center' }}>{waiting} cevap telefonda kayıtlı. Bağlantı gelince gönderilecek.</Txt> : null}
    </Screen>
  );
}

/** What is left, said in lessons, the unit the user actually works in. */
function pace(words: number, days: number): string {
  const perWeek = Math.ceil((words / LESSON.fresh) / (days / 7));
  return perWeek <= 7
    ? `Haftada ${perWeek} ders yaparsan sınavdan önce bütün kelimeleri görmüş olursun.`
    : `Sınavdan önce bütün kelimeleri görmek için günde ${Math.ceil(perWeek / 7)} ders yapman gerekir.`;
}

/** The next lesson with the words that are really in it. */
function LessonPanel({ root, fresh, now }: { root: Root | undefined; fresh: Word[]; now: Date }) {
  const roots = useStore((s) => s.roots);
  const progress = useStore((s) => s.progress);
  const lesson = useStore((s) => s.lesson);
  const premium = useStore((s) => s.premium);
  const doneToday = useStore((s) => s.days[dayKey(now)]?.lessonDone ?? false);
  const due = dueWords(roots, progress, now.getTime()).slice(0, LESSON.review);
  const resume = isHalfway(lesson) ? lesson : null;

  if (!resume && due.length + fresh.length === 0) {
    const dates = Object.values(progress).map((word) => Date.parse(word.dueAt)).filter((time) => time > now.getTime());
    return (
      <View style={{ gap: 6, paddingVertical: 24 }}>
        <Txt variant="title" style={{ color: onDeep.ink }}>{premium ? 'Bütün kelimeleri gördün' : 'Ücretsiz kökleri bitirdin'}</Txt>
        <Txt style={{ color: onDeep.soft }}>
          {dates.length > 0 ? `Sıradaki tekrar ${longDate(dayKey(new Date(Math.min(...dates))))}. O güne kadar test çözebilir ya da gramer çalışabilirsin.` : 'Test çözebilir ya da gramer çalışabilirsin.'}
        </Txt>
        {premium ? null : <View style={{ marginTop: 10 }}><Button kind="light" label="Diğer kökleri aç" onPress={openPremium} /></View>}
      </View>
    );
  }

  const seenHere = root ? rootProgress(root, progress).seen : 0;
  const inLesson = resume ? resume.steps.flatMap((step) => (step.type === 'learn' ? [step.wordKey] : [])) : [];
  const words = resume ? allWords(roots).filter((word) => inLesson.includes(word.key)) : fresh;
  const [form, ...others] = root?.form.split(' / ') ?? [];
  const parts = [due.length > 0 && `${due.length} tekrar`, fresh.length > 0 && `${fresh.length} yeni kelime`, `yaklaşık ${lessonMinutes(due.length, fresh.length)} dakika`];
  return (
    <>
      {root ? (
        <View>
          {/* The tree grows out of the corner; the words are what is read first. */}
          <View style={styles.tree}><FamilyTree words={root.words} progress={progress} height={196} /></View>
          <View style={{ minHeight: 158, justifyContent: 'flex-end', paddingRight: 120 }}>
            <Txt variant="strong" style={{ color: onDeep.seen }}>{resume ? 'Dersin yarım kaldı' : doneToday ? 'Bugünkü dersin tamam' : seenHere > 0 ? 'Bugünkü ders' : 'Yeni bir kök'}</Txt>
            <Txt style={styles.root} numberOfLines={1} adjustsFontSizeToFit>{form}</Txt>
            {/* The lesson asks the user to guess the meaning, so it is not given away before that. */}
            <Txt variant="soft" style={{ color: onDeep.soft }}>
              {[others.length > 0 && `${others.join(', ')} olarak da geçer`, seenHere > 0 && root.meaningTr].filter(Boolean).reverse().join('\n') || `${root.words.length} kelimelik aile`}
            </Txt>
          </View>
        </View>
      ) : <Txt variant="title" style={{ color: onDeep.ink, paddingVertical: 16 }}>Tekrar zamanı</Txt>}
      {words.length > 0 ? (
        <View accessible accessibilityLabel={`Derste: ${words.map((word) => word.lemma).join(', ')}`} style={styles.words}>
          {words.map((word) => <Lemma key={word.key} word={word} deep size={20} />)}
        </View>
      ) : null}
      {resume ? <Bar value={resume.index / resume.steps.length} label="Dersin biten kısmı" fill={onDeep.ink} track={onDeep.faint} /> : null}
      <View style={{ gap: 10 }}>
        <Button kind="light" icon="play" label={resume ? 'Kaldığın yerden devam et' : doneToday ? 'Bir ders daha yap' : 'Derse başla'} onPress={openLesson} />
        <Txt variant="small" style={{ color: onDeep.soft, textAlign: 'center' }}>
          {resume ? `${resume.steps.length} adımın ${resume.index} tanesi bitti` : parts.filter(Boolean).join(', ')}
        </Txt>
      </View>
    </>
  );
}

/** A dictionary entry, not a card like the others: it is there to be read, even on a day without a lesson. */
function DailyWord({ root, word }: { root: Root; word: Word }) {
  const color = useColors();
  const example = word.examples[0];
  return (
    <View>
      <Head title="Günün kelimesi" />
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable accessibilityRole="link" onPress={() => openWord(word)} style={{ flex: 1 }}>
            <Lemma word={word} size={word.lemma.length > 13 ? 25 : 30} />
            <Txt variant="soft">{POS[word.partOfSpeech]}, {word.level}</Txt>
          </Pressable>
          <SpeakButton text={word.lemma} audio={word.audio} />
        </View>
        <Txt variant="heading">{word.meaningsTr.join('; ')}</Txt>
        <Txt variant="soft">{parseFormation(word.formationTr).parts.map((part) => (part.meaning ? `${part.text} (${part.meaning})` : part.text)).join(' + ')}</Txt>
        {example ? (
          <View style={{ borderTopWidth: 1, borderColor: color.line, paddingTop: 12, gap: 2 }}>
            <Txt variant="reading" accessibilityLanguage="en">{example.en}</Txt>
            <Txt variant="soft">{example.tr}</Txt>
          </View>
        ) : null}
        <Pressable accessibilityRole="link" onPress={() => openRoot(root)} style={{ minHeight: 44, marginBottom: -10, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Txt variant="strong" style={{ color: color.link }}>{root.form.split(' / ')[0]} ailesindeki {root.words.length} kelimeyi gör</Txt>
          <Ionicons name="chevron-forward" size={16} color={color.link} />
        </Pressable>
      </Card>
    </View>
  );
}

const openRoot = (root: Root) => router.push({ pathname: '/root/[key]', params: { key: root.key } });

/** Roots side by side like books, starting with the one being studied. */
function Shelf({ roots, current, progress }: { roots: Root[]; current: Root | undefined; progress: ProgressMap }) {
  const from = Math.max(0, current ? roots.indexOf(current) : 0);
  const shown = [...roots.slice(from), ...roots.slice(0, from)].slice(0, SHELF);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -PAGE_SIDE }} contentContainerStyle={{ paddingHorizontal: PAGE_SIDE, gap: 10 }}>
      {shown.map((root) => {
        const { seen, done } = rootProgress(root, progress);
        const [form, ...others] = root.form.split(' / ');
        return (
          <Pressable key={root.key} accessibilityRole="link" accessibilityLabel={`${root.form}, ${root.meaningTr}, ${root.words.length} kelimenin ${seen} tanesini gördün`} onPress={() => openRoot(root)}
            style={({ pressed }) => [styles.book, { backgroundColor: rootColor(roots, root.key), opacity: pressed ? 0.85 : 1 }]}>
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Txt style={{ fontFamily: font.word, fontSize: 27, lineHeight: 36, color: onDeep.ink }}>{form}</Txt>
                {done ? <Ionicons name="checkmark-circle" size={20} color={onDeep.learned} /> : null}
              </View>
              <Txt variant="small" style={{ color: onDeep.soft }} numberOfLines={1}>{others.join(', ') || ' '}</Txt>
            </View>
            <View style={{ gap: 6 }}>
              <Txt variant="strong" style={{ color: onDeep.ink, fontSize: 15, lineHeight: 20 }} numberOfLines={2}>{root === current && seen === 0 ? 'Sıradaki kök' : root.meaningTr}</Txt>
              <Txt variant="small" style={{ color: onDeep.soft }}>{seen > 0 ? `${seen} / ${root.words.length} kelime` : `${root.words.length} kelime`}</Txt>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function Goal({ name, done, total, verb }: { name: string; done: number; total: number; verb: string }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Txt variant="strong">{name}</Txt>
        <Txt variant="soft">{total} içinden {done} {verb}</Txt>
      </View>
      <Bar value={total ? done / total : 0} label={`${name}: ${total} içinden ${done} ${verb}`} />
    </View>
  );
}

/** The title of a part, with a fact or the way to the whole list beside it. */
function Head({ title, side, onPress }: { title: string; side?: ReactNode; onPress?: () => void }) {
  const color = useColors();
  return (
    <View style={styles.head}>
      <Txt variant="heading" accessibilityRole="header">{title}</Txt>
      {!side ? null : onPress ? (
        <Pressable accessibilityRole="link" hitSlop={12} onPress={onPress}><Txt variant="soft" style={{ color: color.link, fontFamily: font.strong }}>{side}</Txt></Pressable>
      ) : <Txt variant="soft">{side}</Txt>}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: PAGE_SIDE, paddingBottom: 18, gap: 16 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 34, paddingHorizontal: 11, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.22)' },
  tree: { position: 'absolute', right: -52, top: -30, width: 236 },
  // Runs over the space kept for the tree: "struct" has to fit on the smallest phone too.
  root: { fontFamily: font.word, fontSize: 58, lineHeight: 74, color: onDeep.ink, marginRight: -60 },
  words: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 8 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12, marginTop: 14, marginBottom: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, marginTop: 14, borderTopWidth: 1, paddingTop: 10 },
  book: { width: 138, height: 164, borderRadius: 16, padding: 14, justifyContent: 'space-between' },
});
