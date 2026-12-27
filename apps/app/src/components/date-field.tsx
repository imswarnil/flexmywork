// The one way the app asks for a date: a field that opens a small calendar in the app's own colours.
// `mode="day"` gives 2026-12-25, `mode="month"` gives 2026-12. Arrow keys move, Enter picks, Escape
// closes; Clear empties it. Works the same in light and dark, on the web and on phones.
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon } from './icon';
import { IconButton, Popover } from './popover';
import { T } from './ui';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (v: string) => { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(v); return m ? new Date(+m[1], +m[2] - 1, +(m[3] ?? 1)) : null; };
/** "2026-12-25" as "25 Dec 2026"; "2026-12" as "Dec 2026"; anything else as it is. */
export function dateLabel(v: string) {
  const d = parse(v);
  if (!d) return v;
  return v.length === 7 ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

type Rect = { x: number; y: number; w: number; h: number };
type Props = { label?: string; value: string; onChange: (v: string) => void; mode?: 'day' | 'month'; placeholder?: string; box?: StyleProp<ViewStyle>; /** The last day (or month) that can be picked. */ max?: string; emptyLabel?: string; /** A small button of its own in place of the field, which then always holds a day. */ trigger?: ReactNode };

export function DateField({ label, value, onChange, mode = 'day', placeholder, box, max, emptyLabel = 'Clear', trigger }: Props) {
  const theme = useTheme();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [at, setAt] = useState<Rect | null>(null);
  const [view, setView] = useState(() => parse(value) ?? new Date());   // the month (or year) on show
  const [cursor, setCursor] = useState(() => parse(value) ?? new Date());
  const open = () => { const d = parse(value) ?? new Date(); setView(d); setCursor(d); ref.current?.measureInWindow((x: number, y: number, w: number, h: number) => setAt({ x, y, w, h })); };
  const close = () => setAt(null);
  const pick = (v: string) => { onChange(v); close(); };
  const out = (d: Date) => (mode === 'month' ? iso(d).slice(0, 7) : iso(d));
  const late = (d: Date) => !!max && out(d) > max;
  const move = (days: number, months = 0) => {
    const d = new Date(cursor.getFullYear(), cursor.getMonth() + months, mode === 'month' ? 1 : cursor.getDate() + days);
    setCursor(d); setView(d);
  };
  const key = (e: { nativeEvent: object; preventDefault?: () => void }) => {
    const k = (e.nativeEvent as { key?: string }).key;
    const step: Record<string, [number, number]> = mode === 'month'
      ? { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [0, -3], ArrowDown: [0, 3], PageUp: [0, -12], PageDown: [0, 12] }
      : { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [-7, 0], ArrowDown: [7, 0], PageUp: [0, -1], PageDown: [0, 1] };
    if (k && step[k]) { e.preventDefault?.(); move(...step[k]); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault?.(); if (!late(cursor)) pick(out(cursor)); }
  };
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const today = iso(new Date());
  const cell = (d: Date, text: string, wide?: boolean) => {
    const v = out(d), on = v === value, here = out(cursor) === v, off = late(d);
    return (
      <Pressable key={v} disabled={off} onPress={() => pick(v)} accessibilityRole="button" accessibilityState={{ selected: on, disabled: off }} accessibilityLabel={dateLabel(v)} {...({ tabIndex: -1 } as object)}
        style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [wide ? styles.monthCell : styles.dayCell, on ? { backgroundColor: theme.text } : (hovered || here) && { backgroundColor: theme.backgroundSelected }, here && !on && { borderColor: theme.text }, !on && !here && v === (mode === 'month' ? today.slice(0, 7) : today) && { borderColor: Brand.orange }, off && styles.off]}>
        <T size="sm" bold={on} style={on && { color: theme.background }}>{text}</T>
      </Pressable>
    );
  };
  return (
    <View style={[styles.field, box]}>
      {label && <T size="sm" style={styles.label}>{label}</T>}
      <View>
        <Pressable ref={ref} onPress={() => (at ? close() : open())} accessibilityRole="button" accessibilityLabel={`${label ?? 'Date'}: ${value ? dateLabel(value) : 'not set'}. Opens a calendar`} accessibilityState={{ expanded: !!at }}
          style={trigger ? undefined : [styles.input, value !== '' && styles.withClear, { borderColor: at ? theme.text : theme.line, backgroundColor: theme.background }]}>
          {trigger ?? <><Icon name="calendar" size={14} tone="soft" />
          <T size="sm" tone={value ? 'text' : 'soft'} style={styles.flex} numberOfLines={1}>{value ? dateLabel(value) : placeholder ?? (mode === 'month' ? 'Pick a month' : 'Pick a day')}</T></>}
        </Pressable>
        {value !== '' && !trigger && <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel={`${emptyLabel}: ${label ?? 'date'}`} hitSlop={8} style={styles.clear}><Icon name="x" size={14} tone="soft" /></Pressable>}
      </View>
      <Popover at={at} onClose={close} width={mode === 'month' ? 264 : 292} scroll={false}>
        {at && (
          <View style={styles.cal} accessibilityLabel="Calendar. Arrow keys move, Enter picks." {...(Platform.OS === 'web' ? ({ tabIndex: 0, onKeyDown: (e: { key: string; preventDefault: () => void }) => key({ nativeEvent: { key: e.key }, preventDefault: () => e.preventDefault() }), ref: (el: { focus?: () => void } | null) => el?.focus?.() } as object) : {})}>
            <View style={styles.head}>
              <IconButton icon="chevron-left" size={30} label={mode === 'month' ? 'The year before' : 'The month before'} onPress={() => setView(new Date(view.getFullYear() - (mode === 'month' ? 1 : 0), view.getMonth() - (mode === 'month' ? 0 : 1), 1))} />
              <T bold style={styles.title}>{mode === 'month' ? view.getFullYear() : `${view.toLocaleDateString('en-GB', { month: 'long' })} ${view.getFullYear()}`}</T>
              {mode === 'day' && <IconButton icon="chevrons-left" size={30} label="A year back" onPress={() => setView(new Date(view.getFullYear() - 1, view.getMonth(), 1))} />}
              <IconButton icon="chevron-right" size={30} label={mode === 'month' ? 'The year after' : 'The month after'} onPress={() => setView(new Date(view.getFullYear() + (mode === 'month' ? 1 : 0), view.getMonth() + (mode === 'month' ? 0 : 1), 1))} />
            </View>
            {mode === 'month'
              ? <View style={styles.grid}>{MONTHS.map((m, i) => cell(new Date(view.getFullYear(), i, 1), m, true))}</View>
              : <>
                <View style={styles.grid}>{WEEK.map((w, i) => <View key={i} style={styles.dayCell}><T size="xs" tone="soft">{w}</T></View>)}</View>
                <View style={styles.grid}>
                  {Array.from({ length: lead }, (_, i) => <View key={`b${i}`} style={styles.dayCell} />)}
                  {Array.from({ length: days }, (_, i) => cell(new Date(view.getFullYear(), view.getMonth(), i + 1), `${i + 1}`))}
                </View>
              </>}
            <View style={[styles.foot, { borderColor: theme.line }]}>
              {trigger ? <View /> : <Pressable onPress={() => pick('')} accessibilityRole="button"><T size="xs" tone="soft" bold>{emptyLabel}</T></Pressable>}
              <Pressable onPress={() => pick(out(new Date()))} accessibilityRole="button"><T size="xs" bold style={styles.accent}>{mode === 'month' ? 'This month' : 'Today'}</T></Pressable>
            </View>
          </View>
        )}
      </Popover>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: 500 },
  flex: { flex: 1, minWidth: 0 },
  accent: { color: Brand.orange },
  field: { gap: 4 },
  input: { borderWidth: 1, borderRadius: 9, paddingVertical: Spacing.two + 2, paddingHorizontal: Spacing.two + 2, flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 42 },
  clear: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 36, alignItems: 'center', justifyContent: 'center' },
  withClear: { paddingRight: 36 },
  cal: { padding: Spacing.two + 2, gap: Spacing.two, ...({ outlineStyle: 'none' } as object) },
  head: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  title: { flex: 1, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: `${100 / 7}%`, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, borderWidth: 1, borderColor: 'transparent' },
  monthCell: { width: '25%', height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 1, borderColor: 'transparent' },
  off: { opacity: 0.3 },
  foot: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, paddingTop: Spacing.two, paddingHorizontal: 4 },
});
