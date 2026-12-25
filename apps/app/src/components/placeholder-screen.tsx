// One screen layout for every section while the app is a skeleton: a heading with its main action,
// a row of numbers, and a table. All of it is sample data, and says so.
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import type { Tab } from '@/constants/tabs';
import { BottomTabInset, Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function PlaceholderScreen({ tab }: { tab: Tab }) {
  const theme = useTheme();
  const border = { borderColor: theme.line };
  return (
    <ThemedView style={styles.page}>
      <SafeAreaView style={styles.page} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.head}>
            <View style={styles.headText}>
              <ThemedText type="subtitle" style={styles.title}>{tab.title}</ThemedText>
              <ThemedText themeColor="textSecondary">{tab.lede}</ThemedText>
            </View>
            <Pressable style={styles.action} accessibilityRole="button">
              <ThemedText type="smallBold" style={styles.actionText}>{tab.action}</ThemedText>
            </Pressable>
          </View>

          <View style={[styles.sample, { borderColor: Brand.orange }]}>
            <ThemedText type="small">Sample data. Nothing here is saved yet.</ThemedText>
          </View>

          <View style={styles.stats}>
            {tab.stats.map((s) => (
              <ThemedView key={s.label} type="backgroundElement" style={[styles.stat, border]}>
                <ThemedText type="small" themeColor="textSecondary">{s.label}</ThemedText>
                <ThemedText style={styles.statValue}>{s.value}</ThemedText>
              </ThemedView>
            ))}
          </View>

          <ThemedText type="smallBold" style={styles.tableTitle}>{tab.table.title}</ThemedText>
          <ThemedView type="backgroundElement" style={[styles.table, border]}>
            <View style={[styles.row, border]}>
              {tab.table.columns.map((c, i) => (
                <ThemedText key={c} type="small" themeColor="textSecondary" style={i === 1 ? styles.wide : styles.cell}>{c}</ThemedText>
              ))}
            </View>
            {tab.table.rows.map((r, n) => (
              <View key={n} style={[styles.row, border, n === tab.table.rows.length - 1 && styles.last]}>
                {r.map((c, i) => (
                  <ThemedText key={i} type="small" style={i === 1 ? styles.wide : styles.cell}>{c}</ThemedText>
                ))}
              </View>
            ))}
          </ThemedView>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { padding: Spacing.four, paddingBottom: BottomTabInset + Spacing.six, gap: Spacing.three, maxWidth: 1040, width: '100%' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  headText: { flexShrink: 1, gap: Spacing.half },
  title: { fontSize: 28, lineHeight: 34 },
  action: { backgroundColor: Brand.orange, borderRadius: 999, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three + Spacing.one },
  actionText: { color: '#14161a' },
  sample: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: Spacing.two, paddingVertical: Spacing.one, paddingHorizontal: Spacing.two + Spacing.half, backgroundColor: 'rgba(255, 90, 31, 0.12)' },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three - Spacing.one },
  stat: { flexGrow: 1, flexBasis: 150, borderWidth: 1, borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.half },
  statValue: { fontSize: 26, lineHeight: 32, fontWeight: 700 },
  tableTitle: { marginTop: Spacing.two },
  table: { borderWidth: 1, borderRadius: Spacing.three, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: Spacing.three, paddingVertical: Spacing.two + Spacing.half, paddingHorizontal: Spacing.three, borderBottomWidth: 1 },
  last: { borderBottomWidth: 0 },
  cell: { flex: 1 },
  wide: { flex: 2.4 },
});
