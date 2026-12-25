// The web layout: a sidebar with the menu on the left, a top bar with search, and the section on the
// right. On a narrow window the sidebar becomes a bar along the bottom, like the phone apps.
import { Tabs, TabList, TabTrigger, TabSlot, TabTriggerSlotProps, TabListProps } from 'expo-router/ui';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';

import { TABS } from '@/constants/tabs';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { ThemedText } from './themed-text';
import { ThemedView } from './themed-view';

export default function AppTabs() {
  const wide = useWindowDimensions().width >= 820;
  return (
    <Tabs style={[styles.shell, !wide && styles.shellNarrow]}>
      <TabList asChild>
        <Menu wide={wide}>
          {TABS.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <MenuItem icon={tab.icon} wide={wide}>{tab.label}</MenuItem>
            </TabTrigger>
          ))}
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
  if (!wide) return <View {...props} style={[styles.bottom, { borderColor: theme.line, backgroundColor: theme.backgroundElement }]}>{children}</View>;
  return (
    <View {...props} style={[styles.side, { borderColor: theme.line }]}>
      <View style={styles.brand}><Mark /><ThemedText style={styles.brandText}>flexmywork</ThemedText></View>
      <ThemedText type="code" themeColor="textSecondary" style={styles.group}>YOUR WORK</ThemedText>
      {children}
      <View style={styles.grow} />
      <ThemedView type="backgroundElement" style={[styles.account, { borderColor: theme.line }]}>
        <View style={styles.avatar}><ThemedText type="smallBold" style={styles.avatarText}>S</ThemedText></View>
        <View style={styles.accountText}>
          <ThemedText type="smallBold">Sample person</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">Not signed in</ThemedText>
        </View>
      </ThemedView>
    </View>
  );
}

type MenuItemProps = Omit<TabTriggerSlotProps, 'ref'> & Pick<ComponentProps<typeof Pressable>, 'ref'> & { icon: string; wide: boolean };

function MenuItem({ children, isFocused, icon, wide, ...props }: MenuItemProps) {
  const theme = useTheme();
  return (
    <Pressable {...props} style={({ pressed }) => [wide ? styles.item : styles.bottomItem, isFocused && wide && { backgroundColor: theme.backgroundSelected }, pressed && styles.pressed]}>
      <ThemedText style={[styles.icon, isFocused && { color: Brand.orange }]}>{icon}</ThemedText>
      <ThemedText type={isFocused ? 'smallBold' : 'small'} themeColor={isFocused ? 'text' : 'textSecondary'} style={!wide && styles.bottomLabel}>{children}</ThemedText>
    </Pressable>
  );
}

function TopBar({ wide }: { wide: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.top, { borderColor: theme.line }]}>
      {!wide && <Mark />}
      <TextInput
        placeholder="Search your log, résumés and documents"
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel="Search"
        style={[styles.search, { borderColor: theme.line, backgroundColor: theme.backgroundElement, color: theme.text }]}
      />
      {wide && <ThemedText type="small" themeColor="textSecondary">Help</ThemedText>}
      <Pressable style={styles.new} accessibilityRole="button"><ThemedText type="smallBold" style={styles.newText}>+ New entry</ThemedText></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, flexDirection: 'row', height: '100%' },
  shellNarrow: { flexDirection: 'column-reverse' },
  main: { flex: 1, minWidth: 0, minHeight: 0 },
  slot: { flex: 1 },
  side: { width: 248, borderRightWidth: 1, padding: Spacing.three, gap: Spacing.one },
  brand: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.two, paddingBottom: Spacing.three },
  brandText: { fontSize: 18, fontWeight: 700, letterSpacing: -0.4 },
  mark: { gap: 2.5, width: 20 },
  bar: { height: 5.5, borderRadius: 3 },
  group: { paddingHorizontal: Spacing.two, paddingTop: Spacing.two, paddingBottom: Spacing.one, letterSpacing: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + Spacing.half, paddingVertical: Spacing.two, paddingHorizontal: Spacing.two, borderRadius: Spacing.two + Spacing.half },
  icon: { width: 20, textAlign: 'center', fontSize: 15, lineHeight: 20 },
  pressed: { opacity: 0.7 },
  grow: { flex: 1 },
  account: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, padding: Spacing.two, borderRadius: Spacing.three, borderWidth: 1 },
  accountText: { flexShrink: 1 },
  avatar: { width: 32, height: 32, borderRadius: 16, backgroundColor: Brand.teal, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff' },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two + Spacing.half, paddingHorizontal: Spacing.four, borderBottomWidth: 1 },
  search: { flex: 1, maxWidth: 520, borderWidth: 1, borderRadius: 999, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, fontSize: 14 },
  new: { marginLeft: 'auto', backgroundColor: '#14161a', borderRadius: 999, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  newText: { color: '#f6f4ee' },
  bottom: { flexDirection: 'row', borderTopWidth: 1, paddingVertical: Spacing.one },
  bottomItem: { flex: 1, alignItems: 'center', gap: 1, paddingVertical: Spacing.one },
  bottomLabel: { fontSize: 11, lineHeight: 14 },
});
