// What a listing brought: seen, pressed, paid. Numbers only. Nobody can see from them who looked.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DayBars } from '@/components/bars';
import { day } from '@/components/billing/parts';
import { Card, Divider, Label, Notice, Outside, Pill, Row, Segmented, Stat, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { inCents, inCurrency, utcDay, type Boost, type Listing, type Stats } from '@/data/boost';

const DAY = 86400000, COUNTS = { Seen: (d: Stats['days'][number]) => d.board + d.app, Pressed: (d: Stats['days'][number]) => d.click } as const;
type What = keyof typeof COUNTS;
const n = (x: number) => x.toLocaleString('en-GB');

export function Numbers({ listing: l, stats, boosts }: { listing: Listing; stats: Stats; boosts: Boost[] }) {
  const [what, setWhat] = useState<What>('Seen'), [span, setSpan] = useState<'14 days' | '30 days'>('14 days');
  const { total: t } = stats, seen = t.board + t.app, spent = boosts.reduce((a, b) => a + b.counted, 0), length = span === '14 days' ? 14 : 30;
  const [end] = useState(() => Date.now());
  const by = new Map(stats.days.map((d) => [d.day, d]));
  const bars = Array.from({ length }, (_, i) => { const at = new Date(end - (length - 1 - i) * DAY), id = at.toISOString().slice(0, 10), d = by.get(id) ?? { day: id, board: 0, app: 0, click: 0, maker: 0 };
    const words = (o: Intl.DateTimeFormatOptions) => at.toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });
    return { id, short: words({ day: 'numeric', month: 'short' }), long: words({ weekday: 'long', day: 'numeric', month: 'long' }), value: COUNTS[what](d), also: what === 'Seen' ? [{ name: 'On the website', value: d.board }, { name: 'In the app', value: d.app }] : [{ name: 'Your page', value: d.maker }] }; });
  return (
    <>
      <Row gap={Spacing.three} style={styles.stats}>
        <Stat icon="eye" label="Seen" value={n(seen)} note={`${n(t.board)} website, ${n(t.app)} app`} />
        <Stat icon="mouse-pointer" label="Link pressed" value={n(t.click)} note={seen ? `${((t.click / seen) * 100).toFixed(1)}% of times seen` : 'not seen yet'} />
        <Stat icon="user" label="Your page" value={n(t.maker)} note={l.handle ? 'opened from the card' : 'not linked on the card'} />
        <Stat icon="credit-card" label="Paid in all" value={inCents(spent)} note={spent && t.click ? `${inCents(Math.round(spent / t.click))} for each press` : 'counted in US dollars'} />
      </Row>
      <Card>
        <Row style={styles.between}><Label>By the day</Label><Row><Segmented compact options={['Seen', 'Pressed'] as const} value={what} onChange={setWhat} /><Segmented compact options={['14 days', '30 days'] as const} value={span} onChange={setSpan} /></Row></Row>
        <DayBars bars={bars} name={what} first="Day" />
        <T size="xs" tone="soft">One visitor counts once a day, on the website and in the app. Days are in UTC. Known robots do not count, and neither does your own look in the app. Your own look at the website does. These are numbers: we do not know who looked, and cannot tell you.</T>
      </Card>
    </>
  );
}

const STATE: Record<Boost['state'], [string, string]> = { paid: ['Paid', Brand.teal], 'part-refunded': ['Partly paid back', Brand.sun], refunded: ['Paid back', Brand.sun], disputed: ['Disputed', Brand.orange], failed: ['Did not go through', Brand.orange], processing: ['Waits for the bank', Brand.sun] };
export function Boosts({ boosts, week }: { boosts: Boost[]; week: string }) {
  return (
    <Card>
      <Label>Your boosts</Label>
      {boosts.length === 0 && <T size="sm" tone="soft">None yet. What you pay is listed here, with its receipt.</T>}
      {boosts.map((b, i) => (
        <View key={b.id} style={styles.boost}>
          {i > 0 && <Divider />}
          <Row style={styles.between}><T bold>{inCurrency(b.amount, b.currency)}</T><Row gap={6}>{b.test && <Pill>Test card</Pill>}<Pill dot={STATE[b.state][1]}>{STATE[b.state][0]}</Pill></Row></Row>
          <T size="sm" tone="soft">{day(b.at)}. {b.state === 'failed' ? 'Nothing was paid.' : b.state === 'processing' ? 'It counts once it is confirmed.' : `${inCents(b.counted)} ${b.week === week ? 'counts this week' : `counted in the week from ${utcDay(b.week)}`}.`}</T>
          {b.receipt && <Outside href={b.receipt}>Receipt</Outside>}
        </View>
      ))}
    </Card>
  );
}
export const NumbersWait = ({ error, onRetry }: { error: string | null; onRetry: () => void }) => <Notice loading={!error} shape="stats" error={error} onRetry={onRetry}>Loading the numbers.</Notice>;

const styles = StyleSheet.create({
  stats: { alignItems: 'stretch' },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  boost: { gap: 6 },
});
