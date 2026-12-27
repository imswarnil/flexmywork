// What stands where something is still on its way: grey shapes in the form of what comes, so the page does not jump. They come in
// only after a moment (global.css), so a quick answer shows none of them. One line for a screen reader says what is loading.
import type { ReactNode } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';

import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const mark = (name: string) => ({ dataSet: { [name]: '' } }) as object;
export type Shape = 'rows' | 'cards' | 'page' | 'stats' | 'chat' | 'lines' | 'home';

/** One grey bar or square. */
export function Bone({ w = '100%', h = 12, r = 6 }: { w?: DimensionValue; h?: number; r?: number }) {
  return <View style={{ width: w, maxWidth: '100%', height: h, borderRadius: r, backgroundColor: useTheme().backgroundSelected }} />;
}
function Box({ children, grow }: { children: ReactNode; grow?: boolean }) {
  const theme = useTheme();
  return <View style={[styles.box, { backgroundColor: theme.backgroundElement, borderColor: theme.line }, grow && styles.grow]}>{children}</View>;
}
const times = (n: number) => Array.from({ length: n }, (_, i) => i);
const WIDTHS: DimensionValue[] = ['62%', '48%', '70%', '55%', '40%'];

export const RowBones = ({ n = 5 }: { n?: number }) => <View style={styles.rows}>{times(n).map((i) => <View key={i} style={styles.row}><Bone w={38} h={38} r={10} /><View style={styles.words}><Bone w={WIDTHS[i % 5]} h={13} /><Bone w={WIDTHS[(i + 2) % 5]} h={10} /></View></View>)}</View>;
const CardBones = ({ n }: { n: number }) => <View style={styles.cards}>{times(n).map((i) => <Box key={i} grow><Bone w={38} h={38} r={10} /><Bone w="70%" h={15} /><Bone h={10} /><Bone w="55%" h={10} /></Box>)}</View>;
const StatBones = ({ n }: { n: number }) => <View style={styles.cards}>{times(n).map((i) => <View key={i} style={styles.stat}><Box><Bone w="60%" h={11} /><Bone w={56} h={26} r={8} /><Bone w="75%" h={10} /></Box></View>)}</View>;
const Two = ({ children }: { children: ReactNode }) => <View style={styles.two}><View style={styles.main}>{children}</View><View style={styles.side}><Box><Bone w="50%" h={14} /><Bone h={90} r={10} /></Box><Box><Bone w="60%" h={14} /><Bone h={10} /><Bone w="80%" h={10} /></Box></View></View>;

export function Skeleton({ shape = 'rows', label = 'Loading' }: { shape?: Shape; label?: string }) {
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label} style={styles.all} {...mark('wait')}>
      {shape === 'rows' && <Box><RowBones /></Box>}
      {shape === 'cards' && <CardBones n={6} />}
      {shape === 'stats' && <StatBones n={4} />}
      {shape === 'lines' && <View style={styles.rows}><Bone w="70%" h={14} /><Bone h={11} /><Bone w="85%" h={11} /></View>}
      {shape === 'page' && <Two><Box><Bone w="45%" h={18} /><Bone h={11} /><Bone w="90%" h={11} /><Bone w="60%" h={11} /></Box><Box><RowBones n={4} /></Box></Two>}
      {shape === 'chat' && <View style={styles.rows}><View style={styles.mine}><Bone w="46%" h={40} r={14} /></View><Bone w="74%" h={84} r={14} /><View style={styles.mine}><Bone w="34%" h={40} r={14} /></View><Bone w="66%" h={62} r={14} /></View>}
      {shape === 'home' && <><StatBones n={4} /><Two><Box><Bone h={96} r={10} /></Box><Box><Bone w="40%" h={14} /><RowBones n={4} /></Box></Two></>}
    </View>
  );
}

/** The whole app while we find out who is here: the frame, and a page in it. */
export function FrameWait({ wide }: { wide: boolean }) {
  const theme = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Opening Flexmywork" style={[styles.frame, { backgroundColor: theme.background }]} {...mark('wait')}>
      {wide && <View style={[styles.menu, { backgroundColor: theme.side, borderColor: theme.line }]}><Bone w={132} h={22} /><Bone h={38} r={10} /><View style={styles.items}>{times(10).map((i) => <Bone key={i} w={WIDTHS[i % 5]} h={13} />)}</View></View>}
      <View style={styles.body}><View style={styles.title}><Bone w={260} h={28} r={8} /><Bone w={340} h={13} /></View><Skeleton shape="home" /></View>
    </View>
  );
}
/** Before the app's code is here: our logo and a line that moves. It is in the page as it was built, so it knows no person, and its
 *  ink comes from `global.css` ([data-ink]), which knows light from dark before the app does. */
export const FirstMark = () => (
  <View style={styles.first} accessibilityRole="progressbar" accessibilityLabel="Opening Flexmywork">
    <View style={styles.logo} aria-hidden><View style={[styles.bar, { width: 40 }]} {...mark('ink')} /><View style={[styles.bar, { width: 26 }]} {...mark('ink')} /><View style={[styles.bar, styles.dot]} /></View>
    <View style={styles.track} {...mark('track')} aria-hidden><View style={styles.run} {...mark('run')} /></View>
  </View>
);

const styles = StyleSheet.create({
  all: { gap: Spacing.three, width: '100%' },
  box: { borderWidth: 1, borderRadius: Radius.card, padding: 20, gap: 12 },
  grow: { flexGrow: 1, flexBasis: 260 },
  rows: { gap: 20 }, row: { flexDirection: 'row', alignItems: 'center', gap: 14 }, words: { flex: 1, gap: 9 },
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three }, stat: { flexGrow: 1, flexBasis: 180 },
  two: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three }, main: { flexGrow: 999, flexBasis: 480, minWidth: 0, gap: Spacing.three }, side: { flexGrow: 1, flexBasis: 300, gap: Spacing.three },
  mine: { alignItems: 'flex-end' },
  frame: { flex: 1, flexDirection: 'row', overflow: 'hidden' }, menu: { width: 256, borderRightWidth: 1, padding: 20, gap: 18 }, items: { gap: 23, marginTop: 14 },
  body: { flex: 1, minWidth: 0, padding: 24, paddingTop: 80, gap: 24 }, title: { gap: 12 },
  first: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 26 }, logo: { gap: 5, width: 40 }, bar: { height: 11, borderRadius: 6 }, dot: { width: 12, backgroundColor: Brand.orange },
  track: { width: 120, height: 3, borderRadius: 2, overflow: 'hidden' }, run: { width: 48, height: 3, borderRadius: 2, backgroundColor: Brand.orange },
});
