// Jobs: the openings that fit you, the ones you are going for, and the companies you follow. One page, one way to add.
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ApplyDetails } from '@/components/apply/details';
import { ApplySheet } from '@/components/apply/sheet';
import { AddJob, type Way } from '@/components/jobs/add';
import { Applications } from '@/components/jobs/applications';
import { Companies } from '@/components/jobs/companies';
import { FindJobs } from '@/components/jobs/find';
import { Openings } from '@/components/jobs/openings';
import { Sheet } from '@/components/popover';
import { Button, Done, Notice, Screen, Segmented, useView } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { suggested, useApplying } from '@/data/apply';
import { useJobs } from '@/data/jobs';
import { useMore, type Watch } from '@/data/more';
import type { Job } from '@/data/live';
import { useStore } from '@/data/store';
import { useLoad } from '@/data/use-load';
import { useSession } from '@/lib/session';

const panel = { gap: Spacing.three, padding: Spacing.three + 4 };
/** The details on their own, without a job. */
function DetailsSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const api = useApplying(), { profile } = useStore(), email = useSession().user?.email ?? '';
  const { data, loading, error, reload } = useLoad(async () => ({ apply: await api.read() }));
  return <Sheet open onClose={onClose} title="Your application details" icon="user" width={620}><View style={panel}>{data ? <ApplyDetails start={data.apply ?? suggested(profile, email)} fresh={!data.apply} onSaved={onSaved} onCancel={onClose} /> : <Notice loading={loading} error={error} onRetry={reload}>Opening your details.</Notice>}</View></Sheet>;
}

const VIEWS = ['Openings', 'Find', 'Applications', 'Companies'] as const;

/** The address of a page the person wants to save, from our browser extension. It is only filled in: they press to have it read. */
function linkGiven() {
  try {
    const link = new URLSearchParams(location.hash.slice(1)).get('link') ?? '';
    if (link) history.replaceState(history.state, '', location.pathname + location.search);
    return /^https:\/\/[^\s]{4,1500}$/.test(link) ? link : '';
  } catch { return ''; }
}

export default function Jobs() {
  const jobsApi = useJobs(), more = useMore(), { profile } = useStore();
  const params = useLocalSearchParams<{ job?: string; add?: string }>();
  const [view, setView] = useView(VIEWS);
  const watches = useLoad(() => more.watches()), jobs = useLoad(() => jobsApi.list()), fits = useLoad(() => jobsApi.fits());
  const [adding, setAdding] = useState<Way | null>(params.add === 'link' ? 'By link' : params.add === 'company' ? 'Follow a company' : null);
  const [given] = useState(linkGiven);
  const [open, setOpen] = useState(params.job ?? '');
  const [said, setSaid] = useState('');
  const [applying, setApplying] = useState('');
  const [details, setDetails] = useState(false);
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
  const target = all.find((j) => j.id === applying), waiting = all.filter((j) => j.status === 'saved' && j.id !== applying);
  return (
    <Screen title="Jobs" lede="Openings that fit what you do, and every job you are going for." action={<Button icon="plus" onPress={() => setAdding(view === 'Applications' ? 'By link' : 'Follow a company')}>Add</Button>}>
      <Segmented options={VIEWS} value={view} onChange={(v) => { setView(v); setSaid(''); }} />
      {said !== '' && <Done>{said}</Done>}
      {loading ? <Notice loading>Opening your jobs.</Notice> : error ? <Notice error={error} onRetry={() => { watches.reload(); jobs.reload(); }} /> : <>
        {view === 'Openings' && <Openings watches={list} jobs={all} onApply={(job) => { setSaid(''); setApplying(job.id); }} onFollow={() => setAdding('Follow a company')} onSaved={(job, note) => { putJob(job); setSaid(`${job.title} is in your applications.${note ? ` ${note}` : ''}`); }} />}
        {view === 'Find' && <FindJobs role={profile.targetRole || ''} home={profile.place || ''} jobs={all} onApply={(job) => { setSaid(''); setApplying(job.id); }} onSaved={(job, note) => { putJob(job); setSaid(`${job.title} is in your applications.${note ? ` ${note}` : ''}`); }} />}
        {view === 'Applications' && <Applications jobs={all} fits={fits.data ?? []} icons={icons} open={open} setOpen={setOpen} onApply={setApplying} onDetails={() => setDetails(true)} onChange={putJob} onRemoved={(id) => jobs.setData(all.filter((j) => j.id !== id))} onAdd={() => setAdding('By link')} />}
        {view === 'Companies' && <Companies watches={list} checksLeft={watches.data?.checksLeft ?? 0} role={role} onChange={putWatch} onRemoved={(id) => watches.setData({ watches: list.filter((w) => w.id !== id), checksLeft: watches.data?.checksLeft ?? 0 })} onFollow={() => setAdding('Follow a company')} onOpenings={() => setView('Openings')} />}
      </>}
      {target && <ApplySheet key={target.id} job={target} next={waiting[0]} onChange={putJob} onNext={(j) => setApplying(j.id)} onClose={() => setApplying('')} />}
      {details && <DetailsSheet onClose={() => setDetails(false)} onSaved={() => { setDetails(false); setSaid('Your application details are saved.'); }} />}
      {adding && <AddJob way={adding} link={given} role={role} onClose={() => setAdding(null)}
        onWatch={(w, line) => { putWatch(w); setAdding(null); setView(w.findings.length ? 'Openings' : 'Companies'); setSaid(line); }}
        onJob={(job) => { putJob(job); setAdding(null); setView('Applications'); setOpen(job.id); }} />}
    </Screen>
  );
}
