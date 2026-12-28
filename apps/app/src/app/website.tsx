// Website: the person's public page. The first time, four short steps (components/website/start.tsx). After that: a big picture
// of the page, with Design, Publish and Share at the top. Design opens the page over the whole window, and it is changed there,
// on itself (components/website/designer/, also at ?design=1). What is on the page, the chat and the settings are beside it, with
// the real page on the right. Visitors has the counts. Nothing is public until the person publishes, and later changes wait too. A signed-in person's choices are kept by the app API ("Website" in
// services/app/API.md); a guest tries it on the made-up person and nothing is published or sent.
// The parts are in `components/website/`; the public page itself is `public/p/`, outside the app.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Icon } from '@/components/icon';
import { Sheet } from '@/components/popover';
import { Button, Done, Notice, Row, Screen, Segmented, T, Warn, useView } from '@/components/ui';
import { SitePreview } from '@/components/website';
import { ChooseStep } from '@/components/website/choose';
import { Designer } from '@/components/website/designer';
import { PageShot } from '@/components/website/page-shot';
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
import { Radius, Spacing } from '@/constants/theme';
import { useStore } from '@/data/store';
import { useWebsiteChat, type SiteStats } from '@/data/website-chat';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';

const DEVICES = ['Desktop', 'Phone'] as const;
const TABS = ['Page', 'Visitors', 'Content', 'Chat', 'Settings'] as const;
const ICONS = { Page: 'monitor', Visitors: 'bar-chart-2', Content: 'list', Chat: 'message-square', Settings: 'settings' } as const;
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
  const theme = useTheme(), { design } = useLocalSearchParams<{ design?: string }>();
  const [sharing, setSharing] = useState(false), [seeing, setSeeing] = useState(false), [sure, setSure] = useState(false), [said, setSaid] = useState<string | null>(null);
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
  if (guide) return <SiteStart desk={desk} parts={parts} onDone={() => { setGuide(false); setTab('Page'); }} />;

  const open = (to: (typeof TABS)[number]) => { setSeeing(false); setTab(to); };
  const setDesigning = (on: boolean) => router.setParams({ design: on ? '1' : undefined }), leave = (to: (typeof TABS)[number]) => { setDesigning(false); open(to); };
  const publish = () => { const was = site.published; void desk.publish(true).then((ok) => { if (!ok) return; setSaid(!live ? 'Published, in play only. This is the made-up person and nothing went public.' : was ? 'Published. The changes are on your page within a minute.' : 'Your page is public. Share the link.'); setTimeout(() => setSaid(null), 6000); }); };
  const head = (
    <>
      <SiteHead desk={desk} small={small} onAddress={() => open('Settings')} onUnpublish={() => { setSure(true); open('Settings'); }} onDesign={() => setDesigning(true)} onShare={() => setSharing(true)} onPublish={publish} />
      {said && <Done>{said}</Done>}
      {desk.error && <Warn>{desk.error}</Warn>}
      <Segmented options={TABS} value={tab} onChange={open} icons={ICONS} />
    </>
  );
  const over = (
    <>
      {design === '1' && <Designer desk={desk} parts={parts} said={said} onClose={() => setDesigning(false)} onPublish={publish} onContent={() => leave('Content')} onAddress={() => leave('Settings')} />}
      <Sheet open={sharing} onClose={() => setSharing(false)} title="Share your page" icon="share-2" width={460}><View style={styles.sheet}><SharingStep desk={desk} onAddress={() => { setSharing(false); open('Settings'); }} /></View></Sheet>
    </>
  );
  const shot = page && (
    <Pressable onPress={() => setDesigning(true)} accessibilityRole="button" accessibilityLabel="Design your page" style={[styles.shot, { borderColor: theme.line, backgroundColor: theme.backgroundElement, boxShadow: theme.lift }]}>
      {({ hovered }: { pressed: boolean; hovered?: boolean }) => (
        <>
          <View style={[styles.address, { borderColor: theme.line }]}><Icon name="globe" size={13} tone="soft" /><T size="xs" tone="soft" numberOfLines={1} style={styles.flex}>{HOST}{site.handle || 'your-name'}</T><T size="xs" tone="soft" numberOfLines={1}>{desk.waits ? 'With your changes' : site.published ? 'As visitors see it' : 'Only you see this'}</T></View>
          <PageShot big page={page} />
          {!small && <View style={[styles.act, { backgroundColor: theme.text, boxShadow: theme.float }, hovered && styles.up]}><Icon name="edit-3" size={14} color={theme.background} /><T size="sm" bold style={{ color: theme.background }}>Design your page</T></View>}
        </>
      )}
    </Pressable>
  );
  const panel = tab === 'Visitors' ? <VisitorsStep desk={desk} parts={parts} onInbox={() => router.navigate('/inbox')} onAnswer={() => open('Chat')} /> : (
    <>
      {tab === 'Page' && <>{shot}{site.published && <WeekLine onOpen={() => open('Visitors')} />}<StrengthCard desk={desk} parts={parts} onTab={(to) => open(to === 'chat' ? 'Chat' : 'Content')} /></>}
      {tab === 'Content' && <ChooseStep desk={desk} parts={parts} />}
      {tab === 'Chat' && <ChatStep desk={desk} stats={stats} setStats={setStats} />}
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

  const alone = tab === 'Visitors' || tab === 'Page';
  if (!wide || alone) {
    return (
      <ScrollView style={styles.flex} contentContainerStyle={[styles.page, small && styles.pageSmall]}>
        <View style={styles.inner}>
          {head}
          {!alone && !seeing && <Row><Button quiet icon="eye" onPress={() => setSeeing(true)}>See the page</Button></Row>}
          {seeing && !alone ? preview : panel}
        </View>
        {over}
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
      {over}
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
  shot: { borderWidth: 1, borderRadius: Radius.window, overflow: 'hidden' },
  address: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, minHeight: 40, borderBottomWidth: 1 },
  act: { position: 'absolute', bottom: 18, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: Radius.control, paddingVertical: 10, paddingHorizontal: 16 },
  up: { transform: [{ translateY: -3 }] },
  sheet: { padding: Spacing.three, gap: Spacing.three },
});
