// Two plain charts in one hue: a bar for each day (`DayBars`) and a list of names with a bar (`NameBars`). No chart
// package. Pointing at a bar, or pressing it on a phone, says its numbers, and `DayBars` has the same numbers as a table for a
// screen reader. Words are always in the colours of text, never in the colour of the bars.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { T } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const PLOT = 168, MOST = 24;
/** Whole numbers for the lines behind the bars: 0, a middle one when it is whole, and a round top. */
export function stepsFor(most: number): number[] {
  if (most <= 1) return [0, 1];
  const size = 10 ** Math.floor(Math.log10(most)), top = [1, 2, 4, 5, 10].map((n) => n * size).find((n) => n >= most) ?? most;
  return top % 2 === 0 ? [0, top / 2, top] : [0, top];
}
export type Bar = { id: string; /** Under the bar. */ short: string; /** In the little window and the table. */ long: string; value: number; /** More about the same day. */ also?: { name: string; value: number }[] };
export function DayBars({ bars, name, first }: { bars: Bar[]; /** What a bar counts: "Visits". */ name: string; /** The heading of the first column of the table. */ first: string }) {
  const theme = useTheme();
  const [at, setAt] = useState<number | null>(null), [width, setWidth] = useState(0);
  const steps = stepsFor(Math.max(0, ...bars.map((b) => b.value))), top = steps[steps.length - 1], slot = width / Math.max(1, bars.length);
  const wide = Math.max(2, Math.min(MOST, slot - 2)), every = Math.max(1, Math.ceil(62 / Math.max(1, slot))), one = at === null ? null : bars[at];
  const left = one ? Math.max(0, Math.min(width - 172, (at! + 0.5) * slot - 86)) : 0;
  return (
    <View>
      <View style={styles.chart} aria-hidden>
        <View style={styles.axis}>{steps.map((n) => <T key={n} size="xs" tone="soft" mono style={[styles.tick, { bottom: (n / top) * PLOT - 9 }]}>{n.toLocaleString('en-GB')}</T>)}</View>
        <View style={styles.plot} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {steps.map((n) => <View key={n} style={[styles.grid, { bottom: (n / top) * PLOT, backgroundColor: n ? theme.line : theme.edge }]} />)}
          {bars.map((b, i) => (
            <Pressable key={b.id} onHoverIn={() => setAt(i)} onHoverOut={() => setAt((now) => (now === i ? null : now))} onPress={() => setAt(at === i ? null : i)} style={styles.slot} {...({ tabIndex: -1 } as object)}>
              {at === i && <View style={[styles.under, { backgroundColor: theme.hover }]} />}
              {b.value > 0 && <View style={[styles.bar, { width: wide, height: Math.max(2, (b.value / top) * PLOT), backgroundColor: Brand.teal, opacity: at === null || at === i ? 1 : 0.55, borderTopLeftRadius: Math.min(4, wide / 2), borderTopRightRadius: Math.min(4, wide / 2) }]} />}
            </Pressable>
          ))}
          {one && (
            <View style={[styles.tip, { left, backgroundColor: theme.raised, boxShadow: theme.float }]}>
              <T size="xs" tone="soft">{one.long}</T>
              {[{ name, value: one.value }, ...(one.also ?? [])].map((x, i) => <View key={x.name} style={styles.tipLine}><T size="sm" tone={i ? 'soft' : 'text'}>{x.name}</T><T size="sm" bold={!i} mono>{x.value.toLocaleString('en-GB')}</T></View>)}
            </View>
          )}
        </View>
      </View>
      <View style={styles.names} aria-hidden>{bars.map((b, i) => <View key={b.id} style={styles.slotName}>{(bars.length - 1 - i) % every === 0 && <T size="xs" tone="soft" numberOfLines={1} style={[styles.dayName, i === bars.length - 1 && slot < 40 && styles.lastName]}>{b.short}</T>}</View>)}</View>
      <View style={styles.hidden} role="table" aria-label={`${name}, as a table`}>
        <View role="row">{[first, name, ...(bars[0]?.also ?? []).map((x) => x.name)].map((h) => <T key={h} role="columnheader">{h}</T>)}</View>
        {bars.map((b) => <View key={b.id} role="row"><T role="rowheader">{b.long}</T>{[b.value, ...(b.also ?? []).map((x) => x.value)].map((v, i) => <T key={i} role="cell">{v}</T>)}</View>)}
      </View>
    </View>
  );
}

export type Named = { id: string; name: string; value: number; note?: string };
/** Names, each with its number and a bar as long as the number is beside `of` (or the largest). */
export function NameBars({ rows, of }: { rows: Named[]; of?: number }) {
  const theme = useTheme();
  const top = Math.max(1, of ?? 0, ...rows.map((r) => r.value));
  return (
    <View style={styles.list} role="list">
      {rows.map((r) => (
        <View key={r.id} role="listitem" style={styles.one}>
          <View style={styles.line}><T size="sm" style={styles.flex}>{r.name}</T><T size="sm" bold mono>{r.value.toLocaleString('en-GB')}</T></View>
          <View style={[styles.track, { backgroundColor: theme.sunken }]} aria-hidden><View style={[styles.fill, { width: `${(r.value / top) * 100}%` }]} /></View>
          {!!r.note && <T size="xs" tone="soft">{r.note}</T>}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  chart: { flexDirection: 'row', paddingTop: 12 },
  axis: { width: 40, height: PLOT },
  tick: { position: 'absolute', right: 10, textAlign: 'right' },
  plot: { flex: 1, minWidth: 0, height: PLOT, flexDirection: 'row' },
  grid: { position: 'absolute', left: 0, right: 0, height: 1 },
  slot: { flex: 1, minWidth: 0, height: PLOT, alignItems: 'center', justifyContent: 'flex-end' },
  under: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  bar: {},
  tip: { position: 'absolute', top: -6, width: 172, borderRadius: Radius.control, padding: 10, gap: 3, zIndex: 3, pointerEvents: 'none' },
  tipLine: { flexDirection: 'row', justifyContent: 'space-between' },
  names: { flexDirection: 'row', marginLeft: 40, marginTop: 6, height: 18 },
  slotName: { flex: 1, minWidth: 0, alignItems: 'center', overflow: 'visible' },
  dayName: { position: 'absolute', left: '50%', marginLeft: -30, width: 60, maxWidth: 60, textAlign: 'center' },
  lastName: { left: 'auto', marginLeft: 0, right: 0, textAlign: 'right' },
  hidden: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
  list: { gap: Spacing.two + 4 },
  one: { gap: 5 },
  line: { flexDirection: 'row', gap: Spacing.two, alignItems: 'baseline' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: Brand.teal },
});
