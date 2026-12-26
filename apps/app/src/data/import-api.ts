// Bringing in a resume. For a signed-in person: `POST /import-read` proposes, `POST /import-save` saves
// what they confirmed, `POST /import-undo` takes it back (services/app/API.md). For a guest the same two
// files of rules run here in the browser, so nothing is sent and nothing is kept.
import { api } from '@/lib/api';

import type { Education, Profile } from './repo';
import { ENTRIES, LOG_SKILLS, WORK, type Kind } from './sample';

/** How sure we are of a part: read plainly, worth a look, or not found at all. */
export type Sure = 'sure' | 'check' | 'none';
/** A value, how sure we are, and the line of the resume it was read from. */
export type Read = { value: string; sure: Sure; line: number | null };
export type ProfileRead = Read & { /** What the profile holds now. */ was: string; on: boolean };
export type Point = {
  id: string; text: string; line: number; to: number; kind: Kind; kindSure: Sure; tags: string[]; skills: string[];
  /** A project of this proposal, or "". */ project: string; projectSure: Sure; projectWhy: '' | 'heading' | 'saved' | 'named' | 'repeated';
  /** The id of an entry that already says this. */ twin: string; on: boolean;
};
export type JobRead = { id: string; title: Read; company: Read; place: Read; start: Read; end: Read; current: boolean; /** The saved company it goes to, or "" for a new one. */ savedId: string; near: string[]; on: boolean; points: Point[]; tech: string[] };
export type ProjectRead = { id: string; name: string; sure: Sure; line: number | null; job: string; about: string; highlights: string[]; tech: string[]; links: string[]; start: string; end: string; savedId: string; on: boolean };
export type Listed = { value: string; sure: Sure; line: number | null; have: boolean; on: boolean };
export type Proposal = {
  lines: string[];
  profile: Record<'name' | 'headline' | 'place' | 'about', ProfileRead>;
  jobs: JobRead[]; projects: ProjectRead[];
  skills: { name: string; line: number | null; have: boolean; on: boolean }[];
  education: (Education & { sure: Sure; line: number | null; have: boolean; on: boolean })[];
  links: Listed[]; certificates: Listed[]; languages: Listed[];
  other: { heading: string; line: number; lines: string[] }[];
};

export type Counts = { companies: number; projects: number; skills: number; entries: number; profile: number };
export type Import = { id: string; name: string; createdAt: string; status: 'saving' | 'saved' | 'undone'; counts: Counts; undoneAt: string };
/** What is sent when the person confirms: only this is made. */
export type Confirmed = {
  importId: string; name: string; profile?: Partial<Profile>;
  jobs: { key: string; savedId?: string; name?: string; role?: string; place?: string; start?: string; end?: string }[];
  projects: { key: string; savedId?: string; name?: string; job?: string; about?: string; highlights?: string[]; tech?: string[]; links?: string[]; start?: string; end?: string }[];
  skills: { name: string }[];
  entries: { text: string; kind: Kind; tags: string[]; skills: string[]; job: string; project: string; from: string; to: string }[];
};

export const importApi = {
  read: (name: string, text: string) => api.post<{ importId: string; name: string; proposal: Proposal }>('/import-read', { name, text }),
  save: (body: Confirmed) => api.post<{ import: Import; profile: Partial<Profile> | null }>('/import-save', body),
  undo: (importId: string) => api.post<{ import: Import; removed: Omit<Counts, 'profile'>; profile: Partial<Profile> | null }>('/import-undo', { importId }),
  list: async () => (await api.get<{ imports?: Import[] }>('/imports')).imports ?? [],
};

/** What the review compares with and picks from: what this person has saved already. */
export type Saved = { companies: { id: string; name: string; role: string; start: string; end: string }[]; projects: { id: string; name: string }[]; skills: string[] };
const month = (s: string) => { const m = /^(\d{2})\/(\d{4})$/.exec(s.trim()); return m ? `${m[2]}-${m[1]}` : /^\d{4}$/.test(s.trim()) ? s.trim() : ''; };
/** The made-up person's work, in the same shape. */
export const SAMPLE_SAVED: Saved = {
  companies: WORK.filter((w) => w.role).map((w, i) => { const [a = '', b = ''] = w.years.split(' to '); return { id: `c${i}`, name: w.name, role: w.role, start: month(a), end: month(b) }; }),
  projects: WORK.flatMap((w) => w.projects).map((name, i) => ({ id: `s${i}`, name })),
  skills: Object.keys(LOG_SKILLS),
};
/** The same reading in this browser, against the made-up person's work. The rules are fetched only now. */
export async function readHere(text: string, profile: Profile): Promise<Proposal> {
  const [{ readResume }, { propose }] = await Promise.all([import('../../../../services/app/src/resume.mjs'), import('../../../../services/app/src/propose.mjs')]);
  return propose(readResume(text), { profile, companies: SAMPLE_SAVED.companies, projects: SAMPLE_SAVED.projects.map((p) => ({ ...p, tech: [] })), skills: SAMPLE_SAVED.skills.map((name) => ({ name })), entries: ENTRIES }) as Proposal;
}
/** A made-up resume to try the review with. */
export const SAMPLE_RESUME = `ASHA R.
Senior Software Engineer
Lisbon | pagewatch.example

SUMMARY
Backend engineer who builds services and the web apps on top of them. Eight years in logistics and health.

EXPERIENCE

Quillmate Logistics, Lisbon
Senior Software Engineer                                  05/2026 - Present
- Led the move to a new Postgres 16 cluster with no downtime
- Built signed webhooks with retries for the Tracking API
- Mentored two new engineers through their first on-call week

Fernhollow Health, Pune
Software Engineer                                         07/2022 - 04/2026
Booking service
- Built slots, holds and reminders behind one API, used by the web and
  phone apps
- Made the booking page 38% faster by caching schedules
Design system
- Started a shared library of 30 tested React components
- Learned accessibility testing and taught it to four teams

Brightpan Foods, Jaipur
Software Developer                                        2016 - 2018
- Wrote the stock count app used in nine kitchens
- Replaced paper delivery notes with a small PHP tool; trained the drivers to use it

PROJECTS
Pagewatch - an open-source uptime checker in Go
https://pagewatch.example

SKILLS
Languages: TypeScript, Go, SQL, PHP
Tools: PostgreSQL, React, Docker, AWS, Redis

EDUCATION
Bachelor of Engineering, Computer Science
Westfield Institute of Technology, Jaipur, 2012 - 2016

CERTIFICATES
Cloud architecture, instructor-led course, 2023

LANGUAGES
English, Hindi, Portuguese (basic)`;
