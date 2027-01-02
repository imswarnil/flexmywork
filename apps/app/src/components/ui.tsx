// The app's building blocks: page frame, card, text, pill, button, progress bar. Every screen is made
// from these so they look like one product on web, iOS and Android.
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ComponentRef, ComponentType, ReactNode, Ref } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type StyleProp, type TextInputProps, type TextProps, type ViewProps, type ViewStyle } from 'react-native';

import { Brand, BottomTabInset, Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLive } from '@/lib/session';

import { SeePro } from './billing/see-pro';
import { Flexa } from './flexa';
import type { FlexaMood } from './flexa-drawing';
import { Icon, type IconName } from './icon';
import { Skeleton, type Shape } from './skeleton';

type Tone = 'text' | 'soft';
export const DANGER = '#b8330f';
type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl';
const SIZE: Record<Size, [number, number]> = { xs: [13, 18], sm: [14.5, 21], md: [16, 24], lg: [18.5, 26], xl: [23, 30], xxl: [30, 36] };

/** Words. The two big sizes are headings and use the display letters. `mono` keeps figures the same width. */
export function T({ size = 'md', tone = 'text', bold, mono, style, ...rest }: TextProps & { size?: Size; tone?: Tone; bold?: boolean; mono?: boolean }) {
  const theme = useTheme();
  const [fontSize, lineHeight] = SIZE[size];
  const big = size === 'xl' || size === 'xxl';
  return <Text {...rest} style={[{ color: tone === 'soft' ? theme.textSecondary : theme.text, fontSize, lineHeight, fontWeight: bold ? (big ? 700 : 600) : 400, fontFamily: big ? Fonts?.display : Fonts?.sans }, big && styles.tight, mono && styles.mono, style]} />;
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
          <View style={styles.headText}><T size={narrow ? 'xl' : 'xxl'} bold accessibilityRole="header">{title}</T>{lede !== '' && <T tone="soft">{lede}</T>}</View>
          {action}
        </View>
        {children}
      </View>
    </ScrollView>
  );
}

/** One page, two bodies: `Live` for a signed-in person's saved data, `Sample` for the sample data
 *  (the sample and preview builds, and a guest). Which one is decided while the app runs. */
export function liveOr(Live: ComponentType, Sample: ComponentType): ComponentType {
  return function Page() { return useLive() ? <Live /> : <Sample />; };
}

/** What a list shows while it loads, when it is empty and when it failed. Give `error` and `onRetry`
 *  for a failure, `loading` while waiting; otherwise it is the empty state with its one next step. */
export function Notice({ title, children, loading, shape, error, onRetry, action, icon, flexa }: { title?: string; children?: ReactNode; loading?: boolean; /** The form of what is coming. */ shape?: Shape; error?: string | null; onRetry?: () => void; action?: ReactNode; icon?: IconName; /** Flexa stands here in this mood, in place of the icon (web; phones show the icon). */ flexa?: FlexaMood }) {
  const theme = useTheme();
  if (loading) return <Skeleton shape={shape} label={typeof children === 'string' ? children : 'Loading'} />;
  if (error) return (
    <Card style={styles.notice} >
      <Icon name="alert-triangle" size={22} color={theme.danger} />
      <View accessibilityRole="alert" style={styles.noticeText}><T bold>That did not work.</T><T size="sm" tone="soft" style={styles.centerText}>{error}</T></View>
      {onRetry && <Button quiet icon="refresh-cw" onPress={onRetry}>Try again</Button>}
    </Card>
  );
  return <Card style={styles.notice}>{flexa && Platform.OS === 'web' ? <Flexa mood={flexa} size={72} /> : icon && <View style={[styles.noticeIcon, { backgroundColor: theme.sunken }]}><Icon name={icon} size={20} tone="soft" /></View>}{title && <T bold style={styles.centerText}>{title}</T>}{children != null && <T size="sm" tone="soft" style={styles.centerText}>{children}</T>}{action}</Card>;
}

/** A line that says something went wrong, where it happened. */
export function Warn({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <View style={[styles.warn, { backgroundColor: theme.warnBg }]} accessibilityRole="alert"><Icon name="alert-triangle" size={14} color={theme.warnText} style={styles.warnIcon} /><View style={[styles.flex, styles.warnText]}><T size="sm" style={{ color: theme.warnText }}>{children}</T><SeePro when={children} /></View></View>;
}
/** A line that says something went well, where it happened. */
export function Done({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <View style={[styles.warn, { backgroundColor: theme.okBg }]} accessibilityLiveRegion="polite"><Icon name="check-circle" size={14} color={theme.okText} style={styles.warnIcon} /><T size="sm" style={[styles.flex, { color: theme.okText }]}>{children}</T></View>;
}
/** Words with an arrow after them, for "go and see the rest". Put it inside a Link or give it onPress. */
export function More({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  const theme = useTheme();
  return <Row gap={4} style={styles.nowrap}><T size="sm" bold style={{ color: theme.accent }} onPress={onPress} accessibilityRole={onPress ? 'link' : undefined}>{children}</T><Icon name="arrow-right" size={14} color={theme.accent} /></Row>;
}

/** Words that open another site (privacy, terms, help) in the browser. */
export function Outside({ href, children }: { href: string; children: ReactNode }) {
  return <T size="sm" bold accessibilityRole="link" onPress={() => { Linking.openURL(href).catch(() => {}); }} style={styles.link} {...({ href, hrefAttrs: { target: '_blank', rel: 'noopener' } } as object)}>{children} <Icon name="external-link" size={12} /></T>;
}

export function Card({ children, style, pad = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; pad?: boolean }) {
  const theme = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.line, boxShadow: theme.lift }, pad && styles.pad, style]}>{children}</View>;
}

/** The heading of a card or of a part of one. */
export function Label({ children }: { children: ReactNode }) {
  return <T bold accessibilityRole="header" style={styles.label}>{children}</T>;
}
/** The small line that says when, where or what kind. */
export function Meta({ children }: { children: ReactNode }) {
  return <T size="xs" tone="soft" mono style={styles.meta}>{children}</T>;
}

/** A small picture on a soft square, at the start of a card's heading or a row. */
export function Tile({ icon, tone, size = 34 }: { icon: IconName; tone?: 'ok' | 'warn' | 'accent' | 'info' | 'danger'; size?: number }) {
  const theme = useTheme();
  const [back, ink] = tone ? { ok: [theme.okBg, theme.okText], warn: [theme.warnBg, theme.warnText], accent: [theme.accentBg, theme.accentText], info: [theme.infoBg, theme.infoText], danger: [theme.dangerBg, theme.danger] }[tone] : [theme.sunken, theme.text2];
  return <View style={[styles.tile, { width: size, height: size, borderRadius: Math.round(size * 0.3), backgroundColor: back }]}><Icon name={icon} size={Math.round(size * 0.47)} color={ink} /></View>;
}

/** A card with a heading: a picture, a title, a small line under it and, on the right, what you can do. */
export function Panel({ icon, title, note, action, children, style }: { icon?: IconName; title: string; note?: string; action?: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Card style={[styles.panel, style]}>
      <View style={styles.panelHead}>
        {icon && <Tile icon={icon} />}
        <View style={styles.panelText}><Label>{title}</Label>{note && <T size="sm" tone="soft">{note}</T>}</View>
        {action}
      </View>
      {children}
    </Card>
  );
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
    <View style={[styles.pill, { backgroundColor: selected ? theme.text : theme.backgroundSelected }]}>
      {dot && <View style={[styles.dot, { backgroundColor: dot }]} />}
      {icon && <Icon name={icon} size={12} color={selected ? theme.background : theme.textSecondary} />}
      {lead}
      {children != null && children !== '' && <T size="xs" style={[styles.pillText, { color: selected ? theme.onText : theme.text2 }]}>{children}</T>}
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
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.button, children == null && styles.buttonIcon, { boxShadow: theme.lift }, quiet ? { borderColor: hovered && !disabled ? (danger ? theme.danger : theme.faint) : theme.edge, backgroundColor: pressed ? theme.sunken : theme.raised } : { borderColor: danger ? DANGER : theme.text, backgroundColor: danger ? DANGER : theme.text }, hovered && !quiet && !disabled && styles.buttonOver, pressed && styles.down, disabled && styles.disabled]}>
      {icon && <Icon name={icon} size={15} color={quiet ? (danger ? theme.danger : theme.textSecondary) : danger ? '#fff' : theme.background} />}
      {children != null && <T size="sm" bold style={quiet ? danger && { color: theme.danger } : { color: danger ? '#fff' : theme.background }}>{children}</T>}
      {iconAfter && <Icon name={iconAfter} size={14} color={quiet ? (danger ? theme.danger : theme.text) : danger ? '#fff' : theme.background} />}
    </Pressable>
  );
}

/** One number with its name. With `onPress` the whole tile opens where the number comes from. */
export function Stat({ label, value, note, icon, onPress }: { label: string; value: string; note?: string; icon?: IconName; onPress?: () => void }) {
  const theme = useTheme();
  const body = (hovered?: boolean) => <Card style={[styles.stat, !onPress && styles.statGrow, hovered && { borderColor: theme.edge }]}>
    <Row gap={7} style={styles.nowrap}>{icon && <Icon name={icon} size={14} tone="soft" />}<T size="sm" tone="soft" numberOfLines={1} style={styles.flex}>{label}</T>{onPress && <Icon name="arrow-up-right" size={14} color={hovered ? theme.text : theme.faint} />}</Row>
    <T size="xxl" bold mono>{value}</T>
    {note && <T size="xs" tone="soft">{note}</T>}
  </Card>;
  return onPress ? <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={`${label}: ${value}`} style={styles.statGrow}>{({ hovered }: { pressed: boolean; hovered?: boolean }) => body(hovered)}</Pressable> : body();
}

export function Progress({ value, color = Brand.teal }: { value: number; color?: string }) {
  const theme = useTheme();
  return <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}><View style={[styles.fill, { width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`, backgroundColor: color }]} /></View>;
}

export function Check({ done, children }: { done: boolean; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Row style={styles.check} gap={Spacing.two + 2}>
      <View style={[styles.box, { borderColor: done ? Brand.teal : theme.faint, backgroundColor: done ? Brand.teal : 'transparent' }]}>{done && <Icon name="check" size={12} color="#fff" />}</View>
      <T size="sm" tone={done ? 'soft' : 'text'} style={styles.flex}>{children}</T>
    </Row>
  );
}

/** A row of choices where one is on, like tabs. */
export function Segmented<V extends string>({ options, value, onChange, icons, compact }: { options: readonly V[]; value: V; onChange: (v: V) => void; icons?: Partial<Record<V, IconName>>; compact?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.seg, { backgroundColor: theme.backgroundSelected }]} accessibilityRole="tablist">
      {options.map((o) => (
        <Pressable key={o} onPress={() => onChange(o)} accessibilityRole="tab" accessibilityLabel={o} accessibilityState={{ selected: o === value }} {...({ title: o } as object)} style={[styles.segItem, o === value && { backgroundColor: theme.chosen, boxShadow: '0 1px 2px rgba(0,0,0,0.14)' }]}>
          {icons?.[o] && <Icon name={icons[o]!} size={14} color={o === value ? theme.text : theme.textSecondary} />}
          {!(compact && icons?.[o]) && <T size="sm" tone={o === value ? 'text' : 'soft'} style={styles.segText}>{o}</T>}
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

/** A text box with a small label above it. `tall` makes it a box for several lines. `hint` is one
 *  line under the box that says what the field is used for. `id` lets a link open the page at it. */
export function Field({ label, tall, style, box, hint, id, tools, ...rest }: TextInputProps & { label?: string; tall?: boolean; box?: StyleProp<ViewStyle>; hint?: string; id?: string; /** At the top right, over the box: "Improve". */ tools?: ReactNode; /** The box itself, to put the cursor in it. */ ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const theme = useTheme();
  return (
    <View style={[styles.field, box]}>
      {tools ? <View style={styles.fieldHead}><T size="sm" style={[styles.fieldLabel, styles.fieldGrow]}>{label ?? ''}</T>{tools}</View> : label && <T size="sm" style={styles.fieldLabel}>{label}</T>}
      <TextInput nativeID={id} accessibilityLabel={label} accessibilityHint={hint} multiline={tall} placeholderTextColor={theme.textSecondary} {...rest}
        style={[styles.input, tall && styles.inputTall, { borderColor: theme.edge, color: theme.text, backgroundColor: theme.raised }, style]} />
      {hint && <T size="xs" tone="soft">{hint}</T>}
    </View>
  );
}

export function Divider() {
  const theme = useTheme();
  return <View style={{ height: 1, backgroundColor: theme.line }} />;
}

const styles = StyleSheet.create({
  tight: { letterSpacing: -0.5 },
  mono: { fontVariant: ['tabular-nums'] },
  label: { fontSize: 16.5, lineHeight: 24, letterSpacing: -0.1 },
  meta: { fontWeight: 500 },
  tile: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  panel: { gap: Spacing.three },
  panelHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two + 4 },
  panelText: { flex: 1, flexBasis: 160, minWidth: 0 },
  pillText: { fontWeight: 600, flexShrink: 1 },
  buttonIcon: { width: 38, paddingHorizontal: 0 },
  buttonOver: { opacity: 0.88 },
  down: { transform: [{ translateY: 0.5 }] },
  segText: { fontWeight: 500 },
  fieldLabel: { fontWeight: 500 },
  fieldHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 28 },
  fieldGrow: { flex: 1, minWidth: 0 },
  statGrow: { flexGrow: 1, flexBasis: 150, alignSelf: 'stretch' },
  scroll: { flex: 1 },
  page: { padding: Spacing.four, paddingBottom: BottomTabInset + Spacing.six, alignItems: 'center' },
  pageNarrow: { padding: Spacing.three, paddingBottom: BottomTabInset + Spacing.five },
  inner: { width: '100%', maxWidth: 1200, gap: Spacing.three },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three, paddingBottom: Spacing.one },
  headText: { gap: 2, flexShrink: 1, flexGrow: 1, flexBasis: 320 },
  card: { borderWidth: 1, borderRadius: Radius.card },
  pad: { padding: 20, gap: Spacing.two + 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  split: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  splitNarrow: { flexDirection: 'column', alignItems: 'stretch' },
  splitMain: { flex: 1, minWidth: 0, gap: Spacing.three, alignSelf: 'stretch' },
  splitSideNarrow: { gap: Spacing.three },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 24, borderRadius: Radius.pill, paddingVertical: 3, paddingHorizontal: 9 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  button: { minHeight: 38, borderWidth: 1, borderRadius: Radius.control, paddingVertical: 7, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7 },
  nowrap: { flexWrap: 'nowrap' },
  noticeIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  warnIcon: { marginTop: 2 },
  warnText: { gap: 4 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.45 },
  notice: { alignItems: 'center', paddingVertical: 40, gap: Spacing.two },
  noticeText: { alignItems: 'center', gap: 2 },
  centerText: { textAlign: 'center' },
  warn: { borderRadius: 10, padding: Spacing.two + 2, flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  link: { textDecorationLine: 'underline' },
  stat: { flexGrow: 1, gap: 5, paddingVertical: 16, paddingHorizontal: 18 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  seg: { flexDirection: 'row', flexWrap: 'wrap', gap: 2, borderRadius: 10, padding: 3, alignSelf: 'flex-start', maxWidth: '100%' },
  segItem: { borderRadius: Radius.pill, paddingVertical: 5, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 30 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  switch: { width: 34, height: 20, borderRadius: 10, padding: 2 },
  knob: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#fff' },
  knobOn: { marginLeft: 14 },
  check: { alignItems: 'flex-start', flexWrap: 'nowrap' },
  box: { width: 18, height: 18, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  flex: { flex: 1 },
  field: { gap: 5 },
  input: { minHeight: 40, borderWidth: 1, borderRadius: Radius.control, paddingVertical: 8, paddingHorizontal: 12, fontSize: 15.5, lineHeight: 22, ...({ outlineStyle: 'none' } as object) },
  inputTall: { minHeight: 84, textAlignVertical: 'top' },
});

/** A tick box with whatever sits beside it. Used wherever a person chooses what to add or keep. */
export function Tick({ on, onChange, children, label, disabled }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode; label: string; disabled?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable onPress={() => !disabled && onChange(!on)} disabled={disabled} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: !!disabled }} accessibilityLabel={label} style={[tickStyles.row, disabled && styles.disabled]}>
      <View style={[tickStyles.box, { borderColor: on ? Brand.teal : theme.faint, backgroundColor: on ? Brand.teal : 'transparent' }]}>{on && <Icon name="check" size={13} color="#fff" />}</View>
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
