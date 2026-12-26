// The pictures of the file manager: one icon and one colour for each kind of document, the drawn
// folder, the sheet of paper with its folded corner, and the small marks beside a name.
import { Platform, StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { Row, T } from '@/components/ui';
import type { DocKind } from '@/data/more';
import { useTheme } from '@/hooks/use-theme';
import { useAppearance } from '@/lib/appearance';

import { expiryOf, starterOf, type Starter } from './rules';

type Look = { icon: IconName; color: string; /** The same colour, light enough to read on the dark page. */ onDark: string };
export const LOOK: Record<DocKind | 'education' | 'tax', Look> = {
  offer: { icon: 'mail', color: '#d9430f', onDark: '#ff8a5c' },
  contract: { icon: 'edit-3', color: '#2456c9', onDark: '#8fb0ff' },
  payslip: { icon: 'dollar-sign', color: '#13756e', onDark: '#5fd0c6' },
  certificate: { icon: 'award', color: '#8a6500', onDark: '#f2b705' },
  letter: { icon: 'feather', color: '#0b6b94', onDark: '#7cc8ea' },
  review: { icon: 'star', color: '#7a3fb0', onDark: '#c99bf0' },
  id: { icon: 'credit-card', color: '#4a5568', onDark: '#b4bfd0' },
  resume: { icon: 'user', color: '#b32659', onDark: '#ff94bb' },
  other: { icon: 'file', color: '#6b665a', onDark: '#c2bcae' },
  education: { icon: 'book-open', color: '#4d6b1f', onDark: '#b2d67a' },
  tax: { icon: 'percent', color: '#7d4a1e', onDark: '#e0ab7c' },
};
const PLAIN: Look = { icon: 'folder', color: '#5d616b', onDark: '#a9adb6' };
export const today = () => new Date().toLocaleDateString('en-CA');
/** A day as "3 May 2026". */
export const dayText = (iso: string) => (iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

function useLook(look: Look) {
  const dark = useAppearance().scheme === 'dark';
  return { icon: look.icon, color: dark ? look.onDark : look.color, wash: `${dark ? look.onDark : look.color}${dark ? '2e' : '1f'}`, mid: `${dark ? look.onDark : look.color}${dark ? '55' : '40'}` };
}
const lookOfFolder = (name: string): Look => { const s = starterOf(name); return s ? LOOK[s.icon] : PLAIN; };

/** The small square with the kind's icon, for rows. */
export function KindBadge({ kind, size = 34 }: { kind: DocKind; size?: number }) {
  const look = useLook(LOOK[kind]);
  return <View style={[styles.badge, { width: size, height: size, borderRadius: size / 3.4, backgroundColor: look.wash }]}><Icon name={look.icon} size={Math.round(size * 0.47)} color={look.color} /></View>;
}
export function FolderBadge({ name, size = 34, starter }: { name: string; size?: number; starter?: boolean }) {
  const theme = useTheme();
  const look = useLook(lookOfFolder(name));
  return <View style={[styles.badge, { width: size, height: size, borderRadius: size / 3.4 }, starter ? { borderWidth: 1.5, borderStyle: 'dashed', borderColor: theme.line } : { backgroundColor: look.wash }]}><Icon name={starter ? look.icon : 'folder'} size={Math.round(size * 0.47)} color={starter ? theme.textSecondary : look.color} /></View>;
}

/** A drawn folder. With something inside, sheets of paper look out of it. */
export function FolderArt({ name, full }: { name: string; full: boolean }) {
  const theme = useTheme();
  const look = useLook(lookOfFolder(name));
  return (
    <View style={styles.folder}>
      <View style={[styles.tab, { backgroundColor: look.mid }]} />
      <View style={[styles.back, { backgroundColor: look.mid }]} />
      {full && <><View style={[styles.sheet, styles.sheetBack, { backgroundColor: theme.background, borderColor: theme.line }]} /><View style={[styles.sheet, { backgroundColor: theme.backgroundElement, borderColor: theme.line }]} /></>}
      <View style={[styles.front, { backgroundColor: theme.backgroundElement }]}><View style={[styles.frontWash, { backgroundColor: look.mid }]}><Icon name={look.icon} size={22} color={look.color} /></View></View>
    </View>
  );
}
/** The same folder, only its outline: it is not there yet. */
export function FolderOutline({ starter }: { starter: Starter }) {
  const theme = useTheme();
  const edge = { borderColor: theme.textSecondary };
  return (
    <View style={[styles.folder, styles.faint]}>
      <View style={[styles.tab, styles.dashed, edge]} />
      <View style={[styles.back, styles.dashed, edge, styles.outline, { backgroundColor: theme.background }]}><Icon name={LOOK[starter.icon].icon} size={22} tone="soft" /></View>
    </View>
  );
}

/** A sheet of paper with its corner folded, in the colour of its kind. */
export function PaperArt({ kind, says }: { kind: DocKind; says: string }) {
  const theme = useTheme();
  const look = useLook(LOOK[kind]);
  return (
    <View style={[styles.desk, { backgroundColor: look.wash }]}>
      <View style={[styles.paper, { backgroundColor: theme.backgroundElement, borderColor: look.mid }]}>
        <View style={[styles.corner, { borderTopColor: 'transparent', borderLeftColor: look.color }]} />
        <Icon name={look.icon} size={24} color={look.color} />
        <View style={styles.lines}><View style={[styles.line, { backgroundColor: look.mid }]} /><View style={[styles.line, styles.short, { backgroundColor: look.mid }]} /></View>
      </View>
      {says !== '' && <T size="xs" bold style={[styles.says, { color: look.color }]}>{says}</T>}
    </View>
  );
}

/** "Runs out in 58 days", calm in both looks. Nothing while the day is far away, unless `always`. */
export function ExpiryMark({ expires, always }: { expires: string; always?: boolean }) {
  const theme = useTheme();
  const e = expiryOf(expires, today());
  if (!e || (e.state === 'later' && !always)) return null;
  const [bg, fg] = e.state === 'over' ? [theme.accentBg, theme.accentText] : e.state === 'soon' ? [theme.warnBg, theme.warnText] : [theme.backgroundSelected, theme.textSecondary];
  return <Row gap={4} style={[styles.mark, { backgroundColor: bg }]}><Icon name="clock" size={11} color={fg} /><T size="xs" style={{ color: fg }} numberOfLines={1}>{e.state === 'over' ? `Ran out ${dayText(expires)}` : e.says}</T></Row>;
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  folder: { height: 92, justifyContent: 'flex-end' },
  faint: { opacity: 0.6 },
  tab: { position: 'absolute', left: 0, top: 4, width: '42%', height: 24, borderTopLeftRadius: 10, borderTopRightRadius: 10 },
  back: { position: 'absolute', left: 0, right: 0, top: 14, bottom: 0, borderRadius: 12, borderTopLeftRadius: 0 },
  dashed: { borderWidth: 1.5, borderStyle: 'dashed' },
  outline: { alignItems: 'center', justifyContent: 'center' },
  sheet: { position: 'absolute', left: '9%', right: '13%', top: 20, height: 40, borderRadius: 6, borderWidth: 1 },
  sheetBack: { left: '14%', right: '8%', top: 16 },
  front: { height: 58, borderRadius: 12, overflow: 'hidden' },
  frontWash: { flex: 1, alignItems: 'flex-start', justifyContent: 'flex-end', padding: 10 },
  desk: { height: 122, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  paper: { width: 66, height: 84, borderRadius: 7, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 10, ...(Platform.OS === 'web' ? ({ boxShadow: '0 3px 10px rgba(20,22,26,0.12)' } as object) : {}) },
  corner: { position: 'absolute', top: -1, right: -1, width: 0, height: 0, borderTopWidth: 16, borderLeftWidth: 16, borderBottomLeftRadius: 5, borderTopRightRadius: 7 },
  lines: { gap: 4, width: 34 },
  line: { height: 3, borderRadius: 2 },
  short: { width: 22 },
  says: { position: 'absolute', right: 9, bottom: 7 },
  mark: { alignSelf: 'flex-start', flexWrap: 'nowrap', borderRadius: 999, paddingVertical: 2, paddingHorizontal: 8, maxWidth: '100%' },
});
