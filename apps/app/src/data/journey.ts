// The plan to a job (services/app/API.md, `GET journeys` and `POST plan-draft`): a goal whose steps have a part, a day and, where
// we can count it, a measure. `usePlans()` gives a signed-in person's from the API, and a guest's from the made-up
// goals in memory, proposed by the very same rules (services/app/src/journey-steps.mjs).
import { useMemo } from 'react';

import { api } from '@/lib/api';
import { config } from '@/lib/config';
import { useLive } from '@/lib/session';

import { HOURS_A_SKILL, propose } from '../../../../services/app/src/journey-steps.mjs';
import { useJobs, type JobFit } from './jobs';
import type { Job } from './live';
import { useMore, type Watch } from './more';
import { useNext, type Goal, type GoalDraft, type GoalStep, type Measure, type Situation } from './next';

export const SITUATIONS: { id: Situation; name: string; line: string; icon: 'award' | 'shuffle' | 'life-buoy' | 'trending-up' | 'compass' | 'rotate-ccw' }[] = [
  { id: 'first-job', name: 'My first job', line: 'You are studying, or just finished.', icon: 'award' },
  { id: 'service-to-product', name: 'Service to product company', line: 'You do client work and want to build a product.', icon: 'shuffle' },
  { id: 'laid-off', name: 'I lost my job', line: 'You need the next one, calmly and soon.', icon: 'life-buoy' },
  { id: 'grow', name: 'The next level where I am', line: 'A promotion, or a bigger role.', icon: 'trending-up' },
  { id: 'change-field', name: 'A different kind of work', line: 'You want to do something new.', icon: 'compass' },
  { id: 'return', name: 'Back after a break', line: 'You were away and want to return.', icon: 'rotate-ccw' },
];
export type PlanStep = GoalStep & { /** How far a measured step is. */ now?: number };
export type PlanGoal = Omit<Goal, 'steps'> & { steps: PlanStep[] };
export type Asked = { name: string; where: string[] };
export type Draft = Required<Pick<Goal, 'title' | 'role' | 'hours' | 'target' | 'phases' | 'skills'>> & { situation: Situation; steps: { text: string; note?: string; phase: number; due: string; measure?: Measure }[] };
export type Basis = { entries: number; jobs: number; openings: number; missing: Asked[]; have: Asked[]; later: string[]; hoursASkill: number };
export type Ask = { situation: Situation; role: string; target: string; hours: number; learn: string[]; /** For `job`: the saved job, or the company followed, it is made for. */ jobId?: string; watchId?: string };

export interface Plans {
  list(): Promise<{ goals: PlanGoal[]; missing: Asked[] }>;
  draft(ask: Ask): Promise<{ draft: Draft; basis: Basis }>;
  save(g: GoalDraft): Promise<Goal>;
  tick(id: string, stepId: string, done: boolean): Promise<Goal>;
  remove(id: string): Promise<void>;
}

/** A guest's plan for one made-up job or company, as the server makes it (services/app/src/journey.mjs). */
function forJob(ask: Ask, jobs: Job[], fits: JobFit[], watches: Watch[]) {
  const job = jobs.find((j) => j.id === ask.jobId), watch = watches.find((w) => w.id === ask.watchId), found = (watch?.findings ?? []).filter((f) => f.match);
  const where = (list: string[], label: string) => list.map((name) => ({ name, where: [label] })), fit = fits.find((f) => f.id === job?.id);
  const label = job ? `${job.title}, ${job.company}` : watch?.company ?? '', once = (list: string[]) => [...new Set(list)];
  const missing = where(once(fit?.missing ?? found.flatMap((f) => f.missing ?? [])), label), have = where(once(fit?.have ?? found.flatMap((f) => f.have ?? [])), label);
  const role = ask.role || job?.title || watch?.titles[0] || '';
  const { draft, learn } = propose({ situation: 'job', role, targetRole: role, jobs: jobs.length, missing, have, chosen: ask.learn, hours: ask.hours, target: ask.target, now: todayIso(), company: job?.company ?? watch?.company, posting: !!job });
  return { draft: draft as Draft, basis: { entries: 24, jobs: job ? 1 : 0, openings: found.length, missing, have, later: missing.filter((m) => !learn.includes(m)).map((m) => m.name), hoursASkill: HOURS_A_SKILL } };
}

export function usePlans(): Plans {
  const isLive = useLive(), next = useNext(), more = useMore(), jobs = useJobs();
  return useMemo(() => {
    const kept = { save: next.saveGoal, tick: next.tickStep, remove: next.removeGoal };
    if (isLive) return { ...kept,
      list: async () => { const out = await api.get<{ goals?: PlanGoal[]; missing?: Asked[] }>('/journeys'); return { goals: out.goals ?? [], missing: out.missing ?? [] }; },
      draft: async (ask) => {
        const out = await api.post<{ draft: Draft; basis: Basis }>('/plan-draft', ask);
        // a copy somebody runs themselves has no public website to publish
        return config.self ? { ...out, draft: { ...out.draft, steps: out.draft.steps.filter((s) => s.measure?.by !== 'site') } } : out;
      } };
    // A guest: nothing is counted for real, so a measured step shows a made-up start.
    const asked = async () => (await more.plan()).missing.map((m) => ({ name: m.name, where: m.jobs ? ['Staff Engineer, Platform, Sample SaaS Co'] : [] }));
    return { ...kept,
      list: async () => ({ goals: (await next.goals()).map((g) => ({ ...g, steps: g.steps.map((s) => (s.measure && !s.done ? { ...s, now: Math.floor(s.measure.need / 3) } : s)) })), missing: await asked() }),
      draft: async (ask) => {
        if (ask.situation === 'job') return forJob(ask, await jobs.list(), await jobs.fits(), (await more.watches()).watches);
        const missing = await asked(), { draft, learn } = propose({ ...ask, chosen: ask.learn, missing, jobs: 5, targetRole: ask.role, now: new Date().toISOString().slice(0, 10) });
        return { draft: draft as Draft, basis: { entries: 24, jobs: 5, openings: 6, missing, have: [], later: missing.filter((m) => !learn.includes(m)).map((m) => m.name), hoursASkill: 20 } };
      } };
  }, [isLive, next, more, jobs]);
}

// ---- Reading a plan ----
const DAY = 86400000;
export const todayIso = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
export const daysTo = (day: string) => Math.round((Date.parse(day.length === 7 ? `${day}-28` : day) - Date.parse(todayIso())) / DAY);
export const isPlan = (g: Goal | PlanGoal) => !!g.situation;
export const finished = (g: PlanGoal) => (g.steps.length ? g.steps.filter((s) => s.done).length / g.steps.length : 0);
/** What to do now: late steps first, then what is due in the next seven days; never empty while something is left. */
export function nextUp(g: PlanGoal, most = 4) {
  const left = g.steps.filter((s) => !s.done).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const soon = left.filter((s) => s.due && daysTo(s.due) <= 7);
  return (soon.length ? soon : left.slice(0, 2)).slice(0, most);
}
export const lateSteps = (g: PlanGoal) => g.steps.filter((s) => !s.done && s.due && daysTo(s.due) < 0);
/** The steps not done, spread evenly from today to the day of the plan, in the order they have. */
export function respread(g: PlanGoal, target = g.target): PlanStep[] {
  const left = g.steps.filter((s) => !s.done).length, span = Math.max(1, daysTo(target));
  let n = 0;
  return g.steps.map((s) => (s.done ? s : { ...s, due: new Date(Date.parse(todayIso()) + Math.max(1, Math.round((span * ++n) / left)) * DAY).toISOString().slice(0, 10) }));
}
export const bare = (s: PlanStep) => ({ id: s.id, text: s.text, phase: s.phase, due: s.due, note: s.note, measure: s.measure });
