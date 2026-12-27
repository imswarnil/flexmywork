// Website: the person's public page. The first time, four short steps (components/website/start.tsx). After that an editor:
// panels on the left, the real page on the right at desktop or phone width, and at the top whether it is public and whether
// something waits to be published. Visitors has the counts and takes the whole width. Nothing is public until the person
// publishes, and later changes wait too. A signed-in person's choices are kept by the app API ("Website" in
// services/app/API.md); a guest tries it on the made-up person and nothing is published or sent.
// The parts are in `components/website/`; the public page itself is `public/p/`, outside the app.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Button, Done, Notice, Row, Screen, Segmented, T, Warn, useView } from '@/components/ui';
import { SitePreview } from '@/components/website';
import { ChooseStep } from '@/components/website/choose';
import { LookStep } from '@/components/website/look';
import { useParts } from '@/components/website/parts';
import { SettingsStep } from '@/components/website/settings';
import { SharingStep } from '@/components/website/sharing';
import { HOST } from '@/components/website/site';
import { SiteHead } from '@/components/website/site-head';
import { SiteStart } from '@/components/website/start';
import { StrengthCard } from '@/components/website/strength-card';
import { ChatStep } from '@/components/website/talk-settings';
import { useSite } from '@/components/website/use-site';
import { VisitorsStep, WeekLine } from '@/components/website/visitors';
import { Spacing } from '@/constants/theme';
import { useStore } from '@/data/store';
import { useWebsiteChat, type SiteStats } from '@/data/website-chat';
import { useWork } from '@/data/work';

const DEVICES = ['Desktop', 'Phone'] as const;
const TABS = ['Content', 'Look', 'Chat', 'Sharing', 'Settings', 'Visitors'] as const;
const ICONS = { Content: 'layout', Look: 'droplet', Chat: 'message-square', Sharing: 'share-2', Settings: 'settings', Visitors: 'bar-chart-2' } as const;
const LEDE = 'Your public page, at flexmywork.com with your own name after it.';

export default function Website() {
  const parts = useParts();
  const desk = useSite(parts);
  const store = useStore();
  const work = useWork();
  const router = useRouter();
  const api = useWebsiteChat();
  const width = useWindowDimensions().width, wide = width >= 1080 && Platform.OS === 'web', small = width < 640;
  const [tab, setTab] = useView(TABS);
  const [device, setDevice] = useState<(typeof DEVICES)[number]>('Desktop');
  const [seeing, setSeeing] = useState(false), [sure, setSure] = useState(false), [said, setSaid] = useState<string | null>(null);
  /** The guided start: on by itself the first time, or because it was asked for. */
  const [guide, setGuide] = useState<boolean | null>(null);
  const [stats, setStats] = useState<SiteStats | null>(null);
  const { live, site, can, page } = desk;

  // the questions nobody could answer are asked for again each time Chat is opened; the page works without them
  const counts = can.chat && tab === 'Chat';
  useEffect(() => {
    if (!counts) return;
    let gone = false;
    api.stats().then((s) => { if (!gone) setStats(s); }, () => {});
    return () => { gone = true; };
  }, [counts, api]);
  const first = live && desk.state === 'ready' && !site.handle && !site.published, loading = live && (desk.state === 'loading' || store.loading || work.loading);
  // once it has begun it stays until the person is through, though they have an address by then
  if (!loading && first && guide === null) setGuide(true);

  if (loading) return <Screen title="Website" lede={LEDE}><Notice loading shape="page">Loading your page.</Notice></Screen>;
  if (live && desk.state === 'failed') return <Screen title="Website" lede={LEDE}><Notice error={desk.failed ?? undefined} onRetry={desk.retry} /></Screen>;
  if (guide) return <SiteStart desk={desk} parts={parts} onDone={() => { setGuide(false); setTab('Content'); }} />;

  const open = (to: (typeof TABS)[number]) => { setSeeing(false); setTab(to); };
  const head = (
    <>
      <SiteHead desk={desk} small={small} onAddress={() => open('Settings')} onUnpublish={() => { setSure(true); open('Settings'); }}
        onPublish={() => { const was = site.published; void desk.publish(true).then((ok) => { if (!ok) return; setSaid(!live ? 'Published, in play only. This is the made-up person and nothing went public.' : was ? 'Published. The changes are on your page within a minute.' : 'Your page is public. Share the link.'); setTimeout(() => setSaid(null), 6000); }); }} />
      {said && <Done>{said}</Done>}
      {desk.error && <Warn>{desk.error}</Warn>}
      <Segmented options={TABS} value={tab} onChange={open} icons={ICONS} />
    </>
  );
  const panel = tab === 'Visitors' ? <VisitorsStep desk={desk} parts={parts} onInbox={() => router.navigate('/inbox')} onAnswer={() => open('Chat')} /> : (
    <>
      {tab === 'Content' && <>{site.published && <WeekLine onOpen={() => open('Visitors')} />}<StrengthCard desk={desk} parts={parts} onTab={(to) => open(to === 'chat' ? 'Chat' : 'Content')} /><ChooseStep desk={desk} parts={parts} /></>}
      {tab === 'Look' && <LookStep desk={desk} page={page} />}
      {tab === 'Chat' && <ChatStep desk={desk} stats={stats} setStats={setStats} />}
      {tab === 'Sharing' && <SharingStep desk={desk} onAddress={() => open('Settings')} />}
      {tab === 'Settings' && <SettingsStep desk={desk} sure={sure} setSure={setSure} onGuide={() => setGuide(true)} />}
    </>
  );
  const preview = page && (
    <View style={styles.preview}>
      <Row style={styles.between}>
        {wide ? <Segmented options={DEVICES} value={device} onChange={setDevice} icons={{ Desktop: 'monitor', Phone: 'smartphone' }} /> : <Button quiet icon="arrow-left" onPress={() => setSeeing(false)}>Back to editing</Button>}
        <T size="sm" tone="soft">{desk.waits ? 'With your changes. The public page does not have them yet.' : site.published ? 'What the public page shows' : 'Only you see this'}</T>
      </Row>
      <SitePreview page={page} device={wide && device === 'Desktop' ? 'desktop' : 'phone'} address={`${HOST}${site.handle || 'your-name'}`} chat={can.chat ? site.chat : null} />
    </View>
  );

  if (!wide || tab === 'Visitors') {
    return (
      <ScrollView style={styles.flex} contentContainerStyle={[styles.page, small && styles.pageSmall]}>
        <View style={styles.inner}>
          {head}
          {tab !== 'Visitors' && !seeing && <Row><Button quiet icon="eye" onPress={() => setSeeing(true)}>See the page</Button></Row>}
          {seeing && tab !== 'Visitors' ? preview : panel}
        </View>
      </ScrollView>
    );
  }
  return (
    <View style={styles.wide}>
      <View style={styles.top}>{head}</View>
      <View style={styles.two}>
        <ScrollView key={tab} style={styles.left} contentContainerStyle={styles.leftIn}>{panel}</ScrollView>
        <ScrollView style={styles.flex} contentContainerStyle={styles.rightIn}>{preview}</ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  page: { padding: Spacing.four, paddingBottom: Spacing.six },
  pageSmall: { padding: Spacing.three, paddingBottom: Spacing.six + Spacing.four },
  inner: { width: '100%', maxWidth: 1160, alignSelf: 'center', gap: Spacing.three },
  wide: { flex: 1, minHeight: 0 },
  top: { paddingHorizontal: Spacing.four, paddingTop: Spacing.four, paddingBottom: Spacing.two, gap: Spacing.three },
  two: { flex: 1, flexDirection: 'row', minHeight: 0 },
  left: { width: 456, flexGrow: 0 },
  leftIn: { padding: Spacing.four, paddingTop: Spacing.two, paddingRight: Spacing.two, gap: Spacing.three, paddingBottom: Spacing.six },
  rightIn: { padding: Spacing.four, paddingTop: Spacing.two },
  preview: { gap: Spacing.three },
  between: { justifyContent: 'space-between' },
});
