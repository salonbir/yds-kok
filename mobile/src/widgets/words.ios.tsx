import { Link, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, lineLimit, minimumScaleFactor, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { WidgetFamily, WidgetWord } from '@/core/widget';

// The code after 'widget' runs on its own outside the app: everything it uses has to be inside the function.

// Nothing to show means the field is left out, never null: iOS cannot store null and the app would close as it opens.
export type WordProps = { word?: WidgetWord };
export type FamilyProps = { family?: WidgetFamily };

/** One word: on the lock screen in the colours of the system, on the home screen in the colour of its root. */
const WordView = ({ word }: WordProps, environment: WidgetEnvironment) => {
  'widget';
  const size = environment.widgetFamily;
  const onLock = size === 'accessoryRectangular' || size === 'accessoryInline';
  if (!word) {
    if (size === 'accessoryInline') return <Text modifiers={[containerBackground('clear', 'widget')]}>Kök: uygulamayı aç</Text>;
    return (
      <VStack alignment="leading" spacing={4} modifiers={[containerBackground(onLock ? 'clear' : '#0B5D46', 'widget')]}>
        <Text modifiers={[font({ size: onLock ? 15 : 20, weight: 'bold' }), foregroundStyle('#FFFFFF')]}>Kök</Text>
        <Text modifiers={[font({ size: 13 }), foregroundStyle('#FFFFFF')]}>Uygulamayı aç, kelimelerin burada çıksın.</Text>
      </VStack>
    );
  }
  const url = widgetURL(`ydskok://word/${word.key}`);
  const lemma = word.before + word.root + word.after;
  if (size === 'accessoryInline') return <Text modifiers={[containerBackground('clear', 'widget'), url]}>{`${lemma}: ${word.meaning}`}</Text>;
  if (size === 'accessoryRectangular') {
    return (
      <HStack modifiers={[containerBackground('clear', 'widget'), url]}>
        <VStack alignment="leading" spacing={1}>
          <Text modifiers={[font({ size: 18, weight: 'bold', design: 'serif' }), lineLimit(1), minimumScaleFactor(0.6)]}>{lemma}</Text>
          <Text modifiers={[font({ size: 14, weight: 'medium' }), lineLimit(1), minimumScaleFactor(0.7)]}>{word.meaning}</Text>
          <Text modifiers={[font({ size: 12 }), lineLimit(1), minimumScaleFactor(0.7)]}>{word.rootLine}</Text>
        </VStack>
        <Spacer />
      </HStack>
    );
  }
  const wide = size === 'systemMedium';
  return (
    <HStack modifiers={[containerBackground(word.color, 'widget'), url]}>
      <VStack alignment="leading" spacing={3}>
        <Text modifiers={[font({ size: 13, weight: 'medium' }), foregroundStyle('#FFFFFFD1'), lineLimit(1), minimumScaleFactor(0.7)]}>{word.rootLine}</Text>
        <Spacer />
        <Text modifiers={[font({ size: wide ? 32 : 23, weight: 'semibold', design: 'serif' }), foregroundStyle('#FFFFFF'), lineLimit(1), minimumScaleFactor(0.5)]}>
          <Text>{word.before}</Text>
          <Text modifiers={[foregroundStyle('#FFCF99')]}>{word.root}</Text>
          <Text>{word.after}</Text>
        </Text>
        <Text modifiers={[font({ size: wide ? 17 : 15, weight: 'medium' }), foregroundStyle('#FFFFFF'), lineLimit(2), minimumScaleFactor(0.8)]}>{word.meaning}</Text>
        {wide ? <Text modifiers={[font({ size: 13 }), foregroundStyle('#FFFFFFD1'), lineLimit(2), minimumScaleFactor(0.7)]}>{word.formation}</Text> : null}
      </VStack>
      <Spacer />
    </HStack>
  );
};

/** The root on top and its family below it. Every word opens its own page. */
const FamilyView = ({ family }: FamilyProps) => {
  'widget';
  if (!family) {
    return (
      <VStack alignment="leading" spacing={6} modifiers={[containerBackground('#0B5D46', 'widget')]}>
        <Text modifiers={[font({ size: 24, weight: 'bold' }), foregroundStyle('#FFFFFF')]}>Kök</Text>
        <Text modifiers={[font({ size: 15 }), foregroundStyle('#FFFFFF')]}>Uygulamayı aç, çalıştığın kelime ailesi burada çıksın.</Text>
      </VStack>
    );
  }
  return (
    <HStack modifiers={[containerBackground(family.color, 'widget'), widgetURL(`ydskok://root/${family.key}`)]}>
      <VStack alignment="leading" spacing={10}>
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[font({ size: 26, weight: 'semibold', design: 'serif' }), foregroundStyle('#FFCF99'), lineLimit(1), minimumScaleFactor(0.6)]}>{`${family.form} = ${family.meaning}`}</Text>
          <Text modifiers={[font({ size: 13 }), foregroundStyle('#FFFFFFD1'), lineLimit(1)]}>
            {family.seen === 0 ? `${family.total} kelimelik aile. İlk dersin bunlarla başlıyor:` : `${family.total} kelimenin ${family.seen} tanesini gördün`}
          </Text>
        </VStack>
        {family.rows.map((word) => (
          <Link key={word.key} destination={`ydskok://word/${word.key}`}>
            <VStack alignment="leading" spacing={1}>
              <Text modifiers={[font({ size: 20, weight: 'semibold', design: 'serif' }), foregroundStyle('#FFFFFF'), lineLimit(1), minimumScaleFactor(0.6)]}>
                <Text>{word.before}</Text>
                <Text modifiers={[foregroundStyle('#FFCF99')]}>{word.root}</Text>
                <Text>{word.after}</Text>
              </Text>
              <Text modifiers={[font({ size: 14 }), foregroundStyle('#FFFFFFD1'), lineLimit(1)]}>{word.meaning}</Text>
            </VStack>
          </Link>
        ))}
        <Spacer />
      </VStack>
      <Spacer />
    </HStack>
  );
};

export const WordWidget = createWidget<WordProps>('WordWidget', WordView, {});
export const FamilyWidget = createWidget<FamilyProps>('FamilyWidget', FamilyView, {});
