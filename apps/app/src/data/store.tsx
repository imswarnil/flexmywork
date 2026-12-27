// What the screens share: the person's profile, the list of entries, the search box's text, and a
// signal that asks the work log to open its composer. The data comes from a repository (`repo.ts`):
// sample data by default and for a guest, the API in the live build once the person is signed in.
// The provider is made again when a person enters or leaves guest mode (`key` in app/_layout.tsx),
// so nothing of one is ever shown to the other.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';
import { useLive, useSession } from '@/lib/session';

import { makeQueue } from './optimistic';
import { apiRepo, applied, makeSampleRepo, type EntryDraft, type Profile } from './repo';
import type { Entry, Kind } from './sample';

type Store = {
  entries: Entry[];
  /** Each of these answers true when it was saved, false when it failed (`error` then says why). */
  add: (text: string, kind: Kind, tags: string[], project?: string, sensitive?: boolean, more?: Pick<EntryDraft, 'skills' | 'gif' | 'projectId' | 'companyId' | 'date'>) => Promise<boolean>;
  update: (id: string, change: Partial<EntryDraft>) => Promise<boolean>;
  /** The same, on screen at once and saved behind it. Null when it was saved; else a plain line, and the entry is as it was. */
  change: (id: string, change: Partial<EntryDraft>) => Promise<string | null>;
  remove: (id: string) => Promise<boolean>;
  /** True when there are older entries not loaded yet. `loadMore` brings the next page. */
  more: boolean; loadMore: () => void;
  profile: Profile;
  saveProfile: (change: Partial<Profile>) => Promise<boolean>;
  /** After the server changed the profile for us (filling it from a resume). */
  putProfile: (profile: Profile) => void;
  /** True while the first load is on its way (never in sample mode). */
  loading: boolean;
  /** True when the first load failed, so nothing is on screen. `reload` tries again. */
  failed: boolean; reload: () => void;
  /** A plain line about the last thing that failed, or null. */
  error: string | null;
  query: string; setQuery: (q: string) => void;
  compose: number; askCompose: () => void;
};
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const live = useLive();
  const [repo] = useState(() => (live ? apiRepo : makeSampleRepo()));
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [entries, setEntries] = useState<Entry[]>(repo.initial?.entries ?? []);
  const [profile, setProfile] = useState<Profile>(repo.initial?.profile ?? { name: '', headline: '' });
  const [loading, setLoading] = useState(!repo.initial);
  const [error, setError] = useState<string | null>(null);
  const [next, setNext] = useState<string | undefined>();
  const [query, setQuery] = useState('');
  const [compose, setCompose] = useState(0);
  const [queue] = useState(() => makeQueue<Entry, Partial<EntryDraft>>(applied, (id, change) => repo.updateEntry(id, change)));
  const onScreen = useRef(entries);
  useEffect(() => { onScreen.current = entries; });

  // Live mode: load once the person is signed in, and forget everything when they sign out.
  const userId = session.status === 'in' ? session.user?.id : undefined;
  useEffect(() => {
    if (repo.initial) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- forgetting one person's data when they sign out
    if (!userId) { setEntries([]); setNext(undefined); setProfile({ name: '', headline: '' }); return; }
    let gone = false;
    setLoading(true);
    Promise.all([repo.profile(), repo.entries()]).then(
      ([p, page]) => { if (!gone) { setProfile(p); setEntries(page.entries); setNext(page.next); setError(null); setFailed(false); setLoading(false); } },
      (e) => { if (!gone) { setError(messageOf(e)); setFailed(true); setLoading(false); } },
    );
    return () => { gone = true; };
  }, [repo, userId, tries]);

  const value = useMemo<Store>(() => {
    const fail = (e: unknown) => { setError(messageOf(e)); return false; };
    const ok = () => { setError(null); return true; };
    return {
      entries, profile, loading, error, query, setQuery, compose, failed,
      reload: () => setTries((n) => n + 1),
      more: next !== undefined,
      loadMore: () => {
        if (next === undefined) return;
        repo.entries(next).then((page) => { setEntries((all) => [...all, ...page.entries.filter((e) => !all.some((a) => a.id === e.id))]); setNext(page.next); setError(null); }, fail);
      },
      askCompose: () => setCompose((n) => n + 1),
      add: (text, kind, tags, project, sensitive, more) =>
        repo.addEntry({ text, kind, tags, project, sensitive, ...more }).then((entry) => {
          setEntries((all) => [entry, ...all]);
          track('entry_added', { kind, with_gif: !!more?.gif, with_project: !!(project || more?.projectId), is_private: !!sensitive });
          return ok();
        }, fail),
      update: (id, change) =>
        repo.updateEntry(id, change).then((entry) => { setEntries((all) => all.map((e) => (e.id === id ? entry : e))); track('entry_edited'); return ok(); }, fail),
      change: async (id, change) => {
        const entry = onScreen.current.find((e) => e.id === id);
        if (!entry) return 'That entry is no longer here.';
        const failed = await queue(entry, change, (shown) => setEntries((all) => all.map((e) => (e.id === id ? shown : e))));
        if (failed) return messageOf(failed.why);
        track('entry_edited');
        return null;
      },
      remove: (id) =>
        repo.removeEntry(id).then(() => { setEntries((all) => all.filter((e) => e.id !== id)); track('entry_removed'); return ok(); }, fail),
      putProfile: (p) => setProfile((old) => ({ ...old, ...p })),
      saveProfile: (change) => repo.saveProfile(change).then((p) => { setProfile(p); return ok(); }, fail),
    };
  }, [repo, queue, entries, profile, loading, error, query, compose, next, failed]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const store = useContext(Ctx);
  if (!store) throw new Error('useStore needs StoreProvider');
  return store;
}
