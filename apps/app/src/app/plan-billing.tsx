// Plan and billing: the plan you are on, what you have used of it, what Pro has, and the way to pay or cancel.
// Not to be mixed up with "Your plan", which is the learning plan at /roadmap. The payment page sends
// people back here with ?back=checkout or ?back=cancelled; that opens the wait below, and proves nothing.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { AlwaysYours, Back, GetPro, PlanNow, Used } from '@/components/billing/parts';
import { Button, Notice, Screen, Split } from '@/components/ui';
import { useBilling, useConfirm } from '@/data/billing';
import { useSession } from '@/lib/session';

type From = 'checkout' | 'cancelled';
/** The payment page adds an email address and ids to the address. They are taken out as this file loads, before
 *  anything can read or count the address, and only the word we put there ourselves (`back`) is kept. */
let from: From | null = null;
function takeAdded() {
  if (Platform.OS !== 'web' || typeof location === 'undefined' || !location.pathname.startsWith('/plan-billing') || !location.search) return;
  const said = new URLSearchParams(location.search).get('back');
  if (said === 'checkout' || said === 'cancelled') from = said;
  history.replaceState(history.state, '', location.pathname);
}
takeAdded();

export default function PlanBilling() {
  const router = useRouter();
  const { guest, leaveGuest } = useSession();
  const { live, data, error, reload } = useBilling();
  const [back] = useState(from);
  useEffect(() => {
    from = null;   // told once: opening the page again later is not coming back from paying
    // The router may have read the address first and write its own copy back, so look again once it has drawn.
    if (back) router.replace('/plan-billing');
    const timers = [0, 300, 1200].map((ms) => setTimeout(takeAdded, ms));
    return () => timers.forEach(clearTimeout);
  }, [back, router]);
  const confirm = useConfirm(live && back === 'checkout', reload);
  // While a payment is being looked for, there is no second button to pay with.
  const checking = live && back === 'checkout' && (confirm.state === 'waiting' || confirm.state === 'slow');
  const pro = data?.billing.plan === 'pro';
  return (
    <Screen title="Plan and billing" lede="What you have, what you use, and what Pro adds.">
      {live && back && <Back from={back} confirm={confirm} />}
      {!data ? <Notice loading={!error} error={error} onRetry={reload}>Loading your plan.</Notice> : (
        <Split side={<>{!pro && !checking && <GetPro billing={data.billing} shop={data.shop} live={live} action={guest ? <Button onPress={leaveGuest}>Sign in</Button> : undefined} />}<AlwaysYours /></>}>
          <PlanNow billing={data.billing} shop={data.shop} checking={checking} />
          <Used billing={data.billing} />
        </Split>
      )}
    </Screen>
  );
}
