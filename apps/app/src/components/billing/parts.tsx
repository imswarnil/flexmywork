// The pieces of the Plan and billing page: the plan you are on, what you used, the way to Pro, and what
// happens after the payment page.
import { useState, type ReactNode } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { Brand, Spacing } from '@/constants/theme';
import { PRICE, YEARLY_SAVES, amount, checkout, portal, type useConfirm, type Billing, type Period, type Shop } from '@/data/billing';
import { lineOf } from '@/data/use-load';
import { config } from '@/lib/config';

import { Button, Card, Check, Divider, Done, Label, Outside, Pill, Progress, Row, Segmented, T, Warn } from '../ui';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const leave = (url: string) => { if (Platform.OS === 'web') location.assign(url); else Linking.openURL(url).catch(() => {}); };

export function TestMark({ shop }: { shop: Shop | null }) {
  return shop?.mode === 'test' ? <Pill dot={Brand.sun} icon="tool">Test mode</Pill> : null;
}

/** What the state of the plan means, in a sentence. */
function meaning(b: Billing): string {
  const end = b.periodEnd ? day(b.periodEnd) : '';
  if (b.plan === 'pro') {
    if (b.by === 'owner') return end ? `We gave you Pro, until ${end}. There is nothing to pay.` : 'We gave you Pro. There is nothing to pay.';
    if (b.state === 'late') return `Your last payment did not go through. You keep Pro until ${b.until ? day(b.until) : 'we hear from your bank'}. Open Manage to check your card.`;
    if (!b.renews) return `Cancelled. You keep Pro until ${end || 'the end of the time you paid for'}, and nothing more is charged.`;
    return `Paid ${b.period === 'yearly' ? 'by the year' : 'by the month'}.${end ? ` Renews on ${end}.` : ''}`;
  }
  switch (b.state) {
    case 'cancelled': case 'expired': case 'ended': return 'Your Pro plan has ended. Everything you made is still here, and you can open, change and export all of it.';
    case 'late': return 'We could not take the payment, so Pro has ended. Everything you made is still here. Open Manage to check your card.';
    case 'paused': return 'Your subscription is paused, so you are on the free plan. Open Manage to start it again.';
    case 'failed': return 'The last payment did not go through, so you are on the free plan. You can try again.';
    case 'refunded': return 'Your payment was given back, so you are on the free plan. Everything you made is still here.';
    case 'disputed': return 'The payment is disputed with your bank, so Pro is off for now. Write to us if that is a mistake.';
    default: return 'The whole work log, for as long as you like.';
  }
}

export function PlanNow({ billing: b, shop, checking }: { billing: Billing; shop: Shop | null; checking: boolean }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const manage = async () => {
    setBusy(true); setProblem(null);
    try { leave(await portal()); } catch (e) { setProblem(lineOf(e)); setBusy(false); }
  };
  return (
    <Card>
      <Row style={styles.between}><Label>Your plan</Label><TestMark shop={shop} /></Row>
      <T size="xxl" bold>{b.plan === 'pro' ? 'Pro' : 'Free'}</T>
      <T tone="soft">{checking && b.plan === 'free' ? 'Until your payment is confirmed.' : meaning(b)}</T>
      {b.canManage && <>
        <Row><Button quiet icon="external-link" disabled={busy} onPress={manage}>{busy ? 'Opening.' : 'Manage'}</Button></Row>
        <T size="xs" tone="soft">Opens a page of Dodo Payments, who take the payment for us. Cancel, change your card and find your receipts there.</T>
      </>}
      {problem && <Warn>{problem}</Warn>}
    </Card>
  );
}

export function Used({ billing: b }: { billing: Billing }) {
  return (
    <Card>
      <Label>What you use</Label>
      {!b.limitsOn && <T size="sm" tone="soft">These limits do not count yet. We will tell you before they do.</T>}
      {b.limits.map((l) => {
        const over = l.used >= l.max;
        return (
          <View key={l.id} style={styles.use}>
            <Row style={styles.between}>
              <T size="sm" style={styles.flex}>{l.what}</T>
              <T size="sm" bold>{amount(l.used, l.bytes)} of {amount(l.max, l.bytes)}</T>
            </Row>
            <Progress value={l.max ? l.used / l.max : 0} color={over ? Brand.orange : Brand.teal} />
          </View>
        );
      })}
      <Divider />
      <T size="sm" tone="soft">At a limit you cannot add one more, and that is all. What you have stays, and you can always open, change, export and remove it.</T>
    </Card>
  );
}

const NAMES = ['Monthly', 'Yearly'] as const;
export function GetPro({ billing: b, shop, live, action }: { billing: Billing; shop: Shop | null; live: boolean; action?: ReactNode }) {
  const [name, setName] = useState<(typeof NAMES)[number]>('Yearly');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const period: Period = name === 'Yearly' ? 'yearly' : 'monthly', price = PRICE[period];
  const can = !!shop?.open && shop.periods.includes(period);
  const buy = async () => {
    setBusy(true); setProblem(null);
    try { leave(await checkout(period)); } catch (e) { setProblem(lineOf(e)); setBusy(false); }
  };
  return (
    <Card style={styles.pro}>
      <Row style={styles.between}><T size="xl" bold>Pro</T>{can ? <TestMark shop={shop} /> : <Pill dot={Brand.sun}>Opens soon</Pill>}</Row>
      <T size="sm" tone="soft">For when you are looking, or always ready to.</T>
      <Segmented options={NAMES} value={name} onChange={setName} />
      <View>
        <Row gap={6} style={styles.price}><T size="xxl" bold>{price.big}</T><T tone="soft">a month</T></Row>
        <T size="xs" tone="soft">{price.note}{period === 'yearly' ? ` Saves ${YEARLY_SAVES}%.` : ''}</T>
      </View>
      {b.limits.map((l) => <Check key={l.id} done>{l.what}: {amount(l.pro, l.bytes)}</Check>)}
      {can ? <>
        <Button onPress={buy} disabled={busy} iconAfter="arrow-right">{busy ? 'Opening the payment page.' : 'Get Pro'}</Button>
        <T size="xs" tone="soft">{shop?.mode === 'test' ? 'This is a test: use a test card, no real money is taken. ' : ''}You pay on a page of Dodo Payments, the seller of record. We never see your card. It renews until you cancel.</T>
      </> : <T size="sm" tone="soft">{live ? 'Pro opens soon. Nobody can buy it yet.' : 'You are looking around as a guest, so there is nothing to buy or cancel here.'}</T>}
      {action}
      {problem && <Warn>{problem}</Warn>}
      <Row gap={Spacing.three}><Outside href={`${config.site}/pricing`}>Questions about paying</Outside><Outside href={`${config.site}/terms`}>Terms</Outside></Row>
    </Card>
  );
}

export function AlwaysYours() {
  return (
    <Card>
      <Label>Yours on every plan</Label>
      {['Your whole work log, with no limit', 'Search, and asking your own log', 'Export of everything, at any time', 'Deleting your account'].map((x) => <Check key={x} done>{x}</Check>)}
    </Card>
  );
}

/** Shown when a person comes back from the payment page. It says what we know, and never more. */
export function Back({ from, confirm: { state, again } }: { from: 'checkout' | 'cancelled'; confirm: ReturnType<typeof useConfirm> }) {
  if (from === 'cancelled') return <Card><T bold>You left the payment page.</T><T size="sm" tone="soft">Nothing was paid and nothing has changed. You can come back to it whenever you like.</T></Card>;
  if (state === 'pro') return <Done>Your payment is confirmed. You are on Pro. Thank you.</Done>;
  if (state === 'failed') return <Warn>The payment did not go through, so you are still on the free plan. You can try again, with another card if you like.</Warn>;
  return (
    <Card>
      <T bold accessibilityLiveRegion="polite">{state === 'waiting' ? 'Checking your payment.' : 'We have not heard back yet.'}</T>
      {state === 'waiting' ? <Progress value={0.5} color={Brand.sun} /> : null}
      <T size="sm" tone="soft">{state === 'waiting' ? 'We are asking the payment service. This takes a few seconds. You can also leave this page: Pro switches on by itself.'
        : 'Some banks take longer. Pro switches on by itself as soon as the payment is confirmed, so there is no need to pay again.'}</T>
      {state === 'slow' && <Row><Button quiet icon="refresh-cw" onPress={again}>Look again</Button><Outside href={`${config.site}/contact`}>Write to us</Outside></Row>}
    </Card>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.three },
  flex: { flex: 1 },
  use: { gap: 5 },
  price: { alignItems: 'baseline' },
  pro: { borderColor: Brand.orange, borderWidth: 1.5, gap: Spacing.three },
});
