// What every page about jobs shares: the saved jobs, how they fit, the companies followed and the alerts, each read when a page wants it,
// and the windows that open from any of them (adding a job, applying, the application details).
import { useState } from 'react';
import { View } from 'react-native';

import { ApplyDetails } from '@/components/apply/details';
import { ApplySheet } from '@/components/apply/sheet';
import { CompanyWindow } from '@/components/dream/add';
import { Sheet } from '@/components/popover';
import { Done, Notice } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAlerts, type Alert } from '@/data/alerts';
import { suggested, useApplying } from '@/data/apply';
import { useJobs } from '@/data/jobs';
import type { Job } from '@/data/live';
import { useMore, type Watch } from '@/data/more';
import { useStore } from '@/data/store';
import { useLoad } from '@/data/use-load';
import { useSession } from '@/lib/session';

import { AddJob, type Way } from './add';

const panel = { gap: Spacing.three, padding: Spacing.three + 4 };
/** Puts one in the list, in its place or first. */
const put = <R extends { id: string }>(all: R[], one: R) => (all.some((x) => x.id === one.id) ? all.map((x) => (x.id === one.id ? one : x)) : [one, ...all]);

/** What is being added: a job, one of two ways, or a company. */
export type Adding = Way | 'Company';
export function useBoard({ adding: start = null, link = '' }: { adding?: Adding | null; /** From the browser extension: filled in, not read yet. */ link?: string } = {}) {
  const jobsApi = useJobs(), more = useMore(), alertsApi = useAlerts(), { profile } = useStore();
  const w = useLoad(() => more.watches()), j = useLoad(() => jobsApi.list()), f = useLoad(() => jobsApi.fits()), a = useLoad(() => alertsApi.list().catch(() => ({ alerts: [] as Alert[], most: 1 })));
  const [adding, setAdding] = useState<Adding | null>(start), [applying, setApplying] = useState(''), [details, setDetails] = useState(false), [said, setSaid] = useState('');
  const watches = w.data?.watches ?? [], jobs = j.data ?? [], alerts = a.data?.alerts ?? [], checksLeft = w.data?.checksLeft ?? 0, most = a.data?.most ?? 1;
  const putJob = (job: Job) => {
    const old = jobs.find((x) => x.id === job.id);
    j.setData(put(jobs, old ? { ...job, hasText: job.hasText || (old.hasText && job.text === undefined) } : job));
    if (!old || job.text !== undefined) f.reload();
  };
  return {
    watches, jobs, alerts, most, fits: f.data ?? [], checksLeft, role: profile.targetRole || profile.headline || '', link,
    icons: Object.fromEntries(watches.filter((x) => x.icon).map((x) => [x.company.toLowerCase(), x.icon as string])),
    loading: (w.loading && !w.data) || (j.loading && !j.data) || (a.loading && !a.data), error: (!w.data && w.error) || (!j.data && j.error) || null,
    reload: () => { w.reload(); j.reload(); a.reload(); },
    putJob, dropJob: (id: string) => j.setData(jobs.filter((x) => x.id !== id)),
    putWatch: (one: Watch) => w.setData({ watches: put(watches, one), checksLeft }), dropWatch: (id: string) => w.setData({ watches: watches.filter((x) => x.id !== id), checksLeft }),
    putAlert: (one: Alert) => a.setData({ alerts: put(alerts, one), most }), dropAlert: (id: string) => a.setData({ alerts: alerts.filter((x) => x.id !== id), most }),
    /** An opening that was just saved. */
    onSaved: (job: Job, note = '') => { putJob(job); setSaid(`${job.title} is in your applications.${note ? ` ${note}` : ''}`); },
    said, setSaid, adding, setAdding, applying, apply: (id: string) => { setSaid(''); setApplying(id); }, details, setDetails,
  };
}
export type Board = ReturnType<typeof useBoard>;

/** The details on their own, without a job. */
function DetailsSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const api = useApplying(), { profile } = useStore(), email = useSession().user?.email ?? '';
  const { data, loading, error, reload } = useLoad(async () => ({ apply: await api.read() }));
  return <Sheet open onClose={onClose} title="Your application details" icon="user" width={920}><View style={panel}>{data ? <ApplyDetails start={data.apply ?? suggested(profile, email)} fresh={!data.apply} onSaved={onSaved} onCancel={onClose} /> : <Notice loading={loading} error={error} onRetry={reload}>Opening your details.</Notice>}</View></Sheet>;
}

/** What was just done, in a line. */
export const Said = ({ board: b }: { board: Board }) => (b.said ? <Done>{b.said}</Done> : null);

/** The windows. `onWatch` and `onJob` say where to go after something was added. */
export function JobWindows({ board: b, onWatch, onJob }: { board: Board; onWatch?: (w: Watch) => void; onJob?: (job: Job) => void }) {
  const target = b.jobs.find((x) => x.id === b.applying), waiting = b.jobs.filter((x) => x.status === 'saved' && x.id !== b.applying);
  return (
    <>
      {target && <ApplySheet key={target.id} job={target} next={waiting[0]} onChange={b.putJob} onNext={(x) => b.apply(x.id)} onClose={() => b.apply('')} />}
      {b.details && <DetailsSheet onClose={() => b.setDetails(false)} onSaved={() => { b.setDetails(false); b.setSaid('Your application details are saved.'); }} />}
      {b.adding === 'Company' && <CompanyWindow role={b.role} jobs={b.jobs} watches={b.watches} onClose={() => b.setAdding(null)} onOpen={(one) => { b.setAdding(null); onWatch?.(one); }}
        onSaved={(one, line) => { b.putWatch(one); b.setAdding(null); onWatch?.(one); b.setSaid(line); }} />}
      {b.adding && b.adding !== 'Company' && <AddJob way={b.adding} link={b.link} onClose={() => b.setAdding(null)}
        onJob={(job) => { b.putJob(job); b.setAdding(null); b.setSaid(`${job.title} is in your applications.`); onJob?.(job); }} />}
    </>
  );
}
