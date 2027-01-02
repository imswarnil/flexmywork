// The newest parts of the app API (services/app/API.md): files (pictures and documents kept in the
// person's own private folder), one project in full, ask your log, and goals. `liveNext` is those
// routes for a signed-in person. `makeSampleNext()` is the same thing on made-up data, kept in
// memory, for the sample build and a guest: nothing is sent anywhere, and a file a guest picks never
// leaves the browser. Screens get one or the other from `useNext()`.
//
// `useWorkData()` is companies and projects for both: the signed-in person's own (`data/work`), or
// the made-up person's, which a guest can change until the page is reloaded.
import { useMemo, useSyncExternalStore } from 'react';

import { track } from '@/lib/analytics';
import { api, ApiError } from '@/lib/api';
import { useLive } from '@/lib/session';

import { wholeProject, type Company, type Project, type ProjectDraft, type ProjectImage, type ProjectLink } from './live';
import { holdsFigure } from '../../../../services/app/src/results.mjs';
import { fromWire, type WireEntry } from './repo';
import { COMPANIES, ENTRIES, GOALS, PROJECT_INFO, WORK, type Entry, type Kind } from './sample';
import { COMPANY_ICONS, COMPANY_SITES, STORIES } from './sample-projects';
import { useWork } from './work';

// ---- Files ----

export type FileKind = 'project-image' | 'document' | 'avatar' | 'page-cover';
export type FileRow = { id: string; kind: FileKind; name: string; type: string; size: number; status: 'pending' | 'ready'; createdAt: string };
export type Files = { on: boolean; files: FileRow[]; used: { count: number; bytes: number }; max: { count: number; bytes: number; perKind: Record<FileKind, number> } };

const MB = 1024 * 1024;
const IMAGES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
/** What each kind of file may be, and how large. The API checks the same; this says no sooner. */
export const FILE_RULES: Record<FileKind, { types: string[]; max: number; says: string }> = {
  'project-image': { types: IMAGES, max: 5 * MB, says: 'PNG, JPEG, WebP or GIF, up to 5 MB' },
  avatar: { types: IMAGES, max: 2 * MB, says: 'PNG, JPEG, WebP or GIF, up to 2 MB' },
  'page-cover': { types: IMAGES, max: 5 * MB, says: 'PNG, JPEG, WebP or GIF, up to 5 MB' },
  document: { types: ['application/pdf', DOCX, 'image/png', 'image/jpeg'], max: 10 * MB, says: 'PDF, DOCX, PNG or JPEG, up to 10 MB' },
};
const BY_END: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf', docx: DOCX };
/** The content type of a picked file: what the browser says, or what its name ends with. */
export const typeOf = (file: { type?: string; name?: string }) => file.type || BY_END[(file.name ?? '').split('.').pop()?.toLowerCase() ?? ''] || '';
export const sizeText = (bytes: number) => (bytes >= MB ? `${(bytes / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
/** Null when the file may be sent, or a plain line that says why not. */
export function fileProblem(kind: FileKind, file: { type?: string; name?: string; size: number }, perKind?: Partial<Record<FileKind, number>>): string | null {
  const rule = FILE_RULES[kind], max = perKind?.[kind] ?? rule.max;
  if (!rule.types.includes(typeOf(file))) return `That kind of file cannot be used here. Use ${rule.says.split(',')[0]}.`;
  if (file.size === 0) return 'That file is empty.';
  if (file.size > max) return `That file is ${sizeText(file.size)}. The largest we take here is ${sizeText(max)}.`;
  return null;
}

// ---- One project in full ----

export type FullImage = ProjectImage & { url: string };
export type ProjectFull = {
  project: Omit<Project, 'images'> & { images: FullImage[] };
  company: Company | null;
  /** The entries filed under it: how many, from when to when, and the newest five. */
  entries: { count: number; firstDate: string; lastDate: string; latest: Entry[]; /** The newest that hold a figure: to look at when writing a result. */ figures: Entry[] };
};

// ---- Ask your log ----

export type AskFilter = { kind?: Kind; tag?: string; projectId?: string; from?: string; to?: string; includePrivate?: boolean };
/** One entry, word for word, with its day and where it was filed. */
export type Quote = { id: string; date: string; month: string; /** Set on an entry read from a resume: its months, in place of the day. */ dateFrom?: string; dateTo?: string; text: string; kind: Kind; tags: string[]; skills: string[]; project: string; projectId: string; company: string; companyId: string; private: boolean; score: number };
export type Answer = {
  q: string; mode: 'meaning' | 'words'; count: number; /** Every entry that matched; `count` is at most 30 of them. */ total?: number; range: { from: string; to: string } | null; privateLeftOut: number;
  quotes: Quote[];
  byMonth: { month: string; count: number; ids: string[] }[];
  byProject: { projectId: string; project: string; companyId: string; company: string; count: number; ids: string[] }[];
  byCompany: { companyId: string; company: string; count: number; ids: string[] }[];
  skills: { name: string; icon?: string; count: number }[];
  followUps: { label: string; filter: AskFilter }[];
};

// ---- Goals ----

export const GOAL_STATUS = ['open', 'paused', 'done', 'dropped'] as const;
export type GoalStatus = (typeof GOAL_STATUS)[number];
export const GOAL_STATUS_NAME: Record<GoalStatus, string> = { open: 'Open', paused: 'Paused', done: 'Reached', dropped: 'Dropped' };
/** Where a plan starts from, and what a step is measured by (services/app/src/journey-steps.mjs). */
export type Situation = 'first-job' | 'service-to-product' | 'laid-off' | 'grow' | 'change-field' | 'return' | 'job';
export type Measure = { by: string; need: number; of?: string };
type StepMore = { phase?: number; due?: string; note?: string; measure?: Measure };
export type GoalStep = { id: string; text: string; done: boolean; doneAt: string } & StepMore;
type PlanFields = { situation?: Situation; role?: string; hours?: number; phases?: string[] };
export type Goal = { id: string; title: string; why: string; target: string; status: GoalStatus; steps: GoalStep[]; skills: string[]; jobId?: string; watchId?: string; createdAt: string; updatedAt: string } & PlanFields;
export type GoalDraft = { id?: string; title?: string; why?: string; target?: string; status?: GoalStatus; steps?: ({ id?: string; text: string; done?: boolean } & StepMore)[]; skills?: string[]; jobId?: string; watchId?: string } & PlanFields;

export interface Next {
  files(kind?: FileKind): Promise<Files>;
  /** Asks for a place, sends the bytes straight to storage, then says it is done. `onProgress` gets 0 to 1. */
  upload(kind: FileKind, blob: Blob, name: string, onProgress?: (part: number) => void): Promise<FileRow>;
  /** A five-minute address for one file. Ask again when it is needed; never keep it. */
  fileUrl(id: string): Promise<{ file: FileRow; url: string }>;
  removeFile(id: string): Promise<void>;
  project(id: string): Promise<ProjectFull>;
  ask(q: string, filter?: AskFilter): Promise<Answer>;
  goals(): Promise<Goal[]>;
  saveGoal(g: GoalDraft): Promise<Goal>;
  tickStep(id: string, stepId: string, done: boolean): Promise<Goal>;
  removeGoal(id: string): Promise<void>;
}

const given = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
const wholeGoal = (g: Partial<Goal> & { id: string }): Goal => ({ ...(g.situation ? { situation: g.situation, role: g.role ?? '', hours: g.hours ?? 0, phases: g.phases ?? [] } : {}), id: g.id, title: g.title ?? '', why: g.why ?? '', target: g.target ?? '', status: g.status ?? 'open', steps: g.steps ?? [], skills: g.skills ?? [], jobId: g.jobId || undefined, watchId: g.watchId || undefined, createdAt: g.createdAt ?? '', updatedAt: g.updatedAt ?? '' });
const wholeAnswer = (a: Partial<Answer>, q: string): Answer => ({ q: a.q ?? q, mode: a.mode ?? 'words', count: a.count ?? a.quotes?.length ?? 0, total: a.total, range: a.range ?? null, privateLeftOut: a.privateLeftOut ?? 0, quotes: (a.quotes ?? []).map((x) => ({ ...x, tags: x.tags ?? [], skills: x.skills ?? [], project: x.project ?? '', projectId: x.projectId ?? '', company: x.company ?? '', companyId: x.companyId ?? '', month: x.month ?? x.date.slice(0, 7) })), byMonth: a.byMonth ?? [], byProject: a.byProject ?? [], byCompany: a.byCompany ?? [], skills: a.skills ?? [], followUps: a.followUps ?? [] });

/** Sends the bytes to the address storage gave us, with exactly the headers it was signed for. */
function put(url: string, headers: Record<string, string>, blob: Blob, onProgress?: (part: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const failed = () => reject(new ApiError('The upload did not finish. Check your connection and try again.'));
    if (typeof XMLHttpRequest === 'undefined') { failed(); return; }
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError('Storage did not take that file. Try again.', xhr.status)));
    xhr.onerror = failed; xhr.onabort = failed; xhr.ontimeout = failed;
    xhr.send(blob);
  });
}

type WireFull = { project: Omit<Project, 'images'> & { images?: FullImage[] }; company?: Company | null; entries?: { count?: number; firstDate?: string; lastDate?: string; latest?: WireEntry[]; figures?: WireEntry[] } };

export const liveNext: Next = {
  files: async (kind) => {
    const out = await api.get<Partial<Files>>(`/files${kind ? `?kind=${kind}` : ''}`);
    return { on: out.on !== false, files: out.files ?? [], used: out.used ?? { count: 0, bytes: 0 }, max: out.max ?? { count: 300, bytes: 200 * MB, perKind: { 'project-image': FILE_RULES['project-image'].max, avatar: FILE_RULES.avatar.max, 'page-cover': FILE_RULES['page-cover'].max, document: FILE_RULES.document.max } } };
  },
  upload: async (kind, blob, name, onProgress) => {
    const type = typeOf({ type: blob.type, name });
    const start = await api.post<{ file: FileRow; upload: { url: string; headers?: Record<string, string> } }>('/file-start', { kind, name: name.slice(0, 120), type, size: blob.size });
    onProgress?.(0);
    try { await put(start.upload.url, start.upload.headers ?? { 'content-type': type }, blob, onProgress); }
    catch (e) { api.post('/file-remove', { id: start.file.id }).catch(() => {}); throw e; }
    const done = await api.post<{ file: FileRow }>('/file-done', { id: start.file.id });
    track('file_uploaded', { kind });
    return done.file;
  },
  fileUrl: async (id) => api.get<{ file: FileRow; url: string }>(`/file?id=${encodeURIComponent(id)}`),
  removeFile: async (id) => { await api.post('/file-remove', { id }); track('file_removed'); },
  project: async (id) => {
    const out = await api.get<WireFull>(`/project?id=${encodeURIComponent(id)}`);
    const p = wholeProject({ ...out.project, images: [] });
    return {
      project: { ...p, images: (out.project.images ?? []).filter((i) => i.url).map((i) => ({ ...i, caption: i.caption ?? '' })) },
      company: out.company ?? null,
      entries: { count: out.entries?.count ?? 0, firstDate: out.entries?.firstDate ?? '', lastDate: out.entries?.lastDate ?? '', latest: (out.entries?.latest ?? []).map(fromWire), figures: (out.entries?.figures ?? []).map(fromWire) },
    };
  },
  ask: async (q, filter = {}) => wholeAnswer(await api.post<Partial<Answer>>('/ask', { q, ...given(filter) }), q),
  goals: async () => ((await api.get<{ goals?: Goal[] }>('/goals')).goals ?? []).map(wholeGoal),
  saveGoal: async (g) => wholeGoal((await api.post<{ goal: Goal }>('/goal', given(g))).goal),
  tickStep: async (id, stepId, done) => wholeGoal((await api.post<{ goal: Goal }>('/goal-step', { id, stepId, done })).goal),
  removeGoal: async (id) => { await api.post('/goal-remove', { id }); },
};

// ---- The same, on made-up data. Everyone and everything below is invented. ----

const DAY = 86400000;
const dayOf = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "Sep 2026", "05/2026" or "2025" as "2026-09", "2026-05" or "2025"; anything else as "". */
function monthOf(text: string) {
  const t = text.trim().toLowerCase();
  let m = /^(\d{2})\/(\d{4})$/.exec(t);
  if (m) return `${m[2]}-${m[1]}`;
  m = /^([a-z]{3})[a-z]* (\d{4})$/.exec(t);
  if (m && MONTHS.includes(m[1])) return `${m[2]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}`;
  return /^\d{4}$/.test(t) ? t : '';
}
const span = (text: string) => { const [a, b = ''] = text.split(' to '); return { start: monthOf(a), end: monthOf(b) }; };

/** A cover for a made-up project: a few plain shapes in the brand's colours, drawn here. Not a photograph of anything. */
function sampleCover(i: number) {
  const sets = [['#14161a', '#ff5a1f', '#f6f4ee'], ['#1fa59c', '#14161a', '#f6f4ee'], ['#f2b705', '#14161a', '#fffdf8'], ['#2456c9', '#f2b705', '#f6f4ee'], ['#e9e5da', '#ff5a1f', '#14161a'], ['#7a3fb0', '#f2b705', '#f6f4ee']];
  const [bg, a, b] = sets[i % sets.length];
  const bars = [0, 1, 2, 3].map((k) => `<rect x="${72 + ((i * 37 + k * 53) % 120)}" y="${96 + k * 52}" width="${420 - ((i * 61 + k * 97) % 260)}" height="26" rx="13" fill="${k === (i % 4) ? a : b}" opacity="${k === (i % 4) ? 1 : 0.85}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" fill="${bg}"/>${bars}<circle cx="${520 - (i % 3) * 30}" cy="${90 + (i % 4) * 22}" r="34" fill="${a}"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

type SampleWork = { companies: Company[]; projects: Project[] };
const SAMPLE_OUTCOME: Record<string, [string, number | null, string]> = {
  'Postgres 16 migration': ['Every table moved with no downtime, and the old server was switched off.', 4, 'Led the move'],
  'Tracking API': ['The shipment list answers in a quarter of the time it did, and customers get signed webhooks.', 6, 'Backend engineer'],
  'Faster booking page': ['Started in a hack week and went to production.', 3, 'Built it with two others'],
  'Billing rewrite': ['One bad record no longer stops the night\'s billing.', 2, 'Engineer'],
  Pagewatch: ['Open source, and used to watch its own status page.', 1, 'Author'],
};
function makeSampleWork(): SampleWork {
  const companies: Company[] = WORK.filter((w) => w.role).map((w, i) => ({ id: `c${i}`, name: w.name, industry: w.industry, role: w.role, ...span(w.years), place: w.place, confidential: w.confidential, alias: w.alias, website: COMPANY_SITES[w.name] ?? '', icon: COMPANY_ICONS[w.name] ?? '' }));
  const projects: Project[] = PROJECT_INFO.map((p, i) => {
    const company = companies.find((c) => c.name === p.company);
    const told = STORIES[p.name] ?? {}, captions = told.captions ?? [''];
    const linkList: ProjectLink[] = told.links ?? p.links.map((l) => (l.includes('.') ? { label: '', url: `https://${l}` } : { label: l[0].toUpperCase() + l.slice(1), url: `https://docs.example.com/${slug(l)}` }));
    const [outcome, teamSize, role] = SAMPLE_OUTCOME[p.name] ?? ['', null, ''];
    const now = /now|ongoing/i.test(p.dates);
    return wholeProject({
      id: `p-${slug(p.name)}`, name: p.name, companyId: company?.id, about: p.what, summary: p.what.split('. ')[0].replace(/\.$/, '') + '.', highlights: told.did ?? p.features, tech: p.tech,
      kind: told.kind, problem: told.problem, features: told.features, featureList: told.features?.map((text, k) => ({ text, fileId: i < 8 && k < captions.length && captions[k] ? `s-cover-${i + k * 20}` : '', taskId: '' })), results: told.results?.map((r) => ({ value: '', before: '', after: '', how: '', entryId: '', ...r })), learned: told.learned,
      role, status: now ? 'building' : 'shipped', ...(p.dates === 'Ongoing' ? { start: told.start ?? '', end: '' } : span(p.dates)), outcome, teamSize,
      links: linkList.map((l) => l.url), linkList, images: i < 8 ? captions.map((caption, k) => ({ fileId: `s-cover-${i + k * 20}`, caption })) : [], cover: i < 8 ? `s-cover-${i}` : '', coverUrl: i < 8 ? sampleCover(i) : undefined,
    });
  });
  return { companies, projects: projects.sort((a, b) => a.name.localeCompare(b.name)) };
}

// One made-up set per page load, shared by every screen, with a way to hear about changes.
let sampleWork: SampleWork | null = null;
const heard = new Set<() => void>();
const getWork = () => (sampleWork ??= makeSampleWork());
const setWork = (next: SampleWork) => { sampleWork = next; heard.forEach((f) => f()); };
const hear = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
const sampleFiles = new Map<string, { row: FileRow; url: string }>();

const sampleEntryDay = (e: Entry) => dayOf(e.daysAgo);
const KIND_SAYS: Record<Kind, string> = { worked: 'what you worked on', learned: 'what you learned', challenge: 'what was hard' };
const wordsOf = (text: string) => text.toLowerCase().split(/[^a-z0-9+#.]+/).filter((w) => w.length > 2 && !['the', 'and', 'what', 'did', 'have', 'with', 'for', 'was', 'how', 'when', 'where', 'you', 'about', 'that', 'this', 'last', 'month', 'year'].includes(w));

/** Ask, on the made-up log: the entries that share words with the question, grouped the way the API groups them. */
function sampleAsk(q: string, filter: AskFilter): Answer {
  const { companies, projects } = getWork();
  const want = wordsOf(q);
  const all = ENTRIES.map((e) => {
    const project = projects.find((p) => p.name === e.project);
    const company = companies.find((c) => c.id === project?.companyId);
    const hay = `${e.text} ${e.tags.join(' ')} ${e.project ?? ''} ${company?.name ?? ''} ${e.kind}`.toLowerCase();
    const score = want.length ? want.filter((w) => hay.includes(w.replace(/(ed|s)$/, ''))).length / want.length : 1;
    const date = sampleEntryDay(e);
    return { id: e.id, date, month: date.slice(0, 7), text: e.text, kind: e.kind, tags: e.tags, skills: e.skills ?? [], project: project?.name ?? e.project ?? '', projectId: project?.id ?? '', company: company?.name ?? '', companyId: company?.id ?? '', private: !!e.sensitive, score } satisfies Quote;
  }).filter((x) => x.score > 0 && (!filter.kind || x.kind === filter.kind) && (!filter.tag || x.tags.includes(filter.tag)) && (!filter.projectId || x.projectId === filter.projectId) && (!filter.from || x.date >= filter.from) && (!filter.to || x.date <= filter.to));
  const privateLeftOut = filter.includePrivate ? 0 : all.filter((x) => x.private).length;
  const quotes = all.filter((x) => filter.includePrivate || !x.private).sort((a, b) => b.score - a.score || b.date.localeCompare(a.date)).slice(0, 30);
  const group = <K extends string>(key: (x: Quote) => K) => { const m = new Map<K, Quote[]>(); for (const x of quotes) m.set(key(x), [...(m.get(key(x)) ?? []), x]); return [...m.entries()]; };
  const byProject = group((x) => x.projectId).map(([projectId, list]) => ({ projectId, project: list[0].projectId ? list[0].project : '', companyId: list[0].companyId, company: list[0].company, count: list.length, ids: list.map((x) => x.id) })).sort((a, b) => b.count - a.count);
  const days = quotes.map((x) => x.date).sort();
  const followUps: Answer['followUps'] = [];
  if (!filter.projectId && byProject.length > 1 && byProject[0].projectId) followUps.push({ label: `Only ${byProject[0].project} (${byProject[0].count})`, filter: { projectId: byProject[0].projectId } });
  for (const kind of ['worked', 'learned', 'challenge'] as const) { const n = quotes.filter((x) => x.kind === kind).length; if (!filter.kind && n > 0 && n < quotes.length && followUps.length < 4) followUps.push({ label: `Only ${KIND_SAYS[kind]} (${n})`, filter: { kind } }); }
  if (privateLeftOut > 0) followUps.push({ label: `Include ${privateLeftOut} private ${privateLeftOut === 1 ? 'entry' : 'entries'}`, filter: { includePrivate: true } });
  const tags = new Map<string, number>();
  for (const x of quotes) for (const t of x.tags) tags.set(t, (tags.get(t) ?? 0) + 1);
  return {
    q, mode: 'words', count: quotes.length, total: all.filter((x) => filter.includePrivate || !x.private).length, range: days.length ? { from: days[0], to: days[days.length - 1] } : null, privateLeftOut, quotes,
    byMonth: group((x) => x.month).map(([month, list]) => ({ month, count: list.length, ids: list.map((x) => x.id) })).sort((a, b) => b.month.localeCompare(a.month)),
    byProject,
    byCompany: group((x) => x.companyId).map(([companyId, list]) => ({ companyId, company: list[0].company, count: list.length, ids: list.map((x) => x.id) })).sort((a, b) => b.count - a.count),
    skills: [...tags.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, count]) => ({ name, count })),
    followUps: followUps.slice(0, 5),
  };
}

export function makeSampleNext(): Next {
  let n = 0;
  const id = (p: string) => `${p}${Date.now().toString(36)}${++n}`;
  const now = () => new Date().toISOString();
  let goals: Goal[] = GOALS.map((g, i) => wholeGoal({
    id: g.id, title: g.title, why: g.why, target: monthOf(g.due), status: 'open', skills: g.kind === 'Certification' ? [] : g.missing.filter((m) => m.split(' ').length < 3).slice(0, 3),
    steps: g.steps.map((s, k) => ({ id: `${g.id}s${k}`, text: s.text, done: s.done, doneAt: s.done ? dayOf(30 - k * 4) : '' })),
    watchId: g.kind === 'Target company' ? `w${Math.max(0, COMPANIES.findIndex((c) => c.name === g.title))}` : undefined,
    createdAt: new Date(Date.now() - (40 + i) * DAY).toISOString(), updatedAt: new Date(Date.now() - i * DAY).toISOString(),
  }));
  return {
    files: async (kind) => { const files = [...sampleFiles.values()].map((f) => f.row).filter((f) => !kind || f.kind === kind); return { on: true, files, used: { count: files.length, bytes: files.reduce((a, f) => a + f.size, 0) }, max: { count: 300, bytes: 200 * MB, perKind: { 'project-image': FILE_RULES['project-image'].max, avatar: FILE_RULES.avatar.max, 'page-cover': FILE_RULES['page-cover'].max, document: FILE_RULES.document.max } } }; },
    upload: async (kind, blob, name, onProgress) => {
      // A guest's file stays in this browser tab: it is shown from memory and sent nowhere.
      for (const part of [0.3, 0.7, 1]) { await new Promise((r) => setTimeout(r, 120)); onProgress?.(part); }
      const row: FileRow = { id: id('s-file-'), kind, name, type: typeOf({ type: blob.type, name }), size: blob.size, status: 'ready', createdAt: now() };
      sampleFiles.set(row.id, { row, url: URL.createObjectURL(blob) });
      return row;
    },
    fileUrl: async (fid) => {
      const kept = sampleFiles.get(fid);
      if (kept) return { file: kept.row, url: kept.url };
      const cover = /^s-cover-(\d+)$/.exec(fid);
      if (cover) return { file: { id: fid, kind: 'project-image', name: 'Cover', type: 'image/svg+xml', size: 0, status: 'ready', createdAt: '' }, url: sampleCover(Number(cover[1])) };
      throw new Error('That file is no longer here.');
    },
    removeFile: async (fid) => { const kept = sampleFiles.get(fid); if (kept) { URL.revokeObjectURL(kept.url); sampleFiles.delete(fid); } },
    project: async (pid) => {
      const { companies, projects } = getWork();
      const p = projects.find((x) => x.id === pid);
      if (!p) throw new Error('That project is no longer here.');
      const url = (fid: string) => sampleFiles.get(fid)?.url ?? (/^s-cover-(\d+)$/.test(fid) ? sampleCover(Number(fid.slice(8))) : '');
      const mine = ENTRIES.filter((e) => e.project === p.name);
      const days = mine.map(sampleEntryDay).sort();
      return { project: { ...p, images: p.images.map((i) => ({ ...i, url: url(i.fileId) })).filter((i) => i.url) }, company: companies.find((c) => c.id === p.companyId) ?? null, entries: { count: mine.length, firstDate: days[0] ?? '', lastDate: days[days.length - 1] ?? '', latest: mine.slice(0, 5), figures: mine.filter((e) => holdsFigure(e.text)).slice(0, 5) } };
    },
    ask: async (q, filter = {}) => sampleAsk(q, filter),
    goals: async () => goals,
    saveGoal: async (g) => {
      const steps = (old: GoalStep[]) => (g.steps ?? old).map((s) => { const was = old.find((x) => x.id === s.id); const done = s.done ?? was?.done ?? false; return { ...was, ...given(s), id: was?.id ?? id('st'), text: s.text, done, doneAt: done ? was?.doneAt || dayOf(0) : '' }; });
      if (g.id) {
        goals = goals.map((x) => (x.id === g.id ? { ...x, ...given(g), id: x.id, steps: steps(x.steps), jobId: g.jobId === '' ? undefined : g.jobId ?? x.jobId, watchId: g.watchId === '' ? undefined : g.watchId ?? x.watchId, updatedAt: now() } as Goal : x));
        const one = goals.find((x) => x.id === g.id);
        if (!one) throw new Error('That goal is no longer here.');
        return one;
      }
      const one = wholeGoal({ situation: g.situation, role: g.role, hours: g.hours, phases: g.phases, id: id('g-'), title: g.title ?? '', why: g.why, target: g.target, status: g.status, steps: steps([]), skills: g.skills, jobId: g.jobId || undefined, watchId: g.watchId || undefined, createdAt: now(), updatedAt: now() });
      goals = [one, ...goals];
      return one;
    },
    tickStep: async (gid, stepId, done) => {
      goals = goals.map((x) => (x.id === gid ? { ...x, steps: x.steps.map((s) => (s.id === stepId ? { ...s, done, doneAt: done ? dayOf(0) : '' } : s)), updatedAt: now() } : x));
      const one = goals.find((x) => x.id === gid);
      if (!one) throw new Error('That goal is no longer here.');
      return one;
    },
    removeGoal: async (gid) => { goals = goals.filter((x) => x.id !== gid); },
  };
}

let sample: Next | null = null;
export function useNext(): Next {
  const isLive = useLive();
  return useMemo(() => (isLive ? liveNext : (sample ??= makeSampleNext())), [isLive]);
}

// ---- Companies and projects, for a signed-in person and a guest alike ----

export type WorkData = {
  live: boolean; companies: Company[]; projects: Project[]; loading: boolean; failed: string | null; reload: () => void;
  /** Each answers what was saved, or a plain line that says why it was not. */
  saveCompany: (c: Partial<Company>) => Promise<Company | string>;
  saveProject: (p: ProjectDraft) => Promise<Project | string>;
  /** Null when it worked, or a plain line that says why it did not. */
  removeCompany: (id: string) => Promise<string | null>;
  /** Reads the icon of the company's site again, or takes it off. */
  companyIcon: (id: string, remove?: boolean) => Promise<Company | string>;
  removeProject: (id: string) => Promise<string | null>;
};

const byStart = (all: Company[]) => [...all].sort((a, b) => (b.start || '').localeCompare(a.start || ''));
export const sampleUrl = (id: string) => (id ? sampleFiles.get(id)?.url ?? (/^s-cover-\d+$/.test(id) ? sampleCover(Number(id.slice(8))) : undefined) : undefined);
const sampleData: Omit<WorkData, 'companies' | 'projects' | 'live'> = {
  loading: false, failed: null, reload: () => {},
  saveCompany: async (c) => {
    const w = getWork(), was = w.companies.find((x) => x.id === c.id);
    if (c.website !== undefined && c.website !== (was?.website ?? '')) c = { ...c, icon: '' };   // the icon was the old site's
    const one: Company = { id: c.id ?? `c-${Date.now().toString(36)}`, name: '', industry: '', role: '', start: '', end: '', place: '', confidential: false, alias: '', ...w.companies.find((x) => x.id === c.id), ...given(c) } as Company;
    setWork({ ...w, companies: byStart(w.companies.some((x) => x.id === one.id) ? w.companies.map((x) => (x.id === one.id ? one : x)) : [...w.companies, one]) });
    return one;
  },
  saveProject: async (p) => {
    const w = getWork();
    const old = w.projects.find((x) => x.id === p.id);
    const linkList = p.links ? p.links.map((l) => (typeof l === 'string' ? { label: '', url: l } : l)) : old?.linkList ?? [];
    const images = p.images ?? old?.images ?? [];
    const cover = p.cover !== undefined ? p.cover : old?.cover ?? '';
    const coverId = images.some((i) => i.fileId === cover) ? cover : '';
    const mark = p.iconImage ?? old?.iconImage ?? '', markId = images.some((i) => i.fileId === mark) ? mark : '';
    const had = new Map((old?.featureList ?? []).map((f) => [f.text.toLowerCase(), f]));
    const featureList = (p.features ?? old?.featureList ?? []).map((f) => (typeof f === 'string' ? { fileId: '', taskId: '', ...had.get(f.toLowerCase()), text: f } : { fileId: '', taskId: '', ...f }))
      .map((f) => ({ ...f, fileId: images.some((i) => i.fileId === f.fileId) ? f.fileId : '' }));
    const one = wholeProject({ ...old, ...(given(p) as Partial<Project>), featureList, features: featureList.map((f) => f.text), id: old?.id ?? `p-${Date.now().toString(36)}`, name: p.name ?? old?.name ?? '', companyId: p.companyId === '' ? undefined : p.companyId ?? old?.companyId, linkList, links: linkList.map((l) => l.url), images, cover: coverId,
      coverUrl: sampleUrl(coverId), iconImage: markId, iconUrl: sampleUrl(markId) });
    setWork({ ...w, projects: (old ? w.projects.map((x) => (x.id === one.id ? one : x)) : [...w.projects, one]).sort((a, b) => a.name.localeCompare(b.name)) });
    return one;
  },
  companyIcon: async (cid, remove) => { const c = getWork().companies.find((x) => x.id === cid); return !c ? 'That company is no longer here.' : remove ? sampleData.saveCompany({ id: cid, icon: '' }) : 'Guest mode: nothing is sent, so we cannot read an icon from the site.'; },
  removeCompany: async (cid) => { const w = getWork(); setWork({ companies: w.companies.filter((c) => c.id !== cid), projects: w.projects.map((p) => (p.companyId === cid ? { ...p, companyId: undefined } : p)) }); return null; },
  removeProject: async (pid) => { const w = getWork(); setWork({ ...w, projects: w.projects.filter((p) => p.id !== pid) }); return null; },
};

export function useWorkData(): WorkData {
  const isLive = useLive();
  const work = useWork();
  const made = useSyncExternalStore(hear, getWork, getWork);
  return useMemo<WorkData>(() => (isLive
    ? { live: true, companies: work.companies, projects: work.projects, loading: work.loading, failed: work.failed, reload: work.reload, saveCompany: work.putCompany, saveProject: work.putProject, companyIcon: work.companyIcon, removeCompany: work.removeCompany, removeProject: work.removeProject }
    : { live: false, companies: made.companies, projects: made.projects, ...sampleData }), [isLive, work, made]);
}

/** The entries filed under a project, from the ones on screen: by its id, or (older entries and the made-up log) by its name. */
export const filedUnder = (entries: Entry[], p: { id: string; name: string }) => entries.filter((e) => e.projectId === p.id || (!e.projectId && e.project === p.name));
