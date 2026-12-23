import { Box, Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, clickable, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, padding, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

import type { WidgetFamily, WidgetWord } from '@/core/widget';

// The code after 'widget' runs on its own outside the app: everything it uses has to be inside the function.
// Android cannot be given a plan for later as iOS can. Instead the phone redraws the widget every hour
// (plugins/with-hourly-widgets.js) and the widget itself works out from the clock what to show.

export type WordProps = { words: WidgetWord[]; start: number; skipped: number };
export type FamilyProps = { family: WidgetFamily | null; pageSize: number; start: number };

const WordView = (props: WordProps) => {
  'widget';
  const { words, start, skipped } = props;
  if (words.length === 0) {
    return (
      <Column verticalArrangement="center" modifiers={[fillMaxSize(), background('#0B5D46'), cornerRadius(24), paddingAll(16), openURL('ydskok://')]}>
        <Text color="#FFFFFF" style={{ fontSize: 22, fontWeight: 'bold' }}>Kök</Text>
        <Text color="#FFFFFF" style={{ fontSize: 14 }}>Uygulamayı aç, kelimelerin burada çıksın.</Text>
      </Column>
    );
  }
  // eslint-disable-next-line react-hooks/purity -- not a React component: the phone calls this once for each drawing.
  const hours = Math.max(0, Math.floor((Date.now() - start) / 3600000));
  const word = words[(hours + skipped) % words.length];
  const length = word.before.length + word.root.length + word.after.length;
  const big = { fontSize: length > 14 ? 21 : length > 10 ? 25 : 30, fontWeight: 'bold' } as const;
  return (
    <Box modifiers={[fillMaxSize(), background(word.color), cornerRadius(24), openURL(`ydskok://word/${word.key}`)]}>
      <Column verticalArrangement="center" modifiers={[fillMaxSize(), padding(16, 12, 16, 12)]}>
        <Text color="#FFFFFFD1" maxLines={1} style={{ fontSize: 13 }}>{word.rootLine}</Text>
        <Row>
          <Text color="#FFFFFF" maxLines={1} style={big}>{word.before}</Text>
          <Text color="#FFCF99" maxLines={1} style={big}>{word.root}</Text>
          <Text color="#FFFFFF" maxLines={1} style={big}>{word.after}</Text>
        </Row>
        <Text color="#FFFFFF" maxLines={1} style={{ fontSize: 16 }}>{word.meaning}</Text>
      </Column>
      {words.length > 1 ? (
        <Box contentAlignment="topEnd" modifiers={[fillMaxSize()]}>
          <Box modifiers={[padding(16, 12, 16, 16), clickable(() => ({ skipped: skipped + 1 }))]}>
            <Text color="#FFCF99" style={{ fontSize: 14, fontWeight: 'bold' }}>Sonraki ›</Text>
          </Box>
        </Box>
      ) : null}
    </Box>
  );
};

const FamilyView = (props: FamilyProps) => {
  'widget';
  const { family, pageSize, start } = props;
  if (!family) {
    return (
      <Column verticalArrangement="center" modifiers={[fillMaxSize(), background('#0B5D46'), cornerRadius(24), paddingAll(16), openURL('ydskok://')]}>
        <Text color="#FFFFFF" style={{ fontSize: 22, fontWeight: 'bold' }}>Kök</Text>
        <Text color="#FFFFFF" style={{ fontSize: 14 }}>Uygulamayı aç, çalıştığın kelime ailesi burada çıksın.</Text>
      </Column>
    );
  }
  // eslint-disable-next-line react-hooks/purity -- not a React component: the phone calls this once for each drawing.
  const hours = Math.max(0, Math.floor((Date.now() - start) / 3600000));
  const page = hours % Math.max(1, Math.ceil(family.rows.length / pageSize));
  return (
    <Column modifiers={[fillMaxSize(), background(family.color), cornerRadius(24), padding(18, 16, 18, 12), openURL(`ydskok://root/${family.key}`)]}>
      <Text color="#FFCF99" maxLines={1} style={{ fontSize: 24, fontWeight: 'bold' }}>{`${family.form} = ${family.meaning}`}</Text>
      <Text color="#FFFFFFD1" maxLines={1} style={{ fontSize: 13 }}>
        {family.seen === 0 ? `${family.total} kelimelik aile. İlk dersin bunlarla başlıyor:` : `${family.total} kelimenin ${family.seen} tanesini gördün`}
      </Text>
      <Spacer modifiers={[height(6)]} />
      {family.rows.slice(page * pageSize, (page + 1) * pageSize).map((word) => (
        <Column key={word.key} modifiers={[fillMaxWidth(), padding(0, 4, 0, 4), openURL(`ydskok://word/${word.key}`)]}>
          <Row>
            <Text color="#FFFFFF" maxLines={1} style={{ fontSize: 19, fontWeight: 'bold' }}>{word.before}</Text>
            <Text color="#FFCF99" maxLines={1} style={{ fontSize: 19, fontWeight: 'bold' }}>{word.root}</Text>
            <Text color="#FFFFFF" maxLines={1} style={{ fontSize: 19, fontWeight: 'bold' }}>{word.after}</Text>
          </Row>
          <Text color="#FFFFFFD1" maxLines={1} style={{ fontSize: 14 }}>{word.meaning}</Text>
        </Column>
      ))}
    </Column>
  );
};

export const WordWidget = createWidget<WordProps>('WordWidget', WordView, { words: [], start: 0, skipped: 0 });
export const FamilyWidget = createWidget<FamilyProps>('FamilyWidget', FamilyView, { family: null, pageSize: 4, start: 0 });
