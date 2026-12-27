// The rest of the app API, for a signed-in person: companies, projects, skills, jobs, reading a page
// by its link, GIF search, the resume, search over the log, export, and removing the account.
// The contract is services/app/API.md; shapes here are the ones written there. Every call goes
// through `lib/api.ts`, which adds the sign-in token and refuses to send anything in guest mode.
import { api } from '@/lib/api';

import { fromWire, type WireEntry } from './repo';
import type { ProjectResult } from '../../../../services/app/src/results.mjs';
import type { SkillGroup } from './skill-groups';
import type { Entry, Kind } from './sample';

export type Company = { id: string; name: string; industry: string; role: string; start: string; end: string; place: string; confidential: boolean; alias: string; /** The company's own site. */ website?: string; /** Its small icon, read from that site by our server and kept as text. Only the server sets it. */ icon?: string };
export const PROJECT_STATUS = ['idea', 'building', 'shipped', 'paused'] as const;
export type ProjectStatus = (typeof PROJECT_STATUS)[number];
export const STATUS_NAME: Record<ProjectStatus, string> = { idea: 'Idea', building: 'Ongoing', shipped: 'Done', paused: 'Paused' };
export const PROJECT_KIND = ['work', 'side', 'open-source', 'study', 'freelance'] as const;
export type ProjectKind = (typeof PROJECT_KIND)[number];
/** One thing the project has, with one of its pictures beside it and the card of its plan it came from, when there are any. */
export type Feature = { text: string; fileId: string; taskId: string };
export type { ProjectResult };
export type ProjectLink = { label: string; url: string };
/** One picture of a project. `url` is a five-minute address, there only when one project is read in full. */
export type ProjectImage = { fileId: string; caption: string; url?: string; name?: string };
/** `links` is the addresses alone; `linkList` is the same with their labels. `tech` names are also in
 *  the skills list. `coverUrl` is a five-minute address: show it, never keep it. */
export type Project = {
  id: string; name: string; companyId?: string; about: string; links: string[]; tech: string[];
  role: string; status: ProjectStatus | ''; start: string; end: string; summary: string; highlights: string[]; outcome: string;
  teamSize: number | null; linkList: ProjectLink[]; images: ProjectImage[]; cover: string; coverUrl?: string;
  /** '' on one saved before there were kinds: `kindOf` in data/project says what it is then. */ kind: ProjectKind | ''; problem: string; features: string[]; /** The same lines with their pictures. */ featureList: Feature[]; learned: string;
  /** What it changed, in figures the person wrote. `outcome` is the same in words. */ results: ProjectResult[]; /** Its own, else '' and its company's counts. */ industry: string;
  /** One of the app's drawings by its name, or one of its pictures (a file id). Neither: the drawing that fits. */ icon: string; iconImage: string; iconUrl?: string;
};
/** What a project is saved with: `links` may carry labels, `teamSize: null` takes the number off. */
export type ProjectDraft = Partial<Omit<Project, 'links' | 'linkList' | 'coverUrl' | 'iconUrl' | 'images' | 'features' | 'featureList'>> & { features?: (string | { text: string; fileId?: string; taskId?: string })[]; links?: (string | ProjectLink)[]; images?: { fileId: string; caption: string }[] };
/** A project as the API sends it, with every field there (one saved before the new fields reads the same, empty). */
export function wholeProject(p: Partial<Project> & { id: string; name: string }): Project {
  const links = p.links ?? [];
  return {
    id: p.id, name: p.name, companyId: p.companyId || undefined, about: p.about ?? '', links, tech: p.tech ?? [],
    role: p.role ?? '', status: p.status ?? '', start: p.start ?? '', end: p.end ?? '', summary: p.summary ?? '', highlights: p.highlights ?? [], outcome: p.outcome ?? '',
    teamSize: typeof p.teamSize === 'number' ? p.teamSize : null, linkList: p.linkList ?? links.map((url) => ({ label: '', url })),
    images: (p.images ?? []).map((i) => ({ ...i, caption: i.caption ?? '' })), cover: p.cover ?? '', coverUrl: p.coverUrl || undefined,
    kind: p.kind ?? '', problem: p.problem ?? '', features: p.features ?? [], featureList: p.featureList ?? (p.features ?? []).map((text) => ({ text, fileId: '', taskId: '' })), results: p.results ?? [], industry: p.industry ?? '', learned: p.learned ?? '', icon: p.icon ?? '', iconImage: p.iconImage ?? '', iconUrl: p.iconUrl || undefined,
  };
}
export const LEVELS = ['beginner', 'intermediate', 'advanced', 'expert'] as const;
export type Level = (typeof LEVELS)[number];
/** `icon` is a slug the app draws (components/skill-icon): the person's choice, or the one the API knows for the name. */
export type Skill = { id: string; name: string; level?: Level; wantToLearn: boolean; handsOn?: boolean; /** yyyy-mm or yyyy, or '' when the log says it. */ lastUsed?: string; icon?: string; /** The group the person chose, or '' for our guess (data/skill-groups). */ group?: SkillGroup | ''; /** Where and how they used it, in their words. Theirs only. */ note?: string };
export type SkillPatch = { name: string; level?: Level | ''; wantToLearn?: boolean; handsOn?: boolean; lastUsed?: string; group?: SkillGroup | ''; note?: string };

export const JOB_STATUS = ['saved', 'applied', 'interview', 'offer', 'closed'] as const;
export type JobStatus = (typeof JOB_STATUS)[number];
export type Job = { id: string; title: string; company: string; place: string; url: string; requirements: string[]; status: JobStatus; notes: string;
  /** The resume sent with it (RDOC), "" when none was picked. */ resumeId?: string; /** When it moved to Applied; the server notes it. */ appliedAt?: string; text?: string; hasText: boolean; createdAt: string; updatedAt: string };
export type Page = { url: string; title: string; site: string; text: string; truncated: boolean; job: { title: string; company: string; place: string; type: string; description: string; requirements: string[] } | null };

export type Gif = { gif: string; small: string; title: string };


export type SearchFilter = { kind?: Kind; tag?: string; projectId?: string; from?: string; to?: string; limit?: number };
export type Found = { entry: Entry; score: number };

/** Leaves out what was not given, so a field that was not touched is left alone by the API. */
const given = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
const q = (params: Record<string, string | undefined>) => { const s = new URLSearchParams(given(params) as Record<string, string>).toString(); return s ? `?${s}` : ''; };

export const live = {
  companies: async () => (await api.get<{ companies?: Company[] }>('/companies')).companies ?? [],
  saveCompany: async (c: Partial<Company>) => (await api.post<{ company: Company }>('/company', given(c))).company,
  removeCompany: async (id: string) => { await api.post('/company-remove', { id }); },
  /** Reads the icon of the company's site again, or takes it off. */
  companyIcon: async (id: string, remove = false) => (await api.post<{ company: Company }>('/company-icon', remove ? { id, remove } : { id })).company,

  projects: async () => ((await api.get<{ projects?: Project[] }>('/projects')).projects ?? []).map(wholeProject),
  saveProject: async (p: ProjectDraft) => wholeProject((await api.post<{ project: Project }>('/project', given(p))).project),
  removeProject: async (id: string) => { await api.post('/project-remove', { id }); },

  skills: async () => (await api.get<{ skills?: Skill[] }>('/skills')).skills ?? [],
  /** A skill is known by its name: saving a name that exists changes that skill. `level: ''` takes the level off. */
  saveSkill: async (s: SkillPatch & { icon?: string }) => (await api.post<{ skill: Skill }>('/skill', given(s))).skill,
  removeSkill: async (id: string) => { await api.post('/skill-remove', { id }); },

  /** Each call counts towards a small daily limit: wait until the person stops typing. */
  gifs: async (text: string) => (await api.post<{ gifs?: Gif[] }>('/gifs', { q: text })).gifs ?? [],

  readLink: async (url: string) => (await api.post<{ page: Page }>('/link', { url })).page,
  jobs: async () => (await api.get<{ jobs?: Job[] }>('/jobs')).jobs ?? [],
  job: async (id: string) => (await api.get<{ job: Job }>(`/job${q({ id })}`)).job,
  saveJob: async (j: Partial<Job>) => (await api.post<{ job: Job }>('/job', given(j))).job,
  removeJob: async (id: string) => { await api.post('/job-remove', { id }); },

  search: async (text: string, filter: SearchFilter = {}) => {
    const out = await api.post<{ mode: 'meaning' | 'words'; results?: { entry: WireEntry; score: number }[] }>('/search', { q: text, ...given(filter) });
    return { mode: out.mode, results: (out.results ?? []).map((r) => ({ entry: fromWire(r.entry), score: r.score })) as Found[] };
  },

  /** Everything the person has, as one object. A very large log comes in parts, joined here. */
  exportAll: async () => {
    const first = await api.get<Record<string, unknown> & { entries?: unknown[]; next?: string | null }>('/export');
    const entries = [...(first.entries ?? [])];
    let next = first.next;
    for (let guard = 0; next && guard < 200; guard++) {
      const more = await api.get<{ entries?: unknown[]; next?: string | null }>(`/export${q({ before: next })}`);
      entries.push(...(more.entries ?? []));
      next = more.next;
    }
    const { ok: _ok, next: _next, ...rest } = first as Record<string, unknown>;
    return { ...rest, entries };
  },
  /** Removes every row of this person. A very large log needs more than one call. */
  removeAccount: async () => {
    for (let guard = 0; guard < 50; guard++) {
      const out = await api.post<{ done?: boolean }>('/account-remove', { confirm: 'delete my account' });
      if (out.done !== false) return;
    }
    throw new Error('more');
  },
};

/** "2026-05" or "2026" as "May 2026" or "2026"; "" stays "". */
export function monthLabel(ym: string) {
  const m = /^(\d{4})(?:-(\d{2}))?$/.exec(ym);
  if (!m) return ym;
  return m[2] ? `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m[2]) - 1] ?? ''} ${m[1]}`.trim() : m[1];
}
export const years = (c: { start: string; end: string }) => (c.start ? `${monthLabel(c.start)} to ${c.end ? monthLabel(c.end) : 'now'}` : '');
/** What a company is called outside the person's own log. */
export const publicName = (c: Company) => (c.confidential ? c.alias || 'a confidential company' : c.name);
