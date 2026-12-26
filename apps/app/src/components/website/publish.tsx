// Step four of the Website page: its address, whether search engines may list it, putting it up or
// taking it down, and what has happened on it since, as plain numbers.
import { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { Button, Card, Done, Field, Label, More, Outside, Pill, Row, T, Toggle } from '@/components/ui';
import type { SiteStats } from '@/data/website-chat';

import { HOST, SEARCH_OPEN, checkHandle } from './site';
import type { SiteDesk } from './use-site';

export function PublishStep({ desk, stats, onInbox }: { desk: SiteDesk; stats: SiteStats | null; onInbox: () => void }) {
  const { site, live, busy } = desk;
  const [typed, setTyped] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const text = typed ?? site.handle, check = checkHandle(text), url = `https://${HOST}${site.handle}`;
  /** The page's address, put on the clipboard in a browser and handed to the share sheet on a phone. */
  const copy = async () => {
    try {
      if (Platform.OS === 'web') await navigator.clipboard.writeText(url); else await Share.share({ message: url });
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* the address is on the screen to copy by hand */ }
  };
  return (
    <>
      <Card>
        <Row style={styles.between}><Label>Your address</Label><Pill dot={site.published ? '#1fa59c' : '#c9c5ba'}>{site.published ? 'Published' : 'Not published'}</Pill></Row>
        <Row style={styles.end}>
          <Field label={`Your handle, after ${HOST}`} value={text} autoCapitalize="none" autoCorrect={false} placeholder="your-name" onChangeText={setTyped} box={styles.flex} />
          <Button quiet disabled={busy || !!check.problem || check.handle === site.handle} onPress={async () => { if (await desk.setHandle(check.handle)) setTyped(null); }}>Save</Button>
        </Row>
        <T size="xs" tone="soft">{check.problem ?? (site.published && check.handle !== site.handle ? 'Your old address stops working when you save this one.' : site.handle ? `Your page ${site.published ? 'is' : 'will be'} at ${HOST}${site.handle}.` : 'Choose a handle to get an address.')}</T>
        {live ? (
          <Row>
            <Button icon={site.published ? 'eye-off' : 'globe'} quiet={site.published} disabled={busy || (!site.published && !site.handle)} onPress={() => { void desk.publish(!site.published); }}>{busy ? 'One moment' : site.published ? 'Unpublish' : 'Publish my page'}</Button>
            {site.published && <Button quiet icon={copied ? 'check' : 'copy'} onPress={copy}>{copied ? 'Copied' : 'Copy link'}</Button>}
            {!site.handle && <T size="xs" tone="soft">Save a handle first.</T>}
          </Row>
        ) : (
          <><Row><Button icon="globe" disabled>Publish my page</Button></Row><T size="xs" tone="soft">Publishing needs an account. This is the made-up person: try everything, nothing goes public.</T></>
        )}
        {site.published && <Done>Your page is public. Changes you make here go to it as you make them.</Done>}
        {site.published && <Row><Outside href={url}>Open my page</Outside></Row>}
        {live && !site.published && !!site.handle && <T size="xs" tone="soft">Anyone with the address can read a published page. You can take it down at any time.</T>}
      </Card>
      <Card>
        <Label>Search engines</Label>
        <Toggle on={site.find} onChange={(find) => desk.change((now) => ({ ...now, find }))}>Let search engines find my page</Toggle>
        <T size="xs" tone="soft">{SEARCH_OPEN ? 'Off, only people with your address find it. On, search engines may list it, which can take weeks.' : 'No page here can be found by search engines yet. Your choice is kept for when they can. Until then, only people with your address find it.'}</T>
      </Card>
      {stats?.on && (
        <Card>
          <Label>So far</Label>
          <View style={styles.stats}>{([['Page views', stats.views], ['Questions', stats.asks], ['Messages', stats.talks]] as const).map(([name, n]) => <View key={name} style={styles.flex}><T size="xl" bold>{n.toLocaleString('en-GB')}</T><T size="xs" tone="soft">{name}</T></View>)}</View>
          <T size="xs" tone="soft">Numbers only. We do not know who a visitor is unless they write to you.</T>
          <More onPress={onInbox}>Open your Inbox</More>
        </Card>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between' },
  end: { alignItems: 'flex-end', flexWrap: 'nowrap' },
  stats: { flexDirection: 'row', gap: 16 },
});
