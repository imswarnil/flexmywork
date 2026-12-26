// The resume as it was read, line by line, standing beside the review. The lines that belong to the
// field a person is on are marked and brought into view.
import { useEffect, useRef, type ComponentRef } from 'react';
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Icon } from '@/components/icon';
import { Card, Row, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Source({ lines, at, name, free }: { lines: string[]; at: { from: number; to: number } | null; name: string; /** In a sheet it takes the height it is given. */ free?: boolean }) {
  const theme = useTheme(), height = useWindowDimensions().height;
  const box = useRef<ComponentRef<typeof ScrollView>>(null), tops = useRef<number[]>([]);
  useEffect(() => { if (at) box.current?.scrollTo({ y: Math.max(0, (tops.current[at.from] ?? 0) - 90), animated: true }); }, [at]);
  const body = (
    <ScrollView ref={box} style={free ? styles.flex : { maxHeight: height - 190 }} contentContainerStyle={styles.page}>
      {lines.map((line, i) => {
        const on = !!at && i >= at.from && i <= at.to;
        return (
          <View key={i} onLayout={(e) => { tops.current[i] = e.nativeEvent.layout.y; }} style={[styles.line, on && { backgroundColor: theme.accentBg, borderColor: Brand.orange }]}>
            <T size="xs" style={[styles.text, on && { color: theme.accentText }]} bold={on}>{line || ' '}</T>
          </View>
        );
      })}
    </ScrollView>
  );
  if (free) return body;
  return (
    <Card pad={false} style={styles.card}>
      <Row style={[styles.head, { borderColor: theme.line }]}><Icon name="file-text" size={14} tone="soft" /><T size="sm" bold numberOfLines={1} style={styles.flex}>{name || 'Your resume'}</T></Row>
      {body}
      <T size="xs" tone="soft" style={styles.foot}>Go to a field to see where we read it.</T>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { overflow: 'hidden' },
  head: { borderBottomWidth: 1, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two + 2, flexWrap: 'nowrap' },
  page: { paddingVertical: Spacing.two },
  line: { borderLeftWidth: 3, borderColor: 'transparent', paddingHorizontal: Spacing.three - 3, paddingVertical: 1.5 },
  text: { lineHeight: 17, ...(Platform.OS === 'web' ? ({ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } as object) : {}) },
  foot: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
});
