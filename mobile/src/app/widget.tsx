import { useState } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { FAMILY_PAGE, widgetFamily, widgetWords, type WidgetWord } from '@/core/widget';
import { useSource, useStore } from '@/data/store';
import { Card, Chip, Screen, Section, Txt } from '@/ui/components';
import { font, onDeep, rootColor, useColors } from '@/ui/theme';

type Phone = 'ios' | 'android';
const STEPS: Record<Phone, { title: string; text: string; steps: string[] }[]> = {
  ios: [
    { title: 'Kilit ekranına ekle', text: 'Telefonu eline her alışında kelimeyi görürsün.', steps: [
      'Kilit ekranına basılı tut, Özelleştir’e dokun.',
      'Kilit Ekranı’nı seç, saatin altındaki alana dokun.',
      'Listeden Kök’ü bul, kelime kutusunu ekle.',
    ] },
    { title: 'Ana ekrana ekle', text: 'Daha büyük: kelime ya da bütün aile.', steps: [
      'Ana ekranda boş bir yere basılı tut.',
      'Düzenle’ye, sonra Araç Takımı Ekle’ye dokun.',
      'Kök’ü ara, beğendiğin boyu ekle.',
    ] },
  ],
  android: [
    { title: 'Ana ekrana ekle', text: 'Adımların adı telefon markasına göre biraz değişebilir.', steps: [
      'Ana ekranda boş bir yere basılı tut.',
      'Widget’lar yazısına dokun, listeden Kök’ü bul.',
      'Kelime ya da Kelime ailesi’ni ekrana sürükle.',
    ] },
  ],
};

export default function WidgetGuide() {
  const roots = useStore((s) => s.roots);
  const progress = useStore((s) => s.progress);
  const source = useSource();
  const [now] = useState(() => new Date());
  const [phone, setPhone] = useState<Phone>(Platform.OS === 'android' ? 'android' : 'ios');
  const colorOf = (key: string) => rootColor(roots, key);
  const words = widgetWords(roots, progress, now, colorOf, source);
  const family = widgetFamily(roots, progress, now, colorOf, source);
  const started = Object.keys(progress).length > 0;
  return (
    <Screen top={false}>
      <Txt variant="soft">Çalıştığın kelimeler telefonunun ekranında sırayla çıkar. Uygulamayı açmadan, gün içinde defalarca görürsün. Bir kelimeye dokununca sayfası açılır.</Txt>
      {/* On a phone only its own steps make sense; the browser shows both. */}
      {Platform.OS === 'web' ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="iPhone" selected={phone === 'ios'} onPress={() => setPhone('ios')} />
          <Chip label="Android" selected={phone === 'android'} onPress={() => setPhone('android')} />
        </View>
      ) : null}
      <>
        {words.length > 0 && family ? (
          <Section title="Böyle görünecek" text={started ? 'Bunlar senin kelimelerin. Ekrandaki yazı tipi telefonuna göre biraz değişir.' : 'İlk dersinin kelimeleriyle bir örnek.'}>
            {phone === 'ios' ? <LockPreview word={words[0]} /> : null}
            <WordPreview word={words[1 % words.length]} next={phone === 'android' && words.length > 1} />
            <Tile color={family.color} style={{ gap: 12 }}>
              <View>
                <Txt style={{ fontFamily: font.word, fontSize: 24, lineHeight: 32, color: onDeep.seen }}>{family.form} = {family.meaning}</Txt>
                <Txt variant="small" style={{ color: onDeep.soft }}>{family.seen === 0 ? `${family.total} kelimelik aile` : `${family.total} kelimenin ${family.seen} tanesini gördün`}</Txt>
              </View>
              {family.rows.slice(0, FAMILY_PAGE).map((word) => (
                <View key={word.key}>
                  <Parts word={word} size={20} />
                  <Txt variant="small" style={{ color: onDeep.soft }}>{word.meaning}</Txt>
                </View>
              ))}
            </Tile>
          </Section>
        ) : null}
      </>
      {STEPS[phone].map(({ title, text, steps }) => (
        <Section key={title} title={title} text={text}>
          <Card style={{ gap: 14 }}>{steps.map((step, i) => <StepRow key={step} number={i + 1} text={step} />)}</Card>
        </Section>
      ))}
      <Section title="Hangi kelimeler çıkar?">
        <Card style={{ gap: 8 }}>
          <Txt>Önce bugün çalıştıkların ve tekrar zamanı gelenler, sonra sıradakiler. Kelime yaklaşık saatte bir değişir.</Txt>
          <Txt variant="soft">{phone === 'ios'
            ? 'Uygulamayı birkaç gün açmazsan son kelime ekranda kalır. Açınca liste yenilenir.'
            : 'Beklemek istemezsen widget’taki Sonraki yazısına dokun.'}</Txt>
        </Card>
      </Section>
    </Screen>
  );
}

function StepRow({ number, text }: { number: number; text: string }) {
  const color = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: color.right }}>
        <Txt variant="strong" style={{ fontSize: 14, lineHeight: 18, color: color.link }}>{number}</Txt>
      </View>
      <Txt style={{ flex: 1, paddingTop: 2 }}>{text}</Txt>
    </View>
  );
}

const Tile = ({ color, style, children }: { color: string; style?: StyleProp<ViewStyle>; children: React.ReactNode }) =>
  <View style={[{ backgroundColor: color, borderRadius: 26, padding: 18 }, style]}>{children}</View>;

function Parts({ word, size }: { word: WidgetWord; size: number }) {
  return (
    <Txt accessibilityLanguage="en" style={{ fontFamily: font.word, fontSize: size, lineHeight: size * 1.35, color: onDeep.ink }}>
      {word.before}<Txt style={{ fontFamily: font.word, fontSize: size, lineHeight: size * 1.35, color: onDeep.seen }}>{word.root}</Txt>{word.after}
    </Txt>
  );
}

/** iOS decides the colours of the lock screen, so the example has none either. */
function LockPreview({ word }: { word: WidgetWord }) {
  return (
    <Tile color="#2B3A42" style={{ alignItems: 'center', gap: 6, paddingVertical: 24 }}>
      <Txt style={{ fontFamily: font.title, fontSize: 58, lineHeight: 66, color: onDeep.ink }}>09:41</Txt>
      <View style={{ width: 172 }}>
        <Txt accessibilityLanguage="en" numberOfLines={1} style={{ fontFamily: font.word, fontSize: 18, lineHeight: 24, color: onDeep.ink }}>{word.before + word.root + word.after}</Txt>
        <Txt numberOfLines={1} style={{ fontSize: 14, lineHeight: 19, color: onDeep.ink }}>{word.meaning}</Txt>
        <Txt numberOfLines={1} style={{ fontSize: 12, lineHeight: 17, color: onDeep.soft }}>{word.rootLine}</Txt>
      </View>
    </Tile>
  );
}

function WordPreview({ word, next }: { word: WidgetWord; next: boolean }) {
  return (
    <Tile color={word.color}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <Txt variant="small" style={{ color: onDeep.soft, flexShrink: 1 }}>{word.rootLine}</Txt>
        {next ? <Txt variant="small" style={{ fontFamily: font.strong, color: onDeep.seen }}>Sonraki ›</Txt> : null}
      </View>
      <Parts word={word} size={30} />
      <Txt style={{ color: onDeep.ink }}>{word.meaning}</Txt>
      {next ? null : <Txt variant="small" style={{ color: onDeep.soft }}>{word.formation}</Txt>}
    </Tile>
  );
}
