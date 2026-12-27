import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { allTopics } from '@/core/grammar';
import { shownPlans, type ShownPlan } from '@/core/plans';
import { allWords } from '@/core/session';
import { checkPremium, managePremium, refreshPremium, restorePremium } from '@/data/premium';
import { buy, loadPlans } from '@/data/shop';
import { useStore } from '@/data/store';
import { Button, Card, RoundButton, Screen, Txt, type IconName } from '@/ui/components';
import { notify } from '@/ui/notify';
import { useFreePart, useMyPlan } from '@/ui/premium';
import { BRAND, font, onDeep, useColors } from '@/ui/theme';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
/** The longest plan that still fits one exam period. */
const SUGGESTED_MONTHS = 6;

export default function Premium() {
  const insets = useSafeAreaInsets();
  const premium = useStore((s) => s.premium);
  const roots = useStore((s) => s.roots);
  const topics = useStore((s) => s.grammar);
  const free = useFreePart();
  return (
    <Screen heroColor={BRAND} hero={(
      <View style={{ backgroundColor: BRAND, paddingTop: insets.top + 14, paddingBottom: 26, paddingHorizontal: 18, gap: 18 }}>
        <RoundButton icon="close" label="Kapat" onPress={back} />
        <View style={{ gap: 6 }}>
          <Txt variant="title" accessibilityRole="header" style={{ color: onDeep.ink }}>{premium ? 'Aboneliğin açık' : 'Bütün aileleri aç'}</Txt>
          <Txt style={{ color: onDeep.soft }}>{premium ? 'Bütün kökler ve gramer konuları açık. İyi çalışmalar!' : `Şu an ${free} ücretsiz. Abonelikle hepsi açılır.`}</Txt>
        </View>
        <View style={{ gap: 12 }}>
          <Point icon="library" text={`${roots.length} kök, ${allWords(roots).length} kelime`} />
          <Point icon="book" text={`${allTopics(topics).length} gramer konusu, kartları ve sorularıyla`} />
          <Point icon="volume-high" text="Her kelime ve örnek cümle için ses kaydı" />
          <Point icon="refresh" text="Unutmadan önce tekrar ve yanlışlarından testler" />
        </View>
      </View>
    )}>
      {premium ? <Mine /> : <Offer />}
      <Links restoring={!premium} />
    </Screen>
  );
}

function Mine() {
  const plan = useMyPlan();
  useEffect(checkPremium, []);
  return (
    <>
      <Card style={{ gap: 4 }}>
        <Txt variant="soft">Planın</Txt>
        <Txt variant="heading">{plan?.name}</Txt>
        {plan?.note ? <Txt>{plan.note}</Txt> : null}
      </Card>
      <Button kind="secondary" label="Planımı değiştir ya da iptal et" onPress={() => void managePremium().catch(() => notify('Açılamadı', 'Telefonunda Ayarlar, adın, Abonelikler yolunu izleyebilirsin.'))} />
      <Txt variant="small" style={{ textAlign: 'center' }}>Daha uzun plana geçersen hemen başlar, eski planından kalan günlerin ücretini Apple iade eder. Daha kısa plana geçersen şimdiki dönemin bitince başlar.</Txt>
    </>
  );
}

function Point({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Ionicons name={icon} size={20} color={onDeep.seen} />
      <Txt variant="strong" style={{ flex: 1, color: onDeep.ink }}>{text}</Txt>
    </View>
  );
}

function Offer() {
  const [plans, setPlans] = useState<ShownPlan[] | 'loading' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let open = true;
    const show = (result: ShownPlan[] | 'failed') => {
      if (open) setPlans(result);
    };
    loadPlans().then((found) => show(found.length > 0 ? shownPlans(found) : 'failed')).catch(() => show('failed'));
    return () => {
      open = false;
    };
  }, [attempt]);

  if (plans === 'loading') return <Card><Txt variant="soft">Fiyatlar geliyor…</Txt></Card>;
  if (plans === 'failed') {
    return (
      <Card style={{ gap: 14 }}>
        <Txt variant="soft">Fiyatlar App Store’dan alınamadı. İnternet bağlantına bakıp yeniden dene.</Txt>
        <Button kind="secondary" label="Yeniden dene" onPress={() => { setPlans('loading'); setAttempt(attempt + 1); }} />
      </Card>
    );
  }

  const plan = plans.find((item) => item.id === picked) ?? plans.find((item) => item.months === SUGGESTED_MONTHS) ?? plans[0];
  const subscribe = async () => {
    setBusy(true);
    try {
      const result = await buy(plan.id);
      if (result === 'waiting') notify('Onay bekleniyor', 'Satın alma onaylanınca abonelik kendiliğinden açılır.');
      if (result === 'bought') await refreshPremium();
    } catch {
      notify('Satın alınamadı', 'Ödeme tamamlanmadı. Biraz sonra yeniden deneyebilirsin.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <View style={{ gap: 10 }}>
        {plans.map((item) => <PlanRow key={item.id} plan={item} selected={item === plan} onPress={() => setPicked(item.id)} />)}
      </View>
      <Button label={busy ? 'Bekleniyor…' : plan.trialDays > 0 ? `${plan.trialDays} gün ücretsiz dene` : 'Abone ol'} disabled={busy} onPress={() => void subscribe()} />
      <Txt variant="small" style={{ textAlign: 'center' }}>
        {plan.trialDays > 0 ? `İlk ${plan.trialDays} gün ücretsiz, sonra ` : ''}{period(plan)} {plan.displayPrice}. İptal etmezsen aynı süreyle kendiliğinden yenilenir. Dönem bitmeden en az 24 saat önce Ayarlar’daki Abonelikler sayfasından iptal edebilirsin.
      </Txt>
    </>
  );
}

const period = ({ months }: ShownPlan) => (months === 1 ? 'ayda' : months === 12 ? 'yılda' : `${months} ayda bir`);

function PlanRow({ plan, selected, onPress }: { plan: ShownPlan; selected: boolean; onPress: () => void }) {
  const color = useColors();
  const notes = [plan.perMonth && `ayda ${plan.perMonth}`, plan.trialDays > 0 && `${plan.trialDays} gün ücretsiz`].filter(Boolean).join(' · ');
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress}
      accessibilityLabel={[plan.name, plan.displayPrice, notes, plan.saving > 0 && `aylığa göre yüzde ${plan.saving} az`].filter(Boolean).join(', ')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18, borderWidth: 2, borderColor: selected ? color.green : color.line, backgroundColor: selected ? color.right : color.card }}>
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? color.green : color.line} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <Txt variant="heading">{plan.name}</Txt>
          {plan.saving > 0 ? (
            <View style={{ backgroundColor: color.mark, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
              <Txt variant="small" style={{ fontFamily: font.strong, color: color.onMark }}>%{plan.saving} az</Txt>
            </View>
          ) : null}
        </View>
        {notes ? <Txt variant="soft">{notes}</Txt> : null}
      </View>
      <Txt variant="heading">{plan.displayPrice}</Txt>
    </Pressable>
  );
}

function Links({ restoring }: { restoring: boolean }) {
  const color = useColors();
  const [busy, setBusy] = useState(false);
  const restore = async () => {
    setBusy(true);
    try {
      if (!(await restorePremium())) notify('Abonelik bulunamadı', 'Bu Apple hesabında açık bir Kök aboneliği yok. Başka bir hesapla aldıysan o hesapla giriş yap.');
    } catch {
      notify('Geri yüklenemedi', 'App Store’a ulaşılamadı. Biraz sonra yeniden dene.');
    } finally {
      setBusy(false);
    }
  };
  const link = (label: string, onPress: () => void) => (
    <Pressable accessibilityRole="link" disabled={busy} onPress={onPress} style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed || busy ? 0.5 : 1 })}>
      <Txt variant="strong" style={{ fontSize: 15, color: color.link }}>{label}</Txt>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 22 }}>
      {restoring ? link('Satın alımı geri yükle', () => void restore()) : null}
      {link('Kullanım koşulları', () => router.push({ pathname: '/legal/[page]', params: { page: 'kosullar' } }))}
      {link('Gizlilik', () => router.push({ pathname: '/legal/[page]', params: { page: 'gizlilik' } }))}
    </View>
  );
}
