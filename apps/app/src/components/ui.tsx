// The app's building blocks: page frame, card, text, pill, button, progress bar. Every screen is made
// from these so they look like one product on web, iOS and Android.
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type StyleProp, type TextInputProps, type TextProps, type ViewProps, type ViewStyle } from 'react-native';

import { Brand, BottomTabInset, Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLive } from '@/lib/session';

import { Flexa } from './flexa';
import type { FlexaMood } from './flexa-drawing';
import { Icon, type IconName } from './icon';

type Tone = 'text' | 'soft';
export const DANGER = '#c2410c';
type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl';
const SIZE: Record<Size, [number, number]> = { xs: [11.5, 15], sm: [13, 18], md: [15, 22], lg: [18, 25], xl: [24, 30], xxl: [32, 37] };

export function T({ size = 'md', tone = 'text', bold, mono, style, ...rest }: TextProps & { size?: Size; tone?: Tone; bold?: boolean; mono?: boolean }) {
  const theme = useTheme();
  const [fontSize, lineHeight] = SIZE[size];
  return <Text {...rest} style={[{ color: tone === 'soft' ? theme.textSecondary : theme.text, fontSize, lineHeight, fontWeight: bold ? 700 : 400, fontFamily: mono ? Fonts?.mono : Fonts?.sans }, (size === 'xl' || size === 'xxl') && styles.tight, mono && styles.mono, style]} />;
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
/** The letters in a person's round badge: "Ada Lovelace" gives "AL". */
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';

/** Which view of a screen is open, kept in the address (?view=) so the side menu can link to it. */
export function useView<V extends string>(options: readonly V[]): [V, (v: V) => void] {
  const { view } = useLocalSearchParams<{ view?: string }>();
  const router = useRouter();
  const current = options.find((o) => slug(o) === view) ?? options[0];
  return [current, (v) => router.setParams({ view: v === options[0] ? undefined : slug(v) })];
}

/** True on a window wide enough for two columns side by side. */
export const useWide = (min = 1080) => useWindowDimensions().width >= min;

export function Screen({ title, lede, action, children }: { title: string; lede: string; action?: ReactNode; children: ReactNode }) {
  const narrow = useWindowDimensions().width < 560;
  return (
    <ScrollView style={styles.scroll} contentContainerStyle={[styles.page, narrow && styles.pageNarrow]}>
      <View style={styles.inner}>
        <View style={styles.head}>
          <View style={styles.headText}><T size={narrow ? 'xl' : 'xxl'} bold accessibilityRole="header">{title}</T><T tone="soft">{lede}</T></View>
          {action}
        </View>
        {children}
      </View>
    </ScrollView>
  );
}

/** What a page with no backend yet shows to a signed-in person. */
export function Soon({ title }: { title: string }) {
  return (
    <Screen title={title} lede="Not here yet.">
      <Notice icon="clock" title="Coming soon.">Your log is saved. This page is being built on top of it.</Notice>
    </Screen>
  );
}
/** The designed page on sample data, or for a signed-in person the "Coming soon" page in its place. */
export function soonInLive(Sample: ComponentType, title: string): ComponentType {
  return liveOr(function ComingSoon() { return <Soon title={title} />; }, Sample);
}
/** One page, two bodies: `Live` for a signed-in person's saved data, `Sample` for the sample data
 *  (the sample and preview builds, and a guest). Which one is decided while the app runs. */
export function liveOr(Live: ComponentType, Sample: ComponentType): ComponentType {
  return function Page() { return useLive() ? <Live /> : <Sample />; };
}

/** What a list shows while it loads, when it is empty and when it failed. Give `error` and `onRetry`
 *  for a failure, `loading` while waiting; otherwise it is the empty state with its one next step. */
export function Notice({ title, children, loading, error, onRetry, action, icon, flexa }: { title?: string; children?: ReactNode; loading?: boolean; error?: string | null; onRetry?: () => void; action?: ReactNode; icon?: IconName; /** Flexa stands here in this mood, in place of the icon (web; phones show the icon). */ flexa?: FlexaMood }) {
  const theme = useTheme();
  // While something loads, Flexa writes. Phones, which cannot draw him yet, show a spinner.
  if (loading) return <Card style={styles.notice}>{Platform.OS === 'web' ? <View accessibilityRole="progressbar" accessibilityLabel="Loading"><Flexa mood="joy" size={56} /></View> : <ActivityIndicator color={theme.textSecondary} accessibilityLabel="Loading" />}<T size="sm" tone="soft">{children ?? 'Loading.'}</T></Card>;
  if (error) return (
    <Card style={styles.notice} >
      <Icon name="alert-triangle" size={22} color={theme.danger} />
      <View accessibilityRole="alert" style={styles.noticeText}><T bold>That did not work.</T><T size="sm" tone="soft" style={styles.centerText}>{error}</T></View>
      {onRetry && <Button quiet icon="refresh-cw" onPress={onRetry}>Try again</Button>}
    </Card>
  );
  return <Card style={styles.notice}>{flexa && Platform.OS === 'web' ? <Flexa mood={flexa} size={72} /> : icon && <View style={[styles.noticeIcon, { backgroundColor: theme.backgroundSelected }]}><Icon name={icon} size={20} tone="soft" /></View>}{title && <T bold style={styles.centerText}>{title}</T>}{children != null && <T size="sm" tone="soft" style={styles.centerText}>{children}</T>}{action}</Card>;
}

/** A line that says something went wrong, where it happened. */
export function Warn({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <View style={[styles.warn, { backgroundColor: theme.warnBg }]} accessibilityRole="alert"><Icon name="alert-triangle" size={14} color={theme.warnText} style={styles.warnIcon} /><T size="sm" style={[styles.flex, { color: theme.warnText }]}>{children}</T></View>;
}
/** A line that says something went well, where it happened. */
export function Done({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <View style={[styles.warn, { backgroundColor: theme.okBg }]} accessibilityLiveRegion="polite"><Icon name="check-circle" size={14} color={theme.okText} style={styles.warnIcon} /><T size="sm" style={[styles.flex, { color: theme.okText }]}>{children}</T></View>;
}
/** Words with an arrow after them, for "go and see the rest". Put it inside a Link or give it onPress. */
export function More({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  return <Row gap={4} style={styles.nowrap}><T size="sm" bold style={styles.accent} onPress={onPress} accessibilityRole={onPress ? 'link' : undefined}>{children}</T><Icon name="arrow-right" size={14} color={Brand.orange} /></Row>;
}

/** Words that open another site (privacy, terms, help) in the browser. */
export function Outside({ href, children }: { href: string; children: ReactNode }) {
  return <T size="sm" bold accessibilityRole="link" onPress={() => { Linking.openURL(href).catch(() => {}); }} style={styles.link} {...({ href, hrefAttrs: { target: '_blank', rel: 'noopener' } } as object)}>{children} <Icon name="external-link" size={12} /></T>;
}

export function Card({ children, style, pad = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; pad?: boolean }) {
  const theme = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.line }, pad && styles.pad, style]}>{children}</View>;
}

export function Label({ children }: { children: ReactNode }) {
  return <T size="xs" tone="soft" mono>{children}</T>;
}

export function Row({ children, style, gap = Spacing.two, ...rest }: ViewProps & { gap?: number }) {
  return <View {...rest} style={[styles.row, { gap }, style]}>{children}</View>;
}

/** Two columns on a wide window, one column otherwise. `side` is the narrower column's width. */
export function Split({ children, side, sideWidth = 340 }: { children: ReactNode; side: ReactNode; sideWidth?: number }) {
  const wide = useWide();
  return (
    <View style={[styles.split, !wide && styles.splitNarrow]}>
      <View style={styles.splitMain}>{children}</View>
      <View style={wide ? { width: sideWidth, gap: Spacing.three } : styles.splitSideNarrow}>{side}</View>
    </View>
  );
}

export function Pill({ children, dot, onPress, selected, icon, label, lead, onRemove }: { children?: ReactNode; dot?: string; onPress?: () => void; selected?: boolean; icon?: IconName; label?: string; lead?: ReactNode; onRemove?: () => void }) {
  const theme = useTheme();
  const body = (
    <View style={[styles.pill, { borderColor: selected ? theme.text : theme.line, backgroundColor: selected ? theme.text : 'transparent' }]}>
      {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
      {icon && <Icon name={icon} size={12} color={selected ? theme.background : theme.textSecondary} />}
      {lead}
      {children != null && children !== '' && <T size="xs" style={selected && { color: theme.background }} bold={selected}>{children}</T>}
      {onRemove && <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${typeof children === 'string' ? children : ''}`} hitSlop={8}><Icon name="x" size={12} color={selected ? theme.background : theme.textSecondary} /></Pressable>}
    </View>
  );
  return onPress ? <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => pressed && styles.pressed} accessibilityState={selected === undefined ? undefined : { selected }} hitSlop={6}>{body}</Pressable> : body;
}

/** `quiet` is the secondary look, `danger` is for something that cannot be undone, `label` is what a
 *  screen reader says when the words on the button are not enough. */
export function Button({ children, onPress, quiet, disabled, danger, label, icon, iconAfter }: { children?: ReactNode; onPress?: () => void; quiet?: boolean; disabled?: boolean; danger?: boolean; label?: string; icon?: IconName; iconAfter?: IconName }) {
  const theme = useTheme();
  return (
    <Pressable onPress={disabled ? undefined : onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.button, quiet ? { borderWidth: 1, borderColor: danger ? theme.danger : theme.line, backgroundColor: theme.backgroundElement } : { borderWidth: 1, borderColor: danger ? DANGER : theme.text, backgroundColor: danger ? DANGER : theme.text }, pressed && styles.pressed, disabled && styles.disabled]}>
      {icon && <Icon name={icon} size={14} color={quiet ? (danger ? theme.danger : theme.text) : danger ? '#fff' : theme.background} />}
      {children != null && <T size="sm" bold style={quiet ? danger && { color: theme.danger } : { color: danger ? '#fff' : theme.background }}>{children}</T>}
      {iconAfter && <Icon name={iconAfter} size={14} color={quiet ? (danger ? theme.danger : theme.text) : danger ? '#fff' : theme.background} />}
    </Pressable>
  );
}

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return <Card style={styles.stat}><T size="sm" tone="soft">{label}</T><T size="xl" bold>{value}</T>{note && <T size="xs" tone="soft">{note}</T>}</Card>;
}

export function Progress({ value, color = Brand.teal }: { value: number; color?: string }) {
  const theme = useTheme();
  return <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}><View style={[styles.fill, { width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, backgroundColor: color }]} /></View>;
}

export function Check({ done, children }: { done: boolean; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Row style={styles.check} gap={Spacing.two + 2}>
      <View style={[styles.box, { borderColor: done ? Brand.teal : theme.line, backgroundColor: done ? Brand.teal : 'transparent' }]}>{done && <Icon name="check" size={12} color="#fff" />}</View>
      <T size="sm" tone={done ? 'soft' : 'text'} style={styles.flex}>{children}</T>
    </Row>
  );
}

/** A row of choices where one is on, like tabs. */
export function Segmented<V extends string>({ options, value, onChange, icons, compact }: { options: readonly V[]; value: V; onChange: (v: V) => void; icons?: Partial<Record<V, IconName>>; compact?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.seg, { borderColor: theme.line, backgroundColor: theme.backgroundElement }]} accessibilityRole="tablist">
      {options.map((o) => (
        <Pressable key={o} onPress={() => onChange(o)} accessibilityRole="tab" accessibilityLabel={o} accessibilityState={{ selected: o === value }} {...({ title: o } as object)} style={[styles.segItem, o === value && { backgroundColor: theme.text }]}>
          {icons?.[o] && <Icon name={icons[o]!} size={14} color={o === value ? theme.background : theme.textSecondary} />}
          {!(compact && icons?.[o]) && <T size="sm" bold={o === value} style={o === value && { color: theme.background }}>{o}</T>}
        </Pressable>
      ))}
    </View>
  );
}

/** An on/off switch with its label. */
export function Toggle({ on, onChange, children, icon }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode; icon?: IconName }) {
  const theme = useTheme();
  return (
    <Pressable onPress={() => onChange(!on)} accessibilityRole="switch" accessibilityState={{ checked: on }} style={styles.toggle}>
      {icon && <Icon name={icon} size={14} tone="soft" />}
      <T size="sm" style={styles.flex}>{children}</T>
      <View style={[styles.switch, { backgroundColor: on ? Brand.teal : theme.backgroundSelected }]}><View style={[styles.knob, on && styles.knobOn]} /></View>
    </Pressable>
  );
}

/** A text box with a small label above it. `tall` makes it a box for several lines. */
export function Field({ label, tall, style, box, ...rest }: TextInputProps & { label?: string; tall?: boolean; box?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View style={[styles.field, box]}>
      {label && <T size="xs" tone="soft">{label}</T>}
      <TextInput accessibilityLabel={label} multiline={tall} placeholderTextColor={theme.textSecondary} {...rest}
        style={[styles.input, tall && styles.inputTall, { borderColor: theme.line, color: theme.text, backgroundColor: theme.background }, style]} />
    </View>
  );
}

export function Divider() {
  const theme = useTheme();
  return <View style={{ height: 1, backgroundColor: theme.line }} />;
}

const styles = StyleSheet.create({
  tight: { letterSpacing: -0.6 },
  mono: { letterSpacing: 0.8, textTransform: 'uppercase' },
  scroll: { flex: 1 },
  page: { padding: Spacing.four, paddingBottom: BottomTabInset + Spacing.six, alignItems: 'center' },
  pageNarrow: { padding: Spacing.three, paddingBottom: BottomTabInset + Spacing.five },
  inner: { width: '100%', maxWidth: 1180, gap: Spacing.three },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: Spacing.three, paddingBottom: Spacing.one },
  headText: { gap: Spacing.one, flexShrink: 1 },
  card: { borderWidth: 1, borderRadius: 18 },
  pad: { padding: Spacing.three + 2, gap: Spacing.two + 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  split: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  splitNarrow: { flexDirection: 'column', alignItems: 'stretch' },
  splitMain: { flex: 1, minWidth: 0, gap: Spacing.three, alignSelf: 'stretch' },
  splitSideNarrow: { gap: Spacing.three },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 10 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  button: { borderRadius: 999, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7 },
  nowrap: { flexWrap: 'nowrap' },
  accent: { color: Brand.orange },
  noticeIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  warnIcon: { marginTop: 2 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.45 },
  notice: { alignItems: 'center', paddingVertical: Spacing.four, gap: Spacing.two },
  noticeText: { alignItems: 'center', gap: 2 },
  centerText: { textAlign: 'center' },
  warn: { borderRadius: 10, padding: Spacing.two + 2, flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  link: { textDecorationLine: 'underline' },
  stat: { flexGrow: 1, flexBasis: 150, gap: 2 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  seg: { flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderRadius: 20, padding: 3, alignSelf: 'flex-start', maxWidth: '100%' },
  segItem: { borderRadius: 999, paddingVertical: 5, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 30 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  switch: { width: 34, height: 20, borderRadius: 10, padding: 2 },
  knob: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#fff' },
  knobOn: { marginLeft: 14 },
  check: { alignItems: 'flex-start', flexWrap: 'nowrap' },
  box: { width: 18, height: 18, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  flex: { flex: 1 },
  field: { gap: 4 },
  input: { borderWidth: 1, borderRadius: 12, padding: Spacing.two + 2, fontSize: 14, lineHeight: 20, ...({ outlineStyle: 'none' } as object) },
  inputTall: { minHeight: 84, textAlignVertical: 'top' },
});

/** A tick box with whatever sits beside it. Used wherever a person chooses what to add or keep. */
export function Tick({ on, onChange, children, label, disabled }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode; label: string; disabled?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable onPress={() => !disabled && onChange(!on)} disabled={disabled} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: !!disabled }} accessibilityLabel={label} style={[tickStyles.row, disabled && styles.disabled]}>
      <View style={[tickStyles.box, { borderColor: on ? Brand.teal : theme.line, backgroundColor: on ? Brand.teal : 'transparent' }]}>{on && <Icon name="check" size={13} color="#fff" />}</View>
      <View style={tickStyles.body}>{children}</View>
    </Pressable>
  );
}

/** How far along something is: a ring with the number in it. `value` is 0 to 1. Sits on a card. */
export function Meter({ value, size = 72, label }: { value: number; size?: number; label?: string }) {
  const theme = useTheme();
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  const color = pct >= 100 ? Brand.teal : Brand.orange;
  // The web draws the arc; phones show the full ring and the number until they have a drawing library.
  const ring = Platform.OS === 'web' ? ({ backgroundImage: `conic-gradient(${color} ${pct}%, ${theme.backgroundSelected} 0)` } as object) : { backgroundColor: theme.backgroundSelected };
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label ?? `${pct} percent`} accessibilityValue={{ min: 0, max: 100, now: pct }} style={[tickStyles.meter, { width: size, height: size, borderRadius: size / 2 }, ring]}>
      <View style={[tickStyles.meter, { width: size - 12, height: size - 12, borderRadius: size / 2, backgroundColor: theme.backgroundElement }]}><T bold size={size >= 64 ? 'lg' : 'sm'}>{pct}%</T></View>
    </View>
  );
}

const tickStyles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.two + 2, alignItems: 'flex-start', paddingVertical: 4 },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  body: { flex: 1, gap: 2, minWidth: 0 },
  meter: { alignItems: 'center', justifyContent: 'center' },
});
