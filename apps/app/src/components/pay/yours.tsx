// Your pay: the package now, and every change before it as steps.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { dateLabel } from '@/components/date-field';
import { Icon } from '@/components/icon';
import { IconButton } from '@/components/popover';
import { Button, Notice, Panel, Pill, Split, T } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { countryName, type Pay } from '@/data/pay';
import { fixedYear, money, saidPercent, stepsOf, yearly, type Step } from '@/data/pay-math';
import { useTheme } from '@/hooks/use-theme';

import { PayForm } from './form';
import { HIDDEN, Line, useMoney, useShown, type PayProps } from './parts';

const TALL = 130;
/** What the year was worth after each change. The list beside it says the same in words, so this is only for the eye. */
function Steps({ steps, currency, before: named }: { steps: Step[]; currency: string; before: boolean }) {
  const theme = useTheme(), [width, setWidth] = useState(0), [now] = useState(() => Date.now());
  const day = (d: string) => Date.parse(`${d}T00:00:00Z`), from = day(steps[0].since), last = steps[steps.length - 1], end = last.until ? day(last.until) : Math.max(now, day(last.since)), span = Math.max(1, end - from);
  const top = Math.max(...steps.map((s) => s.total)) || 1, x = (t: number) => ((t - from) / span) * width, y = (n: number) => (n / top) * (TALL - 26);
  return (
    <View aria-hidden>
    {named && <T size="xs" tone="soft">In {currency}</T>}
    <View style={styles.chart} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={[styles.floor, { backgroundColor: theme.edge }]} />
      {width > 0 && steps.map((s, i) => {
        const left = x(day(s.since)), right = steps[i + 1] ? x(day(steps[i + 1].since)) : width, before = steps[i - 1];
        return (
          <View key={s.id} style={StyleSheet.absoluteFill}>
            <View style={[styles.area, { left, width: Math.max(2, right - left), height: y(s.total) }]} />
            <View style={[styles.flat, { left, width: Math.max(2, right - left), bottom: y(s.total) - 2 }]} />
            {before && <View style={[styles.rise, { left: left - 1, bottom: Math.min(y(before.total), y(s.total)) - 2, height: Math.abs(y(s.total) - y(before.total)) + 2 }]} />}
            {(i === steps.length - 1 || right - left > 72) && <T size="xs" tone="soft" mono numberOfLines={1} style={[styles.amount, { bottom: y(s.total) + 3 }, right > width - 4 ? { right: 0 } : { left }]}>{money(s.total, currency, true)}</T>}
          </View>
        );
      })}
    </View>
    <View style={styles.years}><T size="xs" tone="soft">{dateLabel(steps[0].since.slice(0, 7))}</T><T size="xs" tone="soft">{last.until ? dateLabel(last.until.slice(0, 7)) : 'Now'}</T></View>
    </View>
  );
}

export function Yours({ page, store, changed, role }: PayProps & { role: string }) {
  const [open, setOpen] = useState<{ pay?: Pay; from?: Pay } | null>(null), shown = useShown(), say = useMoney(), theme = useTheme();
  const { pays } = page, now = pays[0];
  const sheet = open && <PayForm pay={open.pay} from={open.from} start={{ role }} store={store} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); changed(); }} />;
  if (!now) return <>
    <Notice flexa="idle" title="Add what you are paid" action={<Button icon="plus" onPress={() => setOpen({})}>Add your pay</Button>}>Only you can see it. Then you can compare it with published figures and set what you want next.</Notice>
    {sheet}
  </>;
  const kinds = [...new Set(pays.map((p) => p.currency))], sets = kinds.map((currency) => ({ currency, steps: stepsOf(pays, currency) })), rises = new Map(sets.flatMap((x) => x.steps.map((s) => [s.id, s.raise]))), drawn = sets.filter((x) => x.steps.length > 1);
  return (
    <>
      <Split side={
        <Panel icon="credit-card" title="Now" note={[now.role, now.company].filter(Boolean).join(', ') || undefined} action={<IconButton icon="edit-2" label="Change your pay now" onPress={() => setOpen({ pay: now })} />}>
          <View><T size="xl" bold mono>{say(yearly(now), now.currency)}</T><T size="sm" tone="soft">a year before tax, all parts</T></View>
          <View style={styles.lines}>
            <Line name="Fixed" value={say(fixedYear(now), now.currency)} note={now.per === 'month' && shown ? `${say(now.fixed, now.currency)} a month` : undefined} />
            <Line name="Bonus" value={say(now.bonus, now.currency)} />
            <Line name="Shares" value={say(now.stock, now.currency)} />
            <Line name="Other" value={say(now.other, now.currency)} />
          </View>
          <T size="sm" tone="soft">{[now.city, now.country && countryName(now.country), `since ${dateLabel(now.since)}`].filter(Boolean).join(', ')}</T>
          {!!now.note && <T size="sm">{shown ? now.note : 'Your note is hidden too.'}</T>}
        </Panel>
      }>
        <Panel icon="trending-up" title="Over the years" note="Whole package for a year, before tax" action={<Button quiet icon="plus" onPress={() => setOpen({ from: now })}>Add a change</Button>}>
          {drawn.length > 0 && (shown ? drawn.map((x) => <Steps key={x.currency} steps={x.steps} currency={x.currency} before={kinds.length > 1} />) : <View style={[styles.cover, { backgroundColor: theme.sunken }]}><Icon name="eye-off" size={16} tone="soft" /><T size="sm" tone="soft">Hidden with your amounts.</T></View>)}
          <View>
            {pays.map((p) => {
              const rise = rises.get(p.id);
              return (
                <Pressable key={p.id} onPress={() => setOpen({ pay: p })} accessibilityRole="button" accessibilityLabel={`Change the pay from ${dateLabel(p.since)}`}
                  style={({ hovered, pressed }: { pressed: boolean; hovered?: boolean }) => [styles.row, { borderColor: theme.line }, (hovered || pressed) && { backgroundColor: theme.hover }]}>
                  <View style={styles.words}><T size="sm" bold>{p.role || 'No role written'}</T><T size="sm" tone="soft">{[p.company, dateLabel(p.since)].filter(Boolean).join(', from ')}</T></View>
                  {typeof rise === 'number' && shown && <Pill>{saidPercent(rise)}</Pill>}
                  <T size="sm" bold mono>{shown ? money(yearly(p), p.currency) : HIDDEN}</T>
                </Pressable>
              );
            })}
          </View>
          {kinds.length > 1 && <T size="xs" tone="soft">Amounts stay in their own currency. We do not convert, so there is no rise between two of them.</T>}
        </Panel>
      </Split>
      {sheet}
    </>
  );
}
const styles = StyleSheet.create({
  lines: { gap: 4 },
  chart: { height: TALL, position: 'relative', overflow: 'hidden' },
  years: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  floor: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1 },
  area: { position: 'absolute', bottom: 0, backgroundColor: Brand.teal, opacity: 0.14 },
  flat: { position: 'absolute', height: 2, backgroundColor: Brand.teal },
  rise: { position: 'absolute', width: 2, backgroundColor: Brand.teal },
  amount: { position: 'absolute' },
  cover: { height: 72, borderRadius: Radius.control, flexDirection: 'row', gap: Spacing.two, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, paddingVertical: 10, paddingHorizontal: 6, borderTopWidth: 1 },
  words: { flex: 1, minWidth: 0 },
});
