// Two more ways to read the work log: a timeline (one line through every day, newest first) and a
// calendar (a month at a time; press a day to read it and to write under it).
import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { KIND, type Entry, type Kind } from '@/data/sample';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

import { Composer, EntryMeta, EntryRow } from './log';
import { IconButton } from './popover';
import { Button, Card, Label, Meta, Pill, Row, T } from './ui';

const DAY = 86400000;
const midnight = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const dateOf = (daysAgo: number) => new Date(midnight().getTime() - daysAgo * DAY);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const monthName = (d: Date) => d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

/** Every entry on one line down the page. The day stands to the left of its entries; a new month gets a heading. */
export function Timeline({ entries }: { entries: Entry[] }) {
  const theme = useTheme();
  const narrow = useWindowDimensions().width < 560;
  const days = [...new Set(entries.map((e) => e.daysAgo))].sort((a, b) => a - b);
  return (
    <Card style={styles.timeline}>
      {days.map((d, i) => {
        const date = dateOf(d);
        const head = i === 0 || monthName(dateOf(days[i - 1])) !== monthName(date) ? monthName(date) : null;
        const list = entries.filter((e) => e.daysAgo === d);
        return (
          <View key={d}>
            {head && <View style={[styles.month, i > 0 && styles.monthGap]}><Label>{head}</Label><View style={[styles.rule, { backgroundColor: theme.line }]} /></View>}
            <View style={styles.day}>
              <View style={[styles.date, narrow && styles.dateNarrow]}>
                <T size={narrow ? 'md' : 'lg'} bold style={d === 0 && styles.accent}>{date.getDate()}</T>
                <T size="xs" tone="soft">{d === 0 ? 'Today' : date.toLocaleDateString('en-GB', { weekday: 'short' })}</T>
              </View>
              <View style={styles.dayBody}>
                {list.map((e, k) => (
                  <View key={e.id} style={styles.item}>
                    <View style={styles.rail}>
                      <View style={[styles.node, { backgroundColor: KIND[e.kind].color, borderColor: theme.backgroundElement }]} />
                      {!(i === days.length - 1 && k === list.length - 1) && <View style={[styles.line, { backgroundColor: theme.line }]} />}
                    </View>
                    <View style={styles.itemBody}>
                      <Row><Meta>{[e.time, KIND[e.kind].label].filter(Boolean).join(' · ')}</Meta>{e.sensitive && <Pill icon="lock">Private</Pill>}</Row>
                      <T>{e.text}</T>
                      <EntryMeta entry={e} />
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** A month of the log. Each day shows what was written on it; press one to read it and add to it. */
export function Calendar({ entries, undated = 0, more, onMore }: { entries: Entry[]; /** How many came from a resume and so are on no day. */ undated?: number; /** Older entries are not loaded yet. */ more?: boolean; onMore?: () => void }) {
  const theme = useTheme();
  const narrow = useWindowDimensions().width < 720;
  const today = midnight();
  const [back, setBack] = useState(0);                       // months before this one
  const [picked, setPicked] = useState<string | null>(iso(today));
  const first = new Date(today.getFullYear(), today.getMonth() - back, 1);
  const lead = (first.getDay() + 6) % 7;                     // weeks start on Monday
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: count }, (_, i) => new Date(first.getFullYear(), first.getMonth(), i + 1))];
  while (cells.length % 7) cells.push(null);
  const byDay = new Map<string, Entry[]>();
  entries.forEach((e) => { const k = iso(dateOf(e.daysAgo)); byDay.set(k, [...(byDay.get(k) ?? []), e]); });
  const inMonth = cells.filter((c): c is Date => !!c).reduce((n, c) => n + (byDay.get(iso(c))?.length ?? 0), 0);
  const pickedList = picked ? byDay.get(picked) ?? [] : [];
  const pickedDate = picked ? new Date(`${picked}T00:00:00`) : null;
  const open = (d: Date) => { const k = iso(d); setPicked(picked === k ? null : k); if (picked !== k) track('calendar_day_opened'); };
  return (
    <>
      <Card>
        <Row style={styles.calHead}>
          <View style={styles.flex}><T size="lg" bold>{monthName(first)}</T><T size="xs" tone="soft">{inMonth} {inMonth === 1 ? 'entry' : 'entries'} this month</T></View>
          <Row gap={2} style={styles.nowrap}>
            {back !== 0 && <Button quiet onPress={() => { setBack(0); setPicked(iso(today)); }}>Today</Button>}
            <IconButton icon="chevron-left" label="The month before" onPress={() => setBack(back + 1)} />
            <IconButton icon="chevron-right" label="The month after" onPress={() => back > 0 && setBack(back - 1)} tone={back === 0 ? 'soft' : undefined} />
          </Row>
        </Row>
        <View style={styles.week}>{WEEK.map((w) => <View key={w} style={styles.weekCell}><T size="xs" tone="soft" mono>{narrow ? w[0] : w}</T></View>)}</View>
        <View style={styles.grid} accessibilityRole="grid">
          {cells.map((d, i) => {
            if (!d) return <View key={`x${i}`} style={styles.cellWrap}><View style={styles.blank} /></View>;
            const k = iso(d);
            const list = byDay.get(k) ?? [];
            const future = d.getTime() > today.getTime();
            const isToday = d.getTime() === today.getTime();
            const on = picked === k;
            const kinds = (Object.keys(KIND) as Kind[]).filter((x) => list.some((e) => e.kind === x));
            return (
              <View key={k} style={styles.cellWrap}>
                <Pressable disabled={future} onPress={() => open(d)} accessibilityRole="button" accessibilityState={{ selected: on, disabled: future }}
                  accessibilityLabel={`${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, ${list.length} ${list.length === 1 ? 'entry' : 'entries'}`}
                  style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.cell, narrow && styles.cellNarrow, { borderColor: on ? theme.text : isToday ? Brand.orange : theme.line, backgroundColor: on ? theme.backgroundSelected : hovered && !future ? theme.backgroundSelected : list.length ? theme.background : 'transparent' }, future && styles.future]}>
                  <Row style={styles.cellTop} gap={4}>
                    <T size="sm" bold={isToday || list.length > 0} style={isToday && styles.accent}>{d.getDate()}</T>
                    {!narrow && list.length > 0 && <T size="xs" tone="soft">{list.length}</T>}
                  </Row>
                  {narrow
                    ? <Row gap={3} style={styles.dots}>{kinds.map((x) => <View key={x} style={[styles.dot, { backgroundColor: KIND[x].color }]} />)}</Row>
                    : <View style={styles.lines}>
                        {list.slice(0, 2).map((e) => <View key={e.id} style={styles.cellLine}><View style={[styles.dot, { backgroundColor: KIND[e.kind].color }]} /><T size="xs" numberOfLines={1} style={styles.flex}>{e.text}</T></View>)}
                        {list.length > 2 && <T size="xs" tone="soft">and {list.length - 2} more</T>}
                      </View>}
                </Pressable>
              </View>
            );
          })}
        </View>
        <Row gap={Spacing.three}>
          {(Object.keys(KIND) as Kind[]).map((x) => <Row key={x} gap={5}><View style={[styles.dot, { backgroundColor: KIND[x].color }]} /><T size="xs" tone="soft">{KIND[x].label}</T></Row>)}
          {undated > 0 && <T size="xs" tone="soft">{undated} from your resume {undated === 1 ? 'has' : 'have'} no day and {undated === 1 ? 'is' : 'are'} in the list</T>}
          {more && onMore && <Pressable onPress={onMore} accessibilityRole="button" style={styles.older}><T size="xs" bold style={styles.accent}>Load older entries</T></Pressable>}
        </Row>
      </Card>
      {pickedDate && (
        <Card>
          <Row style={styles.calHead}>
            <View style={styles.flex}><T bold>{pickedDate.getTime() === today.getTime() ? 'Today' : pickedDate.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</T><T size="xs" tone="soft">{pickedList.length === 0 ? 'Nothing written on this day.' : `${pickedList.length} ${pickedList.length === 1 ? 'entry' : 'entries'}`}</T></View>
            <IconButton icon="x" label="Close this day" onPress={() => setPicked(null)} />
          </Row>
          {pickedList.length > 0 && <View>{pickedList.map((e, i) => <EntryRow key={e.id} entry={e} last={i === pickedList.length - 1} />)}</View>}
        </Card>
      )}
      {pickedDate && picked && <Composer key={picked} day={picked === iso(today) ? undefined : picked} />}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  nowrap: { flexWrap: 'nowrap' },
  accent: { color: Brand.orange },
  timeline: { gap: 0 },
  month: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingBottom: Spacing.two + 4 },
  monthGap: { paddingTop: Spacing.three },
  rule: { flex: 1, height: 1 },
  day: { flexDirection: 'row', gap: Spacing.two + 4 },
  date: { width: 52, alignItems: 'flex-end' },
  dateNarrow: { width: 38 },
  dayBody: { flex: 1, minWidth: 0 },
  item: { flexDirection: 'row', gap: Spacing.two + 4 },
  rail: { alignItems: 'center', width: 14, paddingTop: 5 },
  node: { width: 12, height: 12, borderRadius: 6 },
  line: { flex: 1, width: 2, marginTop: 3, borderRadius: 1 },
  itemBody: { flex: 1, minWidth: 0, gap: 5, paddingBottom: Spacing.three + 2 },
  calHead: { justifyContent: 'space-between', flexWrap: 'nowrap', gap: Spacing.two },
  week: { flexDirection: 'row' },
  weekCell: { width: `${100 / 7}%`, paddingHorizontal: 5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 },
  cellWrap: { width: `${100 / 7}%`, padding: 3 },
  cell: { borderWidth: 1, borderRadius: 10, padding: 7, minHeight: 92, gap: 4 },
  cellNarrow: { minHeight: 46, padding: 5, alignItems: 'center', gap: 3 },
  blank: { minHeight: 1 },
  future: { opacity: 0.35 },
  cellTop: { justifyContent: 'space-between', flexWrap: 'nowrap' },
  lines: { gap: 3 },
  cellLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dots: { justifyContent: 'center', flexWrap: 'nowrap', minHeight: 7 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  older: { marginLeft: 'auto' },
});
