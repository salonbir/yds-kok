import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { dayKey } from '@/core/days';
import { grammarMistakes, topicScore } from '@/core/grammar';
import { isHalfway, suggestedTest, TEST_SIZE, testWords, type Session, type TestKind } from '@/core/session';
import type { Root, WordProgress } from '@/core/types';
import { useStore, type TestResult } from '@/data/store';
import { Bar, Button, Card, IconBadge, Screen, Section, Txt, type IconName } from '@/ui/components';
import { openTopic } from '@/ui/grammar';
import { startTest, testName } from '@/ui/start';
import { BRAND, font, onDeep, useColors, useRootColor } from '@/ui/theme';
import { WordRow } from '@/ui/word';

const SHOWN = 3;
const FAMILIES = 6;

/** Every test answers one question of the user. The page is built around those questions. */
const TESTS: Record<TestKind, { icon: IconName; question: string; why: string }> = {
  exam: { icon: 'speedometer', question: 'Ne kadarı aklımda?', why: 'Sınavdaki gibi çözersin: doğru cevapları ancak en sonda görürsün. Böylece gerçek durumun ortaya çıkar.' },
  mistakes: { icon: 'refresh', question: 'Yanlışlarımı düzelttim mi?', why: 'Bilemediğin kelimeler burada birikir. Cevabı ve nedenini hemen görürsün.' },
  root: { icon: 'git-branch', question: 'Benzer kelimeleri ayırabiliyor muyum?', why: 'Aynı kökten gelenler kolay karışır. Bir aile seç, yalnızca onun kelimeleri sorulsun.' },
};
const SUGGESTED: Record<TestKind, string> = {
  exam: 'Önerim bu: bu hafta deneme çözmedin.',
  mistakes: 'Önerim bu: yanlışlarının tekrar zamanı geldi.',
  root: 'Önerim bu: bu haftaki denemen tamam.',
};

const minutes = (questions: number) => Math.max(1, Math.round(questions / 2));

export default function Test() {
  const roots = useStore((s) => s.roots);
  const progress = useStore((s) => s.progress);
  const open = useStore((s) => s.test);
  const tests = useStore((s) => s.tests);
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(useCallback(() => setNow(new Date()), []));

  const known = testWords('exam', roots, progress);
  const mistakes = testWords('mistakes', roots, progress).sort((a, b) => Date.parse(progress[a.key].dueAt) - Date.parse(progress[b.key].dueAt));
  const [allFamilies, setAllFamilies] = useState(false);
  // The families that caused the most trouble come first; the rest wait behind a button.
  const trouble = (root: Root) => root.words.reduce((sum, word) => sum + (progress[word.key]?.wrongCount ?? 0), 0);
  const studied = roots.filter((root) => root.words.some((word) => progress[word.key])).sort((a, b) => trouble(b) - trouble(a));
  const exams = tests.filter((test) => test.kind === 'exam');
  const suggested = suggestedTest(roots, progress, exams[0]?.at, now.getTime());
  const count = Math.min(known.length, TEST_SIZE);

  return (
    // A new key brings the page back to the top, where the unfinished test or the new advice is.
    <Screen key={`${isHalfway(open)}-${tests[0]?.at}`}>
      <View style={{ gap: 4 }}>
        <Txt variant="title" accessibilityRole="header">Test</Txt>
        <Txt variant="soft">Ders öğretir, test ölçer. Burada yeni kelime yok; gördüklerinden hangisinin aklında kaldığını anlarsın.</Txt>
      </View>
      <>
        {known.length === 0 ? <><GrammarMistakesCard hideEmpty /><Locked /></> : (
          <>
            {isHalfway(open) ? <Resume session={open} roots={roots} /> : null}

            <View style={{ backgroundColor: BRAND, borderRadius: 26, padding: 20, gap: 12 }}>
              <Head kind="exam" suggested={suggested === 'exam'} deep />
              <Txt style={{ color: onDeep.soft }}>{TESTS.exam.why}</Txt>
              <Txt variant="strong" style={{ color: onDeep.ink }}>{count} soru · yaklaşık {minutes(count)} dakika</Txt>
              <Button kind="light" icon="play" label="Denemeye başla" onPress={() => startTest('exam')} />
            </View>

            <Card style={{ gap: 12 }}>
              <Head kind="mistakes" suggested={suggested === 'mistakes'} />
              {mistakes.length === 0 ? <Txt variant="soft">Şu an düzeltilecek yanlışın yok. Bir soruyu bilemezsen kelimesi buraya gelir.</Txt> : (
                <>
                  <Txt variant="soft">{TESTS.mistakes.why}</Txt>
                  <View>
                    {mistakes.slice(0, SHOWN).map((word) => <WordRow key={word.key} word={word} note={dueNote(progress[word.key], now)} />)}
                    {mistakes.length > SHOWN ? <Txt variant="soft">ve {mistakes.length - SHOWN} kelime daha</Txt> : null}
                  </View>
                  <Button kind={suggested === 'mistakes' ? 'primary' : 'secondary'} icon="refresh" onPress={() => startTest('mistakes')} label={`${Math.min(mistakes.length, TEST_SIZE)} yanlışını çöz`} />
                  <Txt variant="small">Bir kelimeyi ertesi gün de bilirsen listeden çıkar. Cevabı gördükten hemen sonra bilmek, öğrendiğini göstermez.</Txt>
                </>
              )}
            </Card>

            <GrammarMistakesCard />

            <Card style={{ gap: 12 }}>
              <Head kind="root" suggested={suggested === 'root'} />
              <Txt variant="soft">{TESTS.root.why}</Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {studied.slice(0, allFamilies ? undefined : FAMILIES).map((root) => <RootTest key={root.key} root={root} questions={Math.min(TEST_SIZE, testWords('root', [root], progress).length)} />)}
              </View>
              {studied.length > FAMILIES && !allFamilies ? <Button kind="secondary" label={`${studied.length} ailenin hepsini göster`} onPress={() => setAllFamilies(true)} /> : null}
            </Card>

            {exams.length > 0 ? (
              <Section title="Denemelerin" text={exams.length === 1 ? 'Haftada bir çöz, yüzden kaçta olduğunu burada izle.' : 'En yenisi üstte.'}>
                <Card style={{ gap: 16 }}>{exams.slice(0, 5).map((test) => <Result key={test.at} test={test} />)}</Card>
              </Section>
            ) : null}

            <Section title="Test, ilerlemeni nasıl etkiler?">
              <Card style={{ gap: 16 }}>
                <Effect icon="close" title="Bilemezsen" text="Kelime bir basamak geri iner ve yarınki dersinde yeniden sorulur." />
                <Effect icon="checkmark" title="Bilirsen" text="Tekrar günü geldiyse kelime ilerler. Gelmediyse yerinde kalır; öğrenmek, aradan zaman geçince de bilmektir." />
              </Card>
            </Section>
          </>
        )}
      </>
    </Screen>
  );
}

/** Wrong answers from the grammar pages, by topic, so the user sees which subject is weak. */
function GrammarMistakesCard({ hideEmpty }: { hideEmpty?: boolean }) {
  const color = useColors();
  const grammar = useStore((s) => s.grammar);
  const mine = useStore((s) => s.myGrammar);
  const mistakes = grammarMistakes(grammar, mine);
  const topics = [...new Set(mistakes.map(({ topic }) => topic))];
  if (mistakes.length === 0 && hideEmpty) return null;
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <IconBadge name="book" />
        <View style={{ flex: 1 }}>
          <Txt variant="small">Gramer yanlışların</Txt>
          <Txt variant="heading" accessibilityRole="header">Hangi konuda eksiğim var?</Txt>
        </View>
      </View>
      {mistakes.length === 0 ? <Txt variant="soft">Şu an gramer yanlışın yok. Gramer sayfasında bilemediğin sorular burada birikir.</Txt> : (
        <>
          <Txt variant="soft">Gramer sayfasında bilemediğin sorular. Konuya dokunursan kartlarına bakarsın.</Txt>
          <View>
            {topics.slice(0, SHOWN).map((topic) => (
              <Pressable key={topic.key} accessibilityRole="link" onPress={() => openTopic(topic)}
                style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.6 : 1 })}>
                <Txt variant="strong" style={{ flex: 1 }}>{topic.title}</Txt>
                <Txt variant="small">{topicScore(mine, topic).mistakes} yanlış</Txt>
                <Ionicons name="chevron-forward" size={18} color={color.soft} />
              </Pressable>
            ))}
            {topics.length > SHOWN ? <Txt variant="soft">ve {topics.length - SHOWN} konu daha</Txt> : null}
          </View>
          <Button kind="secondary" icon="refresh" label={`${mistakes.length} gramer yanlışını çöz`} onPress={() => router.push('/grammar-mistakes')} />
          <Txt variant="small">Bir soruyu ertesi gün de bilirsen listeden çıkar.</Txt>
        </>
      )}
    </Card>
  );
}

function dueNote(state: WordProgress, now: Date): string {
  const due = new Date(state.dueAt);
  return due <= now ? 'şimdi sırası' : dayKey(due) === dayKey(now) ? 'bugün tekrar' : 'yarın tekrar';
}

function Head({ kind, suggested, deep }: { kind: TestKind; suggested: boolean; deep?: boolean }) {
  const color = useColors();
  const { icon, question } = TESTS[kind];
  return (
    <View style={{ gap: 12 }}>
      {suggested ? (
        <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: color.mark, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 }}>
          <Ionicons name="star" size={14} color={color.onMark} />
          <Txt variant="small" style={{ flexShrink: 1, fontFamily: font.strong, color: color.onMark }}>{SUGGESTED[kind]}</Txt>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        {deep ? <IconBadge name={icon} tint={onDeep.ink} back={onDeep.faint} /> : <IconBadge name={icon} />}
        <View style={{ flex: 1 }}>
          <Txt variant="small" style={deep && { color: onDeep.soft }}>{kind === 'root' ? 'Aile testi' : testName(kind, undefined, [])}</Txt>
          <Txt variant="heading" accessibilityRole="header" style={deep && { color: onDeep.ink }}>{question}</Txt>
        </View>
      </View>
    </View>
  );
}

/** Before the first lesson: says what will be here, so the page is not just a closed door. */
function Locked() {
  return (
    <>
      <Card style={{ gap: 14 }}>
        <Txt variant="heading">İlk dersinden sonra açılır</Txt>
        <Txt variant="soft">Testler senin gördüğün kelimelerden hazırlanır. Henüz kelime görmedin.</Txt>
        <Button icon="play" label="İlk derse git" onPress={() => router.navigate('/')} />
      </Card>
      <Section title="Burada neye bakacaksın?">
        <Card style={{ gap: 18 }}>
          {(['exam', 'mistakes', 'root'] as const).map((kind) => <Effect key={kind} icon={TESTS[kind].icon} title={TESTS[kind].question} text={TESTS[kind].why} />)}
        </Card>
      </Section>
    </>
  );
}

function Resume({ session, roots }: { session: Session; roots: Root[] }) {
  return (
    <Card style={{ gap: 12 }}>
      <Txt variant="heading">Yarım kalan: {testName(session.kind as TestKind, session.rootKey, roots)}</Txt>
      <Bar value={session.index / session.steps.length} label="Biten kısım" />
      <Button icon="play" label={`Devam et, ${session.steps.length - session.index} soru kaldı`} onPress={() => router.push('/exercise')} />
      <Txt variant="small">Aşağıdan yeni bir test açarsan bu kapanır. Verdiğin cevaplar kayıtlı kalır.</Txt>
    </Card>
  );
}

function RootTest({ root, questions }: { root: Root; questions: number }) {
  const deep = useRootColor(root.key);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${root.form} ailesinden ${questions} soru çöz`} onPress={() => startTest('root', root.key)}
      style={({ pressed }) => ({ flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: deep, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontFamily: font.word, fontSize: 22, lineHeight: 31, color: onDeep.ink }}>{root.form.split(' / ')[0]}</Txt>
        <Txt variant="small" style={{ color: onDeep.soft }}>{questions} soru</Txt>
      </View>
      <Ionicons name="play-circle" size={30} color={onDeep.ink} />
    </Pressable>
  );
}

function Effect({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 14 }}>
      <IconBadge name={icon} />
      <View style={{ flex: 1 }}>
        <Txt variant="strong">{title}</Txt>
        <Txt variant="soft">{text}</Txt>
      </View>
    </View>
  );
}

function Result({ test }: { test: TestResult }) {
  const date = new Date(test.at);
  const share = test.total ? test.correct / test.total : 0;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt variant="soft">{date.getDate()}.{date.getMonth() + 1}.{date.getFullYear()} · {test.total} soruda {test.correct} doğru</Txt>
        <Txt variant="strong">%{Math.round(share * 100)}</Txt>
      </View>
      <Bar value={share} label="Doğru oranı" />
    </View>
  );
}
