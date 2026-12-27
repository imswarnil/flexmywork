// The frame of every page a person meets before the app: sign in, and "may this tool connect". The logo at
// the top, one column in the middle, the small print at the bottom, and the showcase beside it when there is room.
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { config } from '@/lib/config';

import { Mark } from '../frame/mark';
import { ThemeButton } from '../shell';
import { Outside, T } from '../ui';
import { Showcase } from './showcase';

export function Door({ children, showcase }: { children: ReactNode; showcase?: boolean }) {
  const theme = useTheme();
  const wide = useWindowDimensions().width >= 1000;
  return (
    <View style={[styles.page, { backgroundColor: theme.backgroundElement }]}>
      <ScrollView style={styles.half} contentContainerStyle={styles.column}>
        <View style={styles.top}><View style={styles.brand}><Mark /><T bold style={styles.name}>flexmywork</T></View><ThemeButton /></View>
        <View style={styles.middle} role="main">{children}</View>
        {!config.self && <View style={styles.foot}>
          <Outside href={`${config.site}/privacy`}>Privacy</Outside>
          <Outside href={`${config.site}/terms`}>Terms</Outside>
          <Outside href={`${config.site}/contact`}>Contact</Outside>
        </View>}
      </ScrollView>
      {showcase && wide && <Showcase />}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, flexDirection: 'row' },
  half: { flex: 1 },
  column: { flexGrow: 1, paddingHorizontal: 28, paddingVertical: 24 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  name: { fontFamily: Fonts?.display, fontSize: 19, lineHeight: 24, fontWeight: 700, letterSpacing: -0.4 },
  middle: { flexGrow: 1, alignSelf: 'center', justifyContent: 'center', width: '100%', maxWidth: 400, gap: 14, paddingVertical: 40 },
  foot: { flexDirection: 'row', gap: 18, justifyContent: 'center' },
});
