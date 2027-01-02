// The sidebar: the logo, the search, every page in its group, and the person at the bottom. The same on a
// wide window (with words, or only pictures) and in the drawer a narrow one opens.
import { Link, usePathname, type Href } from 'expo-router';
import { Fragment } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { MENU, SOON, menuAt, type Page } from '@/constants/tabs';
import { Fonts, Radius } from '@/constants/theme';
import { useInbox } from '@/data/inbox';
import { warm } from '@/data/warm';
import { useTheme } from '@/hooks/use-theme';

import { PromotedLine } from '../boost/promoted';
import { Icon } from '../icon';
import { T } from '../ui';
import { AccountMenu } from './account-menu';
import { Mark } from './mark';

type Look = { pressed: boolean; hovered?: boolean };

function Item({ page, on, small, count, onGo }: { page: Page; on: boolean; small?: boolean; count?: number; onGo?: () => void }) {
  const theme = useTheme();
  return (
    <Link href={page.href as Href} asChild>
      <Pressable onPress={onGo} onHoverIn={() => warm(page.href)} accessibilityRole="link" accessibilityLabel={count ? `${page.label}, ${count} new` : page.label} aria-current={on ? 'page' : undefined} {...(small ? ({ title: page.label } as object) : {})}
        style={StyleSheet.flatten([styles.item, small && styles.itemSmall, on && { backgroundColor: theme.raised, boxShadow: `0 0 0 1px ${theme.line}, ${theme.lift}` }])}>
        {({ hovered }: Look) => <>
          {hovered && !on && <View style={[StyleSheet.absoluteFill, styles.over, { backgroundColor: theme.hover }]} />}
          <Icon name={page.icon} size={16} color={on ? theme.accent : theme.faint} />
          {!small && <T size="sm" numberOfLines={1} style={[styles.word, { color: on || hovered ? theme.text : theme.text2 }, on && styles.wordOn]}>{page.label}</T>}
          {!!count && (small ? <View style={[styles.spot, { backgroundColor: theme.accent }]} /> : <View style={[styles.count, { backgroundColor: theme.text }]}><T size="xs" mono bold style={{ color: theme.onText }}>{count}</T></View>)}
        </>}
      </Pressable>
    </Link>
  );
}

export function Sidebar({ small, onFind, onGo }: { small?: boolean; onFind: () => void; /** After a page was chosen (closes the drawer). */ onGo?: () => void }) {
  const theme = useTheme();
  const path = menuAt(usePathname());
  const { notes } = useInbox();
  // People who wrote through the public page and have not been read yet.
  const talks = notes.filter((n) => !n.read && n.kind === 'talk').length;
  return (
    <View style={[styles.side, { backgroundColor: theme.side, borderColor: theme.line }, small && styles.sideSmall]}>
      <Link href="/" asChild>
        <Pressable onPress={onGo} accessibilityRole="link" accessibilityLabel="Flexmywork, home" style={StyleSheet.flatten([styles.brand, small && styles.middle])}><Mark />{!small && <T bold style={styles.brandText}>flexmywork</T>}</Pressable>
      </Link>
      <Pressable onPress={onFind} accessibilityRole="button" accessibilityLabel="Search everything" style={({ hovered }: Look) => [styles.find, small && styles.middle, { backgroundColor: theme.raised, borderColor: hovered ? theme.edge : theme.line, boxShadow: theme.lift }]}>
        <Icon name="search" size={15} tone="soft" />
        {!small && <T size="sm" tone="soft" style={styles.word}>Search</T>}
        {!small && <Key>/</Key>}
      </Pressable>
      <ScrollView style={styles.nav} contentContainerStyle={styles.navInner} showsVerticalScrollIndicator={false} role="navigation" aria-label="Pages">
        {MENU.map((page, i) => (
          <Fragment key={page.name}>
            {page.group !== MENU[i - 1]?.group && (small ? i > 0 && <View style={[styles.rule, { backgroundColor: theme.line }]} /> : <T size="xs" tone="soft" style={styles.group}>{page.group}</T>)}
            <Item page={page} on={page.href === path} small={small} count={page.name === 'inbox' ? talks : 0} onGo={onGo} />
          </Fragment>
        ))}
        {SOON.length > 0 && (small ? <View style={[styles.rule, { backgroundColor: theme.line }]} /> : <T size="xs" tone="soft" style={styles.group}>Coming soon</T>)}
        {SOON.map((page) => <Item key={page.name} page={page} on={page.href === path} small={small} onGo={onGo} />)}
      </ScrollView>
      <PromotedLine small={small} />
      <AccountMenu small={small} onGo={onGo} />
    </View>
  );
}

/** A key on the keyboard. */
export function Key({ children }: { children: string }) {
  const theme = useTheme();
  return <View style={[styles.key, { borderColor: theme.edge, backgroundColor: theme.sunken }]}><T size="xs" tone="soft" style={styles.keyText}>{children}</T></View>;
}

const styles = StyleSheet.create({
  side: { width: 256, height: '100%', borderRightWidth: 1, padding: 12, gap: 8 },
  sideSmall: { width: 64 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 11, height: 32, paddingHorizontal: 9 },
  brandText: { fontFamily: Fonts?.display, fontSize: 18, lineHeight: 24, fontWeight: 700, letterSpacing: -0.35 },
  middle: { justifyContent: 'center', paddingHorizontal: 0 },
  find: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 38, marginVertical: 4, borderWidth: 1, borderRadius: 10, paddingHorizontal: 9 },
  nav: { flex: 1, marginHorizontal: -12 },
  navInner: { gap: 1, paddingHorizontal: 12, paddingBottom: 12 },
  group: { marginTop: 10, paddingTop: 6, paddingBottom: 6, paddingHorizontal: 10, fontWeight: 500 },
  rule: { height: 1, marginVertical: 8, marginHorizontal: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 11, height: 36, borderRadius: Radius.control, paddingHorizontal: 10 },
  itemSmall: { justifyContent: 'center', paddingHorizontal: 0 },
  over: { borderRadius: Radius.control },
  word: { flex: 1, fontWeight: 500 },
  wordOn: { fontWeight: 600 },
  count: { minWidth: 21, height: 19, borderRadius: 7, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  spot: { position: 'absolute', top: 5, right: 8, width: 8, height: 8, borderRadius: 4 },
  key: { minWidth: 20, height: 20, borderWidth: 1, borderRadius: 5, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 12, lineHeight: 15, fontWeight: 600 },
});
