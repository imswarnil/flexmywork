// Discover: jobs for you. What fits out of everything we look at, a search by role, and the alerts that keep looking.
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Go } from '@/components/go-row';
import { AlertForm, Alerts } from '@/components/jobs/alerts';
import { JobWindows, Said, useBoard } from '@/components/jobs/board';
import { FindJobs } from '@/components/jobs/find';
import { Openings, useOpenings } from '@/components/jobs/openings';
import { Spot } from '@/components/tour';
import { Button, Card, Notice, Panel, Screen, Segmented, Split, T, useView } from '@/components/ui';
import type { Job } from '@/data/live';
import { oneRole, roleIdeas } from '@/data/role-ideas';
import { useStore } from '@/data/store';
import { useWork } from '@/data/work';

const VIEWS = ['For you', 'Search', 'Alerts'] as const;
const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export default function Discover() {
  const router = useRouter(), { profile } = useStore(), { companies, skills } = useWork();
  const [view, setView] = useView(VIEWS), b = useBoard(), all = useOpenings(b.watches, b.alerts);
  const home = profile.place ?? '', role = oneRole(profile.targetRole || companies.find((c) => c.role && !c.end)?.role || '');
  const ideas = roleIdeas({ target: profile.targetRole, held: [...companies].sort((x, y) => (y.start || '').localeCompare(x.start || '')).map((c) => c.role), skills: skills.filter((s) => !s.wantToLearn).map((s) => s.name) });
  const plan = (job: Job) => router.navigate({ pathname: '/dream', params: { make: '1', job: job.id } });
  const listed = b.watches.reduce((sum, w) => sum + (w.listed ?? w.findings.length), 0), nothing = !b.alerts.length && !b.watches.length;
  return (
    <Screen title="Discover" lede="Jobs that fit what you do, looked for while you work." action={<Button quiet icon="link" onPress={() => b.setAdding('By link')}>Add by link</Button>}>
      <Segmented options={VIEWS} value={view} onChange={(v) => { setView(v); b.setSaid(''); }} />
      <Said board={b} />
      {b.loading ? <Notice loading shape="rows">Opening your jobs.</Notice> : b.error ? <Notice error={b.error} onRetry={b.reload} /> : <>
        {view === 'For you' && (nothing ? (
          <Card>
            <T size="xl" bold accessibilityRole="header">What are you looking for?</T>
            <T tone="soft">We look through the job lists now, hold each opening against your log, and go on looking every day you open the app.</T>
            <Spot name="discover"><AlertForm role={role} home={home} ideas={ideas} saveLabel="Find jobs for me" onSaved={(one) => b.putAlert(one)} /></Spot>
          </Card>
        ) : (
          <Split sideWidth={300} side={
            <Panel icon="search" title="Where we look" note="Everything here feeds this page.">
              <View>
                <Go icon="bell" title={b.alerts.length ? n(b.alerts.length, 'alert') : 'Set an alert'} note={b.alerts.length ? b.alerts.flatMap((a) => a.titles).slice(0, 3).join(', ') : 'A role, looked for every day'} onPress={() => setView('Alerts')} />
                <Go icon="star" title={b.watches.length ? n(b.watches.length, 'dream company', 'dream companies') : 'Add a dream company'} note={b.watches.length ? b.watches.slice(0, 3).map((w) => w.company).join(', ') : 'We read its openings for you'} onPress={() => router.navigate('/dream')} />
                <Go icon="flag" title={profile.targetRole || 'Say the role you want'} note={profile.targetRole ? 'The role you want' : 'Openings are matched to it'} onPress={() => router.navigate({ pathname: '/you', params: { view: 'account', field: 'targetRole' } })} />
              </View>
            </Panel>}>
            <Spot name="discover"><Openings all={all} jobs={b.jobs} looked={`We looked at ${listed ? `${listed} openings at your companies` : 'the job lists'}.`} onSaved={b.onSaved} onApply={b.apply} onPlan={plan} onSearch={() => setView('Search')} /></Spot>
          </Split>
        ))}
        {view === 'Search' && <FindJobs role={role} home={home} ideas={ideas} jobs={b.jobs} alerts={b.alerts} onAlert={b.putAlert} onSaved={b.onSaved} onApply={b.apply} onPlan={plan} />}
        {view === 'Alerts' && <Alerts alerts={b.alerts} most={b.most} role={role} home={home} ideas={ideas} onChange={b.putAlert} onRemoved={b.dropAlert} onSee={() => setView('For you')} />}
      </>}
      <JobWindows board={b} onJob={(job) => router.navigate({ pathname: '/jobs', params: { job: job.id } })} onWatch={(w) => router.navigate({ pathname: '/dream', params: { company: w.id } })} />
    </Screen>
  );
}
