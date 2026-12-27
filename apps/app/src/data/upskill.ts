// Upskill: what the person is learning or getting certified in, and why (`GET upskill`, services/app/API.md).
// `useUpskill()` gives the same functions to a signed-in person (saved to their account) and to a guest
// (made-up items in memory, gone when the page is reloaded). Any page may add a reason to learn something:
//
//   const upskill = useUpskill();
//   await upskill.save({ name: 'Kubernetes', reasons: [{ kind: 'job', id: job.id, label: 'Platform engineer at Acme' }] });
//
// A name that is already there is not made twice: it gets the new reason (`merged` is then true).
import { useMemo } from 'react';

import { track } from '@/lib/analytics';
import { api } from '@/lib/api';
import { useLive } from '@/lib/session';

import { sampleIdeas, sampleUpskill } from './sample-upskill';

export type UpskillKind = 'skill' | 'certificate';
export const UPSKILL_STATUS = ['planned', 'doing', 'done'] as const;
export type UpskillStatus = (typeof UPSKILL_STATUS)[number];
export const UPSKILL_STATUS_NAME: Record<UpskillStatus, string> = { planned: 'Planned', doing: 'In progress', done: 'Done' };
/** Why it is worth learning. `id` is the saved job, company followed or goal; `label` is how it reads, and stays when that is removed. */
export type Reason = { kind: 'job' | 'watch' | 'goal' | 'self'; id?: string; label: string };
export type Tick = { id: string; text: string; done: boolean; doneAt: string };
export type Practice = { date: string; text: string; hours?: number };
export type UpskillItem = {
  id: string; kind: UpskillKind; name: string; icon?: string; skillId?: string; reasons: Reason[]; status: UpskillStatus;
  /** yyyy-mm-dd or yyyy-mm, or ''. */ target: string;
  steps: Tick[]; /** What the exam covers, from the person's own exam guide. */ topics: Tick[];
  links: string[]; provider: string; examDate: string; result: '' | 'passed' | 'failed'; hours: number | null; practice: Practice[]; notes: string;
  startedAt: string; doneAt: string; createdAt: string; updatedAt: string;
};
type TickDraft = { id?: string; text: string; done?: boolean };
/** Without `id` it is a new one (or a new reason for the one of that name). Only what is given changes. */
export type UpskillDraft = Partial<Omit<UpskillItem, 'steps' | 'topics' | 'icon' | 'createdAt' | 'updatedAt' | 'startedAt' | 'doneAt'>> & { steps?: TickDraft[]; topics?: TickDraft[] };
export type UpskillSaved = UpskillItem & { /** The name was there already, and only got the new reasons. */ merged: boolean };
/** Something to look at next, with the rows of the person that ask for it. */
export type Idea = { name: string; icon?: string; /** Marked as learning on the Skills page. */ learning: boolean; reasons: Reason[] };

export interface Upskill {
  list(): Promise<UpskillItem[]>;
  save(item: UpskillDraft): Promise<UpskillSaved>;
  remove(id: string): Promise<void>;
  ideas(): Promise<{ ideas: Idea[]; basis: { entries: number; jobs: number; watches: number; goals: number } }>;
}

const given = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;

const liveUpskill: Upskill = {
  list: async () => (await api.get<{ items?: UpskillItem[] }>('/upskill')).items ?? [],
  save: async (item) => {
    const out = await api.post<{ item: UpskillItem; merged?: boolean }>('/upskill', given(item));
    track('upskill_saved', { kind: out.item.kind, status: out.item.status, is_new: !item.id && !out.merged });
    return { ...out.item, merged: out.merged === true };
  },
  remove: async (id) => { await api.post('/upskill-remove', { id }); track('upskill_removed'); },
  ideas: async () => { const out = await api.get<{ ideas?: Idea[]; basis?: { entries: number; jobs: number; watches: number; goals: number } }>('/upskill-ideas'); return { ideas: out.ideas ?? [], basis: out.basis ?? { entries: 0, jobs: 0, watches: 0, goals: 0 } }; },
};

// ---- The same for a guest, in memory ----

const today = () => new Date().toISOString().slice(0, 10);
const same = (a: Reason, b: Reason) => a.kind === b.kind && (a.id || b.id ? a.id === b.id : a.label.toLowerCase() === b.label.toLowerCase());
const joined = (have: Reason[], more: Reason[] = []) => more.reduce((all, r) => (all.some((o) => same(o, r)) ? all : [...all, r]), have);
const dateOf = (i: UpskillItem) => i.examDate || i.target || '9999';
const RANK = { doing: 0, planned: 1, done: 2 };
const order = (a: UpskillItem, b: UpskillItem) => RANK[a.status] - RANK[b.status] || (a.status === 'done' ? b.doneAt.localeCompare(a.doneAt) : dateOf(a).localeCompare(dateOf(b))) || b.createdAt.localeCompare(a.createdAt);

function makeSample(): Upskill {
  let items = sampleUpskill(), n = 0;
  const id = (p: string) => `${p}-${++n}`;
  const ticked = (list: TickDraft[], was: Tick[]): Tick[] => list.map((s) => { const o = was.find((x) => x.id === s.id), done = s.done ?? o?.done ?? false; return { id: o?.id ?? id('line'), text: s.text, done, doneAt: done ? o?.doneAt || today() : '' }; });
  const change = (was: UpskillItem, f: UpskillDraft): UpskillItem => {
    const status = f.status ?? was.status, moved = status !== was.status;
    return { ...was, ...given(f), id: was.id, status, steps: f.steps ? ticked(f.steps, was.steps) : was.steps, topics: f.topics ? ticked(f.topics, was.topics) : was.topics, reasons: f.reasons ? joined([], f.reasons) : was.reasons,
      startedAt: moved && status === 'doing' ? was.startedAt || today() : was.startedAt, doneAt: moved ? (status === 'done' ? today() : '') : was.doneAt, updatedAt: new Date().toISOString() };
  };
  const put = (one: UpskillItem) => { items = items.some((x) => x.id === one.id) ? items.map((x) => (x.id === one.id ? one : x)) : [one, ...items]; };
  return {
    list: async () => [...items].sort(order),
    save: async (f) => {
      const now = new Date().toISOString();
      if (f.id) {
        const was = items.find((x) => x.id === f.id);
        if (!was) throw new Error('That is no longer in your upskill list.');
        const one = change(was, f);
        put(one);
        return { ...one, merged: false };
      }
      const name = (f.name ?? '').trim(), kind = f.kind ?? 'skill';
      if (!name) throw new Error('Write what you want to learn first.');
      const twin = items.find((x) => x.kind === kind && x.name.toLowerCase() === name.toLowerCase());
      if (twin) { const one = { ...twin, reasons: joined(twin.reasons, f.reasons), target: twin.target || f.target || '', updatedAt: now }; put(one); return { ...one, merged: true }; }
      const blank: UpskillItem = { id: id('up'), kind, name, reasons: [], status: 'planned', target: '', steps: [], topics: [], links: [], provider: '', examDate: '', result: '', hours: null, practice: [], notes: '', startedAt: '', doneAt: '', createdAt: now, updatedAt: now };
      const one = change(blank, { ...f, name, kind });
      put(one);
      return { ...one, merged: false };
    },
    remove: async (rid) => { items = items.filter((x) => x.id !== rid); },
    ideas: async () => { const out = sampleIdeas(); return { ...out, ideas: out.ideas.filter((i) => !items.some((x) => x.kind === 'skill' && x.name.toLowerCase() === i.name.toLowerCase())) }; },
  };
}

let sample: Upskill | null = null;
export function useUpskill(): Upskill {
  const isLive = useLive();
  return useMemo(() => (isLive ? liveUpskill : (sample ??= makeSample())), [isLive]);
}
