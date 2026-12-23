import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { allTopics, isLearned, nextTopic, searchTopics } from '@/core/grammar';
import { useStore } from '@/data/store';
import { Bar, Button, Card, ContentGate, IconBadge, LearnedTick, Screen, SearchField, Section, Txt } from '@/ui/components';
import { categoryIcon, openTopic, TopicRow } from '@/ui/grammar';
import { useColors } from '@/ui/theme';

export default function Grammar() {
  const color = useColors();
  const grammar = useStore((s) => s.grammar);
  const mine = useStore((s) => s.myGrammar);
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query.trim());
  const found = useMemo(() => (search ? searchTopics(grammar, mine, search) : []), [grammar, mine, search]);

  const topics = allTopics(grammar);
  const learned = topics.filter((topic) => isLearned(mine, topic)).length;
  const next = nextTopic(grammar, mine);
  const notes = Object.values(mine.notes).filter((note) => note.value !== '').length;
  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Txt variant="title" accessibilityRole="header">Gramer</Txt>
        <Txt variant="soft">YDS ve YÖKDİL’de çıkan yapılar, kısa kartlarla. Oku, soruları çöz, kendi notunu ekle.</Txt>
      </View>
      <ContentGate of="grammar">
        <SearchField value={query} onChange={setQuery} placeholder="Konu ya da yapı ara: unless, edat, wish" />
        {search ? (
          <>
            <Txt variant="soft" accessibilityLiveRegion="polite">{found.length > 0 ? `${found.length} konu` : 'Bu aramaya uyan konu yok. İngilizce yapının kendisini de yazabilirsin.'}</Txt>
            {found.map((topic) => <TopicRow key={topic.key} topic={topic} />)}
          </>
        ) : (
          <>
            <Card style={{ gap: 12 }}>
              <Txt variant="strong">{learned === topics.length ? 'Bütün konuları öğrendin' : `${topics.length} konunun ${learned} tanesini öğrendin`}</Txt>
              <Bar value={topics.length ? learned / topics.length : 0} label="Öğrenilen konular" />
              {next ? (
                <>
                  <Txt variant="soft">{learned === 0 ? 'Nereden başlayacağını bilmiyorsan ilk konu:' : 'Sıradaki konu:'} {next.title}</Txt>
                  <Button icon="play" label={learned === 0 ? 'İlk konuya başla' : 'Devam et'} onPress={() => openTopic(next)} />
                </>
              ) : null}
            </Card>
            {notes > 0 ? (
              <Pressable accessibilityRole="link" onPress={() => router.push('/notes')} style={({ pressed }) => pressed && { opacity: 0.8 }}>
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <IconBadge name="create" />
                  <View style={{ flex: 1 }}>
                    <Txt variant="strong">Notlarım</Txt>
                    <Txt variant="soft">Kartlara yazdığın {notes} not bir arada.</Txt>
                  </View>
                  <Ionicons name="chevron-forward" size={20} color={color.soft} />
                </Card>
              </Pressable>
            ) : null}
            <Section title="Bölümler" text="Sırayla gidebilir ya da eksik olduğun bölümden başlayabilirsin.">
              {grammar.map((category) => {
                const done = category.topics.filter((topic) => isLearned(mine, topic)).length;
                const all = done === category.topics.length;
                return (
                  <Pressable key={category.key} accessibilityRole="link" onPress={() => router.push({ pathname: '/grammar/[key]', params: { key: category.key } })}
                    style={({ pressed }) => pressed && { opacity: 0.8 }}>
                    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                      <IconBadge name={categoryIcon(category.key)} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Txt variant="heading">{category.title}</Txt>
                        <Txt variant="soft">{category.summaryTr}</Txt>
                        <Txt variant="small">{all ? `${done} konunun hepsini öğrendin` : done > 0 ? `${done} / ${category.topics.length} konu öğrendin` : `${category.topics.length} konu`}</Txt>
                      </View>
                      {all ? <LearnedTick size={28} /> : <Ionicons name="chevron-forward" size={20} color={color.soft} />}
                    </Card>
                  </Pressable>
                );
              })}
            </Section>
          </>
        )}
      </ContentGate>
    </Screen>
  );
}
