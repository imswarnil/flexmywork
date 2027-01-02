// "Planning a switch?": beside the companies, the four things that get a person from this job to the next one, ticked from what is saved.
import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { Go } from '@/components/go-row';
import { Button, Panel } from '@/components/ui';
import type { Company } from '@/data/live';
import { useJobs } from '@/data/jobs';
import { useMore } from '@/data/more';
import { lasted } from '@/data/project';
import { useStore } from '@/data/store';
import { useLoad } from '@/data/use-load';

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
export function PlanningSwitch({ now }: { /** Where the person works now. */ now?: Company }) {
  const router = useRouter(), { profile } = useStore(), more = useMore(), jobsApi = useJobs();
  const { data } = useLoad(async () => { const [w, jobs] = await Promise.all([more.watches(), jobsApi.list()]); return { watches: w.watches, jobs }; });
  const watches = data?.watches ?? [], jobs = data?.jobs ?? [], fits = watches.reduce((sum, w) => sum + w.findings.filter((f) => f.match).length, 0), sent = jobs.filter((j) => j.resumeId).length;
  const time = now ? lasted({ start: now.start, end: '', status: '' }) : '';
  return (
    <Panel icon="shuffle" title="Planning a switch?" note={now && time ? `${time} at ${now.name} so far.` : 'Four small things, in any order.'}>
      <View>
        <Go icon="flag" done={!!profile.targetRole} title={profile.targetRole || 'Say the role you want'} note={profile.targetRole ? 'The role you want next' : 'Openings and ideas are matched to it.'} onPress={() => router.navigate({ pathname: '/you', params: { view: 'account', field: 'targetRole' } })} />
        <Go icon="star" done={watches.length > 0} title={watches.length ? n(watches.length, 'dream company', 'dream companies') : 'Name a dream company'} note={watches.length ? (fits ? `${n(fits, 'opening fits', 'openings fit')} you` : 'Nothing that fits just now') : 'We read its openings for you.'} onPress={() => router.navigate('/dream')} />
        <Go icon="bookmark" done={jobs.length > 0} title={jobs.length ? `${n(jobs.length, 'job')} saved` : 'Save a job you would take'} note={jobs.length ? 'In your applications' : 'It shows what to work on.'} onPress={() => router.navigate(jobs.length ? '/jobs' : '/discover')} />
        <Go icon="scissors" done={sent > 0} title={sent ? `${n(sent, 'job has', 'jobs have')} a resume` : 'Tailor a resume to it'} note="From your own log, for one job" onPress={() => router.navigate('/tailor')} />
      </View>
      <Button icon="arrow-right" onPress={() => router.navigate('/next')}>Open Next job</Button>
    </Panel>
  );
}
