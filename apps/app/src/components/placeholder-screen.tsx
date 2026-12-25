// One screen layout for every section while the app is a skeleton: a title, one line, and what is coming.
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import type { Tab } from '@/constants/tabs';
import { BottomTabInset, Brand, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function PlaceholderScreen({ tab }: { tab: Tab }) {
  const theme = useTheme();
  return (
    <ThemedView style={styles.page}>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content}>
          <ThemedText type="code" themeColor="textSecondary" style={styles.kicker}>
            {tab.label} · not built yet
          </ThemedText>
          <ThemedText type="subtitle">{tab.title}</ThemedText>
          <ThemedText themeColor="textSecondary">{tab.lede}</ThemedText>
          <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.line }]}>
            <ThemedText type="smallBold">Coming here</ThemedText>
            {tab.soon.map((line) => (
              <View key={line} style={styles.row}>
                <View style={styles.dot} />
                <ThemedText type="small" style={styles.rowText}>{line}</ThemedText>
              </View>
            ))}
          </ThemedView>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  safe: { flex: 1, maxWidth: MaxContentWidth },
  content: { paddingHorizontal: Spacing.four, paddingTop: Spacing.six + Spacing.five, paddingBottom: BottomTabInset + Spacing.six, gap: Spacing.three },
  kicker: { textTransform: 'uppercase', letterSpacing: 1 },
  card: { marginTop: Spacing.three, padding: Spacing.four, borderRadius: Spacing.four, borderWidth: 1, gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  rowText: { flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Brand.orange },
});
