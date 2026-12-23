import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextProps, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import type { Stage, Word } from '@/core/types';
import { refreshContent, useStore } from '@/data/store';

import { speak, stopSpeaking, useIsPlaying } from './sound';
import { font, onDeep, themed, useColors } from './theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

const VARIANTS = StyleSheet.create({
  title: { fontSize: 30, lineHeight: 36, fontFamily: font.title, letterSpacing: -0.5 },
  heading: { fontSize: 19, lineHeight: 25, fontFamily: font.strong },
  strong: { fontSize: 16, lineHeight: 23, fontFamily: font.strong },
  body: { fontSize: 16, lineHeight: 24, fontFamily: font.text },
  soft: { fontSize: 15, lineHeight: 22, fontFamily: font.text },
  small: { fontSize: 13, lineHeight: 18, fontFamily: font.text },
  reading: { fontSize: 18, lineHeight: 28, fontFamily: font.reading },
});

export function Txt({ variant = 'body', style, ...props }: TextProps & { variant?: keyof typeof VARIANTS }) {
  const color = useColors();
  return <Text {...props} style={[{ color: variant === 'soft' || variant === 'small' ? color.soft : color.ink }, VARIANTS[variant], style]} />;
}

/**
 * `footer` stays in reach of the thumb while the content scrolls. `hero` runs to the edges of the screen, also under the clock;
 * `heroColor` stays behind the clock while the page scrolls.
 */
export function Screen({ children, footer, hero, heroColor, top = true }: {
  children: ReactNode; footer?: ReactNode; hero?: ReactNode; heroColor?: string; top?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const color = useColors();
  // Tabs stay alive behind each other; only the visible one may set the colour of the clock.
  const focused = useIsFocused();
  return (
    // Keeps a text field above the keyboard: iOS does it inside the ScrollView, Android needs the padding.
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS === 'android'} style={styles.page}>
      {focused ? <StatusBar style={heroColor ? 'light' : 'auto'} /> : null}
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 36 }}>
        {hero}
        <View style={[styles.content, { paddingTop: (top && !hero ? insets.top : 0) + 20 }]}>{children}</View>
      </ScrollView>
      {top ? <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, backgroundColor: heroColor ?? color.page }} /> : null}
      {footer ? <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return <View style={[styles.card, style]}>{children}</View>;
}

/** A heading, one line that explains what the part below is for, and the part itself. */
export function Section({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10, marginTop: 10 }}>
      <View>
        <Txt variant="heading" accessibilityRole="header">{title}</Txt>
        {text ? <Txt variant="soft">{text}</Txt> : null}
      </View>
      {children}
    </View>
  );
}

export function Button({ label, onPress, kind = 'primary', icon, disabled }: {
  label: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'light' | 'danger'; icon?: IconName; disabled?: boolean;
}) {
  const color = useColors();
  const styles = useStyles();
  const ink = kind === 'primary' ? color.onGreen : kind === 'danger' ? color.wrongInk : kind === 'light' ? '#13211A' : color.link;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, styles[kind], disabled && { opacity: 0.4 }, pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] }]}>
      {icon ? <Ionicons name={icon} size={20} color={ink} /> : null}
      <Text style={[styles.buttonText, { color: ink }]}>{label}</Text>
    </Pressable>
  );
}

/** One choice in a list. `result` is shown with an icon too, not only with colour. `neutral` keeps a choice from looking like a right answer. */
export function Choice({ label, detail, selected, result, disabled, onPress, reading, neutral }: {
  label: string; detail?: string; selected?: boolean; result?: 'right' | 'wrong'; disabled?: boolean; onPress: () => void; reading?: boolean; neutral?: boolean;
}) {
  const color = useColors();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
      accessibilityLabel={[label, detail, result && (result === 'right' ? 'doğru' : 'yanlış')].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.choice, selected && (neutral ? styles.picked : styles.selected), result && { backgroundColor: color[result], borderColor: result === 'right' ? color.green : color.wrongInk }, pressed && { transform: [{ scale: 0.98 }] }]}>
      <View style={{ flex: 1 }}>
        <Txt variant={reading ? 'reading' : 'strong'} style={reading && { lineHeight: 25 }}>{label}</Txt>
        {detail ? <Txt variant="soft">{detail}</Txt> : null}
      </View>
      {result ? <Ionicons name={result === 'right' ? 'checkmark-circle' : 'close-circle'} size={22} color={result === 'right' ? color.green : color.wrongInk} />
        : neutral ? <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? color.ink : color.line} />
        : selected ? <Ionicons name="checkmark-circle" size={22} color={color.green} /> : null}
    </Pressable>
  );
}

/** The word with its root marked: the one visual idea the whole app is built on. */
export function Lemma({ word, size = 22, deep }: { word: Pick<Word, 'lemma' | 'highlight'>; size?: number; deep?: boolean }) {
  const color = useColors();
  const at = word.lemma.toLowerCase().indexOf(word.highlight.toLowerCase());
  const end = at + word.highlight.length;
  return (
    // No ligatures: "ff" drawn as one shape would hide where the root begins in "affect" or "differ".
    <Text accessibilityLabel={word.lemma} accessibilityLanguage="en" style={{ fontFamily: font.word, fontVariant: ['no-common-ligatures'], fontSize: size, lineHeight: size * 1.4, color: deep ? onDeep.ink : color.ink }}>
      {word.lemma.slice(0, at)}
      <Text style={{ backgroundColor: color.mark, color: color.onMark }}>{word.lemma.slice(at, end)}</Text>
      {word.lemma.slice(end)}
    </Text>
  );
}

export function SpeakButton({ text, audio, big }: { text: string; audio?: string | null; big?: boolean }) {
  const color = useColors();
  const styles = useStyles();
  const playing = useIsPlaying(text);
  const ink = big ? '#13211A' : playing ? color.onGreen : color.link;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={playing ? 'Sesi durdur' : `Dinle: ${text}`} onPress={() => (playing ? stopSpeaking() : void speak({ text, audio }))}
      style={({ pressed }) => [big ? styles.speakBig : [styles.speak, playing && { backgroundColor: color.green }], pressed && { opacity: 0.7 }]}>
      <Ionicons name={playing ? 'stop' : 'volume-high'} size={big ? 22 : 20} color={ink} />
      {big ? <Text style={[styles.buttonText, { color: ink }]}>{playing ? 'Durdur' : 'Dinle'}</Text> : null}
    </Pressable>
  );
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (text: string) => void; placeholder: string }) {
  const color = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 18, backgroundColor: color.card, paddingLeft: 16 }}>
      <Ionicons name="search" size={20} color={color.soft} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} accessibilityLabel="Ara"
        placeholderTextColor={color.soft} autoCapitalize="none" autoCorrect={false} returnKeyType="search"
        style={{ flex: 1, minHeight: 54, paddingHorizontal: 10, fontSize: 16, fontFamily: font.text, color: color.ink }} />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Aramayı temizle" onPress={() => onChange('')} style={{ width: 48, height: 50, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close-circle" size={20} color={color.soft} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const color = useColors();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={[styles.chip, selected && { backgroundColor: color.green }]}>
      <Txt variant="strong" style={{ fontSize: 15, color: selected ? color.onGreen : color.ink }}>{label}</Txt>
    </Pressable>
  );
}

export const POS: Record<Word['partOfSpeech'], string> = { noun: 'isim', verb: 'fiil', adjective: 'sıfat', adverb: 'zarf' };
export const STAGE: Record<Stage, string> = { learning: 'Yeni öğreniyorsun', reinforcing: 'Pekişiyor', learned: 'Öğrendin' };

/** How far a word is, as filled dots: one, two or three correct answers on different days. */
export function StageDots({ stage }: { stage: Stage | undefined }) {
  const color = useColors();
  const filled = stage ? { learning: 1, reinforcing: 2, learned: 3 }[stage] : 0;
  return (
    <View accessible accessibilityLabel={stage ? STAGE[stage] : 'Henüz çalışmadın'} style={{ flexDirection: 'row', gap: 4 }}>
      {[1, 2, 3].map((n) => <View key={n} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: n <= filled ? color.green : color.line }} />)}
    </View>
  );
}

/** The one sign for "learned", the same for a word, a root and a grammar topic. */
export function LearnedTick({ size = 24 }: { size?: number }) {
  const color = useColors();
  return <Ionicons name="checkmark-circle" size={size} color={color.green} accessibilityLabel="Öğrendin" />;
}

export function Bar({ value, label, fill: fillColor, track }: { value: number; label: string; fill?: string; track?: string }) {
  const color = useColors();
  const styles = useStyles();
  const shown = useSharedValue(value);
  useEffect(() => {
    shown.set(withTiming(value, { duration: 300 }));
  }, [shown, value]);
  const fill = useAnimatedStyle(() => ({ width: `${shown.get() * 100}%` }));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }} style={[styles.bar, track ? { backgroundColor: track } : null]}>
      <Animated.View style={[{ height: '100%', borderRadius: 5, backgroundColor: fillColor ?? color.green }, fill]} />
    </View>
  );
}

/** A ring with something in the middle, for one result that matters. */
export function Ring({ value, size, children }: { value: number; size: number; children: ReactNode }) {
  const color = useColors();
  const width = size / 11;
  const radius = (size - width) / 2;
  const length = 2 * Math.PI * radius;
  const circle = { cx: size / 2, cy: size / 2, r: radius, strokeWidth: width, fill: 'none' };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle {...circle} stroke={color.line} />
        {value > 0 ? <Circle {...circle} stroke={color.green} strokeLinecap="round" strokeDasharray={`${length * value} ${length}`} /> : null}
      </Svg>
      {children}
    </View>
  );
}

export function IconBadge({ name, tint, back }: { name: IconName; tint?: string; back?: string }) {
  const color = useColors();
  return (
    <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: back ?? color.right }}>
      <Ionicons name={name} size={22} color={tint ?? color.link} />
    </View>
  );
}

/** The closing or back button on a deep panel. */
export function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={onPress}
      style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.22)' }}>
      <Ionicons name={icon} size={22} color={onDeep.ink} />
    </Pressable>
  );
}

/** Shown instead of a screen's content until it has been downloaded once. */
export function ContentGate({ children, of = 'roots' }: { children: ReactNode; of?: 'roots' | 'grammar' }) {
  const color = useColors();
  const content = useStore((s) => s.content);
  const empty = useStore((s) => s[of].length === 0);
  if (!empty) return children;
  if (content === 'loading') return <ActivityIndicator accessibilityLabel="Yükleniyor" color={color.green} size="large" style={{ marginTop: 80 }} />;
  return (
    <Card style={{ gap: 12 }}>
      <Txt variant="heading">{content === 'failed' ? 'İçerik indirilemedi' : 'Henüz içerik yok'}</Txt>
      <Txt variant="soft">{content === 'failed' ? 'İlk indirme için internet gerekiyor. Sonrasında uygulama çevrimdışı da çalışır.' : 'Yeni içerik hazırlanıyor.'}</Txt>
      <Button label="Tekrar dene" onPress={() => void refreshContent()} />
    </Card>
  );
}

const useStyles = themed((color) => StyleSheet.create({
  page: { flex: 1, backgroundColor: color.page },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 18, gap: 14 },
  footer: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 12 },
  card: { backgroundColor: color.card, borderRadius: 22, padding: 18 },
  button: { flexDirection: 'row', gap: 8, minHeight: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  buttonText: { fontSize: 17, lineHeight: 22, fontFamily: font.strong, textAlign: 'center' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18, borderWidth: 1.5, borderColor: color.line, backgroundColor: color.card },
  selected: { borderColor: color.green, backgroundColor: color.right },
  picked: { borderColor: color.ink, borderWidth: 2 },
  bar: { height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: color.line },
  primary: { backgroundColor: color.green },
  secondary: { backgroundColor: color.right },
  // Only used on deep panels, which look the same in both themes.
  light: { backgroundColor: '#FFFFFF' },
  danger: { backgroundColor: color.wrong },
  speak: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: color.right },
  speakBig: { flexDirection: 'row', gap: 8, minHeight: 46, paddingHorizontal: 20, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  chip: { flexGrow: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, borderRadius: 14, backgroundColor: color.card },
}));
