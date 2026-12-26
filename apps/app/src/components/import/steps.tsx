// The five steps of the review, where one is, and the way back and on.
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Row, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export const STEPS = ['What we read', 'Jobs', 'Work points', 'The rest', 'Add'] as const;

export function Steps({ at, go, narrow }: { at: number; go: (n: number) => void; narrow: boolean }) {
  const theme = useTheme();
  return (
    <Row style={styles.row} gap={narrow ? 6 : Spacing.two} accessibilityLabel={`Step ${at + 1} of ${STEPS.length}: ${STEPS[at]}`}>
      {STEPS.map((s, i) => (
        <Pressable key={s} onPress={() => go(i)} accessibilityRole="button" accessibilityLabel={`Step ${i + 1}: ${s}`} accessibilityState={{ selected: i === at }} style={[styles.step, narrow && i === at && styles.here]}>
          <View style={[styles.bar, { backgroundColor: i <= at ? Brand.orange : theme.backgroundSelected }]} />
          <Row gap={5} style={styles.words}>
            {i < at ? <Icon name="check" size={13} color={Brand.orange} /> : <T size="xs" tone={i === at ? 'text' : 'soft'} bold>{i + 1}</T>}
            {(!narrow || i === at) && <T size="sm" bold={i === at} tone={i === at ? 'text' : 'soft'} numberOfLines={1}>{s}</T>}
          </Row>
        </Pressable>
      ))}
    </Row>
  );
}

const styles = StyleSheet.create({
  row: { flexWrap: 'nowrap', alignItems: 'flex-start' },
  step: { flexGrow: 1, flexBasis: 0, gap: 6, minWidth: 34 },
  here: { flexGrow: 3 },
  bar: { height: 4, borderRadius: 2 },
  words: { flexWrap: 'nowrap' },
});
