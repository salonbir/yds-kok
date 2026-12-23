import { Pressable } from 'react-native';

import { allTopics, noteOf } from '@/core/grammar';
import { useStore } from '@/data/store';
import { Card, Screen, Txt } from '@/ui/components';
import { openTopic } from '@/ui/grammar';
import { useColors } from '@/ui/theme';

/** All notes in the order of the topics, so they read like the user's own grammar book. */
export default function Notes() {
  const color = useColors();
  const grammar = useStore((s) => s.grammar);
  const mine = useStore((s) => s.myGrammar);
  const notes = allTopics(grammar).flatMap((topic) => topic.cards.map((card) => ({ topic, card, text: noteOf(mine, card.key) }))).filter((note) => note.text !== '');
  return (
    <Screen top={false}>
      {notes.length === 0 ? <Txt variant="soft">Henüz notun yok. Bir gramer kartının altındaki “Not ekle”ye dokun.</Txt> : null}
      {notes.map(({ topic, card, text }) => (
        <Pressable key={card.key} accessibilityRole="link" accessibilityHint="Konuyu açar" onPress={() => openTopic(topic)} style={({ pressed }) => pressed && { opacity: 0.8 }}>
          <Card style={{ gap: 6 }}>
            <Txt variant="small">{topic.title}</Txt>
            <Txt variant="strong">{card.title}</Txt>
            <Txt>{text}</Txt>
            <Txt variant="strong" style={{ color: color.link }}>Karta git</Txt>
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
