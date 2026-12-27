// Pay: what you are paid, how it compares with published figures, what you want next, and how to ask for it.
// For the person alone: nothing here goes to a public page, a resume, a tool, a model or analytics. Data: `data/pay`.
import { useState } from 'react';

import { AskForIt } from '@/components/pay/ask';
import { HowItCompares } from '@/components/pay/compare';
import { Next } from '@/components/pay/next';
import { Shown } from '@/components/pay/parts';
import { Yours } from '@/components/pay/yours';
import { useKept } from '@/components/files/use-kept';
import { Button, Notice, Screen, Segmented, T, useView } from '@/components/ui';
import { usePay } from '@/data/pay';
import { useStore } from '@/data/store';
import { useLoad } from '@/data/use-load';

const TABS = ['Your pay', 'Compare', 'Next package', 'Ask for it'] as const;
const LEDE = 'What you are paid, how it compares, and what to ask for next. Only you can see this page.';

export default function PayScreen() {
  const store = usePay(), { profile } = useStore(), [turn, setTurn] = useState(0), { data, loading, error, reload } = useLoad(() => store.page(), String(turn));
  const [tab, setTab] = useView(TABS), [kept, setKept] = useKept('fmw-pay-amounts', ['hidden', 'shown'] as const, 'hidden'), shown = kept === 'shown';
  if (loading && !data) return <Screen title="Pay" lede={LEDE}><Notice loading shape="page">Opening your pay.</Notice></Screen>;
  if (!data) return <Screen title="Pay" lede={LEDE}><Notice error={error ?? 'Something went wrong. Try again.'} onRetry={reload} /></Screen>;
  const props = { page: data, store, changed: () => setTurn((n) => n + 1) };
  return (
    <Shown.Provider value={shown}>
      <Screen title="Pay" lede={LEDE} action={<Button quiet icon={shown ? 'eye-off' : 'eye'} onPress={() => setKept(shown ? 'hidden' : 'shown')}>{shown ? 'Hide amounts' : 'Show amounts'}</Button>}>
        <Segmented options={TABS} value={tab} onChange={setTab} />
        {tab === 'Your pay' ? <Yours {...props} role={profile.headline ?? ''} /> : tab === 'Compare' ? <HowItCompares {...props} onAdd={() => setTab('Your pay')} /> : tab === 'Next package' ? <Next {...props} /> : <AskForIt store={store} />}
        <T size="xs" tone="soft">This is information, not financial or legal advice.</T>
      </Screen>
    </Shown.Provider>
  );
}
