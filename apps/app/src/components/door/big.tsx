// The wide button of the pages before the app: sign in, look around, allow.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { T } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Big({ icon, mark, main, busy, off, onPress, children }: { icon?: IconName; /** A drawing of another company, in place of an icon. */ mark?: ReactNode; main?: boolean; busy?: boolean; off?: boolean; onPress: () => void; children: string }) {
  const theme = useTheme(), still = busy || off;
  return (
    <Pressable onPress={still ? undefined : onPress} disabled={still} accessibilityRole="button" accessibilityState={{ disabled: !!still, busy: !!busy }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.big, main ? { backgroundColor: theme.text, borderColor: theme.text } : { backgroundColor: theme.raised, borderColor: hovered ? theme.faint : theme.edge }, (pressed || (main && hovered)) && styles.over, still && styles.still]}>
      {mark ?? (icon && <Icon name={icon} size={17} color={main ? theme.onText : theme.textSecondary} />)}
      <T bold style={{ color: main ? theme.onText : theme.text }}>{children}</T>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  big: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 48, borderWidth: 1, borderRadius: Radius.control + 1, paddingHorizontal: 18 },
  over: { opacity: 0.88 },
  still: { opacity: 0.55 },
});
