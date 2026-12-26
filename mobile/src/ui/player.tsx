import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { allWords, dailySession, nextNew, type Session, type Slot } from '@/core/session';
import type { Question, Word } from '@/core/types';
import { closeSession, useSource, useStore } from '@/data/store';

import { Bar, Button, Card, Ring, Screen, Section, Txt } from './components';
import { PremiumCard } from './premium';
import { prepareSound, stopSpeaking } from './sound';
import { newLesson, testName } from './start';
import { ExamStep, LearnStep, MatchStep, QuestionStep, RootStep, SlotContext } from './steps';
import { font, onDeep, useColors } from './theme';
import { openWord, WordRow } from './word';

const home = { lesson: '/', test: '/test' } as const;
const leave = (slot: Slot) => (router.canGoBack() ? router.back() : router.replace(home[slot]));

/** Plays a session step by step. The lesson and the tests share it; `slot` says which of the two is open. */
export function Player({ slot }: { slot: Slot }) {
  const session = useStore((s) => s[slot]);
  if (!session) return <Redirect href={home[slot]} />;
  return (
    <SlotContext value={slot}>
      {session.index >= session.steps.length ? <Summary slot={slot} session={session} /> : <Step slot={slot} session={session} />}
    </SlotContext>
  );
}

function Step({ slot, session }: { slot: Slot; session: Session }) {
  const color = useColors();
  const roots = useStore((s) => s.roots);
  const words = useMemo(() => new Map(allWords(roots).map((word) => [word.key, word])), [roots]);
  const step = session.steps[session.index];
  const matching = useMemo(() => (step.type === 'match' ? step.wordKeys.flatMap((key) => words.get(key) ?? []) : []), [step, words]);
  const toLearn = session.steps.flatMap((s) => (s.type === 'learn' ? [s.wordKey] : [])).join(' ');

  // A sentence should not go on playing over the next step or the home screen.
  useEffect(() => stopSpeaking, [step]);
  useEffect(() => {
    void prepareSound(toLearn.split(' ').flatMap((key) => words.get(key) ?? []));
  }, [toLearn, words]);

  const header = (deep: boolean) => (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Kapat, kaldığın yer saklanır" hitSlop={12} onPress={() => leave(slot)}>
          <Ionicons name="close" size={28} color={deep ? onDeep.ink : color.soft} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Bar value={session.index / session.steps.length} label="Biten kısım" {...(deep && { fill: onDeep.ink, track: onDeep.faint })} />
        </View>
        <Txt variant="small" style={{ fontFamily: font.strong, color: deep ? onDeep.ink : color.soft }}>{session.index + 1} / {session.steps.length}</Txt>
      </View>
      {session.kind === 'daily' ? null : (
        <Txt variant="small" style={{ textAlign: 'center' }}>{testName(session.kind, session.rootKey, roots)} · {session.kind === 'exam' ? 'doğru cevaplar en sonda' : 'cevabı hemen görürsün'}</Txt>
      )}
    </View>
  );

  // The key gives every step a fresh component, so nothing carries over from the one before.
  if (step.type === 'root') {
    const root = roots.find((r) => r.key === step.rootKey);
    return root ? <RootStep key={session.index} root={root} header={header(true)} /> : null;
  }
  if (step.type === 'match') return <MatchStep key={session.index} words={matching} header={header(false)} />;
  const word = words.get(step.wordKey);
  if (!word) return null;
  if (step.type === 'learn') {
    const root = roots.find((r) => r.words.includes(word));
    return <LearnStep key={session.index} word={word} rootKey={root?.key} parent={word.parentKey ? words.get(word.parentKey) : undefined} header={header(true)} />;
  }
  const question = word.questions.find((q) => q.key === step.questionKey);
  if (!question) return null;
  return session.kind === 'exam'
    ? <ExamStep key={session.index} word={word} question={question} last={session.index === session.steps.length - 1} header={header(false)} />
    : <QuestionStep key={session.index} word={word} question={question} retry={step.retry} header={header(false)} />;
}

const share = (correct: number, total: number) => (total ? Math.round((100 * correct) / total) : 0);

function verdict({ kind, wrong }: Session): string {
  if (wrong === 0) return kind === 'exam' ? 'Hepsi aklında. Yeni kelimelere geçebilirsin.' : 'Hiç yanlışın yok.';
  const words = `${wrong} kelime`;
  return kind === 'exam'
    ? `${words} aklında kalmamış. Yanlışlarına ekledim, yarın yeniden soracağım.`
    : `${words} ilk seferde olmadı. Yarın yeniden soracağım.`;
}

function Summary({ slot, session }: { slot: Slot; session: Session }) {
  const roots = useStore((s) => s.roots);
  const tests = useStore((s) => s.tests);
  const progress = useStore((s) => s.progress);
  const [now] = useState(() => Date.now());
  const source = useSource();
  const premium = useStore((s) => s.premium);
  const reminder = useStore((s) => s.reminder);
  const words = allWords(roots);
  const missed = words.filter((word) => session.missed.includes(word.key));
  // A new word that was missed is already in the list above this one.
  const learned = words.filter((word) => !missed.includes(word) && session.steps.some((step) => step.type === 'learn' && step.wordKey === word.key));
  const total = session.correct + session.wrong;
  // The newest result is the one on this screen.
  const before = session.kind === 'exam' ? tests.filter((test) => test.kind === 'exam')[1] : undefined;
  const finish = () => {
    leave(slot);
    closeSession(slot);
  };
  // Whoever wants to go on should not have to find the way back to the first page.
  const canGoOn = session.kind === 'daily' && dailySession(roots, progress, now, Math.random, source) !== null;
  const freeDone = session.kind === 'daily' && !premium && !nextNew(source, progress).root;
  return (
    <Screen footer={canGoOn ? (
      <View style={{ gap: 10 }}>
        <Button icon="play" label="Bir ders daha yap" onPress={newLesson} />
        <Button kind="secondary" label="Şimdilik yeter" onPress={finish} />
      </View>
    ) : <Button label="Tamam" onPress={finish} />}>
      <View style={{ alignItems: 'center', gap: 16, paddingVertical: 20 }}>
        <Txt variant="title" accessibilityRole="header">{session.kind === 'daily' ? 'Ders bitti' : session.kind === 'exam' ? 'Deneme sonucun' : 'Test bitti'}</Txt>
        <Ring value={total ? session.correct / total : 0} size={168}>
          <Txt style={{ fontFamily: font.title, fontSize: 40, lineHeight: 46 }}>{session.correct}/{total}</Txt>
          <Txt variant="soft">doğru</Txt>
        </Ring>
        <Txt style={{ textAlign: 'center' }}>{verdict(session)}</Txt>
        {before ? <Txt variant="soft">Önceki denemen %{share(before.correct, before.total)}, bu %{share(session.correct, total)}.</Txt> : null}
      </View>
      {freeDone ? <PremiumCard title="Ücretsiz kökleri bitirdin" text="Gördüğün kelimeleri tekrar etmeye ücretsiz devam edebilirsin. Yeni kökler için abonelik gerekiyor." /> : null}
      {session.kind === 'daily' && reminder === undefined ? (
        <Card style={{ gap: 12 }}>
          <Txt variant="heading">Yarın hatırlatayım mı?</Txt>
          <Txt variant="soft">Kelimeler aralıklı tekrarla akılda kalır. Saatini seç, çalıştığın gün rahatsız etmem.</Txt>
          <Button kind="secondary" icon="notifications" label="Saat seç" onPress={() => router.push('/reminder')} />
        </Card>
      ) : null}
      {session.kind === 'exam' ? <ExamReview session={session} words={words} /> : missed.length > 0 ? (
        <Section title="Bir daha bak" text="Kelimeye dokun, anlamını ve cümlelerini gör.">
          <Card style={{ paddingVertical: 8 }}>{missed.map((word) => <WordRow key={word.key} word={word} />)}</Card>
        </Section>
      ) : null}
      {learned.length > 0 ? (
        <Section title="Bugün öğrenmeye başladıkların">
          <Card style={{ paddingVertical: 8 }}>{learned.map((word) => <WordRow key={word.key} word={word} />)}</Card>
        </Section>
      ) : null}
    </Screen>
  );
}

type Item = { word: Word; question: Question; given: string | null };

function ExamReview({ session, words }: { session: Session; words: Word[] }) {
  const items = session.steps.flatMap((step, i): Item[] => {
    const word = step.type === 'question' ? words.find((w) => w.key === step.wordKey) : undefined;
    const question = word?.questions.find((q) => step.type === 'question' && q.key === step.questionKey);
    return word && question ? [{ word, question, given: session.given[i] ?? null }] : [];
  });
  const wrong = items.filter(({ question, given }) => given !== question.answer);
  const right = items.filter(({ question, given }) => given === question.answer);
  return (
    <>
      {wrong.length > 0 ? (
        <Section title="Bilemediklerin" text="Neden olduğunu oku, yeter. Ezberlemeye çalışma.">
          {wrong.map((item) => <WrongAnswer key={item.question.key} {...item} />)}
        </Section>
      ) : null}
      {right.length > 0 ? (
        <Section title="Bildiklerin">
          <Card style={{ paddingVertical: 8 }}>{right.map(({ word }) => <WordRow key={word.key} word={word} />)}</Card>
        </Section>
      ) : null}
    </>
  );
}

function WrongAnswer({ word, question, given }: Item) {
  const color = useColors();
  const [before, after] = question.prompt.split(/_{2,}/);
  return (
    <Card style={{ gap: 10 }}>
      <Txt variant="reading" accessibilityLanguage="en">
        {before}<Txt style={{ fontFamily: font.word, fontSize: 18, color: color.green }}>{question.answer}</Txt>{after}
      </Txt>
      <Txt variant="strong" style={{ color: color.wrongInk }}>{given === null ? 'Bilmiyorum dedin' : `Senin cevabın: ${given}`}</Txt>
      <Txt variant="soft">{question.explanationTr}</Txt>
      <Pressable accessibilityRole="link" onPress={() => openWord(word)} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Txt variant="strong" style={{ color: color.link }}>{word.lemma} kelimesine git</Txt>
      </Pressable>
    </Card>
  );
}
