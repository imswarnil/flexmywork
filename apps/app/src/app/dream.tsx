// Dream companies: the places a person wants to work at, what opens there, and a plan to be ready for one job. `?company=` opens one,
// `?plan=` a plan, and `?make=1` with a `job` or a `company` makes a new one.
import { useLocalSearchParams, useRouter } from 'expo-router';

import { DreamCompany } from '@/components/dream/company';
import { DreamList, plansOf } from '@/components/dream/list';
import { MakePlan } from '@/components/dream/make';
import { JobWindows, Said, useBoard } from '@/components/jobs/board';
import { PlanView } from '@/components/plan/view';
import { Button, Notice, Row, Screen } from '@/components/ui';
import { isPlan, usePlans } from '@/data/journey';
import type { Job } from '@/data/live';
import { useLoad } from '@/data/use-load';

export default function Dream() {
  const router = useRouter(), at = useLocalSearchParams<{ company?: string; plan?: string; make?: string; job?: string; add?: string }>();
  const b = useBoard({ adding: at.add ? 'Follow a company' : null }), plansApi = usePlans(), p = useLoad(() => plansApi.list());
  const plans = (p.data?.goals ?? []).filter((g) => isPlan(g) && g.status !== 'dropped'), watch = b.watches.find((w) => w.id === at.company), job = b.jobs.find((j) => j.id === at.job), plan = plans.find((g) => g.id === at.plan);
  // Each place has its own address, so the browser's Back goes back one.
  const go = (to: { company?: string; plan?: string; make?: string; job?: string }) => { b.setSaid(''); router.navigate({ pathname: '/dream', params: to }); };
  const openJob = (id: string) => router.navigate({ pathname: '/jobs', params: { job: id } });
  const make = (one?: Job) => go(one ? { make: '1', job: one.id } : { make: '1', company: watch?.id });
  const back = at.plan || at.make ? () => (watch && at.make ? go({ company: watch.id }) : go({})) : () => go({});
  const inside = !!(at.company || at.plan || at.make), lost = inside && !b.loading && !p.loading && !(at.plan ? plan : at.make ? job ?? watch : watch);
  return (
    <Screen title="Dream companies" lede="Where you want to work, what opens there, and what to learn to get in." action={inside ? <Button quiet icon="arrow-left" onPress={back}>Back</Button> : <Button icon="plus" onPress={() => b.setAdding('Follow a company')}>Add a company</Button>}>
      <Said board={b} />
      {b.loading || (p.loading && !p.data) ? <Notice loading shape="cards">Opening your companies.</Notice> : b.error ? <Notice error={b.error} onRetry={b.reload} />
        : lost ? <Notice icon="search" title="That is no longer here."><Row><Button quiet onPress={() => go({})}>All dream companies</Button></Row></Notice>
        : plan ? <PlanView key={plan.id} goal={plan} missing={p.data?.missing ?? []} onChanged={p.reload} onRemoved={() => { p.reload(); go({}); }} />
        : at.make && (job || watch) ? <MakePlan key={job?.id ?? watch!.id} job={job} watch={job ? undefined : watch} onDone={(id) => { p.reload(); go({ plan: id }); }} onCancel={back} onJob={openJob} />
        : watch ? <DreamCompany key={watch.id} watch={watch} board={b} plans={plansOf(watch, plans, b.jobs)} onPlan={(id) => go({ plan: id })} onMake={make} onJob={openJob} onGone={() => { b.dropWatch(watch.id); go({}); }} />
        : <DreamList watches={b.watches} plans={plans} jobs={b.jobs} role={b.role} onOpen={(id) => go({ company: id })} onPlan={(id) => go({ plan: id })} onAdd={() => b.setAdding('Follow a company')} />}
      <JobWindows board={b} onWatch={(w) => go({ company: w.id })} onJob={(j) => openJob(j.id)} />
    </Screen>
  );
}
