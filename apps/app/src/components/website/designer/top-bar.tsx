// The slim bar at the top of the designer: back, whose page it is, undo and redo, the width, whether it is saved, and Publish.
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { IconButton } from '@/components/popover';
import { Button, Segmented, T } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { HOST } from '../site';
import { stateOf } from '../site-head';
import type { SiteDesk } from '../use-site';

type Props = { desk: SiteDesk; phone: boolean; device: 'desktop' | 'phone'; setDevice: (d: 'desktop' | 'phone') => void; undo: (() => void) | null; redo: (() => void) | null; onClose: () => void; onPublish: () => void; onAddress: () => void };
export function TopBar({ desk, phone, device, setDevice, undo, redo, onClose, onPublish, onAddress }: Props) {
  const theme = useTheme(), { site, live, busy } = desk, state = stateOf(desk);
  const saved = !live ? 'Nothing here is kept' : desk.error ? 'Not saved' : desk.saving ? 'Saving' : state === 'live' ? 'Same as your public page' : 'Saved as a draft';
  const step = (icon: 'corner-up-left' | 'corner-up-right', label: string, act: (() => void) | null) => <View style={!act && styles.off}><IconButton icon={icon} label={label} onPress={act ?? undefined} /></View>;
  return (
    <View style={[styles.bar, phone && styles.phone, { backgroundColor: theme.backgroundElement, borderColor: theme.line }]} role="banner">
      <View style={styles.side}>
        <IconButton icon="arrow-left" label="Back to Website" onPress={onClose} />
        {phone ? <T size="xs" tone="soft" numberOfLines={2} accessibilityLiveRegion="polite" style={styles.shrink}>{saved}</T> : (
          <Pressable onPress={site.handle ? undefined : onAddress} disabled={!!site.handle} style={[styles.address, { backgroundColor: theme.sunken }]}>
            <Icon name="globe" size={13} tone="soft" /><T size="sm" numberOfLines={1} style={styles.shrink}><T size="sm" tone="soft">{site.handle ? HOST : ''}</T>{site.handle || 'Choose an address'}</T>
          </Pressable>
        )}
      </View>
      <View style={styles.middle}>
        {step('corner-up-left', 'Undo', undo)}{step('corner-up-right', 'Redo', redo)}
        {phone ? <IconButton icon={device === 'phone' ? 'monitor' : 'smartphone'} label={device === 'phone' ? 'See it as on a computer' : 'See it as on a phone'} onPress={() => setDevice(device === 'phone' ? 'desktop' : 'phone')} />
          : <View style={styles.device}><Segmented options={['Desktop', 'Phone'] as const} value={device === 'desktop' ? 'Desktop' : 'Phone'} onChange={(d) => setDevice(d === 'Desktop' ? 'desktop' : 'phone')} icons={{ Desktop: 'monitor', Phone: 'smartphone' }} /></View>}
      </View>
      <View style={[styles.side, styles.end, phone && styles.tight]}>
        {!phone && <T size="sm" tone="soft" numberOfLines={1} accessibilityLiveRegion="polite" style={styles.shrink}>{saved}</T>}
        {!site.handle ? <Button icon="link" onPress={onAddress}>{phone ? 'Address' : 'Choose an address'}</Button> : <Button icon={phone ? undefined : 'globe'} disabled={busy || state === 'live'} onPress={onPublish}>{busy ? 'One moment' : state === 'live' ? 'Published' : 'Publish'}</Button>}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 12, borderBottomWidth: 1 },
  phone: { gap: 4, paddingHorizontal: 6 },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  end: { justifyContent: 'flex-end', gap: 12 },
  tight: { flex: 0, flexBasis: 'auto' },
  middle: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  device: { marginLeft: 10 },
  shrink: { flexShrink: 1, minWidth: 0 },
  address: { flexDirection: 'row', alignItems: 'center', gap: 7, borderRadius: Radius.control, paddingHorizontal: 11, minHeight: 34, flexShrink: 1, minWidth: 0 },
  off: { opacity: 0.35 },
});
