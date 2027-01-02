// The three plans side by side, and moving between them. Somebody without a subscription goes to the payment
// page. Somebody with one sees first what the change means (what is paid today, or the day it starts), and
// only then says yes. Going to the free plan is cancelling, which is done on the payment service's page.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { NAME, ORDER, PRICE, YEARLY_SAVES, amount, change, checkout, lookAt, money, type Billing, type Limit, type Look, type PaidId, type Period, type PlanId, type Shop } from '@/data/billing';
import { lineOf } from '@/data/use-load';
import { config } from '@/lib/config';

import { Button, Card, Check, Outside, Pill, Row, Segmented, T, Warn, useWide } from '../ui';
import { TestMark, day, leave, limitShown } from './parts';

const WAYS = ['Monthly', 'Yearly'] as const;
const FOR: Record<PlanId, string> = { free: 'The whole work log, for as long as you like.', plus: 'For keeping a few resumes and roles going.', pro: 'For when you are looking, or always ready to.' };

/** What a change means, in the words the person says yes to. */
const means = (l: Look, now: PlanId) => (l.now
  ? `You pay ${l.amount === undefined || !l.currency ? 'the difference' : money(l.amount, l.currency)} today, with what is left of ${NAME[now]} taken off, and a new ${l.period === 'yearly' ? 'year' : 'month'} starts now.`
  : `Nothing is paid today. You keep what you have until ${l.at ? day(l.at) : 'the paid time ends'}, and then ${NAME[l.plan]} starts. What you made stays, also when it is more than ${NAME[l.plan]} holds. You only cannot add to it. Chats with your log are the exception: the oldest ones over the limit go 30 days later, and the list shows the day.`);

function One({ id, billing: b, period, can, live, running, onChanged }: { id: PlanId; billing: Billing; period: Period; can: boolean; live: boolean; running: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [look, setLook] = useState<Look | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const mine = b.plan === id && (id === 'free' || !running || b.period === period), up = ORDER.indexOf(id) > ORDER.indexOf(b.plan);
  const run = async (work: () => Promise<void>) => { setBusy(true); setProblem(null); try { await work(); } catch (e) { setProblem(lineOf(e)); } setBusy(false); };
  const pick = (paid: PaidId) => run(async () => { if (running) setLook(await lookAt(paid, period)); else leave(await checkout(paid, period)); });
  const yes = (paid: PaidId) => run(async () => { await change(paid, period); setLook(null); onChanged(); });
  const word = !running ? `Get ${NAME[id]}` : b.plan === id ? `Pay by the ${period === 'yearly' ? 'year' : 'month'}` : up ? `Move up to ${NAME[id]}` : `Move down to ${NAME[id]}`;
  const line = (l: Limit) => `${l.what}: ${amount(l[id], l.bytes)}${l.id === 'credits' && !b.creditsOpen ? ' (for later)' : ''}`;
  // A plan that was given needs nothing smaller beside it to buy.
  const offer = id !== 'free' && !mine && can && (running || up);
  return (
    <Card style={[styles.plan, mine && styles.mine]}>
      <Row style={styles.between}><T size="xl" bold>{NAME[id]}</T>{mine ? <Pill dot={Brand.teal}>Your plan</Pill> : id !== 'free' && !can && <Pill dot={Brand.sun}>Opens soon</Pill>}</Row>
      <T size="sm" tone="soft">{FOR[id]}</T>
      <View>
        <Row gap={6} style={styles.price}><T size="xxl" bold>{id === 'free' ? '$0' : PRICE[id][period].big}</T>{id !== 'free' && <T tone="soft">a month</T>}</Row>
        <T size="xs" tone="soft">{id === 'free' ? 'No card needed.' : PRICE[id][period].note}</T>
      </View>
      {b.limits.filter((l) => l[id] > 0 && limitShown(l.id)).map((l) => <Check key={l.id} done>{line(l)}</Check>)}
      {offer && !look && <Button quiet={!up} onPress={() => pick(id)} disabled={busy} iconAfter="arrow-right">{busy ? 'One moment.' : word}</Button>}
      {offer && look && look.period === period && <>
        <T size="sm">{means(look, b.plan)}</T>
        <Row><Button onPress={() => yes(id)} disabled={busy}>{busy ? 'Changing.' : look.now ? 'Pay and change' : 'Change on that day'}</Button><Button quiet onPress={() => setLook(null)} disabled={busy}>Not now</Button></Row>
      </>}
      {id === 'free' && live && running && b.renews && <T size="sm" tone="soft">To come back to Free, cancel under Manage. You keep {NAME[b.plan]} until the paid time ends.</T>}
      {problem && <Warn>{problem}</Warn>}
    </Card>
  );
}

export function Plans({ billing: b, shop, live, onChanged, action }: { billing: Billing; shop: Shop | null; live: boolean; onChanged: () => void; action?: ReactNode }) {
  const wide = useWide();
  const [way, setWay] = useState<(typeof WAYS)[number]>(b.period === 'monthly' ? 'Monthly' : 'Yearly');
  const period: Period = way === 'Yearly' ? 'yearly' : 'monthly', running = b.by === 'dodo' && b.renews;
  const can = (id: PlanId) => !!shop?.open && shop.sold.some((s) => s.plan === id && s.period === period);
  const open = can('plus') || can('pro');
  return (
    <View style={styles.all}>
      <Row style={styles.between}>
        <Row><T size="lg" bold>The three plans</T><TestMark shop={open ? shop : null} /></Row>
        <Row><Segmented options={WAYS} value={way} onChange={setWay} /><T size="xs" tone="soft">Yearly saves {YEARLY_SAVES}%</T></Row>
      </Row>
      <View style={[styles.grid, wide && styles.gridWide]}>
        {ORDER.map((id) => <View key={id} style={wide && styles.cell}><One key={period} id={id} billing={b} period={period} can={can(id)} live={live} running={running} onChanged={onChanged} /></View>)}
      </View>
      <T size="xs" tone="soft">{open
        ? `${shop?.mode === 'test' ? 'This is a test: use a test card, no real money is taken. ' : ''}You pay on a page of Dodo Payments, the seller of record. We never see your card. It renews until you cancel.`
        : live ? 'Plus and Pro open soon. Nobody can buy them yet.' : 'You are looking around as a guest, so there is nothing to buy or cancel here.'}</T>
      {action && <Row>{action}</Row>}
      <Row gap={Spacing.three}><Outside href={`${config.site}/pricing`}>Questions about paying</Outside><Outside href={`${config.site}/terms`}>Terms</Outside></Row>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: Spacing.three },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  grid: { gap: Spacing.three },
  gridWide: { flexDirection: 'row', alignItems: 'stretch' },
  cell: { flex: 1 },
  plan: { flexGrow: 1, gap: Spacing.three },
  mine: { borderColor: Brand.teal, borderWidth: 1.5 },
  price: { alignItems: 'baseline' },
});
