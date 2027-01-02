// The newer parts of the app API (services/app/API.md): documents in folders, dream roles and their
// careers pages, the plan built from the log, interview preparation, notifications and the support
// chat. `liveMore` is those routes for a signed-in person. `makeSampleMore()` is the same thing on
// made-up data, kept in memory, for the sample build and a guest: nothing is sent anywhere.
// Screens get one or the other from `useMore()`.
import { useMemo } from 'react';

import { isOpen } from '@/constants/tabs';
import { api } from '@/lib/api';
import { daysOf } from '../../../../services/app/src/prepare-days.mjs';
import { COMMON } from '../../../../services/app/src/prepare-words.mjs';
import { useLive } from '@/lib/session';

import { live } from './live';
import { fromWire, type WireEntry } from './repo';
import { COMPANIES, ENTRIES, FILES, FOLDERS, LOG_SKILLS, OPENINGS, PERSON, type Entry } from './sample';

export type { Education } from './repo';
export type Folder = { id: string; name: string; parentId?: string };
export const DOC_KINDS = ['offer', 'payslip', 'certificate', 'letter', 'review', 'id', 'resume', 'contract', 'other'] as const;
export type DocKind = (typeof DOC_KINDS)[number];
export const DOC_KIND_NAME: Record<DocKind, string> = { offer: 'Offer', payslip: 'Payslip', certificate: 'Certificate', letter: 'Letter', review: 'Review', id: 'Identity', resume: 'Resume', contract: 'Contract', other: 'Other' };
export type Doc = { id: string; name: string; folderId?: string; kind: DocKind; note: string; link: string; tags: string[]; companyId?: string; date: string; /** The id of the file kept with it, when there is one. */ fileId?: string; createdAt: string; updatedAt: string };

/** An opening that fits. `have` and `missing` are the skills its text names, against the person's log; empty when the list gave no text. */
export type Finding = { title: string; url: string; place?: string; score: number; match: boolean; matched: string[]; have?: string[]; missing?: string[]; firstSeen: string; lastSeen: string };
/** `listed` is how many openings the company had in all; only those that fit are in `findings`. */
export type Watch = { id: string; company: string; url: string; /** Its own website, where its picture comes from. */ site?: string; titles: string[]; keywords: string[]; exclude?: string[]; place?: string; icon?: string; listed?: number; findings: Finding[]; lastChecked: string; lastResult: '' | 'ok' | 'empty'; createdAt: string; updatedAt: string };
/** A list of openings found under a company's name. `at` is the hiring system that keeps it; `some` are three of them, to see whose it is. */
export type FoundList = { url: string; at: string; count: number; some: { title: string; place: string }[] };
export type Checked = { watch: Watch; result: 'ok' | 'empty'; found: number; matches: number; fresh: Finding[]; message: string };

export type StepKind = 'goal' | 'learn' | 'refresh' | 'prove' | 'log' | 'apply';
export type Plan = {
  /** From a goal it also says which one, its date and how many of its steps are done. */
  goal: { title: string; company: string; from: 'profile' | 'goal' | 'watch' | 'job' | ''; goalId?: string; target?: string; steps?: { done: number; total: number } };
  have: { name: string; icon?: string; count: number; firstUsed: string; lastUsed: string; level?: string; asked: number }[];
  missing: { name: string; icon?: string; jobs: number; watches: number; wantToLearn: boolean }[];
  steps: { id: string; kind: StepKind; title: string; reason: string; skill?: string; jobId?: string; done: boolean; doneAt: string }[];
  basis: { entries: number; jobs: number; watches: number; firstEntry: string; lastEntry: string };
};

export type PrepJob = { id: string; title: string; company: string; status: string; hasText: boolean; /** The resume sent with it, when that is known. */ resumeId?: string };
export type Prepare = {
  job: PrepJob;
  themes: { id: string; kind: 'skill' | 'duty'; title: string; question: string; evidence: { entry: Entry; score: number }[]; note: string; /** The person can answer it aloud. */ ready: boolean }[];
  /** The day of the interview, or ''. */ date: string;
  /** What is left, spread over the days up to it: ids of themes and of checklist lines. */ days: { date: string; items: string[] }[];
  gaps: string[];
  checklist: { id: string; text: string; done: boolean }[];
  note: string;
  /** Asked in nearly every interview, whatever the job. */ common: { id: string; question: string; note: string; ready: boolean }[];
  /** What they want to ask, one to a line. */ ask: string; /** How it went, once it was. */ after: string;
  /** Written for this job from its posting and the log, when the person asked for them. */ written?: { id: string; question: string; why: string; tip: string; evidence: { entry: Entry; score: number }[]; note: string; ready: boolean }[];
  /** Projects built with something the posting names. */ stories?: { id: string; skills: string[] }[];
};
type WirePrepare = Omit<Prepare, 'themes' | 'written'> & { written?: (Omit<NonNullable<Prepare['written']>[number], 'evidence'> & { evidence: { entry: WireEntry; score: number }[] })[]; themes: (Omit<Prepare['themes'][number], 'evidence'> & { evidence: { entry: WireEntry; score: number }[] })[] };

export type Notification = { id: string; kind: string; title: string; body: string; screen: string; ref: string; read: boolean; createdAt: string };
export type Message = { id: string; at: string; from: 'person' | 'team'; text: string };
export type Thread = { status: 'none' | 'open' | 'answered' | 'closed'; unread: boolean; lastAt: string };

export interface More {
  docs(): Promise<{ folders: Folder[]; docs: Doc[] }>;
  saveFolder(f: { id?: string; name?: string; parentId?: string }): Promise<Folder>;
  /** No document is deleted: the ones inside move out of any folder. */
  removeFolder(id: string): Promise<void>;
  saveDoc(d: Partial<Doc>): Promise<Doc>;
  removeDoc(id: string): Promise<void>;

  watches(): Promise<{ watches: Watch[]; checksLeft: number }>;
  saveWatch(w: Partial<Pick<Watch, 'id' | 'company' | 'url' | 'site' | 'titles' | 'keywords' | 'exclude' | 'place'>>): Promise<Watch>;
  removeWatch(id: string): Promise<void>;
  /** Does a hiring system keep a list under this name? */
  findCompany(name: string): Promise<FoundList[]>;
  checkWatch(id: string): Promise<Checked>;
  /** Reads again the lists that are a few days old. Asked once when the app is opened. */
  refreshWatches(): Promise<{ read: number; fresh: number }>;

  plan(): Promise<Plan>;
  planStep(id: string, done: boolean): Promise<Plan>;

  prepJobs(): Promise<PrepJob[]>;
  /** The day of each interview that has one, by job. */
  prepDates(): Promise<Record<string, string>>;
  prepare(jobId: string): Promise<Prepare>;
  /** Asks for questions written for this job. It takes credits. */
  prepareQuestions(jobId: string): Promise<{ prepare: Prepare; credits: number; left: number }>;
  prepareNote(body: { jobId: string; themeId?: string; note?: string; ready?: boolean; date?: string; check?: string; done?: boolean }): Promise<Prepare>;

  notifications(): Promise<{ notifications: Notification[]; unread: number }>;
  readNotifications(ids?: string[]): Promise<void>;
  support(): Promise<{ thread: Thread; messages: Message[] }>;
  sendSupport(text: string): Promise<Message>;
  readSupport(): Promise<void>;
}

const given = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
const proof = (list?: { entry: WireEntry; score: number }[]) => (list ?? []).map((e) => ({ entry: fromWire(e.entry), score: e.score }));
const prep = (p: WirePrepare): Prepare => ({ ...p, written: (p.written ?? []).map((q) => ({ ...q, evidence: proof(q.evidence) })), themes: p.themes.map((t) => ({ ...t, evidence: proof(t.evidence) })) });

export const liveMore: More = {
  docs: async () => { const out = await api.get<{ folders?: Folder[]; docs?: Doc[] }>('/docs'); return { folders: out.folders ?? [], docs: out.docs ?? [] }; },
  saveFolder: async (f) => (await api.post<{ folder: Folder }>('/folder', given(f))).folder,
  removeFolder: async (id) => { await api.post('/folder-remove', { id }); },
  saveDoc: async (d) => (await api.post<{ doc: Doc }>('/doc', given(d))).doc,
  removeDoc: async (id) => { await api.post('/doc-remove', { id }); },

  watches: async () => { const out = await api.get<{ watches?: Watch[]; checksLeft?: number }>('/watches'); return { watches: out.watches ?? [], checksLeft: out.checksLeft ?? 0 }; },
  saveWatch: async (w) => (await api.post<{ watch: Watch }>('/watch', given(w))).watch,
  removeWatch: async (id) => { await api.post('/watch-remove', { id }); },
  findCompany: async (name) => (await api.post<{ lists?: FoundList[] }>('/company-find', { name })).lists ?? [],
  checkWatch: async (id) => { const out = await api.post<Checked>('/watch-check', { id }); return { ...out, fresh: out.fresh ?? [] }; },

  refreshWatches: () => api.post<{ read: number; fresh: number }>('/watch-refresh', {}),

  plan: async () => (await api.get<{ plan: Plan }>('/plan')).plan,
  planStep: async (id, done) => (await api.post<{ plan: Plan }>('/plan-step', { id, done })).plan,

  prepJobs: async () => (await live.jobs()).map((j) => ({ id: j.id, title: j.title, company: j.company, status: j.status, hasText: j.hasText, resumeId: j.resumeId || undefined })),
  prepDates: async () => (await api.get<{ dates?: Record<string, string> }>('/prep-dates')).dates ?? {},
  prepare: async (jobId) => prep((await api.get<{ prepare: WirePrepare }>(`/prepare?jobId=${encodeURIComponent(jobId)}`)).prepare),
  prepareQuestions: async (jobId) => { const out = await api.post<{ prepare: WirePrepare; credits: number; left: number }>('/prepare-questions', { jobId }); return { ...out, prepare: prep(out.prepare) }; },
  prepareNote: async (body) => prep((await api.post<{ prepare: WirePrepare }>('/prepare-note', given(body))).prepare),

  notifications: async () => { const out = await api.get<{ notifications?: Notification[]; unread?: number }>('/notifications'); return { notifications: out.notifications ?? [], unread: out.unread ?? 0 }; },
  readNotifications: async (ids) => { await api.post('/notifications-read', ids ? { ids: ids.slice(0, 50) } : { all: true }); },
  support: async () => { const out = await api.get<{ thread?: Thread; messages?: Message[] }>('/support'); return { thread: out.thread ?? { status: 'none', unread: false, lastAt: '' }, messages: out.messages ?? [] }; },
  sendSupport: async (text) => (await api.post<{ message: Message }>('/support', { text })).message,
  readSupport: async () => { await api.post('/support-read', {}); },
};

// ---- The same, on made-up data. Everyone and everything below is invented. ----

const DAY = 86400000;
const dayOf = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);
const timeOf = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60000).toISOString();
const wordsOf = (text: string) => text.toLowerCase().split(/[^a-z0-9+#]+/).filter((w) => w.length > 3);
const SAMPLE_KIND: Record<string, DocKind> = { 'Offers and contracts': 'offer', Payslips: 'payslip', Certificates: 'certificate', Identity: 'id', Resumes: 'resume' };
const SAMPLE_DUTIES = ['Own a service from design to production and keep it healthy', 'Lead a migration with no downtime', 'Review designs and code across teams'];
export const GUEST_LINE = 'Guest mode: this is a made-up result. Nothing was read or sent.';

export function makeSampleMore(): More {
  let n = 0;
  const id = (p: string) => `${p}${++n}`;
  let folders: Folder[] = FOLDERS.map((name, i) => ({ id: `f${i}`, name }));
  let docs: Doc[] = FILES.map((f, i) => ({ id: `d${i}`, name: f.name, folderId: `f${FOLDERS.indexOf(f.folder)}`, kind: /contract/i.test(f.name) ? 'contract' : /letter/i.test(f.name) && !/offer/i.test(f.name) ? 'letter' : SAMPLE_KIND[f.folder] ?? 'other', note: '', link: `https://files.example.com/${i + 1}`, tags: [], date: dayOf(f.daysAgo), createdAt: timeOf(f.daysAgo * 1440), updatedAt: timeOf(f.daysAgo * 1440) }));
  // what the posting asks for, against the sample log
  const asks = (title: string) => { const list = OPENINGS.find((o) => o.title === title)?.asks ?? (title === 'Platform Engineer' ? ['Docker', 'PostgreSQL', 'Kubernetes'] : []); return { have: list.filter((a) => LOG_SKILLS[a]), missing: list.filter((a) => !LOG_SKILLS[a]) }; };
  const finding = (title: string, score: number, matched: string[], seen: number): Finding => ({ title, url: `https://careers.example.com/jobs/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, score, match: score >= 50, matched, ...asks(title), firstSeen: dayOf(seen), lastSeen: dayOf(0) });
  let watches: Watch[] = COMPANIES.map((c, i) => ({
    id: `w${i}`, company: c.name, url: `https://careers.example.com/${c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    titles: [i === 2 ? 'Developer Tools Engineer' : i === 1 ? 'Senior Backend Engineer' : 'Staff Engineer, Platform'], keywords: i === 0 ? ['platform', 'remote'] : i === 1 ? ['backend'] : ['tools'],
    findings: [...OPENINGS.filter((o) => o.company === c.name).map((o) => finding(o.title, 100, o.title.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 4).slice(0, 2), o.posted)), finding('Product Designer', 0, [], 9), finding('Platform Engineer', 60, ['platform'], 5)].sort((a, b) => b.score - a.score),
    lastChecked: timeOf(60 * (i * 20 + 3)), lastResult: 'ok', createdAt: timeOf(1440 * (20 + i)), updatedAt: timeOf(60 * (i * 20 + 3)),
  }));
  let checksLeft = 10;

  const done = new Map<string, string>([['learn:kubernetes-read', dayOf(6)]]);
  const count = (skill: string) => ENTRIES.filter((e) => e.tags.some((t) => (LOG_SKILLS[skill] ?? []).includes(t)));
  const plan = (): Plan => {
    const have = Object.keys(LOG_SKILLS).map((name) => ({ name, list: count(name) })).filter((x) => x.list.length > 0).sort((a, b) => b.list.length - a.list.length)
      .map(({ name, list }) => ({ name, count: list.length, firstUsed: dayOf(Math.max(...list.map((e) => e.daysAgo))), lastUsed: dayOf(Math.min(...list.map((e) => e.daysAgo))), asked: OPENINGS.filter((o) => o.asks.includes(name)).length }));
    const steps: Plan['steps'] = [
      { id: 'learn:kubernetes', kind: 'learn', title: 'Learn Kubernetes', reason: 'Asked for in 2 saved jobs and 1 watch. Nothing in your log shows it yet.', skill: 'Kubernetes' },
      { id: 'learn:kubernetes-read', kind: 'learn', title: 'Learn Kafka', reason: 'Asked for in 1 saved job. Nothing in your log shows it yet.', skill: 'Kafka' },
      { id: 'prove:observability', kind: 'prove', title: 'Show more of Observability', reason: 'Asked for in 2 saved jobs. 1 entry in your log shows it.', skill: 'Observability' },
      { id: 'prove:go', kind: 'prove', title: 'Show more of Go', reason: 'Asked for in 1 saved job. 2 entries in your log show it.', skill: 'Go' },
      { id: 'learn:public-speaking', kind: 'learn', title: 'Learn Public speaking', reason: 'You marked it as one to learn. Nothing in your log shows it yet.', skill: 'Public speaking' },
      { id: 'apply:o1', kind: 'apply', title: 'Apply: Senior Backend Engineer at Sample Cloud Co', reason: 'Your log shows all 5 skills its text names.', jobId: 'o1' },
    ].map((s) => ({ ...s, kind: s.kind as StepKind, done: done.has(s.id), doneAt: done.get(s.id) ?? '' }));
    return {
      goal: { title: PERSON.goal, company: '', from: 'profile' }, have,
      missing: [{ name: 'Kubernetes', jobs: 2, watches: 1, wantToLearn: true }, { name: 'Kafka', jobs: 1, watches: 0, wantToLearn: false }, { name: 'Public speaking', jobs: 0, watches: 0, wantToLearn: true }],
      steps, basis: { entries: ENTRIES.length, jobs: OPENINGS.length, watches: watches.length, firstEntry: dayOf(Math.max(...ENTRIES.map((e) => e.daysAgo))), lastEntry: dayOf(0) },
    };
  };

  const notes = new Map<string, string>([['o0|date', dayOf(-6)], ['o0|ask', 'What would you like to be different six months from now?'], ['o0|skill:backend-apis', 'The idempotency keys story: what broke before, what I changed, and how I checked it.']]);
  const ticks = new Set<string>(['o0|link']);
  const prepJobs: PrepJob[] = OPENINGS.map((o, i) => ({ id: `o${i}`, title: o.title, company: o.company, status: ['interview', 'applied', 'saved', 'saved', 'saved'][i] ?? 'saved', hasText: true }));
  const prepare = (jobId: string): Prepare => {
    const i = prepJobs.findIndex((j) => j.id === jobId);
    if (i < 0) throw new Error('That job is no longer here.');
    const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const themes: Prepare['themes'] = [
      ...OPENINGS[i].asks.map((skill) => ({ id: `skill:${slug(skill)}`, kind: 'skill' as const, title: skill, question: `Tell me about a time you used ${skill}.`, evidence: count(skill).slice(0, 3).map((entry, k) => ({ entry, score: Math.max(0.4, 0.9 - k * 0.15) })) })),
      ...SAMPLE_DUTIES.slice(0, 2 + (i % 2)).map((line) => {
        const want = wordsOf(line);
        const scored = ENTRIES.map((entry) => ({ entry, score: wordsOf(`${entry.text} ${entry.tags.join(' ')}`).filter((w) => want.includes(w)).length / want.length })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);
        return { id: `duty:${slug(line).slice(0, 24)}`, kind: 'duty' as const, title: line, question: `Tell me about your experience with this: "${line}"`, evidence: scored };
      }),
    ].map((t) => ({ ...t, note: notes.get(`${jobId}|${t.id}`) ?? '', ready: ticks.has(`${jobId}|ready|${t.id}`) }));
    const gaps = themes.filter((t) => t.evidence.length === 0).map((t) => t.id);
    const checklist = [['gaps', `Decide what to say about the ${gaps.length} ${gaps.length === 1 ? 'theme' : 'themes'} your log does not show`], ['stories', 'Pick three entries to tell as stories'], ['company', `Read about ${OPENINGS[i].company}`], ['questions', 'Write three questions to ask them'], ['link', 'Read the posting once more'], ['notes', 'Write a note for each question you expect']]
      .map(([cid, text]) => ({ id: cid, text, done: ticks.has(`${jobId}|${cid}`) }));
    const date = notes.get(`${jobId}|date`) ?? '', days = daysOf(date, themes, checklist, dayOf(0));
    return { date, days, job: prepJobs[i], themes, gaps, checklist, note: notes.get(`${jobId}|general`) ?? '',
      common: COMMON.map((c) => ({ ...c, note: notes.get(`${jobId}|${c.id}`) ?? '', ready: ticks.has(`${jobId}|ready|${c.id}`) })), ask: notes.get(`${jobId}|ask`) ?? '', after: notes.get(`${jobId}|after`) ?? '' };
  };

  let notifications: Notification[] = [
    // somebody wrote from the website: only once that part is open
    ...(isOpen('/inbox') ? [{ id: 'n4', kind: 'talk', title: 'Mira Holt wrote to you from your website', body: 'Hello Asha. We are hiring a staff engineer for our platform team.', screen: 'inbox', ref: 't1', read: false, createdAt: timeOf(95) } as const] : []),
    { id: 'n3', kind: 'match', title: 'A new opening fits you', body: 'Platform Engineer at Sample SaaS Co. See it on Discover.', screen: 'jobs', ref: 'w0', read: false, createdAt: timeOf(42) },
    { id: 'n2', kind: 'support', title: 'The team answered', body: 'Yes, a personal entry stays out of every resume. Open Help to read the reply.', screen: 'support', ref: '', read: false, createdAt: timeOf(60 * 5) },
    { id: 'n1', kind: 'resume', title: 'Your resume was read', body: 'We sorted it into 4 jobs, 1 degree and 24 skills. Tick what to add.', screen: 'resume', ref: '', read: true, createdAt: timeOf(60 * 24 * 3) },
  ];
  let messages: Message[] = [
    { id: 'm1', at: timeOf(60 * 7), from: 'person', text: 'If I mark an entry private, can it still end up on a resume?' },
    { id: 'm2', at: timeOf(60 * 5), from: 'team', text: 'No. A private entry stays in your log and is left out of every resume, answer and public page. You can change it back at any time from the entry itself.' },
  ];

  return {
    docs: async () => ({ folders, docs }),
    saveFolder: async (f) => {
      if (f.id) { folders = folders.map((x) => (x.id === f.id ? { ...x, ...given(f), parentId: f.parentId === '' ? undefined : f.parentId ?? x.parentId } : x)); return folders.find((x) => x.id === f.id)!; }
      const one: Folder = { id: id('f-'), name: f.name ?? 'New folder', parentId: f.parentId || undefined };
      folders = [...folders, one].sort((a, b) => a.name.localeCompare(b.name));
      return one;
    },
    removeFolder: async (fid) => { folders = folders.filter((f) => f.id !== fid).map((f) => (f.parentId === fid ? { ...f, parentId: undefined } : f)); docs = docs.map((d) => (d.folderId === fid ? { ...d, folderId: undefined } : d)); },
    saveDoc: async (d) => {
      const now = new Date().toISOString();
      if (d.id) { docs = docs.map((x) => (x.id === d.id ? { ...x, ...given(d), folderId: d.folderId === '' ? undefined : d.folderId ?? x.folderId, fileId: d.fileId === '' ? undefined : d.fileId ?? x.fileId, updatedAt: now } : x)); return docs.find((x) => x.id === d.id)!; }
      const one: Doc = { id: id('d-'), name: d.name ?? 'Untitled', folderId: d.folderId || undefined, kind: d.kind ?? 'other', note: d.note ?? '', link: d.link ?? '', tags: d.tags ?? [], date: d.date ?? '', fileId: d.fileId || undefined, createdAt: now, updatedAt: now };
      docs = [one, ...docs];
      return one;
    },
    removeDoc: async (did) => { docs = docs.filter((d) => d.id !== did); },

    watches: async () => ({ watches, checksLeft }),
    saveWatch: async (w) => {
      const now = new Date().toISOString();
      if (w.id) { watches = watches.map((x) => (x.id === w.id ? { ...x, ...given(w), findings: w.url !== undefined && w.url !== x.url ? [] : x.findings, updatedAt: now } : x)); return watches.find((x) => x.id === w.id)!; }
      const one: Watch = { id: id('w-'), company: w.company ?? '', url: w.url ?? '', site: w.site ?? '', titles: w.titles ?? [], keywords: w.keywords ?? [], findings: [], lastChecked: '', lastResult: '', createdAt: now, updatedAt: now };
      watches = [one, ...watches];
      return one;
    },
    // only for made-up names: openings shown under a real company's name would be a lie
    findCompany: async (name) => (/^sample/i.test(name) ? [{ url: 'https://jobs.lever.co/sample', at: 'Lever', count: 12, some: [{ title: 'Senior Backend Engineer', place: 'Lisbon' }, { title: 'Platform Engineer', place: 'Remote' }] }] : []),
    removeWatch: async (wid) => { watches = watches.filter((w) => w.id !== wid); },
    checkWatch: async (wid) => {
      const w = watches.find((x) => x.id === wid);
      if (!w) throw new Error('That watch is no longer here.');
      if (!w.url) throw new Error('Add the careers page link first.');
      if (checksLeft <= 0) throw new Error('That is 10 checks today, which is the limit. Check again tomorrow.');
      checksLeft--;
      const title = w.titles[0] ?? 'Software Engineer';
      const fresh = w.findings.some((f) => f.title === title) ? [] : [finding(title, 100, wordsOf(title).slice(0, 2), 0)];
      const next: Watch = { ...w, findings: [...fresh, ...w.findings], lastChecked: new Date().toISOString(), lastResult: 'ok' };
      watches = watches.map((x) => (x.id === wid ? next : x));
      const matches = next.findings.filter((f) => f.match).length;
      return { watch: next, result: 'ok', found: next.findings.length, matches, fresh, message: `${GUEST_LINE} ${next.findings.length} openings listed, ${matches} match what you want, ${fresh.length} of them new.` };
    },

    refreshWatches: async () => ({ read: 0, fresh: 0 }),
    plan: async () => plan(),
    planStep: async (sid, isDone) => { if (isDone) done.set(sid, dayOf(0)); else done.delete(sid); return plan(); },

    prepJobs: async () => prepJobs,
    prepDates: async () => Object.fromEntries([...notes].filter(([k, v]) => k.endsWith('|date') && v).map(([k, v]) => [k.split('|')[0], v])),
    prepare: async (jobId) => prepare(jobId),
    prepareQuestions: async () => { throw new Error('Sign in to have questions written for a job.'); },
    prepareNote: async (b) => {
      if (b.date !== undefined) notes.set(`${b.jobId}|date`, b.date);
      else if (b.ready !== undefined) { const k = `${b.jobId}|ready|${b.themeId}`; if (b.ready) ticks.add(k); else ticks.delete(k); }
      else if (b.check) { const k = `${b.jobId}|${b.check}`; if (b.done) ticks.add(k); else ticks.delete(k); }
      else if (b.themeId) { const k = `${b.jobId}|${b.themeId}`; if (b.note) notes.set(k, b.note); else notes.delete(k); }
      return prepare(b.jobId);
    },

    notifications: async () => ({ notifications, unread: notifications.filter((x) => !x.read).length }),
    readNotifications: async (ids) => { notifications = notifications.map((x) => (!ids || ids.includes(x.id) ? { ...x, read: true } : x)); },
    support: async () => ({ thread: { status: 'answered', unread: notifications.some((x) => x.kind === 'support' && !x.read), lastAt: messages[messages.length - 1].at }, messages }),
    sendSupport: async (text) => { const one: Message = { id: id('m-'), at: new Date().toISOString(), from: 'person', text }; messages = [...messages, one]; return one; },
    readSupport: async () => {},
  };
}

// One made-up set per guest visit: made again when guest mode starts (the providers are keyed on it).
let sample: More | null = null;
export const resetSampleMore = () => { sample = null; };
export function useMore(): More {
  const isLive = useLive();
  return useMemo(() => (isLive ? liveMore : (sample ??= makeSampleMore())), [isLive]);
}
