// Where the screens' data comes from. Screens never know which one is in use: the store picks by
// `config.mode`. `sampleRepo` is the designed screens' data (in memory, gone on reload). `apiRepo`
// is the same thing over the app API (services/app), used in live mode: saved to the person's account.
import { api } from '@/lib/api';
import { config } from '@/lib/config';

import { ENTRIES, PERSON, PROFILE, type Entry, type Kind } from './sample';

export type Profile = { name: string; headline: string };
/** What a person gives to make an entry. The rest (id, day, time) is filled in for them. */
export type EntryDraft = { text: string; kind: Kind; tags: string[]; link?: string; project?: string; sensitive?: boolean };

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

function makeSampleRepo(): Repository {
  let profile: Profile = { name: PERSON.name, headline: PROFILE.headline };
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
      const entry: Entry = { id: `n${++made}`, daysAgo: 0, time: clock(), ...draft };
      entries = [entry, ...entries];
      return entry;
    },
    updateEntry: async (id, change) => {
      const next = { ...find(id), ...change };
      entries = entries.map((e) => (e.id === id ? next : e));
      return next;
    },
    removeEntry: async (id) => { entries = entries.filter((e) => e.id !== id); },
  };
}

// An entry as the API sends it: dated text with tags and links (`Entry` in
// packages/shared/src/model.ts).
type WireEntry = { id: string; date: string; text: string; tags?: string[]; links?: string[]; kind?: Kind; project?: string; private?: boolean; createdAt?: string };
type Answer = { entry: WireEntry };

const DAY = 86400000;
/** The person's own day, as 2027-01-01. The server only knows UTC, so the app says which day it is. */
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function fromWire(w: WireEntry): Entry {
  const day = new Date(`${w.date}T00:00:00`), today = new Date();
  today.setHours(0, 0, 0, 0);
  return {
    id: w.id, text: w.text, kind: w.kind ?? 'shipped', tags: w.tags ?? [], link: w.links?.[0], project: w.project, sensitive: w.private,
    daysAgo: Math.max(0, Math.round((today.getTime() - day.getTime()) / DAY)),
    time: w.createdAt ? new Date(w.createdAt).toTimeString().slice(0, 5) : '',
  };
}
// A field left out is left alone by the API. An empty project takes the project off.
const toWire = (d: Partial<EntryDraft>) => ({ text: d.text, kind: d.kind, tags: d.tags, links: d.link === undefined ? undefined : [d.link], project: d.project, private: d.sensitive });

// The app API: GET /me, POST /me, GET /entries, POST /entry, POST /entry-remove. Who is asking is the
// sign-in token alone (`lib/api.ts` adds it); no id of a person is ever sent.
const apiRepo: Repository = {
  profile: async () => { const me = await api.get<Partial<Profile>>('/me'); return { name: me.name ?? '', headline: me.headline ?? '' }; },
  saveProfile: async (change) => { const me = await api.post<Partial<Profile>>('/me', change); return { name: me.name ?? '', headline: me.headline ?? '' }; },
  entries: async (before) => {
    const page = await api.get<{ entries?: WireEntry[]; next?: string | null }>(`/entries${before ? `?before=${encodeURIComponent(before)}` : ''}`);
    return { entries: (page.entries ?? []).map(fromWire), next: page.next ?? undefined };
  },
  addEntry: async (draft) => fromWire((await api.post<Answer>('/entry', { ...toWire(draft), date: localDay() })).entry),
  updateEntry: async (id, change) => fromWire((await api.post<Answer>('/entry', { id, ...toWire(change) })).entry),
  removeEntry: async (id) => { await api.post('/entry-remove', { id }); },
};

export const sampleRepo = makeSampleRepo();
export { apiRepo };
export const repo: Repository = config.mode === 'live' ? apiRepo : sampleRepo;
