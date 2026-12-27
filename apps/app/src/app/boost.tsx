// Listing and boost: put a project on the public board, see what it brought, and pay to place it higher for a week.
// ?project=<id> picks the project. The payment page sends people back here with ?back=, which proves nothing (lib/pay-return.ts).
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { ListingForm } from '@/components/boost/form';
import { Boosts, Numbers, NumbersWait } from '@/components/boost/numbers';
import { BoostBack, PayCard, Rules } from '@/components/boost/pay';
import { StateCard } from '@/components/boost/state';
import { projectOptions } from '@/components/marks';
import { Select } from '@/components/picker';
import { Button, Card, Notice, Row, Screen, Split, T } from '@/components/ui';
import { paidNow, useBoostCheck, useListings, useStats, useTill } from '@/data/boost';
import { useWorkData } from '@/data/next';
import { config } from '@/lib/config';
import { payReturn } from '@/lib/pay-return';
import { useSession } from '@/lib/session';

const useReturn = payReturn('/boost');

export default function BoostPage() {
  const router = useRouter();
  const { project: asked } = useLocalSearchParams<{ project?: string }>();
  const { guest, leaveGuest } = useSession();
  const back = useReturn(), work = useWorkData(), list = useListings();
  const till = useTill(list.live ? '' : work.projects[0]?.name ?? '');
  const check = useBoostCheck(list.live && back === 'checkout', () => { list.reload(); till.reload(); });
  const [editing, setEditing] = useState(false);
  // The one in the address, else the one just paid for, else the first on the board.
  const open = work.projects.filter((p) => !work.companies.find((c) => c.id === p.companyId)?.confidential);
  const listed = list.listings.find((l) => l.project === asked) ?? (asked ? undefined : list.listings.find((l) => l.id === check.paid?.card) ?? list.listings.find((l) => l.shown) ?? list.listings[0]);
  const project = work.projects.find((p) => p.id === (asked ?? listed?.project)) ?? (!asked && !listed && open.length === 1 ? open[0] : undefined);
  const stats = useStats(listed);
  const pick = (id: string) => { setEditing(false); router.setParams({ project: id || undefined }); };
  const checking = list.live && back === 'checkout' && (check.state === 'waiting' || check.state === 'slow');
  const failed = list.error ?? work.failed;
  const lede = 'Put a project where others can find it, and see what comes of it.';
  if (config.self) return <Screen title="Listing and boost" lede={lede}><Notice icon="layers" title="Only in the hosted version.">The public project board belongs to flexmywork.com. A copy you run yourself has none.</Notice></Screen>;
  return (
    <Screen title="Listing and boost" lede={lede} action={project && <Button quiet icon="arrow-left" onPress={() => router.navigate({ pathname: '/projects', params: { project: project.id } })}>The project</Button>}>
      {list.live && back && <BoostBack from={back} check={check} />}
      {failed ? <Notice error={failed} onRetry={() => { list.reload(); work.reload?.(); }} />
        : list.loading || work.loading ? <Notice loading shape="page">Loading your listings.</Notice>
        : !list.on ? <Notice icon="layers" title="The project board is not open yet.">Once it is, you can list your projects here.</Notice>
        : !open.length ? <Notice icon="layers" title="No project to list yet." action={<Button icon="plus" onPress={() => router.navigate({ pathname: '/projects', params: { add: '1' } })}>Add a project</Button>}>Add one first. A project at a company you marked confidential cannot be listed.</Notice>
        : (
          <Split side={<>
            {listed && listed.state !== 'off' && !checking && <PayCard key={listed.id} listing={listed} till={till.data} action={guest ? <Row><Button onPress={leaveGuest}>Sign in</Button></Row> : undefined} />}
            <Rules />
          </>}>
            {(open.length > 1 || !project) && <Card><Select label="Project" value={project?.id ?? ''} options={projectOptions(open, work.companies)} onChange={pick} />{!project && <T size="sm" tone="soft">Pick the project you want to list.</T>}</Card>}
            {project && (!listed || editing
              ? <ListingForm key={`${project.id} ${listed?.sentAt ?? ''}`} project={project} listing={listed} onSave={async (d) => { await list.save(d); setEditing(false); }} onCancel={listed ? () => setEditing(false) : undefined} />
              : <StateCard key={listed.id} listing={listed} paid={paidNow(till.data, listed.id)} live={list.live} onEdit={() => setEditing(true)} onOff={() => list.takeOff(project.id)} />)}
            {listed && (stats.data && !stats.loading ? <Numbers listing={listed} stats={stats.data} boosts={(till.data?.boosts ?? []).filter((b) => b.card === listed.id)} /> : <NumbersWait error={stats.error} onRetry={stats.reload} />)}
            {listed && till.data && <Boosts boosts={till.data.boosts.filter((b) => b.card === listed.id)} week={till.data.week} />}
          </Split>
        )}
    </Screen>
  );
}
