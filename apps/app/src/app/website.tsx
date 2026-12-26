// Website: the person's public page. Four steps on the left (choose what is on it, how it looks, the chat,
// publish) and the real page on the right, at desktop or phone width. Nothing is public until the person
// publishes. A signed-in person's choices are kept by the app API ("Website" in services/app/API.md); a
// guest tries it on the made-up person and nothing is published or sent.
// The parts are in `components/website/`; the public page itself is `public/p/`, outside the app.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Button, Notice, Pill, Row, Screen, Segmented, T, Warn, useView } from '@/components/ui';
import { SitePreview } from '@/components/website';
import { ChooseStep } from '@/components/website/choose';
import { LookStep } from '@/components/website/look';
import { useParts } from '@/components/website/parts';
import { PublishStep } from '@/components/website/publish';
import { HOST } from '@/components/website/site';
import { ChatStep } from '@/components/website/talk-settings';
import { useSite } from '@/components/website/use-site';
import { Spacing } from '@/constants/theme';
import { useStore } from '@/data/store';
import { useWebsiteChat, type SiteStats } from '@/data/website-chat';
import { useWork } from '@/data/work';

const DEVICES = ['Desktop', 'Phone'] as const;
const STEPS = ['Choose', 'Look', 'Chat', 'Publish'] as const;
const LEDE = 'Your public page, at flexmywork.com with your own name after it. You choose what is on it, and nothing is public until you publish.';

export default function Website() {
  const parts = useParts();
  const desk = useSite(parts);
  const store = useStore();
  const work = useWork();
  const router = useRouter();
  const api = useWebsiteChat();
  const wide = useWindowDimensions().width >= 1080 && Platform.OS === 'web';
  const [step, setStep] = useView(STEPS);
  const [device, setDevice] = useState<(typeof DEVICES)[number]>('Desktop');
  const [seeing, setSeeing] = useState(false);
  const [stats, setStats] = useState<SiteStats | null>(null);
  const { live, site, can, page } = desk;

  // the counts are asked for again each time their step is opened; the page works without them
  const counts = can.chat && (step === 'Chat' || step === 'Publish');
  useEffect(() => {
    if (!counts) return;
    let gone = false;
    api.stats().then((s) => { if (!gone) setStats(s); }, () => {});
    return () => { gone = true; };
  }, [counts, api]);

  if (live && (desk.state === 'loading' || store.loading || work.loading)) return <Screen title="Website" lede={LEDE}><Notice loading>Loading your page.</Notice></Screen>;
  if (live && desk.state === 'failed') return <Screen title="Website" lede={LEDE}><Notice error={desk.failed ?? undefined} onRetry={desk.retry} /></Screen>;

  const at = STEPS.indexOf(step);
  const head = (
    <Row style={styles.between}>
      <Segmented options={STEPS} value={step} onChange={setStep} />
      {live && <T size="xs" tone="soft" accessibilityLiveRegion="polite">{desk.error ? 'Not saved' : desk.saving ? 'Saving' : 'Saved'}</T>}
    </Row>
  );
  const controls = (
    <>
      {head}
      {desk.error && <Warn>{desk.error}</Warn>}
      {step === 'Choose' && <ChooseStep desk={desk} parts={parts} />}
      {step === 'Look' && <LookStep desk={desk} page={page} />}
      {step === 'Chat' && <ChatStep desk={desk} stats={stats} setStats={setStats} />}
      {step === 'Publish' && <PublishStep desk={desk} stats={stats} onInbox={() => router.navigate('/inbox')} />}
      {at < STEPS.length - 1 && <Row><Button iconAfter="arrow-right" onPress={() => setStep(STEPS[at + 1])}>{`Next: ${STEPS[at + 1].toLowerCase()}`}</Button></Row>}
    </>
  );
  const preview = page && (
    <View style={styles.preview}>
      <Row style={styles.between}>
        {wide ? <Segmented options={DEVICES} value={device} onChange={setDevice} icons={{ Desktop: 'monitor', Phone: 'smartphone' }} /> : <Button quiet icon="arrow-left" onPress={() => setSeeing(false)}>Back to the steps</Button>}
        <Pill dot={site.published ? '#1fa59c' : '#c9c5ba'}>{site.published ? 'This is public' : 'Only you see this'}</Pill>
      </Row>
      <SitePreview page={page} device={wide && device === 'Desktop' ? 'desktop' : 'phone'} address={`${HOST}${site.handle || 'your-handle'}`} chat={can.chat ? site.chat : null} />
    </View>
  );

  if (!wide) return <Screen title="Website" lede={LEDE} action={seeing ? undefined : <Button quiet icon="eye" onPress={() => setSeeing(true)}>See the page</Button>}>{seeing ? preview : controls}</Screen>;
  return (
    <View style={styles.wide}>
      <ScrollView style={styles.left} contentContainerStyle={styles.leftIn}>
        <View style={styles.head}><T size="xxl" bold accessibilityRole="header">Website</T><T tone="soft">{LEDE}</T></View>
        {controls}
      </ScrollView>
      <ScrollView style={styles.flex} contentContainerStyle={styles.rightIn}>{preview}</ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  wide: { flex: 1, flexDirection: 'row', minHeight: 0 },
  left: { width: 440, flexGrow: 0 },
  leftIn: { padding: Spacing.four, paddingRight: Spacing.two, gap: Spacing.three, paddingBottom: Spacing.six },
  rightIn: { padding: Spacing.four, paddingBottom: Spacing.four },
  head: { gap: Spacing.one, paddingBottom: Spacing.one },
  preview: { gap: Spacing.three },
  between: { justifyContent: 'space-between' },
});
