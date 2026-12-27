// Jobs: the openings that fit you, the ones you are going for, and the companies you follow. One page, one way to add.
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AddJob, type Way } from '@/components/jobs/add';
import { Applications } from '@/components/jobs/applications';
import { Companies } from '@/components/jobs/companies';
import { Openings } from '@/components/jobs/openings';
import { Button, Done, Notice, Screen, Segmented, useView } from '@/components/ui';
import { useJobs } from '@/data/jobs';
import { useMore, type Watch } from '@/data/more';
import type { Job } from '@/data/live';
import { useStore } from '@/data/store';
import { useLoad } from '@/data/use-load';

const VIEWS = ['Openings', 'Applications', 'Companies'] as const;

export default function Jobs() {
  const jobsApi = useJobs(), more = useMore(), { profile } = useStore();
  const params = useLocalSearchParams<{ job?: string; add?: string }>();
  const [view, setView] = useView(VIEWS);
  const watches = useLoad(() => more.watches()), jobs = useLoad(() => jobsApi.list()), fits = useLoad(() => jobsApi.fits());
  const [adding, setAdding] = useState<Way | null>(params.add === 'link' ? 'By link' : params.add === 'company' ? 'Follow a company' : null);
  const [open, setOpen] = useState(params.job ?? '');
  const [said, setSaid] = useState('');
  const role = profile.targetRole || profile.headline || '';
  const list = watches.data?.watches ?? [], all = jobs.data ?? [];
  const icons = Object.fromEntries(list.filter((w) => w.icon).map((w) => [w.company.toLowerCase(), w.icon as string]));

  const putWatch = (w: Watch) => watches.setData({ watches: list.some((x) => x.id === w.id) ? list.map((x) => (x.id === w.id ? w : x)) : [w, ...list], checksLeft: watches.data?.checksLeft ?? 0 });
  const putJob = (job: Job) => {
    const old = all.find((j) => j.id === job.id);
    jobs.setData(old ? all.map((j) => (j.id === job.id ? { ...job, hasText: job.hasText || (old.hasText && job.text === undefined) } : j)) : [job, ...all]);
    if (!old || job.text !== undefined) fits.reload();
  };
  const loading = (watches.loading && !watches.data) || (jobs.loading && !jobs.data), error = (!watches.data && watches.error) || (!jobs.data && jobs.error);
  return (
    <Screen title="Jobs" lede="Openings that fit what you do, and every job you are going for." action={<Button icon="plus" onPress={() => setAdding(view === 'Applications' ? 'By link' : 'Follow a company')}>Add</Button>}>
      <Segmented options={VIEWS} value={view} onChange={(v) => { setView(v); setSaid(''); }} />
      {said !== '' && <Done>{said}</Done>}
      {loading ? <Notice loading>Opening your jobs.</Notice> : error ? <Notice error={error} onRetry={() => { watches.reload(); jobs.reload(); }} /> : <>
        {view === 'Openings' && <Openings watches={list} jobs={all} onFollow={() => setAdding('Follow a company')} onSaved={(job, note) => { putJob(job); setSaid(`${job.title} is in your applications.${note ? ` ${note}` : ''}`); }} />}
        {view === 'Applications' && <Applications jobs={all} fits={fits.data ?? []} icons={icons} open={open} setOpen={setOpen} onChange={putJob} onRemoved={(id) => jobs.setData(all.filter((j) => j.id !== id))} onAdd={() => setAdding('By link')} />}
        {view === 'Companies' && <Companies watches={list} checksLeft={watches.data?.checksLeft ?? 0} role={role} onChange={putWatch} onRemoved={(id) => watches.setData({ watches: list.filter((w) => w.id !== id), checksLeft: watches.data?.checksLeft ?? 0 })} onFollow={() => setAdding('Follow a company')} onOpenings={() => setView('Openings')} />}
      </>}
      {adding && <AddJob way={adding} role={role} onClose={() => setAdding(null)}
        onWatch={(w, line) => { putWatch(w); setAdding(null); setView(w.findings.length ? 'Openings' : 'Companies'); setSaid(line); }}
        onJob={(job) => { putJob(job); setAdding(null); setView('Applications'); setOpen(job.id); }} />}
    </Screen>
  );
}
