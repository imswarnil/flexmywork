// The web layout: a sidebar with the menu on the left, a top bar with search, and the section on the
// right. On a narrow window the sidebar becomes a bar along the bottom, like the phone apps.
import { useGlobalSearchParams, usePathname, useRouter, type Href } from 'expo-router';
import { Tabs, TabList, TabTrigger, TabSlot, TabTriggerSlotProps, TabListProps } from 'expo-router/ui';
import type { ComponentProps, ReactNode } from 'react';
import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';

import { EXTRA, TABS, type Tab } from '@/constants/tabs';
import { Brand, Spacing } from '@/constants/theme';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';
import { useLive, useSession } from '@/lib/session';

import { Icon, type IconName } from './icon';
import { Chevron, Drop, MenuItem as DropItem, MenuLabel } from './popover';
import { HelpButton, NotificationsButton, ThemeButton } from './shell';
import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';
import { initials } from './ui';

export default function AppTabs() {
  const wide = useWindowDimensions().width >= 820;
  const path = usePathname();
  const live = useLive();
  // Which sections' drop-downs are open. The one you are in is open until you close it.
  const [openSet, setOpenSet] = useState<Record<string, boolean>>({});
  const subsOf = (tab: Tab) => (tab.sub ?? []).filter((s) => !(live && s.sample));
  const isOpen = (tab: Tab) => openSet[tab.name] ?? subsOf(tab).some((s) => s.path === path);
  const flip = (tab: Tab) => setOpenSet((all) => ({ ...all, [tab.name]: !isOpen(tab) }));
  return (
    <Tabs style={[styles.shell, !wide && styles.shellNarrow]}>
      <TabList asChild>
        <Menu wide={wide}>
          {TABS.filter((tab) => wide || tab.phone).map((tab, i, all) => (
            <Fragment key={tab.name}>
              {wide && tab.group !== all[i - 1]?.group && <ThemedText type="code" themeColor="textSecondary" style={styles.group}>{tab.group.toUpperCase()}</ThemedText>}
              <TabTrigger name={tab.name} href={tab.href} asChild>
                <MenuItem icon={tab.icon} wide={wide} more={wide && !!tab.sub} onOpen={() => setOpenSet((all) => ({ ...all, [tab.name]: true }))}
                  chevron={wide && tab.sub ? (
                    <Pressable onPress={() => flip(tab)} accessibilityRole="button" accessibilityLabel={`${isOpen(tab) ? 'Close' : 'Open'} the ${tab.label} menu`} accessibilityState={{ expanded: isOpen(tab) }} hitSlop={4} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.chev, hovered && styles.chevHover]}>
                      <Chevron open={isOpen(tab)} />
                    </Pressable>
                  ) : undefined}>{tab.label}</MenuItem>
              </TabTrigger>
              {wide && tab.sub && isOpen(tab) && <SubMenu tab={tab} />}
            </Fragment>
          ))}
          {!wide && TABS.filter((tab) => !tab.phone).map((tab) => <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild><Pressable style={styles.hidden} /></TabTrigger>)}
          {EXTRA.map((page) => <TabTrigger key={page.name} name={page.name} href={page.href} asChild><Pressable style={styles.hidden} /></TabTrigger>)}
        </Menu>
      </TabList>
      <View style={styles.main}>
        <TopBar wide={wide} />
        <TabSlot style={styles.slot} />
      </View>
    </Tabs>
  );
}

function Mark() {
  const theme = useTheme();
  return (
    <View style={styles.mark}>
      <View style={[styles.bar, { width: 18, backgroundColor: theme.text }]} />
      <View style={[styles.bar, { width: 12, backgroundColor: theme.text }]} />
      <View style={[styles.bar, { width: 6, backgroundColor: Brand.orange }]} />
    </View>
  );
}

function Menu({ wide, children, ...props }: TabListProps & { wide: boolean }) {
  const theme = useTheme();
  const router = useRouter();
  const { profile } = useStore();
  const live = useLive();
  const { guest } = useSession();
  if (!wide) return <View {...props} style={[styles.bottom, { borderColor: theme.line, backgroundColor: theme.backgroundElement }]}>{children}</View>;
  return (
    <View {...props} accessibilityRole="navigation" style={[styles.side, { borderColor: theme.line }]}>
      <Pressable accessibilityRole="link" accessibilityLabel="Flexmywork, home" onPress={() => router.navigate('/')} style={styles.brand}><Mark /><ThemedText style={styles.brandText}>flexmywork</ThemedText></Pressable>
      {children}
      <View style={styles.grow} />
      <Pressable accessibilityRole="link" accessibilityLabel="Your account" onPress={() => router.navigate({ pathname: '/you', params: { view: 'account' } })}>
        <ThemedView type="backgroundElement" style={[styles.account, { borderColor: theme.line }]}>
          <View style={styles.avatar}><ThemedText type="smallBold" style={styles.avatarText}>{initials(profile.name)}</ThemedText></View>
          <View style={styles.accountText}>
            <ThemedText type="smallBold" numberOfLines={1}>{profile.name || 'Your account'}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>{guest ? 'Guest, sample data' : live ? 'Free plan' : 'Sample data'}</ThemedText>
          </View>
          <Icon name="chevron-right" size={16} tone="soft" />
        </ThemedView>
      </Pressable>
    </View>
  );
}

type MenuItemProps = Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'> & { icon: IconName; wide: boolean; more?: boolean; onOpen?: () => void; chevron?: ReactNode };

/** The drop-down under a section: shown while you are in that section. */
function SubMenu({ tab }: { tab: Tab }) {
  const theme = useTheme();
  const path = usePathname();
  const router = useRouter();
  const { view } = useGlobalSearchParams<{ view?: string }>();
  const live = useLive();
  const subs = tab.sub!.filter((s) => !(live && s.sample));
  return (
    <View style={[styles.sub, { borderColor: theme.line }]}>
      {subs.map((s) => {
        // The row whose view is open; with no view (or one this page does not have), the page's first row.
        const here = subs.filter((x) => x.path === path);
        const on = s === (here.find((x) => x.view && x.view === view) ?? here[0]);
        const label = (live && s.live) || s.label;
        return (
          <Pressable key={s.label} accessibilityRole="link" accessibilityState={{ selected: on }} onPress={() => router.navigate((s.view ? { pathname: s.path, params: { view: s.view } } : s.path) as Href)}
            style={[styles.subItem, s.cta && { backgroundColor: Brand.orange }, on && !s.cta && { backgroundColor: theme.backgroundSelected }]}>
            <ThemedText type={on || s.cta ? 'smallBold' : 'small'} themeColor={on ? 'text' : 'textSecondary'} style={s.cta && styles.ctaText}>{label}</ThemedText>
            {s.cta && <Icon name="arrow-right" size={13} color="#14161a" />}
          </Pressable>
        );
      })}
    </View>
  );
}

function MenuItem({ children, isFocused, icon, wide, more, onOpen, onPress, chevron, ...props }: MenuItemProps) {
  const theme = useTheme();
  return (
    <View style={!wide && styles.bottomWrap}>
    <Pressable {...props} onPress={(e) => { onOpen?.(); onPress?.(e); }} accessibilityRole="link" accessibilityState={{ selected: !!isFocused }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [wide ? styles.item : styles.bottomItem, more && styles.itemMore, wide && (isFocused || hovered) && { backgroundColor: theme.backgroundSelected }, pressed && styles.pressed]}>
      <Icon name={icon} size={wide ? 17 : 20} color={isFocused ? Brand.orange : theme.textSecondary} />
      <ThemedText type={isFocused ? 'smallBold' : 'small'} themeColor={isFocused ? 'text' : 'textSecondary'} numberOfLines={1} style={!wide && styles.bottomLabel}>{children}</ThemedText>
    </Pressable>
    {chevron}
    </View>
  );
}

/** Narrow windows: every page that has no tab along the bottom, in one menu. */
function MoreMenu() {
  const router = useRouter();
  const path = usePathname();
  const live = useLive();
  const go = (close: () => void, href: Href) => () => { close(); router.navigate(href); };
  return (
    <Drop bare hint="All pages" width={260} style={styles.more} label={(open) => <Icon name={open ? 'x' : 'menu'} size={20} />}
      menu={(close) => TABS.map((tab) => (
        <Fragment key={tab.name}>
          <MenuLabel>{tab.label}</MenuLabel>
          {(tab.sub ?? [{ label: tab.label, path: tab.href }]).filter((s) => !(live && s.sample)).map((s) => (
            <DropItem key={s.label} selected={(s.path === path && !s.view) || undefined} onPress={go(close, (s.view ? { pathname: s.path, params: { view: s.view } } : s.path) as Href)}>{(live && s.live) || s.label}</DropItem>
          ))}
        </Fragment>
      ))} />
  );
}

function TopBar({ wide }: { wide: boolean }) {
  const theme = useTheme();
  const router = useRouter();
  const path = usePathname();
  const { query, setQuery, askCompose } = useStore();
  return (
    <View style={[styles.top, !wide && styles.topNarrow, { borderColor: theme.line, backgroundColor: theme.background }]} accessibilityRole="toolbar">
      {!wide && <MoreMenu />}
      <View style={[styles.search, { borderColor: theme.line, backgroundColor: theme.backgroundElement }]}>
        <Icon name="search" size={15} tone="soft" />
        <TextInput
          value={query}
          onChangeText={(text) => { setQuery(text); if (text && path !== '/search') router.navigate('/search'); }}
          onSubmitEditing={() => { if (path !== '/search') router.navigate('/search'); }}
          placeholder={wide ? 'Search entries, jobs, companies, projects and skills' : 'Search'}
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel="Search everything"
          accessibilityRole="search"
          returnKeyType="search"
          style={[styles.searchInput, { color: theme.text }]}
        />
        {query !== '' && <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear the search" hitSlop={8}><Icon name="x" size={15} tone="soft" /></Pressable>}
      </View>
      <View style={styles.tools}>
        <Pressable style={({ pressed }) => [wide ? styles.new : styles.newRound, { backgroundColor: theme.text }, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="Write a new entry" onPress={() => { router.navigate('/log'); askCompose(); }}>
          <Icon name="plus" size={wide ? 15 : 18} color={theme.background} />
          {wide && <ThemedText type="smallBold" style={{ color: theme.background }}>New entry</ThemedText>}
        </Pressable>
        <NotificationsButton />
        <ThemeButton />
        <HelpButton />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row', height: '100%' },
  shellNarrow: { flexDirection: 'column-reverse' },
  main: { flex: 1, minWidth: 0, minHeight: 0 },
  slot: { flex: 1 },
  side: { width: 256, borderRightWidth: 1, padding: Spacing.three, gap: Spacing.one, overflow: 'scroll' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.two, paddingBottom: Spacing.three, alignSelf: 'flex-start' },
  brandText: { fontSize: 18, fontWeight: 700, letterSpacing: -0.4 },
  mark: { gap: 2.5, width: 20 },
  bar: { height: 5.5, borderRadius: 3 },
  group: { paddingHorizontal: Spacing.two, paddingTop: Spacing.three, paddingBottom: Spacing.one, letterSpacing: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + Spacing.half, paddingVertical: Spacing.two, paddingHorizontal: Spacing.two, borderRadius: Spacing.two + Spacing.half },
  itemMore: { paddingRight: 34 },
  pressed: { opacity: 0.7 },
  hidden: { display: 'none' },
  chev: { position: 'absolute', right: 4, top: 4, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  chevHover: { backgroundColor: 'rgba(128,128,128,0.18)' },
  sub: { marginLeft: Spacing.three + 2, paddingLeft: Spacing.two, borderLeftWidth: 1, gap: 2, marginBottom: Spacing.one },
  subItem: { paddingVertical: 6, paddingHorizontal: Spacing.two, borderRadius: Spacing.two, flexDirection: 'row', alignItems: 'center', gap: 6 },
  ctaText: { color: '#14161a' },
  grow: { flex: 1 },
  account: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two, borderRadius: Spacing.three, borderWidth: 1 },
  accountText: { flex: 1, minWidth: 0 },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: Brand.teal, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff' },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two + Spacing.half, paddingHorizontal: Spacing.four, borderBottomWidth: 1 },
  topNarrow: { gap: Spacing.one, paddingHorizontal: Spacing.two },
  tools: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: Spacing.one },
  more: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  search: { flex: 1, minWidth: 0, maxWidth: 520, borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.two + 4, flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: Spacing.two, fontSize: 14, ...({ outlineStyle: 'none' } as object) },
  new: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, marginRight: Spacing.one },
  newRound: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  bottom: { flexDirection: 'row', borderTopWidth: 1, paddingVertical: Spacing.one },
  bottomWrap: { flex: 1 },
  bottomItem: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: Spacing.one + 2 },
  bottomLabel: { fontSize: 11, lineHeight: 14 },
});
