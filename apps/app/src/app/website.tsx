// Website: the person's public page. On the left, what to show and hide, the order, a theme, the
// handle, and Publish. On the right, the page as a visitor would see it, at desktop or phone width.
// Nothing is public until the person publishes. A confidential company is shown by its alias, and a
// private entry is never offered. A signed-in person's choices are kept by the app API ("Website" in
// services/app/API.md); a guest tries it on the sample person and nothing is published.
// The public page itself is a plain page outside the app, `public/p/`, at app.flexmywork.com/p/<handle>.
import { useEffect, useRef, useState } from 'react';
import { Platform, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';

import { useSource } from '@/components/resume/source';
import { Button, Card, Done, Field, Label, Notice, Outside, Pill, Row, Screen, Segmented, T, Tick, Toggle, Warn } from '@/components/ui';
import { SitePreview } from '@/components/website';
import { LOG_LIMIT, SITE_THEMES, THEME_INFO, buildPage, checkHandle, emptySite, entriesToChoose, picked, siteApi, type Pick, type PublicPage, type Site } from '@/components/website/site';
import { Spacing } from '@/constants/theme';
import { traceDay, type Source } from '@/data/resume-doc';
import { HANDLE, TAKEN, WEBSITE_LOG } from '@/data/sample';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';
import { useLive } from '@/lib/session';

const DEVICES = ['Desktop', 'Phone'] as const;
const HOST = 'app.flexmywork.com/p/';
const keyOf = (s: Site) => JSON.stringify([s.handle, s.theme, s.sections]);
const sampleSite = (): Site => ({ ...emptySite(), handle: HANDLE, sections: { ...emptySite().sections, log: { show: true, items: WEBSITE_LOG } } });

/** The person's site, kept by the API when signed in and only on this screen otherwise. */
function useSite(source: Source) {
  const live = useLive();
  const [site, setSite] = useState<Site>(() => (live ? emptySite() : sampleSite()));
  const [server, setServer] = useState<{ key: string; page: PublicPage } | null>(null);
  const [loading, setLoading] = useState(live);
  const [failed, setFailed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!live) return;
    let gone = false;
    siteApi.load().then(
      (a) => { if (!gone) { setSite(a.site); setServer({ key: keyOf(a.site), page: a.preview }); setFailed(null); setLoading(false); } },
      (e) => { if (!gone) { setFailed(messageOf(e)); setLoading(false); } },
    );
    return () => { gone = true; };
  }, [live, tries]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const took = (a: { site: Site; preview: PublicPage }, sent: Site) => {
    setSite((now) => ({ ...now, handle: a.site.handle, published: a.site.published, publishedAt: a.site.publishedAt, updatedAt: a.site.updatedAt }));
    setServer({ key: keyOf({ ...sent, handle: a.site.handle }), page: a.preview });
    setError(null);
  };
  return {
    live, site, loading, failed, error, busy,
    retry: () => { setLoading(true); setTries((n) => n + 1); },
    page: server && server.key === keyOf(site) ? server.page : buildPage(site, source),
    /** A change to the theme or to what is shown: seen at once, saved a moment after the last one. */
    change: (fn: (site: Site) => Site) => {
      const next = fn(site);
      setSite(next);
      if (!live) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => { siteApi.save({ theme: next.theme, sections: next.sections }).then((a) => took(a, next), (e) => setError(messageOf(e))); }, 700);
    },
    setHandle: async (handle: string) => {
      if (!live) {
        if (TAKEN.includes(handle)) { setError('That handle is not available.'); return false; }
        setSite((now) => ({ ...now, handle, published: handle ? now.published : false })); setError(null); return true;
      }
      setBusy(true);
      try { took(await siteApi.save({ handle }), site); track('website_handle_saved'); return true; } catch (e) { setError(messageOf(e)); return false; } finally { setBusy(false); }
    },
    publish: async (published: boolean) => {
      setBusy(true);
      try { took(await siteApi.publish(published), site); track('website_published', { published }); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
    },
  };
}

type Option = { id: string; label: string; note?: string };
/** One part of the page that is a list: a switch for the whole part, then each thing in it to tick and to move. */
function PickList({ title, pick, all, onChange, empty }: { title: string; pick: Pick; all: Option[]; onChange: (pick: Pick) => void; empty: string }) {
  const theme = useTheme();
  const ids = all.map((o) => o.id);
  const on = picked(pick, ids);
  const rows = [...on.flatMap((id) => all.find((o) => o.id === id) ?? []), ...all.filter((o) => !on.includes(o.id))];
  const move = (id: string, by: -1 | 1) => { const at = on.indexOf(id), to = at + by; if (to < 0 || to >= on.length) return; const next = [...on]; [next[at], next[to]] = [next[to], next[at]]; onChange({ show: pick.show, items: next }); };
  return (
    <View style={styles.part}>
      <Toggle on={pick.show} onChange={(show) => onChange({ ...pick, show })}><T bold>{title}</T></Toggle>
      {pick.show && all.length === 0 && <T size="sm" tone="soft">{empty}</T>}
      {pick.show && rows.map((o) => {
        const at = on.indexOf(o.id);
        return (
          <View key={o.id} style={[styles.pickRow, { borderColor: theme.line }]}>
            <View style={styles.flex}>
              <Tick on={at >= 0} label={o.label} onChange={(yes) => onChange({ show: pick.show, items: yes ? [...on, o.id] : on.filter((x) => x !== o.id) })}>
                <T size="sm">{o.label}</T>{!!o.note && <T size="xs" tone="soft">{o.note}</T>}
              </Tick>
            </View>
            {at >= 0 && on.length > 1 && (
              <Row gap={2} style={styles.nowrap}>
                <Button quiet icon="arrow-up" label={`Move ${o.label} up`} disabled={at === 0} onPress={() => move(o.id, -1)} />
                <Button quiet icon="arrow-down" label={`Move ${o.label} down`} disabled={at === on.length - 1} onPress={() => move(o.id, 1)} />
              </Row>
            )}
          </View>
        );
      })}
    </View>
  );
}

export default function Website() {
  const source = useSource();
  const s = useSite(source);
  const store = useStore();
  const work = useWork();
  const wide = useWindowDimensions().width >= 1080 && Platform.OS === 'web';
  const [device, setDevice] = useState<(typeof DEVICES)[number]>('Desktop');
  const [typed, setTyped] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const [copied, setCopied] = useState(false);
  const lede = 'Your public page. You choose what is on it, and nothing is public until you publish.';

  if (s.live && (s.loading || store.loading || work.loading)) return <Screen title="Website" lede={lede}><Notice loading>Loading your page.</Notice></Screen>;
  if (s.live && s.failed) return <Screen title="Website" lede={lede}><Notice error={s.failed} onRetry={s.retry} /></Screen>;

  const { site } = s;
  const sec = site.sections;
  const set = <K extends keyof Site['sections']>(key: K, value: Site['sections'][K]) => s.change((now) => ({ ...now, sections: { ...now.sections, [key]: value } }));
  const handleText = typed ?? site.handle;
  const check = checkHandle(handleText);
  const address = `${HOST}${site.handle || 'your-handle'}`;
  const url = `https://${address}`;
  /** The page's address, put on the clipboard in a browser and handed to the share sheet on a phone. */
  const copyLink = async () => {
    try {
      if (Platform.OS === 'web') await navigator.clipboard.writeText(url); else await Share.share({ message: url });
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* the address is on the screen to copy by hand */ }
  };
  const company = (id?: string) => source.companies.find((c) => c.id === id);
  const choose = entriesToChoose(source);
  const hiddenByCompany = source.entries.length - choose.length;
  const q = find.trim().toLowerCase();
  const logRows = [...sec.log.items.flatMap((id) => choose.find((e) => e.id === id) ?? []), ...choose.filter((e) => !sec.log.items.includes(e.id))].filter((e) => !q || e.text.toLowerCase().includes(q) || sec.log.items.includes(e.id));
  const full = sec.log.items.length >= LOG_LIMIT;

  const controls = (
    <>
      <Card>
        <Row style={styles.between}><Label>Address</Label><Pill dot={site.published ? '#1fa59c' : '#c9c5ba'}>{site.published ? 'Published' : 'Not published'}</Pill></Row>
        <Row style={styles.end}>
          <Field label={`Your handle, after ${HOST}`} value={handleText} autoCapitalize="none" autoCorrect={false} placeholder="your-name" onChangeText={setTyped} box={styles.flex} />
          <Button quiet disabled={s.busy || !!check.problem || check.handle === site.handle} onPress={async () => { if (await s.setHandle(check.handle)) setTyped(null); }}>Save</Button>
        </Row>
        {check.problem ? <T size="xs" tone="soft">{check.problem}</T> : <T size="xs" tone="soft">{site.handle ? `Your page will be at ${address}.` : 'Choose a handle to get an address.'}</T>}
        {s.error && <Warn>{s.error}</Warn>}
        {s.live ? (
          <Row>
            <Button icon={site.published ? 'eye-off' : 'globe'} quiet={site.published} disabled={s.busy || (!site.published && !site.handle)} onPress={() => s.publish(!site.published)}>{site.published ? 'Unpublish' : 'Publish'}</Button>
            {!site.handle && <T size="xs" tone="soft">Save a handle first.</T>}
          </Row>
        ) : (
          <>
            <Row><Button icon="globe" disabled>Publish</Button></Row>
            <T size="xs" tone="soft">Publishing needs an account. This is the sample person: try everything, nothing goes public.</T>
          </>
        )}
        {site.published && <Done>Your page is public. Changes you make here go to it as you make them.</Done>}
        {site.published && !!site.handle && (
          <Row>
            <Outside href={url}>Open my page</Outside>
            <Button quiet icon={copied ? 'check' : 'copy'} onPress={copyLink}>{copied ? 'Copied' : 'Copy link'}</Button>
          </Row>
        )}
      </Card>
      <Card>
        <Label>Theme</Label>
        <View style={styles.themes}>
          {SITE_THEMES.map((id) => {
            const info = THEME_INFO[id];
            return <Pill key={id} selected={site.theme === id} onPress={() => s.change((now) => ({ ...now, theme: id }))} lead={<View style={[styles.swatch, { backgroundColor: info.colors[0], borderColor: info.colors[2] }]} />}>{info.name}</Pill>;
          })}
        </View>
        <T size="sm" tone="soft">{THEME_INFO[site.theme].says}</T>
      </Card>
      <Card>
        <Label>What is on the page</Label>
        <T size="sm" tone="soft">Your name, what you do and where you are always show.</T>
        <Toggle on={sec.about.show} onChange={(show) => set('about', { show })}><T bold>About</T></Toggle>
        {sec.about.show && !source.about.trim() && <T size="xs" tone="soft">Your profile has no about text yet.</T>}
        <Toggle on={sec.links.show} onChange={(show) => set('links', { show })}><T bold>Links</T></Toggle>
        <PickList title="Companies" pick={sec.experience} onChange={(p) => set('experience', p)} empty="You have no companies yet."
          all={source.companies.map((c) => ({ id: c.id, label: c.name, note: c.confidential ? `${c.role}. Confidential: shown by this description, never by name.` : c.role }))} />
        <PickList title="Projects" pick={sec.projects} onChange={(p) => set('projects', p)} empty="You have no projects yet."
          all={source.projects.map((p) => { const c = company(p.companyId); return { id: p.id, label: c?.confidential ? `a project at ${c.name}` : p.name, note: c ? (c.confidential ? 'Its name is not shown.' : c.name) : 'Side project' }; })} />
        <View style={styles.part}>
          <Toggle on={sec.skills.show} onChange={(show) => set('skills', { ...sec.skills, show })}><T bold>Skills</T></Toggle>
          {sec.skills.show && (
            <Row>
              {source.skillRows.map((k) => {
                const on = picked(sec.skills, source.skillRows.map((x) => x.id));
                return <Pill key={k.id} selected={on.includes(k.id)} onPress={() => set('skills', { show: true, items: on.includes(k.id) ? on.filter((x) => x !== k.id) : [...on, k.id] })}>{k.name}</Pill>;
              })}
              {source.skillRows.length === 0 && <T size="sm" tone="soft">You have no skills yet.</T>}
            </Row>
          )}
        </View>
      </Card>
      <Card>
        <Toggle on={sec.log.show} onChange={(show) => set('log', { ...sec.log, show })}><T bold>Entries from your work log</T></Toggle>
        <T size="sm" tone="soft">Only the ones you tick, shown as you wrote them. {sec.log.items.length} of {LOG_LIMIT} chosen.</T>
        {(source.privateCount > 0 || hiddenByCompany > 0) && (
          <T size="xs" tone="soft">
            {source.privateCount > 0 ? `${source.privateCount} private ${source.privateCount === 1 ? 'entry is' : 'entries are'} not listed and can never be chosen. ` : ''}
            {hiddenByCompany > 0 ? `${hiddenByCompany} from confidential companies are left out too.` : ''}
          </T>
        )}
        {sec.log.show && (
          <>
            <Field value={find} onChangeText={setFind} placeholder="Find an entry by a word" accessibilityLabel="Find an entry" />
            {choose.length === 0 && <T size="sm" tone="soft">Your log has no entries to show yet.</T>}
            {logRows.slice(0, 40).map((e) => {
              const on = sec.log.items.includes(e.id);
              return (
                <Tick key={e.id} on={on} disabled={!on && full} label={e.text} onChange={(yes) => set('log', { show: true, items: yes ? [...sec.log.items, e.id] : sec.log.items.filter((x) => x !== e.id) })}>
                  <T size="sm">{e.text}</T><T size="xs" tone="soft">{traceDay(e.date)}</T>
                </Tick>
              );
            })}
            {logRows.length > 40 && <T size="xs" tone="soft">Showing 40. Type a word to find the rest.</T>}
          </>
        )}
      </Card>
    </>
  );
  const preview = (
    <View style={styles.preview}>
      <Row style={styles.between}>
        <Segmented options={DEVICES} value={device} onChange={setDevice} icons={{ Desktop: 'monitor', Phone: 'smartphone' }} />
        <T size="xs" tone="soft">{site.published ? 'This is what is public now.' : 'A preview. Nobody else can see it.'}</T>
      </Row>
      <SitePreview page={s.page} device={device === 'Desktop' ? 'desktop' : 'phone'} address={address} published={site.published} />
    </View>
  );

  if (!wide) return <Screen title="Website" lede={lede}>{preview}{controls}</Screen>;
  return (
    <View style={styles.wide}>
      <ScrollView style={styles.left} contentContainerStyle={styles.leftIn}>
        <View style={styles.head}><T size="xxl" bold accessibilityRole="header">Website</T><T tone="soft">{lede}</T></View>
        {controls}
      </ScrollView>
      <ScrollView style={styles.flex} contentContainerStyle={styles.rightIn}>{preview}</ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  wide: { flex: 1, flexDirection: 'row', minHeight: 0 },
  left: { width: 420, flexGrow: 0 },
  leftIn: { padding: Spacing.four, paddingRight: Spacing.two, gap: Spacing.three, paddingBottom: Spacing.six },
  rightIn: { padding: Spacing.four, paddingBottom: Spacing.six },
  head: { gap: Spacing.one, paddingBottom: Spacing.one },
  preview: { gap: Spacing.three },
  between: { justifyContent: 'space-between' },
  end: { alignItems: 'flex-end', flexWrap: 'nowrap' },
  nowrap: { flexWrap: 'nowrap' },
  part: { gap: Spacing.two },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderTopWidth: 1, paddingTop: Spacing.two },
  themes: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  swatch: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
});
