// Where the screens' data comes from. Screens never know which one is in use: the store picks while
// the app runs. `makeSampleRepo()` is the designed screens' data (in memory, gone on reload), used by
// the sample and preview builds and by a guest. `apiRepo` is the same thing over the app API
// (services/app), used for a signed-in person in the live build: saved to their account.
import { api } from '@/lib/api';

import { ENTRIES, PERSON, PROFILE, type Entry, type Kind, kindNow } from './sample';

/** `place`, `about`, `targetRole` and `links` are kept by the API; on sample data they start empty. */
export type Education = { school: string; degree: string; start: string; end: string };
/** `avatar` is the id of the person's picture (a file), `avatarUrl` a five-minute address for it. */
export type Profile = { name: string; headline: string; place?: string; about?: string; targetRole?: string; /** Up to five that interest them. */ industries?: string[]; links?: string[]; education?: Education[]; languages?: string[]; certificates?: string[]; avatar?: string; avatarUrl?: string };
/** What a person gives to make an entry. The rest (id, day, time) is filled in for them. */
export type EntryDraft = { text: string; kind: Kind; tags: string[]; link?: string; links?: string[]; project?: string; projectId?: string; /** For work under no project. */ companyId?: string; sensitive?: boolean; skills?: string[]; gif?: string; /** The day it belongs to (2027-01-01). Left out: today. */ date?: string };

export type EntryPage = { entries: Entry[]; next?: string };

export interface Repository {
  /** What can be shown before anything has loaded. Only the sample has it. */
  initial?: { profile: Profile; entries: Entry[] };
  profile(): Promise<Profile>;
  saveProfile(change: Partial<Profile>): Promise<Profile>;
  /** Newest first, a page at a time. `before` is the `next` of the page before. */
  entries(before?: string): Promise<EntryPage>;
  addEntry(draft: EntryDraft): Promise<Entry>;
  updateEntry(id: string, change: Partial<EntryDraft>): Promise<Entry>;
  removeEntry(id: string): Promise<void>;
}

const clock = () => new Date().toTimeString().slice(0, 5);
/** How many days back a day (2027-01-01) is from today, in the person's own time. Never below 0. */
export function daysAgoOf(date: string) {
  const day = new Date(`${date}T00:00:00`), today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - day.getTime()) / 86400000));
}

/** An entry with a change made to it, as it will look once it is saved. */
export function applied(e: Entry, { date, ...change }: Partial<EntryDraft>): Entry {
  const next: Entry = { ...e, ...change };
  if (change.links) next.link = change.links[0];
  if (change.projectId) next.companyId = undefined;   // the project says which company it is
  if (date) { next.daysAgo = daysAgoOf(date); next.span = undefined; }
  for (const k of ['project', 'projectId', 'companyId', 'gif', 'link'] as const) if (!next[k]) delete next[k];   // "" takes it off
  return next;
}

function makeSampleRepo(): Repository {
  let profile: Profile = { name: PERSON.name, headline: PROFILE.headline, place: PROFILE.place, about: '', targetRole: PERSON.goal, links: PROFILE.links, education: [{ school: 'Westfield Institute of Technology', degree: 'Bachelor of Engineering, Computer Science', start: '2012', end: '2016' }] };
  let entries = ENTRIES;
  let made = 0;
  const find = (id: string) => {
    const entry = entries.find((e) => e.id === id);
    if (!entry) throw new Error('That entry is no longer here.');
    return entry;
  };
  return {
    initial: { profile, entries },
    profile: async () => profile,
    saveProfile: async (change) => (profile = { ...profile, ...change }),
    entries: async () => ({ entries }),
    addEntry: async (draft) => {
      const { date, ...rest } = draft;
      const entry: Entry = { id: `n${++made}`, daysAgo: date ? daysAgoOf(date) : 0, time: clock(), ...rest };
      entries = [entry, ...entries];
      return entry;
    },
    updateEntry: async (id, change) => {
      const next = applied(find(id), change);
      entries = entries.map((e) => (e.id === id ? next : e));
      return next;
    },
    removeEntry: async (id) => { entries = entries.filter((e) => e.id !== id); },
  };
}

// An entry as the API sends it: dated text with tags and links (`Entry` in
// packages/shared/src/model.ts).
export type WireEntry = { id: string; date: string; text: string; tags?: string[]; links?: string[]; kind?: Kind; project?: string; projectId?: string; skills?: string[]; gif?: string; private?: boolean; createdAt?: string; companyId?: string; dateFrom?: string; dateTo?: string };
type Answer = { entry: WireEntry };

/** The person's own day, as 2027-01-01. The server only knows UTC, so the app says which day it is. */
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function fromWire(w: WireEntry): Entry {
  return {
    id: w.id, text: w.text, kind: kindNow(w.kind), tags: w.tags ?? [], link: w.links?.[0], links: w.links, project: w.project, sensitive: w.private,
    projectId: w.projectId || undefined, skills: w.skills ?? [], gif: w.gif || undefined,
    companyId: w.companyId || undefined, span: w.dateFrom ? { from: w.dateFrom, to: w.dateTo ?? '' } : undefined,
    daysAgo: daysAgoOf(w.date),
    time: w.createdAt ? new Date(w.createdAt).toTimeString().slice(0, 5) : '',
  };
}
// A field left out is left alone by the API. An empty project takes the project off.
const toWire = (d: Partial<EntryDraft>) => ({ text: d.text, kind: d.kind, tags: d.tags, links: d.links ?? (d.link === undefined ? undefined : [d.link]), companyId: d.companyId, project: d.project, projectId: d.projectId, skills: d.skills, gif: d.gif, private: d.sensitive });

const whole = (me: Partial<Profile>): Profile => ({ name: me.name ?? '', headline: me.headline ?? '', place: me.place ?? '', about: me.about ?? '', targetRole: me.targetRole ?? '', industries: me.industries ?? [], links: me.links ?? [], education: me.education ?? [], languages: me.languages ?? [], certificates: me.certificates ?? [], avatar: me.avatar ?? '', avatarUrl: me.avatarUrl ?? '' });

// The app API (the contract is services/app/API.md): GET /me, POST /me, GET /entries, POST /entry,
// POST /entry-remove. Who is asking is the sign-in token alone (`lib/api.ts` adds it); no id of a
// person is ever sent. The other routes are in `data/live.ts`.
const apiRepo: Repository = {
  profile: async () => whole(await api.get<Partial<Profile>>('/me')),
  saveProfile: async ({ avatarUrl: _shown, ...change }) => whole(await api.post<Partial<Profile>>('/me', change)),
  entries: async (before) => {
    const page = await api.get<{ entries?: WireEntry[]; next?: string | null }>(`/entries${before ? `?before=${encodeURIComponent(before)}` : ''}`);
    return { entries: (page.entries ?? []).map(fromWire), next: page.next ?? undefined };
  },
  addEntry: async (draft) => fromWire((await api.post<Answer>('/entry', { ...toWire(draft), date: draft.date ?? localDay() })).entry),
  updateEntry: async (id, change) => fromWire((await api.post<Answer>('/entry', { id, ...toWire(change), date: change.date })).entry),
  removeEntry: async (id) => { await api.post('/entry-remove', { id }); },
};

export { apiRepo, makeSampleRepo };
