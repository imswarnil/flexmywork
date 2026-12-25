// Where the screens' data comes from. Screens never know which one is in use: the store picks by
// `config.mode`. `sampleRepo` is what the app does today (in memory, gone on reload). `apiRepo`
// is the same thing over the API, for when sign-in and the app table exist.
import { api } from '@/lib/api';
import { config } from '@/lib/config';

import { ENTRIES, PERSON, PROFILE, type Entry, type Kind } from './sample';

export type Profile = { name: string; headline: string };
/** What a person gives to make an entry. The rest (id, day, time) is filled in for them. */
export type EntryDraft = { text: string; kind: Kind; tags: string[]; link?: string; project?: string; sensitive?: boolean };

export interface Repository {
  /** What can be shown before anything has loaded. Only the sample has it. */
  initial?: { profile: Profile; entries: Entry[] };
  profile(): Promise<Profile>;
  saveProfile(change: Partial<Profile>): Promise<Profile>;
  /** Newest first. */
  entries(): Promise<Entry[]>;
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
    entries: async () => entries,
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
// packages/shared/src/model.ts), plus the three things the screens also show.
type WireEntry = { id: string; date: string; text: string; tags?: string[]; links?: string[]; kind?: Kind; project?: string; private?: boolean; createdAt?: string };

const DAY = 86400000;
function fromWire(w: WireEntry): Entry {
  const day = new Date(`${w.date}T00:00:00`), today = new Date();
  today.setHours(0, 0, 0, 0);
  return {
    id: w.id, text: w.text, kind: w.kind ?? 'shipped', tags: w.tags ?? [], link: w.links?.[0], project: w.project, sensitive: w.private,
    daysAgo: Math.max(0, Math.round((today.getTime() - day.getTime()) / DAY)),
    time: w.createdAt ? new Date(w.createdAt).toTimeString().slice(0, 5) : '',
  };
}
const toWire = (d: Partial<EntryDraft>) => ({ text: d.text, kind: d.kind, tags: d.tags, links: d.link === undefined ? undefined : [d.link], project: d.project, private: d.sensitive });

// NOT TESTED: there is no backend for these paths yet. The paths and shapes are the plan, and may
// change when the API is written. Only GET and POST, and no 404s, as the rest of our API does.
const apiRepo: Repository = {
  profile: async () => { const me = await api.get<Partial<Profile>>('/me'); return { name: me.name ?? '', headline: me.headline ?? '' }; },
  saveProfile: async (change) => { const me = await api.post<Partial<Profile>>('/me', change); return { name: me.name ?? '', headline: me.headline ?? '' }; },
  entries: async () => ((await api.get<{ entries?: WireEntry[] }>('/entries')).entries ?? []).map(fromWire),
  addEntry: async (draft) => fromWire((await api.post<{ entry: WireEntry }>('/entries', toWire(draft))).entry),
  updateEntry: async (id, change) => fromWire((await api.post<{ entry: WireEntry }>('/entries/update', { id, ...toWire(change) })).entry),
  removeEntry: async (id) => { await api.post('/entries/remove', { id }); },
};

export const sampleRepo = makeSampleRepo();
export { apiRepo };
export const repo: Repository = config.mode === 'live' ? apiRepo : sampleRepo;
