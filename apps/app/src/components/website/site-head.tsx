// The top of the Website page, the same on every tab: whether the page is public, whether something waits to be
// published, its address, and what can be done with it.
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { MenuItem, Drop, Sheet } from '@/components/popover';
import { Icon } from '@/components/icon';
import { Button, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { QrPart, addressOf, useCopy } from './share';
import { HOST } from './site';
import type { SiteDesk } from './use-site';

// `#mine` tells the page that this is its own person looking, so the visit is not counted (public/p/p.js)
export type State = 'live' | 'waits' | 'off';
export const stateOf = (desk: SiteDesk): State => (!desk.site.published ? 'off' : desk.waits ? 'waits' : 'live');
const SAYS: Record<State, string> = { live: 'Live', waits: 'Changes not published', off: 'Not published' };

export function StatePill({ state }: { state: State }) {
  const theme = useTheme();
  const [back, ink] = { live: [theme.okBg, theme.okText], waits: [theme.warnBg, theme.warnText], off: [theme.backgroundSelected, theme.text2] }[state];
  return <View style={[styles.state, { backgroundColor: back }]} accessibilityLiveRegion="polite"><Icon name={({ live: 'globe', waits: 'edit-3', off: 'eye-off' } as const)[state]} size={14} color={ink} /><T size="sm" bold style={{ color: ink }}>{SAYS[state]}</T></View>;
}

export function SiteHead({ desk, onUnpublish, onAddress, onPublish, small }: { desk: SiteDesk; onPublish: () => void; onUnpublish: () => void; onAddress: () => void; small?: boolean }) {
  const { site, live, busy } = desk, state = stateOf(desk), url = addressOf(desk);
  const { copied, copy } = useCopy(url);
  const [qr, setQr] = useState(false);
  const saved = !live ? 'Nothing here is kept' : desk.error ? 'Not saved' : desk.saving ? 'Saving' : 'Saved';
  return (
    <View style={styles.head}>
      <View style={styles.words}>
        <Row gap={12}><T size={small ? 'xl' : 'xxl'} bold accessibilityRole="header">Website</T><StatePill state={state} /></Row>
        <Row gap={8}>
          {site.handle ? <T size="sm" tone="soft" selectable numberOfLines={1}>{HOST}{site.handle}</T> : <T size="sm" bold accessibilityRole="button" onPress={onAddress} style={styles.link}>Choose an address</T>}
          <T size="sm" tone="soft" accessibilityLiveRegion="polite">· {saved}</T>
        </Row>
      </View>
      <Row>
        {live && site.published && <Button quiet icon="external-link" onPress={() => { Linking.openURL(`${url}#mine`).catch(() => {}); }}>View</Button>}
        {live && !!site.handle && !small && <Button quiet icon={copied ? 'check' : 'copy'} onPress={copy}>{copied ? 'Copied' : 'Copy link'}</Button>}
        {!!site.handle && !small && <Button quiet icon="grid" onPress={() => setQr(true)}>QR code</Button>}
        {(site.published || small) && (
          <Drop label={small ? 'More' : 'Page'} hint="More to do with your page" width={250} menu={(close) => (
            <>
              {small && live && !!site.handle && <MenuItem icon="copy" onPress={() => { copy(); close(); }}>Copy link</MenuItem>}
              {small && !!site.handle && <MenuItem icon="grid" onPress={() => { close(); setQr(true); }}>QR code</MenuItem>}
              {desk.undo && <MenuItem icon="rotate-ccw" note="Back to what the public page shows" onPress={() => { desk.undo?.(); close(); }}>Undo the changes</MenuItem>}
              <MenuItem icon="link" onPress={() => { close(); onAddress(); }}>{site.handle ? 'Change the address' : 'Choose an address'}</MenuItem>
              {site.published && <MenuItem icon="eye-off" danger note="It comes down at once" onPress={() => { close(); onUnpublish(); }}>Unpublish</MenuItem>}
            </>
          )} />
        )}
        {state !== 'live' && <Button icon="globe" disabled={busy || !site.handle} onPress={onPublish}>{busy ? 'One moment' : state === 'waits' ? 'Publish the changes' : 'Publish'}</Button>}
      </Row>
      <Sheet open={qr} onClose={() => setQr(false)} title="QR code" icon="grid" width={360}><View style={styles.qr}><QrPart desk={desk} /></View></Sheet>
    </View>
  );
}
const styles = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.three },
  words: { gap: 4, flexShrink: 1, minWidth: 0 },
  state: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 8, paddingVertical: 4, paddingHorizontal: 10 },
  link: { textDecorationLine: 'underline' },
  qr: { gap: Spacing.three, padding: Spacing.three },
});
