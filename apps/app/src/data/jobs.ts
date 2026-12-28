// Saved jobs, for a signed-in person (the app API) and for a guest (made-up ones, in memory): the list, one with its text,
// saving, reading a link, and how each one fits the log.
import { useMemo } from 'react';

import { api, messageOf } from '@/lib/api';
import { useLive } from '@/lib/session';

import { live, type Job, type Page } from './live';
import { useMore } from './more';
import { LOG_SKILLS, OPENINGS } from './sample';

export type JobFit = { id: string; have: string[]; missing: string[]; /** Null when its text names no skill we know. */ percent: number | null };
export type JobDraft = Partial<Omit<Job, 'hasText' | 'createdAt' | 'updatedAt'>>;
/** An opening of a public job list. `from` names the list, and `url` leads there. */
export type Found = { title: string; company: string; place: string; url: string; from: string; posted: string; /** The posting itself, kept with the job when it is saved. */ text: string; score: number; matched: string[]; have: string[]; missing: string[] };
export type FoundList = { jobs: Found[]; read: { name: string; site: string; ok: boolean }[] };
export interface Jobs {
  list(): Promise<Job[]>;
  one(id: string): Promise<Job>;
  save(job: JobDraft): Promise<Job>;
  remove(id: string): Promise<void>;
  read(url: string): Promise<Page>;
  fits(): Promise<JobFit[]>;
  find(titles: string[], country: string): Promise<FoundList>;
}
const liveJobs: Jobs = { list: live.jobs, one: live.job, save: live.saveJob, remove: live.removeJob, read: live.readLink,
  fits: async () => (await api.get<{ fits?: JobFit[] }>('/jobs-fit')).fits ?? [],
  find: (titles, country) => api.post<FoundList>('/jobs-find', { titles, country }) };

const now = () => new Date().toISOString();
function makeSample(status: { id: string; status: string }[]): Jobs {
  let jobs: Job[] = OPENINGS.map((o, i) => ({ id: `o${i}`, title: o.title, company: o.company, place: o.place, url: '', requirements: o.asks, status: (status[i]?.status ?? 'saved') as Job['status'], notes: '', text: `We are looking for a ${o.title}.\n\n${o.asks.map((a) => `- ${a}`).join('\n')}`, hasText: true,
    createdAt: new Date(Date.now() - o.posted * 86400000).toISOString(), updatedAt: now() }));
  let n = 0;
  return {
    list: async () => jobs,
    one: async (id) => { const j = jobs.find((x) => x.id === id); if (!j) throw new Error('That job is no longer here.'); return j; },
    save: async (d) => {
      const old = jobs.find((j) => j.id === d.id);
      const one: Job = { ...(old ?? { id: `s${++n}`, title: '', company: '', place: '', url: '', requirements: [], status: 'saved', notes: '', hasText: false, createdAt: now(), updatedAt: now() }), ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)), updatedAt: now() } as Job;
      one.hasText = !!one.text;
      one.appliedAt = d.status === 'applied' ? old?.appliedAt || now() : d.status === 'saved' ? '' : old?.appliedAt ?? '';   // as the server does it
      jobs = old ? jobs.map((j) => (j.id === one.id ? one : j)) : [one, ...jobs];
      return one;
    },
    remove: async (id) => { jobs = jobs.filter((j) => j.id !== id); },
    read: async () => { throw new Error('A guest cannot read pages. Paste the text of the job instead.'); },
    find: async () => { throw new Error('Sign in to search the job lists.'); },
    fits: async () => jobs.map((j) => { const have = j.requirements.filter((r) => LOG_SKILLS[r]); return { id: j.id, have, missing: j.requirements.filter((r) => !LOG_SKILLS[r]), percent: j.requirements.length ? Math.round((have.length / j.requirements.length) * 100) : null }; }),
  };
}
let sample: Jobs | null = null;
export const resetSampleJobs = () => { sample = null; };
export function useJobs(): Jobs {
  const isLive = useLive(), more = useMore();
  return useMemo(() => {
    if (isLive) return liveJobs;
    // the same jobs Prepare shows a guest, made when first asked for
    const it = async () => (sample ??= makeSample(await more.prepJobs()));
    return { list: async () => (await it()).list(), one: async (id) => (await it()).one(id), save: async (d) => (await it()).save(d), remove: async (id) => (await it()).remove(id), read: async (u) => (await it()).read(u), find: async (t, c) => (await it()).find(t, c), fits: async () => (await it()).fits() };
  }, [isLive, more]);
}

/** Saves an opening as a job, with the posting's own text when its page can be read: that is what Prepare and the fit work from. */
export async function saveOpening(jobs: Jobs, o: { title: string; company: string; url: string; place?: string }): Promise<{ job: Job; note: string }> {
  let page: Page | null = null, note = '';
  if (o.url) try { page = await jobs.read(o.url); } catch (e) { note = e instanceof Error && e.name !== 'ApiError' ? '' : messageOf(e); }
  const job = await jobs.save({ title: o.title, company: o.company, url: o.url || undefined, place: page?.job?.place || o.place || undefined, text: page?.text || undefined, requirements: page?.job?.requirements });
  return { job, note };
}
