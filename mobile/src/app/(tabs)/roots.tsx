import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isRootOpen } from '@/core/access';
import { nextNew, rootProgress } from '@/core/session';
import type { Root, Word } from '@/core/types';
import { useSource, useStore } from '@/data/store';
import { Bar, Card, LearnedTick, SearchField, Txt } from '@/ui/components';
import { font, useColors } from '@/ui/theme';
import { RootTile, WordRow } from '@/ui/word';

type Item = { type: 'root'; root: Root } | { type: 'word'; word: Word };

const openRoot = (root: Root) => router.push({ pathname: '/root/[key]', params: { key: root.key } });

export default function Roots() {
  const color = useColors();
  const insets = useSafeAreaInsets();
  const roots = useStore((s) => s.roots);
  const progress = useStore((s) => s.progress);
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query.trim());

  const now = nextNew(useSource(), progress).root;
  const learnedRoots = roots.filter((root) => rootProgress(root, progress).done).length;

  // Without a search the roots are listed, in the order of the lessons; with one, the words themselves are the answer.
  const items = useMemo<Item[]>(() => {
    if (!search) return roots.map((root) => ({ type: 'root', root }));
    const text = search.toLocaleLowerCase('tr');
    // English words must also match when a Turkish keyboard capitalises them.
    const english = search.toLowerCase();
    return roots.flatMap((root) => {
      const wholeFamily = root.form.includes(english) || root.meaningTr.toLocaleLowerCase('tr') === text;
      return root.words
        .filter((word) => wholeFamily || word.lemma.includes(english)
          || word.meaningsTr.some((meaning) => meaning.toLocaleLowerCase('tr').includes(text)))
        .map((word): Item => ({ type: 'word', word }));
    });
  }, [roots, search]);

  return (
    <View style={{ flex: 1, backgroundColor: color.page }}>
      <FlatList
        contentContainerStyle={{ width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 18, paddingTop: insets.top + 20, paddingBottom: 32, gap: 12 }}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        data={items}
        keyExtractor={(item) => (item.type === 'root' ? item.root.key : item.word.key)}
        renderItem={({ item }) => (item.type === 'root' ? <RootCard root={item.root} current={item.root === now} /> : <Card style={{ paddingVertical: 4 }}><WordRow word={item.word} /></Card>)}
        ListEmptyComponent={<Txt variant="soft">Bu aramaya uyan kelime yok. Türkçe anlamla da arayabilirsin.</Txt>}
        ListHeaderComponent={(
          <View style={{ gap: 14, paddingBottom: 4 }}>
            <View style={{ gap: 4 }}>
              <Txt variant="title" accessibilityRole="header">Kökler</Txt>
              <Txt variant="soft">Köke dokun, ondan türeyen kelimeleri gör. Ailesinin hepsini öğrendiğin kök yeşil tik alır.</Txt>
            </View>
            <SearchField value={query} onChange={setQuery} placeholder="Kök, kelime ya da anlam ara" />
            {search ? <Txt variant="soft" accessibilityLiveRegion="polite">{items.length} kelime</Txt> : roots.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Txt variant="strong">{roots.length} kökün {learnedRoots} tanesini öğrendin</Txt>
                <Bar value={learnedRoots / roots.length} label="Öğrenilen kökler" />
              </View>
            ) : null}
          </View>
        )}
      />
      {/* Keeps the clock readable while the list scrolls under it. */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: color.page }} />
    </View>
  );
}

function RootCard({ root, current }: { root: Root; current: boolean }) {
  const color = useColors();
  const progress = useStore((s) => s.progress);
  const open = useStore((s) => isRootOpen(s.roots, s.premium, root.key));
  const { seen, learned, done } = rootProgress(root, progress);
  const total = root.words.length;
  const [form, ...others] = root.form.split(' / ');
  return (
    <Pressable accessibilityRole="link" onPress={() => openRoot(root)} style={({ pressed }) => pressed && { opacity: 0.8 }}>
      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          {/* All forms side by side would leave no room for the meaning. */}
          <View style={{ minWidth: 92 }}><RootTile root={{ key: root.key, form }} size={24} /></View>
          <View style={{ flex: 1 }}>
            <Txt variant="heading">{root.meaningTr}</Txt>
            {others.length > 0 ? <Txt variant="small">{others.join(', ')} olarak da geçer</Txt> : null}
            <Txt variant="soft">{done ? `${total} kelimenin hepsini öğrendin` : learned > 0 ? `${learned} / ${total} kelime öğrendin` : seen > 0 ? `${total} kelime, ${seen} tanesini gördün` : `${total} kelime`}</Txt>
          </View>
          {done ? <LearnedTick size={28} /> : open ? <Ionicons name="chevron-forward" size={20} color={color.soft} />
            : <Ionicons name="lock-closed" size={20} color={color.soft} accessibilityLabel="Abonelikle açılır" />}
        </View>
        {seen > 0 && !done ? <Bar value={learned / total} label={`${root.form} kökünde öğrenilen kelimeler`} /> : null}
        {current ? <Txt variant="small" style={{ color: color.link, fontFamily: font.strong }}>Dersler şimdi bu kökte</Txt> : null}
      </Card>
    </Pressable>
  );
}
