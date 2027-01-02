// The slim bar at the top: where you are on the left, what you can do anywhere on the right.
import { usePathname, useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { pageAt } from '@/constants/tabs';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { config } from '@/lib/config';

import { Icon } from '../icon';
import { IconButton } from '../popover';
import { HelpButton, NotificationsButton, ThemeButton } from '../shell';
import { T } from '../ui';

export function TopBar({ wide, onSide, onFind, onNew }: { wide: boolean; onSide: () => void; onFind: () => void; onNew: () => void }) {
  const theme = useTheme();
  const router = useRouter();
  const page = pageAt(usePathname());
  return (
    <View style={[styles.top, !wide && styles.topNarrow, { borderColor: theme.line, backgroundColor: theme.background }]} accessibilityRole="toolbar">
      <IconButton icon={wide ? 'sidebar' : 'menu'} label={wide ? 'Make the sidebar smaller or bigger' : 'All pages'} onPress={onSide} tone="soft" />
      <View style={styles.crumbs} role="navigation" aria-label="Where you are">
        {wide && page && <><T size="sm" tone="soft">{page.group}</T><Icon name="chevron-right" size={14} color={theme.faint} /></>}
        {page && <Pressable onPress={() => router.navigate(page.href as Href)} accessibilityRole="link" style={styles.here}><T size="sm" numberOfLines={1} style={styles.hereText}>{wide ? page.label : page.alone ?? page.label}</T></Pressable>}
      </View>
      {!wide && <IconButton icon="search" label="Search everything" onPress={onFind} />}
      <Pressable onPress={onNew} accessibilityRole="button" accessibilityLabel="Write a new entry" {...({ title: 'New entry (N)' } as object)}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.new, !wide && styles.newSmall, { backgroundColor: theme.text }, (hovered || pressed) && styles.newOver]}>
        <Icon name="plus" size={16} color={theme.onText} />
        {wide && <T size="sm" bold style={{ color: theme.onText }}>New entry</T>}
      </Pressable>
      <NotificationsButton />
      {wide && <ThemeButton />}
      {/* On a narrow window its button is in the account menu; the conversation itself still opens from here. */}
      {!config.self && <HelpButton hidden={!wide} />}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { height: 56, flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 14, paddingRight: 20, borderBottomWidth: 1 },
  topNarrow: { gap: 2, paddingHorizontal: 8 },
  crumbs: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 6 },
  here: { minWidth: 0, flexShrink: 1 },
  hereText: { fontWeight: 500 },
  new: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 34, borderRadius: Radius.control, paddingHorizontal: 13, marginRight: 6 },
  newSmall: { width: 34, paddingHorizontal: 0, marginHorizontal: 4 },
  newOver: { opacity: 0.88 },
});
