// The logo: three lines that get shorter, the last one orange. Used in the sidebar and on the sign-in page.
import { StyleSheet, View } from 'react-native';

import { Brand } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Mark() {
  const theme = useTheme();
  return (
    <View style={styles.mark} aria-hidden>
      <View style={[styles.bar, styles.long, { backgroundColor: theme.text }]} />
      <View style={[styles.bar, styles.mid, { backgroundColor: theme.text }]} />
      <View style={[styles.bar, styles.short]} />
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { gap: 2.5, width: 20 },
  bar: { height: 5.5, borderRadius: 3 },
  long: { width: 20 }, mid: { width: 13 }, short: { width: 6, backgroundColor: Brand.orange },
});
