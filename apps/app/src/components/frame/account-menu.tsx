// The person at the bottom of the sidebar. A click opens everything about their account.
import { useRouter, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { SHOWN } from '@/constants/tabs';
import { Spacing } from '@/constants/theme';
import { useInbox } from '@/data/inbox';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { config } from '@/lib/config';
import { useLive, useSession } from '@/lib/session';

import { Avatar } from '../avatar';
import { Icon, type IconName } from '../icon';
import { Drop, MenuItem } from '../popover';
import { startTour, tourPossible } from '../tour';
import { Divider, T } from '../ui';

const ALL: { label: string; note?: string; icon: IconName; href: Href }[] = [
  { label: 'Profile and account', icon: 'user', href: { pathname: '/you', params: { view: 'account' } } },
  { label: 'Plan and billing', icon: 'credit-card', href: '/plan-billing' },
  { label: 'Import a resume', icon: 'upload', href: '/import' },
  { label: 'Connect your AI', icon: 'link', href: '/connect' },
  { label: 'Connections and API', icon: 'share-2', href: '/integrations' },
];
const LINKS = ALL.filter((l) => typeof l.href !== 'string' || SHOWN.some((p) => p.href === l.href));

export function AccountMenu({ small, onGo }: { small?: boolean; onGo?: () => void }) {
  const theme = useTheme();
  const router = useRouter();
  const live = useLive();
  const { guest, user, signOut, leaveGuest } = useSession();
  const { profile } = useStore();
  const { setHelpOpen } = useInbox();
  const name = profile.name || 'Your account';
  const under = guest ? 'Guest, sample data' : live ? user?.email : 'Sample data';
  return (
    <Drop bare hint={`${name}. Account menu`} width={248} style={[styles.who, small && styles.whoSmall]}
      label={(open) => <>
        <Avatar size={30} />
        {!small && <View style={styles.text}><T size="sm" numberOfLines={1} style={styles.name}>{name}</T><T size="xs" tone="soft" numberOfLines={1}>{guest ? 'Guest' : config.self ? 'Profile and account' : 'Account and plan'}</T></View>}
        {!small && <Icon name={open ? 'chevron-down' : 'chevron-up'} size={15} color={theme.faint} />}
      </>}
      menu={(close) => {
        const go = (then: () => void) => () => { close(); onGo?.(); then(); };
        return <>
          <View style={styles.head}><T size="sm" bold numberOfLines={1}>{name}</T>{!!under && <T size="xs" tone="soft" numberOfLines={1}>{under}</T>}</View>
          <Divider />
          {LINKS.map((l) => <MenuItem key={l.label} icon={l.icon} onPress={go(() => router.navigate(l.href))}>{l.label}</MenuItem>)}
          {tourPossible && <MenuItem icon="compass" onPress={go(startTour)}>Take the tour</MenuItem>}
          {!config.self && <MenuItem icon="help-circle" onPress={go(() => setHelpOpen(true))}>Help and support</MenuItem>}
          <Divider />
          {guest ? <MenuItem icon="log-in" onPress={go(leaveGuest)}>Sign in</MenuItem> : live && <MenuItem icon="log-out" onPress={go(signOut)}>Sign out</MenuItem>}
        </>;
      }} />
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, borderRadius: 10, paddingVertical: 5, paddingHorizontal: 7 },
  whoSmall: { justifyContent: 'center', paddingHorizontal: 0 },
  text: { flex: 1, minWidth: 0 },
  name: { fontWeight: 500 },
  head: { paddingHorizontal: 10, paddingVertical: Spacing.two },
});
