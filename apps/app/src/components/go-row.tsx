// One line that leads somewhere: a picture, what it is, a smaller line, and an arrow. `done` puts a tick in place of the picture.
import { Pressable, StyleSheet, View } from 'react-native';

import { Brand, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon, type IconName } from './icon';
import { T, Tile } from './ui';

export function Go({ icon, tone, title, note, done, onPress }: { icon: IconName; tone?: 'accent' | 'ok' | 'info'; title: string; note?: string; done?: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={[title, done && 'done', note].filter(Boolean).join('. ')} style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.go, hovered && { backgroundColor: theme.hover }]}>
      {done ? <View style={styles.tick}><Icon name="check" size={17} color="#fff" /></View> : <Tile icon={icon} tone={tone} />}
      <View style={styles.flex}><T bold numberOfLines={2}>{title}</T>{!!note && <T size="sm" tone="soft" numberOfLines={2}>{note}</T>}</View>
      <Icon name="chevron-right" size={16} color={theme.faint} />
    </Pressable>
  );
}
const styles = StyleSheet.create({
  go: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 8, marginHorizontal: -8, borderRadius: Radius.control },
  tick: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: Brand.teal },
  flex: { flex: 1, minWidth: 0 },
});
