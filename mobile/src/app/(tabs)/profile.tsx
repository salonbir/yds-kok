import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { streak } from '@/core/days';
import type { Stage } from '@/core/types';
import { SUPPORT_EMAIL } from '@/content/legal';
import { HAS_SERVER } from '@/data/api';
import { SELLS } from '@/data/shop';
import { deleteEverything, sync, useStore } from '@/data/store';
import { Button, Card, IconBadge, Screen, Section, STAGE, StageDots, Txt, type IconName } from '@/ui/components';
import { examLabel, longDate } from '@/ui/goal';
import { openMail } from '@/ui/mail';
import { confirmDanger, notify } from '@/ui/notify';
import { openPremium, useMyPlan } from '@/ui/premium';
import { clock } from '@/ui/reminder';
import { BRAND, font, onDeep, useColors } from '@/ui/theme';
import { WeekBars } from '@/ui/week';

const confirmDelete = () => confirmDanger(
  'Tüm verilerim silinsin mi?',
  `Cevapların, ilerlemen, gramer notların ve hedefin ${HAS_SERVER ? 'hem telefondan hem sunucudan' : 'bu telefondan'} kalıcı olarak silinir. Geri alınamaz.`,
  'Sil',
  () => void deleteEverything().catch(() => notify('Silinemedi', HAS_SERVER ? 'Silmek için internet bağlantısı gerekiyor. Hiçbir şey silinmedi.' : 'Yeniden dene.')),
);

const STAGES: { stage: Stage; text: string }[] = [
  { stage: 'learned', text: 'Aralıklarla sorulduğunda hep doğru bildin.' },
  { stage: 'reinforcing', text: 'Bir sonraki tekrarda da bilirsen öğrenmiş sayılırsın.' },
  { stage: 'learning', text: 'Yeni gördün ya da son seferde yanıldın.' },
];

export default function Profile() {
  const color = useColors();
  const goal = useStore((s) => s.goal);
  const progress = useStore((s) => s.progress);
  const days = useStore((s) => s.days);
  const plan = useMyPlan();
  const reminder = useStore((s) => s.reminder);
  const level = useStore((s) => s.level);
  const waiting = useStore((s) => s.waiting);
  const status = useStore((s) => s.sync);
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(useCallback(() => setNow(new Date()), []));
  if (!goal) return null;

  const words = Object.values(progress);
  const correct = words.reduce((sum, word) => sum + word.correctCount, 0);
  const total = correct + words.reduce((sum, word) => sum + word.wrongCount, 0);
  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Txt variant="title" accessibilityRole="header">Profil</Txt>
        <Txt variant="soft">Hedefin, ne kadar yol aldığın ve ayarların.</Txt>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Hedefi değiştir" onPress={() => router.push('/goal')}
        style={({ pressed }) => ({ backgroundColor: BRAND, borderRadius: 26, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 14, opacity: pressed ? 0.85 : 1 })}>
        <View style={{ flex: 1 }}>
          <Txt variant="soft" style={{ color: onDeep.soft }}>Hedefin</Txt>
          <Txt style={{ fontFamily: font.title, fontSize: 26, lineHeight: 33, color: onDeep.ink }}>{examLabel(goal)}</Txt>
          <Txt style={{ color: onDeep.soft }}>{longDate(goal.examDate)}</Txt>
        </View>
        <Txt variant="strong" style={{ color: onDeep.ink }}>Değiştir</Txt>
      </Pressable>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <Stat icon="flame" value={String(streak(days, now))} label="gün üst üste" warm />
        <Stat icon="book" value={String(words.length)} label="kelime gördün" />
        <Stat icon="help" value={String(total)} label="soru çözdün" />
        <Stat icon="checkmark" value={total ? `%${Math.round((100 * correct) / total)}` : '–'} label="doğru cevap" />
      </View>

      <Section title="Son 7 gün" text="Her gün çözdüğün soru sayısı.">
        <Card><WeekBars days={days} now={now} /></Card>
      </Section>

      <Section title="Kelimelerin ne durumda?" text="Bir kelime üç basamakta öğrenilir. Her basamak için, aradan zaman geçince yeniden bilmen gerekir.">
        <Card style={{ gap: 16 }}>
          {STAGES.map(({ stage, text }) => (
            <View key={stage} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <StageDots stage={stage} />
              <View style={{ flex: 1 }}>
                <Txt variant="strong">{STAGE[stage]}</Txt>
                <Txt variant="small">{text}</Txt>
              </View>
              <Txt variant="heading">{words.filter((word) => word.stage === stage).length}</Txt>
            </View>
          ))}
        </Card>
      </Section>

      <Section title="Telefonunun ekranında">
        <Pressable accessibilityRole="button" onPress={() => router.push('/widget')} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <IconBadge name="phone-portrait" />
            <View style={{ flex: 1 }}>
              <Txt variant="strong">Kelimeleri ekranına ekle</Txt>
              <Txt variant="soft">Uygulamayı açmadan, gün içinde gözünün önünde olsunlar.</Txt>
            </View>
            <Txt variant="strong" style={{ color: color.link }}>Nasıl?</Txt>
          </Card>
        </Pressable>
      </Section>

      <Section title="Ayarlar">
        <Card style={{ paddingVertical: 6 }}>
          {SELLS ? <Row icon="star" title="Abonelik" value={plan?.name ?? 'Ücretsiz sürüm'} detail={plan?.note} onPress={openPremium} /> : null}
          <Row icon="notifications" title="Hatırlatma" value={reminder ? `Her gün ${clock(reminder)}` : 'Kapalı'} onPress={() => router.push('/reminder')} />
          <Row icon="speedometer" title="Seviye testi" value={level === 'A1' ? 'En baştan' : `${level} seviyesinden`} onPress={() => router.push('/placement')} />
        </Card>
      </Section>

      <Section title="Verilerin">
        <Card style={{ gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <IconBadge name={!HAS_SERVER ? 'phone-portrait' : status === 'failed' ? 'cloud-offline' : 'cloud-done'} />
            <Txt variant="soft" style={{ flex: 1 }}>
              {!HAS_SERVER ? 'İlerlemen ve gramer notların yalnızca bu telefonda duruyor. Hesap ve internet gerekmez.'
                : status === 'busy' ? 'Sunucuya gönderiliyor…'
                : status === 'failed' ? `Sunucuya ulaşılamadı. ${waiting > 0 ? `${waiting} cevap telefonda güvende, bağlantı gelince gönderilecek.` : 'Bağlantı gelince yeniden denenecek.'}`
                : 'Kelime ilerlemen ve gramer notların sunucuda kayıtlı.'}
            </Txt>
          </View>
          {status === 'failed' ? <Button kind="secondary" label="Şimdi dene" onPress={sync} /> : null}
          <Txt variant="small">{HAS_SERVER ? 'Misafir olarak kullanıyorsun. Uygulamayı silersen ya da telefon değiştirirsen ilerlemen ve notların geri getirilemez.' : 'Uygulamayı silersen ilerlemen de silinir. Yeni telefonuna geçerken eskisinin yedeğinden kurarsan yanında gelir.'}</Txt>
        </Card>
      </Section>
      <Section title="Hakkında">
        <Card style={{ paddingVertical: 6 }}>
          {SUPPORT_EMAIL ? <Row icon="mail" title="Bize yaz" onPress={openMail} /> : null}
          <Row icon="shield-checkmark" title="Gizlilik" onPress={() => router.push({ pathname: '/legal/[page]', params: { page: 'gizlilik' } })} />
          <Row icon="document-text" title="Kullanım koşulları" onPress={() => router.push({ pathname: '/legal/[page]', params: { page: 'kosullar' } })} />
        </Card>
      </Section>
      <Pressable accessibilityRole="button" onPress={confirmDelete} style={{ minHeight: 48, justifyContent: 'center' }}>
        <Txt variant="strong" style={{ color: color.wrongInk, textAlign: 'center' }}>Verilerimi sil</Txt>
      </Pressable>
    </Screen>
  );
}

function Row({ icon, title, value, detail, onPress }: { icon: IconName; title: string; value?: string; detail?: string | null; onPress: () => void }) {
  const color = useColors();
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={({ pressed }) => ({ minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 14, opacity: pressed ? 0.6 : 1 })}>
      <IconBadge name={icon} />
      <View style={{ flex: 1, paddingVertical: 8 }}>
        <Txt variant="strong">{title}</Txt>
        {detail ? <Txt variant="small">{detail}</Txt> : null}
      </View>
      {value ? <Txt variant="soft">{value}</Txt> : null}
      <Ionicons name="chevron-forward" size={18} color={color.soft} />
    </Pressable>
  );
}

function Stat({ icon, value, label, warm }: { icon: IconName; value: string; label: string; warm?: boolean }) {
  const color = useColors();
  return (
    <Card style={{ flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
      {warm ? <IconBadge name={icon} tint={color.flame} back={color.flameBack} /> : <IconBadge name={icon} />}
      <View style={{ flexShrink: 1 }}>
        <Txt style={{ fontFamily: font.title, fontSize: 24, lineHeight: 29 }}>{value}</Txt>
        <Txt variant="small">{label}</Txt>
      </View>
    </Card>
  );
}
