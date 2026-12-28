// On iOS and Android the page is not drawn: its ground, ink and accent stand for it.
import { StyleSheet, View } from 'react-native';

import type { PublicPage } from './site';
import { swatch } from './themes';

export function PageShot({ page, big }: { page: PublicPage; big?: boolean }) {
  const [ground, ink, accent] = swatch(page.theme, page.design?.variation);
  return (
    <View style={[styles.box, big && styles.big, { backgroundColor: ground }]}>
      <View style={[styles.name, { backgroundColor: ink }]} />
      <View style={[styles.line, { backgroundColor: ink }]} />
      <View style={[styles.block, { backgroundColor: accent }]} />
    </View>
  );
}
const styles = StyleSheet.create({ box: { aspectRatio: 4 / 3, padding: 14, gap: 7 }, big: { aspectRatio: 16 / 9, padding: 28 }, name: { height: 12, width: '62%', borderRadius: 2 }, line: { height: 3, width: '80%', opacity: 0.5 }, block: { height: 20, width: '44%', borderRadius: 4, marginTop: 'auto' } });
