// The pieces of the Plan and billing page: the plan you are on, what you used, and what happens after the
// payment page. The plans to pick from are in plans.tsx.
import { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { isOpen } from '@/constants/tabs';
import { Brand, Spacing } from '@/constants/theme';
import { NAME, amount, portal, stay, type Billing, type Shop, type useConfirm } from '@/data/billing';
import { lineOf } from '@/data/use-load';
import { config } from '@/lib/config';

import { Button, Card, Check, Divider, Done, Label, Outside, Pill, Progress, Row, T, Warn } from '../ui';

export const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
export const leave = (url: string) => { if (Platform.OS === 'web') location.assign(url); else Linking.openURL(url).catch(() => {}); };

export function TestMark({ shop }: { shop: Shop | null }) {
  return shop?.mode === 'test' ? <Pill dot={Brand.sun} icon="tool">Test mode</Pill> : null;
}

/** What the state of the plan means, in a sentence. */
function meaning(b: Billing): string {
  const end = b.periodEnd ? day(b.periodEnd) : '', name = NAME[b.plan];
  if (b.plan !== 'free') {
    if (b.by === 'owner') return end ? `We gave you ${name}, until ${end}. There is nothing to pay.` : `We gave you ${name}. There is nothing to pay.`;
    if (b.state === 'late') return `Your last payment did not go through. You keep ${name} until ${b.until ? day(b.until) : 'we hear from your bank'}. Open Manage to check your card.`;
    if (!b.renews) return `Cancelled. You keep ${name} until ${end || 'the end of the time you paid for'}, and nothing more is charged.`;
    return `Paid ${b.period === 'yearly' ? 'by the year' : 'by the month'}.${end && !b.next ? ` Renews on ${end}.` : ''}`;
  }
  switch (b.state) {
    case 'cancelled': case 'expired': case 'ended': return 'Your paid plan has ended. Everything you made is still here, and you can open, change and export all of it.';
    case 'late': return 'We could not take the payment, so your paid plan has ended. Everything you made is still here. Open Manage to check your card.';
    case 'paused': return 'Your subscription is paused, so you are on the free plan. Open Manage to start it again.';
    case 'failed': return 'The last payment did not go through, so you are on the free plan. You can try again.';
    case 'refunded': return 'Your payment was given back, so you are on the free plan. Everything you made is still here.';
    case 'disputed': return 'The payment is disputed with your bank, so your paid plan is off for now. Write to us if that is a mistake.';
    default: return 'The whole work log, for as long as you like.';
  }
}

export function PlanNow({ billing: b, shop, checking, onChanged }: { billing: Billing; shop: Shop | null; checking: boolean; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const manage = async () => {
    setBusy(true); setProblem(null);
    try { leave(await portal()); } catch (e) { setProblem(lineOf(e)); setBusy(false); }
  };
  const keep = async () => {
    setBusy(true); setProblem(null);
    try { await stay(); onChanged(); } catch (e) { setProblem(lineOf(e)); }
    setBusy(false);
  };
  return (
    <Card>
      <Row style={styles.between}><Label>Your plan</Label><TestMark shop={shop} /></Row>
      <T size="xxl" bold>{NAME[b.plan]}</T>
      <T tone="soft">{checking && b.plan === 'free' ? 'Until your payment is confirmed.' : meaning(b)}</T>
      {b.next && <>
        <T size="sm">From {day(b.next.at || b.periodEnd)} you are on {NAME[b.next.plan]}, paid {b.next.period === 'yearly' ? 'by the year' : 'by the month'}. Until then nothing changes.</T>
        <Row><Button quiet icon="x" disabled={busy} onPress={keep}>Stay on {NAME[b.plan]}</Button></Row>
      </>}
      {b.canManage && <>
        <Row><Button quiet icon="external-link" disabled={busy} onPress={manage}>{busy ? 'Opening.' : 'Manage'}</Button></Row>
        <T size="xs" tone="soft">Opens a page of Dodo Payments, who take the payment for us. Cancel, change your card and find your receipts there.</T>
      </>}
      {problem && <Warn>{problem}</Warn>}
    </Card>
  );
}

/** Limits of parts that are held back: they are counted on the server, and shown once the part is open. */
const PART: Record<string, string> = { siteQuestions: '/website', chats: '/ask', chatMessages: '/ask', chatDays: '/ask' };
export const limitShown = (id: string) => !PART[id] || isOpen(PART[id]);

export function Used({ billing: b }: { billing: Billing }) {
  return (
    <Card>
      <Label>What you use</Label>
      {!b.limitsOn && <T size="sm" tone="soft">{b.creditsOpen ? 'Only credits count for now.' : 'These limits do not count yet.'} We will tell you before {b.creditsOpen ? 'the other limits' : 'they'} do.</T>}
      {b.limits.filter((l) => (l.id !== 'credits' || b.creditsOpen) && l.id !== 'chatDays' && limitShown(l.id)).map((l) => {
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
      <T size="sm" tone="soft">At a limit you cannot add one more, and that is all. What you have stays, and you can always open, change, export and remove it.{isOpen('/ask') ? ' Only chats with your log are different: a new one over the limit deletes the oldest, and an unused one goes after a while.' : ''}</T>
    </Card>
  );
}

export function AlwaysYours() {
  return (
    <Card>
      <Label>Yours on every plan</Label>
      {['Your whole work log, with no limit', isOpen('/ask') ? 'Search, and asking your own log' : 'Search in all of it', 'Export of everything, at any time', 'Deleting your account'].map((x) => <Check key={x} done>{x}</Check>)}
    </Card>
  );
}

/** Shown when a person comes back from the payment page. It says what we know, and never more. */
export function Back({ from, confirm: { state, again } }: { from: 'checkout' | 'cancelled'; confirm: ReturnType<typeof useConfirm> }) {
  if (from === 'cancelled') return <Card><T bold>You left the payment page.</T><T size="sm" tone="soft">Nothing was paid and nothing has changed. You can come back to it whenever you like.</T></Card>;
  if (state === 'paid') return <Done>Your payment is confirmed, and your plan has started. Thank you.</Done>;
  if (state === 'failed') return <Warn>The payment did not go through, so your plan has not changed. You can try again, with another card if you like.</Warn>;
  return (
    <Card>
      <T bold accessibilityLiveRegion="polite">{state === 'waiting' ? 'Checking your payment.' : 'We have not heard back yet.'}</T>
      {state === 'waiting' ? <Progress value={0.5} color={Brand.sun} /> : null}
      <T size="sm" tone="soft">{state === 'waiting' ? 'We are asking the payment service. This takes a few seconds. You can also leave this page: your plan starts by itself.'
        : 'Some banks take longer. Your plan starts by itself as soon as the payment is confirmed, so there is no need to pay again.'}</T>
      {state === 'slow' && <Row><Button quiet icon="refresh-cw" onPress={again}>Look again</Button><Outside href={`${config.site}/contact`}>Write to us</Outside></Row>}
    </Card>
  );
}

const styles = StyleSheet.create({
  between: { justifyContent: 'space-between', gap: Spacing.three },
  flex: { flex: 1 },
  use: { gap: 5 },
});
