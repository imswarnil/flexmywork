// Job alerts: a role and a country, looked for again each day the app is opened (services/app/src/alerts.mjs). A signed-in person's come from
// the API; a guest has one that is made up, in memory.
import { useMemo } from 'react';

import { api } from '@/lib/api';
import { useLive } from '@/lib/session';

import { useJobs, type Found, type Jobs } from './jobs';
import type { Job } from './live';
import { LOG_SKILLS, OPENINGS } from './sample';

export type AlertFinding = Omit<Found, 'text'> & { /** The day it was first there, like 2027-01-02. */ firstSeen: string };
export type Alert = { id: string; titles: string[]; country: string; findings: AlertFinding[]; lastChecked: string; createdAt: string; updatedAt: string };
export interface Alerts {
  /** `most` is how many this person may keep. */
  list(): Promise<{ alerts: Alert[]; most: number }>;
  save(a: { id?: string; titles: string[]; country: string }): Promise<Alert>;
  remove(id: string): Promise<void>;
  /** Saves one of its openings to the applications, with the text of the posting. */
  take(a: Alert, f: AlertFinding): Promise<Job>;
  refresh(): Promise<{ read: number; fresh: number }>;
}
const liveAlerts: Alerts = {
  list: async () => { const out = await api.get<{ alerts?: Alert[]; most?: number }>('/alerts'); return { alerts: out.alerts ?? [], most: out.most ?? 1 }; },
  save: async (a) => (await api.post<{ alert: Alert }>('/alert', a)).alert,
  remove: async (id) => { await api.post('/alert-remove', { id }); },
  take: async (a, f) => (await api.post<{ job: Job }>('/alert-save', { id: a.id, url: f.url })).job,
  refresh: () => api.post<{ read: number; fresh: number }>('/alert-refresh', {}),
};

const dayAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
const made = (titles: string[]): AlertFinding[] => OPENINGS.filter((o) => titles.some((t) => t.toLowerCase().split(/\W+/).some((w) => w.length > 4 && o.title.toLowerCase().includes(w)))).slice(2).concat(OPENINGS.slice(-1))
  .filter((o, i, all) => all.indexOf(o) === i)
  .map((o) => ({ title: o.title, company: o.company, place: o.place, url: `https://jobs.example.com/${o.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, from: 'Sample list', posted: dayAgo(o.posted).slice(0, 10), score: 70, matched: ['engineer'],
    have: o.asks.filter((a) => LOG_SKILLS[a]), missing: o.asks.filter((a) => !LOG_SKILLS[a]), firstSeen: dayAgo(o.posted).slice(0, 10) }));
let sample: Alert[] | null = null, n = 0;
export const resetSampleAlerts = () => { sample = null; };
function guest(jobs: Jobs): Alerts {
  const all = () => (sample ??= [{ id: 'a0', titles: ['Backend Engineer', 'Platform Engineer'], country: 'Portugal', findings: made(['Backend Engineer']), lastChecked: dayAgo(0), createdAt: dayAgo(12), updatedAt: dayAgo(0) }]);
  return {
    list: async () => ({ alerts: all(), most: 3 }),
    save: async (a) => {
      const old = all().find((x) => x.id === a.id), now = new Date().toISOString();
      const one: Alert = { id: old?.id ?? `a${++n}`, titles: a.titles, country: a.country, findings: made(a.titles), lastChecked: now, createdAt: old?.createdAt ?? now, updatedAt: now };
      sample = old ? all().map((x) => (x.id === one.id ? one : x)) : [one, ...all()];
      return one;
    },
    remove: async (id) => { sample = all().filter((a) => a.id !== id); },
    take: (_a, f) => jobs.save({ title: f.title, company: f.company, place: f.place, url: f.url, requirements: [...f.have, ...f.missing] }),
    refresh: async () => ({ read: 0, fresh: 0 }),
  };
}
export function useAlerts(): Alerts {
  const isLive = useLive(), jobs = useJobs();
  return useMemo(() => (isLive ? liveAlerts : guest(jobs)), [isLive, jobs]);
}
