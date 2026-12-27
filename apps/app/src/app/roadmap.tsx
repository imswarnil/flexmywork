// Plan: from where you are to the role you want, by a day you choose. Set it up once, then it tells you what to do now and
// counts most of it by itself. More than one can be kept; goals written by hand are still on their own page.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Setup } from '@/components/plan/setup';
import { PlanView } from '@/components/plan/view';
import { Drop, MenuItem } from '@/components/popover';
import { Button, Notice, Row, Screen } from '@/components/ui';
import { isPlan, usePlans } from '@/data/journey';
import { useStore } from '@/data/store';
import { useLoad } from '@/data/use-load';

const LEDE = 'From where you are to the role you want, by a day you choose. It tells you what to do now, and counts what you have done.';

export default function Plan() {
  const plans = usePlans(), router = useRouter(), { profile } = useStore();
  const params = useLocalSearchParams<{ plan?: string }>();
  const { data, loading, error, reload } = useLoad(() => plans.list());
  const [setup, setSetup] = useState(false);
  if (loading && !data) return <Screen title="Plan" lede={LEDE}><Notice loading shape="page">Opening your plan.</Notice></Screen>;
  if (!data) return <Screen title="Plan" lede={LEDE}><Notice error={error ?? 'Something went wrong. Try again.'} onRetry={reload} /></Screen>;
  const mine = data.goals.filter(isPlan), other = data.goals.filter((g) => !isPlan(g));
  const one = mine.find((g) => g.id === params.plan) ?? mine[0], making = setup || !one;
  const others = other.length > 0 && <Button quiet icon="flag" onPress={() => router.navigate('/goals')}>{`Your own goals (${other.length})`}</Button>;
  return (
    <Screen title="Plan" lede={LEDE} action={making ? (others || undefined) : (
      <Row>
        {others}
        {mine.length > 1 && <Drop icon="map" hint="Which plan" width={320} label={one.title.slice(0, 36)} menu={(close) => mine.map((g) => <MenuItem key={g.id} selected={g.id === one.id} onPress={() => { close(); router.setParams({ plan: g.id }); }}>{g.title}</MenuItem>)} />}
        <Button quiet icon="plus" onPress={() => setSetup(true)}>New plan</Button>
      </Row>
    )}>
      {making
        ? <Setup missing={data.missing} role={profile.targetRole ?? ''} onCancel={one ? () => setSetup(false) : undefined} onDone={(id) => { setSetup(false); router.setParams({ plan: id }); reload(); }} />
        : <PlanView key={one.id} goal={one} missing={data.missing} onChanged={reload} onRemoved={() => { router.setParams({ plan: undefined }); reload(); }} />}
    </Screen>
  );
}
