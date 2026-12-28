// The small drawings on the choices of the designer: a page in a few lines, so a choice is seen before it is read. Only boxes,
// in the colours of the person's own page.
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { Fonts } from '@/constants/theme';
import { T } from '@/components/ui';

/** The page's own ground, ink and accent. */
export type Paint = { ground: string; ink: string; accent: string };
export type GlyphKind = 'width' | 'background' | 'title' | 'columns' | 'beside' | 'layout' | 'picture' | 'page' | 'corners' | 'space' | 'menu' | 'mode' | 'size';

export function Glyph({ kind, name, paint }: { kind: GlyphKind; name: string; paint: Paint }) {
  const ink = { backgroundColor: paint.ink }, accent = { backgroundColor: paint.accent };
  const line = (w: ViewStyle['width'], more?: ViewStyle) => <View style={[styles.line, ink, { width: w }, more]} />;
  const block = (more: ViewStyle) => <View style={[styles.block, accent, more]} />;
  const own = <><View style={[styles.dash, { borderColor: paint.ink }]} /></>;
  const body = () => {
    switch (kind) {
      case 'width': return <View style={styles.mid}>{block({ width: { normal: '46%', wide: '74%', full: '100%' }[name] as ViewStyle['width'], height: 20, borderRadius: name === 'full' ? 0 : 3 })}</View>;
      case 'page': return name === 'theme' ? own : <View style={[styles.mid, { paddingVertical: 0 }]}>{block({ width: { narrow: '34%', normal: '54%', wide: '76%', full: '100%' }[name] as ViewStyle['width'], height: '100%', borderRadius: 0, opacity: 0.85 })}</View>;
      case 'background': {
        if (name === 'theme') return own;
        const back = { tint: paint.accent, card: paint.ink, accent: paint.accent, contrast: paint.ink }[name] ?? paint.ink, words = { tint: paint.ink, card: paint.ink, accent: on(paint.accent), contrast: paint.ground }[name] ?? paint.ink;
        return <><View style={[StyleSheet.absoluteFill, { backgroundColor: back, opacity: name === 'tint' ? 0.2 : name === 'card' ? 0.07 : 1 }]} /><View style={styles.stack}>{['50%', '80%', '66%'].map((w, i) => <View key={i} style={[styles.line, { width: w as ViewStyle['width'], backgroundColor: words }]} />)}</View></>;
      }
      case 'title': {
        if (name === 'theme') return own;
        const title = <View style={[styles.title, accent, name === 'centre' && styles.self]} />, words = <View style={styles.words}>{line('100%')}{line('86%')}{line('94%')}</View>;
        return name === 'side' ? <View style={[styles.across, { alignItems: 'flex-start' }]}><View style={[styles.title, accent, { width: '26%' }]} />{words}</View> : <View style={styles.stack}>{name !== 'none' && title}{words}</View>;
      }
      case 'columns': return name === 'theme' ? own : <View style={styles.across}>{Array.from({ length: Number(name) }, (_, i) => <View key={i} style={[styles.fill, accent]} />)}</View>;
      case 'beside': return name === 'theme' ? own : <View style={name === 'yes' ? styles.across : styles.stack}><View style={[styles.fill, ink, { opacity: 0.28, minHeight: 9 }]} /><View style={[styles.fill, accent, { minHeight: 9 }]} /></View>;
      case 'layout': {
        const face = (more?: ViewStyle) => <View style={[styles.face, accent, more]} />, words = (more?: ViewStyle) => <View style={[styles.words, more]}><View style={[styles.big, ink]} />{line('70%')}</View>;
        if (name === 'theme') return own;
        if (name === 'centre') return <View style={[styles.stack, { alignItems: 'center' }]}>{face()}<View style={[styles.big, ink, { width: '60%' }]} />{line('38%')}</View>;
        if (name === 'split') return <View style={styles.across}>{words({ justifyContent: 'flex-end', height: '100%' })}<View style={[styles.fill, accent]} /></View>;
        if (name === 'cover') return <><View style={[StyleSheet.absoluteFill, accent]} /><View style={[styles.stack, { justifyContent: 'flex-end' }]}><View style={[styles.big, { backgroundColor: on(paint.accent), width: '66%' }]} /><View style={[styles.line, { backgroundColor: on(paint.accent), width: '44%' }]} /></View></>;
        if (name === 'compact') return <View style={[styles.across, { alignItems: 'flex-start' }]}>{face({ width: 11, height: 11 })}<View style={styles.words}><View style={[styles.line, ink, { width: '60%', height: 4 }]} />{line('80%')}</View></View>;
        return <View style={styles.across}>{words()}{face()}</View>;
      }
      case 'picture': return name === 'theme' ? own : <View style={styles.mid}>{block({ portrait: { width: 20, height: 26 }, square: { width: 24, height: 24 }, round: { width: 26, height: 26, borderRadius: 13 }, wide: { width: 38, height: 24 } }[name] as ViewStyle)}</View>;
      case 'corners': return name === 'theme' ? own : <View style={styles.mid}><View style={[styles.corner, { borderColor: paint.accent, borderTopLeftRadius: { square: 0, soft: 7, round: 18 }[name] }]} /></View>;
      case 'space': { const gap = { tight: 3, normal: 7, roomy: 12 }[name] ?? 7; return <View style={[styles.mid, { gap }]}>{[0, 1, 2].slice(0, name === 'roomy' ? 2 : 3).map((i) => <View key={i} style={[styles.block, accent, { width: '64%', height: 7 }]} />)}</View>; }
      case 'menu': return <View style={styles.stack}>{name === 'show' && <View style={[styles.across, styles.menu, { borderColor: paint.ink }]}>{line('22%')}<View style={styles.fill} />{line('14%')}{line('14%')}</View>}{line('64%', { height: 5 })}{line('84%')}</View>;
      case 'mode': return <View style={[styles.across, styles.half]}>{(name === 'auto' ? ['#ffffff', '#15171b'] : [name === 'light' ? '#ffffff' : '#15171b']).map((c) => <View key={c} style={[styles.side, { backgroundColor: c }]}><T size="xs" bold style={{ color: c === '#ffffff' ? '#15171b' : '#ffffff' }}>Aa</T></View>)}</View>;
      case 'size': return <View style={styles.mid}><T style={{ color: paint.ink, fontFamily: Fonts?.display, fontWeight: 700, fontSize: { small: 14, normal: 19, large: 25 }[name], lineHeight: 28 }}>Aa</T></View>;
    }
  };
  return <View style={[styles.box, { backgroundColor: paint.ground }]} aria-hidden>{body()}</View>;
}
/** White or nearly black, whichever is seen better on the colour. */
export function on(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#15171b' : '#ffffff';
}

const styles = StyleSheet.create({
  box: { height: 46, width: '100%', overflow: 'hidden', borderRadius: 7, justifyContent: 'center' },
  mid: { flex: 1, alignItems: 'center', justifyContent: 'center', width: '100%' },
  stack: { flex: 1, padding: 8, gap: 4, justifyContent: 'center' },
  across: { flex: 1, flexDirection: 'row', padding: 8, gap: 5, alignItems: 'center' },
  words: { flex: 1, gap: 4, justifyContent: 'center', minWidth: 0 },
  line: { height: 3, borderRadius: 2, opacity: 0.55 },
  big: { height: 6, borderRadius: 2, width: '94%' },
  title: { height: 5, width: '38%', borderRadius: 2 },
  self: { alignSelf: 'center' },
  block: { borderRadius: 3 },
  fill: { flex: 1, borderRadius: 3, alignSelf: 'stretch' },
  face: { width: 15, height: 18, borderRadius: 3 },
  corner: { width: 28, height: 24, borderTopWidth: 4, borderLeftWidth: 4 },
  menu: { flex: 0, padding: 0, paddingBottom: 4, borderBottomWidth: 1 },
  half: { padding: 0, gap: 0 },
  side: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  dash: { alignSelf: 'center', width: '62%', height: 24, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 4, opacity: 0.45 },
});
