import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { isTopicOpen } from '@/core/access';
import {
  isLearned, markedParts, NOTE_LIMIT, noteOf, plain, topicScore,
  type GrammarCard, type GrammarQuestion, type GrammarTopic,
} from '@/core/grammar';
import { answerGrammarQuestion, getState, sync, useStore, writeNote } from '@/data/store';

import { Card, Choice, LearnedTick, SpeakButton, Txt, type IconName } from './components';
import { confirmDanger } from './notify';
import { font, useColors } from './theme';

const ICONS: Record<string, IconName> = {
  zamanlar: 'time', modallar: 'options', edilgen: 'swap-horizontal', kosullar: 'git-branch', fiilimsiler: 'flash', 'isim-cumleleri': 'chatbox-ellipses',
  'sifat-cumleleri': 'link', baglaclar: 'git-merge', edatlar: 'navigate', isimler: 'cube', 'sifat-zarf': 'color-palette', 'cumle-yapisi': 'layers', 'sinav-taktikleri': 'trophy',
};
/** A category added to the server later than this version of the app gets a plain book. */
export const categoryIcon = (key: string): IconName => ICONS[key] ?? 'book';

export const openTopic = (topic: Pick<GrammarTopic, 'key'>) => router.push({ pathname: '/topic/[key]', params: { key: topic.key } });

export function TopicRow({ topic }: { topic: GrammarTopic }) {
  const color = useColors();
  const mine = useStore((s) => s.myGrammar);
  const learned = isLearned(mine, topic);
  const open = useStore((s) => isTopicOpen(s.grammar, s.premium, topic.key));
  const hasNote = topic.cards.some((card) => noteOf(mine, card.key) !== '');
  const { answered, right } = topicScore(mine, topic);
  return (
    <Pressable accessibilityRole="link" onPress={() => openTopic(topic)} style={({ pressed }) => pressed && { opacity: 0.8 }}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="heading">{topic.title}</Txt>
          <Txt variant="soft">{topic.summaryTr}</Txt>
          <Txt variant="small">{topic.cards.length} kart, {answered > 0 ? `${answered} soruda ${right} doğru` : `${topic.questions.length} soru`}{hasNote ? ', notun var' : ''}</Txt>
        </View>
        {learned ? <LearnedTick size={28} /> : open ? <Ionicons name="chevron-forward" size={20} color={color.soft} />
          : <Ionicons name="lock-closed" size={20} color={color.soft} accessibilityLabel="Abonelikle açılır" />}
      </Card>
    </Pressable>
  );
}

/** An English sentence with the part the card is about marked, in the same colour as the roots. */
function Marked({ text }: { text: string }) {
  const color = useColors();
  return (
    <Txt variant="reading" accessibilityLanguage="en">
      {markedParts(text).map((part, i) => (i % 2 === 0 ? part : <Txt key={i} variant="reading" style={{ backgroundColor: color.mark, color: color.onMark }}>{part}</Txt>))}
    </Txt>
  );
}

export function GrammarCardView({ card, number, total }: { card: GrammarCard; number: number; total: number }) {
  const color = useColors();
  return (
    <Card style={{ gap: 14 }}>
      <View style={{ gap: 2 }}>
        <Txt variant="small">Kart {number} / {total}</Txt>
        <Txt accessibilityRole="header" style={{ fontFamily: font.title, fontSize: 21, lineHeight: 28 }}>{card.title}</Txt>
      </View>
      {card.pattern ? (
        <View style={{ backgroundColor: color.right, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, gap: 2 }}>
          <Txt variant="small" style={{ color: color.link }}>Nasıl kurulur?</Txt>
          <Txt variant="strong" style={{ color: color.link }}>{card.pattern}</Txt>
        </View>
      ) : null}
      {card.textTr ? <Txt>{card.textTr}</Txt> : null}
      {card.points.length > 0 ? (
        <View style={{ gap: 8 }}>
          {card.points.map((point) => (
            <View key={point} style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 9, backgroundColor: color.green }} />
              <Txt style={{ flex: 1 }}>{point}</Txt>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ gap: 14 }}>
        {card.examples.map((example) => (
          <View key={example.en} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Marked text={example.en} />
              <Txt variant="soft">{example.tr}</Txt>
            </View>
            <SpeakButton text={plain(example.en)} audio={example.audio} />
          </View>
        ))}
      </View>
      {card.warningTr ? (
        <View style={{ flexDirection: 'row', gap: 10, backgroundColor: color.flameBack, borderRadius: 14, padding: 14 }}>
          <Ionicons name="alert-circle" size={20} color={color.flame} style={{ marginTop: 1 }} />
          <View style={{ flex: 1 }}>
            <Txt variant="strong" style={{ color: color.flame }}>Dikkat</Txt>
            <Txt>{card.warningTr}</Txt>
          </View>
        </View>
      ) : null}
      <Note cardKey={card.key} title={card.title} />
    </Card>
  );
}

/** The user's own note under a card. Every letter is saved on the phone at once; it is sent when they stop writing. */
function Note({ cardKey, title }: { cardKey: string; title: string }) {
  const color = useColors();
  const text = useStore((s) => noteOf(s.myGrammar, cardKey));
  const [open, setOpen] = useState(false);
  const changed = useRef(false);

  const finish = () => {
    if (!changed.current) return;
    changed.current = false;
    sync();
  };
  // Leaving the page does not always take the focus away first.
  useEffect(() => finish, []);

  const change = (next: string) => {
    changed.current = true;
    writeNote(cardKey, next);
  };
  const askDelete = () => confirmDanger('Notun silinsin mi?', `“${title}” kartındaki notun silinecek. Geri alınamaz.`, 'Sil', () => {
    change('');
    setOpen(false);
    finish();
  });

  if (!open && text === '') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`Not ekle: ${title}`} onPress={() => setOpen(true)}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, opacity: pressed ? 0.6 : 1 })}>
        <Ionicons name="create-outline" size={20} color={color.link} />
        <Txt variant="strong" style={{ color: color.link }}>Not ekle</Txt>
      </Pressable>
    );
  }
  return (
    <View style={{ backgroundColor: color.sunk, borderRadius: 14, paddingHorizontal: 14, paddingTop: 6, paddingBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Txt variant="strong" style={{ flex: 1 }}>Notun</Txt>
        {text ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Notu sil" onPress={askDelete} style={{ width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' }}>
            <Ionicons name="trash-outline" size={19} color={color.soft} />
          </Pressable>
        ) : <View style={{ height: 44 }} />}
      </View>
      <TextInput value={text} onChangeText={change} autoFocus={open} multiline maxLength={NOTE_LIMIT} accessibilityLabel={`Notun: ${title}`}
        placeholder="Kendi cümlenle yaz, daha kolay hatırlarsın." placeholderTextColor={color.soft} textAlignVertical="top"
        onBlur={() => {
          if (text !== '' && text.trim() === '') change('');
          if (text.trim() === '') setOpen(false);
          finish();
        }}
        style={{ minHeight: 84, fontSize: 16, lineHeight: 24, fontFamily: font.text, color: color.ink, paddingVertical: 4 }} />
      <Txt variant="small">{text.length > NOTE_LIMIT - 200 ? `${NOTE_LIMIT - text.length} karakter kaldı.` : 'Yazdıkça kaydedilir.'}</Txt>
    </View>
  );
}

export function GrammarQuestionView({ question, number, onAnswer }: { question: GrammarQuestion; number: number; onAnswer: (isCorrect: boolean) => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  // How it went before this page was opened; the answer given now must not change the line.
  const [before] = useState(() => getState().myGrammar.results[question.key]);
  const answer = (option: string) => {
    setSelected(option);
    answerGrammarQuestion(question, option);
    onAnswer(option === question.answer);
  };
  return (
    <Card style={{ gap: 12 }}>
      <Txt variant="small">Soru {number}{before ? (before.isCorrect ? ', geçen sefer bildin' : ', geçen sefer bilemedin') : ''}</Txt>
      <Txt variant="reading">{question.prompt}</Txt>
      <View style={{ gap: 8 }}>
        {question.options.map((option) => (
          <Choice key={option} reading label={option} disabled={selected !== null} onPress={() => answer(option)}
            result={selected === null ? undefined : option === question.answer ? 'right' : option === selected ? 'wrong' : undefined} />
        ))}
      </View>
      {selected !== null ? (
        <View accessibilityLiveRegion="polite">
          <Txt variant="strong">{selected === question.answer ? 'Doğru' : `Doğrusu: ${question.answer}`}</Txt>
          <Txt variant="soft">{question.explanationTr}</Txt>
        </View>
      ) : null}
    </Card>
  );
}
