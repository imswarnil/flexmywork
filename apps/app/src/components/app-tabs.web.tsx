// The web layout: the sidebar on the left, a slim bar at the top and the page under it. A narrow window
// gets the five main pages along the bottom, like the phone apps, and the sidebar as a drawer.
// The parts are in components/frame.
import { usePathname, useRouter, type Href } from 'expo-router';
import { Tabs, TabList, TabSlot, TabTrigger } from 'expo-router/ui';
import { useCallback, useState } from 'react';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { PAGES, TABS } from '@/constants/tabs';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

import { Finder } from './frame/finder';
import { Sidebar } from './frame/sidebar';
import { TopBar } from './frame/top-bar';
import { useKeys } from './frame/use-keys';
import { useSide } from './frame/use-side';
import { Icon } from './icon';
import { T } from './ui';

export default function AppTabs() {
  const wide = useWindowDimensions().width >= 900;
  const router = useRouter();
  const { askCompose } = useStore();
  const { small, away, bare, flip } = useSide();
  const [finding, setFinding] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const find = useCallback(() => { setDrawer(false); setFinding(true); }, []);
  const shut = useCallback(() => setFinding(false), []);
  const write = useCallback(() => { router.navigate('/log'); askCompose(); }, [router, askCompose]);
  useKeys({ onFind: find, onNew: write });
  return (
    <Tabs style={styles.shell}>
      {/* The router learns the pages from this list. What a person sees is the sidebar and the bottom bar. */}
      <TabList style={styles.hidden}>{PAGES.map((page) => <TabTrigger key={page.name} name={page.name} href={page.href} />)}</TabList>
      {wide && !away && <Sidebar small={small} onFind={find} />}
      <View style={styles.main}>
        {!(wide && bare) && <TopBar wide={wide} onSide={wide ? flip : () => setDrawer(true)} onFind={find} onNew={write} />}
        <TabSlot style={styles.slot} />
        {!wide && <BottomBar />}
      </View>
      {drawer && !wide && (
        <Modal transparent visible animationType="none" onRequestClose={() => setDrawer(false)}>
          <Pressable style={[StyleSheet.absoluteFill, styles.shade]} onPress={() => setDrawer(false)} accessibilityLabel="Close the menu" {...({ tabIndex: -1 } as object)} />
          <View accessibilityViewIsModal aria-label="All pages" style={styles.drawer}><Sidebar onFind={find} onGo={() => setDrawer(false)} /></View>
        </Modal>
      )}
      {finding && <Finder onClose={shut} onNew={write} />}
    </Tabs>
  );
}

function BottomBar() {
  const theme = useTheme();
  const router = useRouter();
  const path = usePathname();
  return (
    <View role="navigation" aria-label="Main pages" style={[styles.bottom, { borderColor: theme.line, backgroundColor: theme.backgroundElement }]}>
      {TABS.map((tab) => {
        const on = tab.href === path;
        return (
          <Pressable key={tab.name} onPress={() => router.navigate(tab.href as Href)} accessibilityRole="link" aria-current={on ? 'page' : undefined} style={styles.bottomItem}>
            <Icon name={tab.icon} size={20} color={on ? theme.accent : theme.textSecondary} />
            <T size="xs" tone={on ? 'text' : 'soft'} bold={on} numberOfLines={1} style={styles.bottomLabel}>{tab.name === 'ask' ? 'Ask' : tab.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row', height: '100%' },
  hidden: { display: 'none' },
  main: { flex: 1, minWidth: 0, minHeight: 0 },
  slot: { flex: 1 },
  shade: { backgroundColor: 'rgba(10,11,14,0.45)' },
  drawer: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  bottom: { flexDirection: 'row', borderTopWidth: 1, paddingVertical: 5 },
  bottomItem: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: 5 },
  bottomLabel: { fontSize: 12, lineHeight: 16 },
});
