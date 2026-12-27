// The parts of Prepare, each with what is really there. One is open at a time.
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { T, useWide } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { PARTS, type Part } from '@/data/prepare-next';
import { useTheme } from '@/hooks/use-theme';

const ICON: Record<Part, IconName> = { Questions: 'message-square', 'Your stories': 'book-open', 'The role': 'briefcase', 'Day by day': 'calendar', 'Ask them': 'help-circle', After: 'edit-3' };

export function Parts({ open, notes, onOpen }: { open: Part; notes: Record<Part, string>; onOpen: (p: Part) => void }) {
  const theme = useTheme(), wide = useWide(980);
  return (
    <View style={styles.all} accessibilityRole="tablist">
      {PARTS.map((p) => (
        <Pressable key={p} onPress={() => onOpen(p)} accessibilityRole="tab" accessibilityLabel={`${p}: ${notes[p]}`} accessibilityState={{ selected: p === open }}
          style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.one, { flexBasis: wide ? 130 : '30%' }, !wide && styles.small, { backgroundColor: theme.backgroundElement, borderColor: p === open ? theme.text : hovered ? theme.faint : theme.line }]}>
          <Icon name={ICON[p]} size={16} color={p === open ? theme.accent : theme.textSecondary} />
          <T size="sm" bold numberOfLines={1}>{p}</T>
          <T size="xs" tone="soft" numberOfLines={1}>{wide ? notes[p] : notes[p].replace(/^(\d+ of \d+) .*/, '$1')}</T>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  one: { flexGrow: 1, minWidth: 0, borderWidth: 1, borderRadius: Radius.card, paddingVertical: 12, paddingHorizontal: 14, gap: 3 },
  small: { paddingVertical: 10, paddingHorizontal: 11 },
});
