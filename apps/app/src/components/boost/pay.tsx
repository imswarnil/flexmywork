// Paying for a place on the board: the amount, what it means in plain words before any money is asked for, and what we know
// after the payment page. The page where one pays is made on our server; here nothing is ever taken as paid.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { leave } from '@/components/billing/parts';
import { Button, Card, Check, Done, Field, Label, Outside, Pill, Progress, Row, Segmented, T, Tick, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { RULES, boost, countsAs, inCents, inCurrency, paidNow, utcDay, wrongAmount, type Currency, type Listing, type Till, type useBoostCheck } from '@/data/boost';
import { lineOf } from '@/data/use-load';
import { config } from '@/lib/config';
import type { Return } from '@/lib/pay-return';

const MONEY = { 'US dollars': 'USD', Rupees: 'INR' } as const;
export function PayCard({ listing: l, till, action }: { listing: Listing; till: Till | null; /** For a guest: the way to sign in. */ action?: ReactNode }) {
  const [currency, setCurrency] = useState<Currency>('USD'), [text, setText] = useState(String(RULES.USD.steps[0])), [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const wrong = wrongAmount(text, currency), shown = wrong ? '' : inCents(countsAs(+text, currency)), open = !!till?.open, already = paidNow(till, l.id);
  const pay = async () => {
    if (wrong) { setProblem(wrong); return; }
    if (!agreed) { setProblem('Tick the box first.'); return; }
    setBusy(true); setProblem(null);
    try { leave(await boost(l.id, +text, currency)); } catch (e) { setProblem(lineOf(e)); setBusy(false); }
  };
  if (!open || !l.shown) return (
    <Card>
      <Row style={styles.head}><Label>Boost it</Label>{till?.mode === 'test' && <Pill dot={Brand.sun}>Test mode</Pill>}</Row>
      <T size="sm" tone="soft">{open ? 'Once the project is on the board, you can pay to place it higher for a week.' : till?.message ?? 'Boosting is not open yet.'} {open ? '' : 'Listing a project is free and works without it.'}</T>
      {action}
    </Card>
  );
  return (
    <Card>
      <Row style={styles.head}><Label>Boost it</Label>{till?.mode === 'test' && <Pill dot={Brand.sun}>Test mode</Pill>}</Row>
      <T size="sm" tone="soft">One payment, for this week, which ends on {utcDay(Date.parse(till!.ends) - 1000)} at midnight UTC.</T>
      <Segmented options={Object.keys(MONEY) as (keyof typeof MONEY)[]} value={currency === 'USD' ? 'US dollars' : 'Rupees'} onChange={(v) => { setCurrency(MONEY[v]); setText(String(RULES[MONEY[v]].steps[0])); }} />
      <Row gap={6}>{RULES[currency].steps.map((n) => <Pill key={n} selected={text === String(n)} onPress={() => setText(String(n))}>{inCurrency(n, currency)}</Pill>)}</Row>
      <Field label={`Your amount, in ${currency === 'USD' ? 'US dollars' : 'rupees'}`} value={text} onChangeText={(v) => setText(v.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" hint={`A whole number from ${inCurrency(RULES[currency].min, currency)} to ${inCurrency(RULES[currency].max, currency)}. Tax comes on top.`} />
      <View style={styles.told}>
        <T size="sm">{shown ? `Everyone will see ${inCents(countsAs(+text, currency) + already)} next to your project.` : wrong}{shown && already ? ` That is ${shown} on top of what you paid this week.` : ''}</T>
        {currency === 'INR' && <T size="xs" tone="soft">₹{RULES.rate} count as US$1. The payment page turns the amount into rupees at its own rate, so the sum there can differ a little.</T>}
      </View>
      <Tick on={agreed} onChange={setAgreed} label="I agree to how a boost works"><T size="sm">I know that the amount is public, that it buys a place on the board and not visitors or users, that others can pay more, and that a boost that was shown is not paid back.</T></Tick>
      {problem && <Warn>{problem}</Warn>}
      <Row><Button icon="external-link" disabled={busy} onPress={pay}>{busy ? 'Opening the payment page.' : `Pay ${wrong ? '' : inCurrency(+text, currency)}`}</Button></Row>
      <T size="xs" tone="soft">Dodo Payments takes the payment for us and sends you the receipt.</T>
    </Card>
  );
}

export function Rules() {
  return (
    <Card>
      <Label>How the board works</Label>
      {['Listing is free. We look at each project first.', 'The most paid this week stands first. On the same sum, who paid first.', 'More than one boost in a week adds up.', 'On Monday, 00:00 UTC, everyone starts at zero again.', 'Number 1 is promoted on our homepage, in the blog and in the app.', 'A boost has nothing to do with your plan.'].map((x) => <Check key={x} done>{x}</Check>)}
      <Outside href={`${config.site}/leaderboard`}>All the rules</Outside>
    </Card>
  );
}

/** Shown when a person comes back from the payment page. It says what we know, and never more. */
export function BoostBack({ from, check: { state, paid, again } }: { from: Return; check: ReturnType<typeof useBoostCheck> }) {
  if (from === 'cancelled') return <Card><T bold>You left the payment page.</T><T size="sm" tone="soft">Nothing was paid. You can come back to it whenever you like.</T></Card>;
  if (state === 'paid') return <Done>{paid ? `Your payment is confirmed. ${inCents(paid.counted)} for ${paid.name} counts on the board this week. The board shows it within two minutes.` : 'Your payment is confirmed.'}</Done>;
  if (state === 'failed') return <Warn>The payment did not go through, so nothing has changed on the board. You can try again, with another card if you like.</Warn>;
  return (
    <Card>
      <T bold accessibilityLiveRegion="polite">{state === 'waiting' ? 'Checking your payment.' : 'We have not heard back yet.'}</T>
      {state === 'waiting' && <Progress value={0.5} color={Brand.sun} />}
      <T size="sm" tone="soft">{state === 'waiting' ? 'We are asking the payment service. This takes a few seconds. You can also leave this page: the boost starts by itself.' : 'Some banks take longer. The boost starts by itself as soon as the payment is confirmed, so there is no need to pay again.'}</T>
      {state === 'slow' && <Row><Button quiet icon="refresh-cw" onPress={again}>Look again</Button><Outside href={`${config.site}/contact`}>Write to us</Outside></Row>}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { justifyContent: 'space-between', gap: Spacing.three },
  told: { gap: 2 },
});
