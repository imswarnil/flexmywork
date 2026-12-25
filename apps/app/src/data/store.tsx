// What the screens share: the person's profile, the list of entries, the search box's text, and a
// signal that asks the work log to open its composer. The data comes from a repository (`repo.ts`):
// sample data by default, the API in live mode once the person is signed in.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { messageOf } from '@/lib/api';
import { useSession } from '@/lib/session';

import { repo, type EntryDraft, type Profile } from './repo';
import type { Entry, Kind } from './sample';

type Store = {
  entries: Entry[];
  /** Each of these answers true when it was saved, false when it failed (`error` then says why). */
  add: (text: string, kind: Kind, tags: string[], project?: string, sensitive?: boolean) => Promise<boolean>;
  update: (id: string, change: Partial<EntryDraft>) => Promise<boolean>;
  remove: (id: string) => Promise<boolean>;
  /** True when there are older entries not loaded yet. `loadMore` brings the next page. */
  more: boolean; loadMore: () => void;
  profile: Profile;
  saveProfile: (change: Partial<Profile>) => Promise<boolean>;
  /** True while the first load is on its way (never in sample mode). */
  loading: boolean;
  /** A plain line about the last thing that failed, or null. */
  error: string | null;
  query: string; setQuery: (q: string) => void;
  compose: number; askCompose: () => void;
};
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const [entries, setEntries] = useState<Entry[]>(repo.initial?.entries ?? []);
  const [profile, setProfile] = useState<Profile>(repo.initial?.profile ?? { name: '', headline: '' });
  const [loading, setLoading] = useState(!repo.initial);
  const [error, setError] = useState<string | null>(null);
  const [next, setNext] = useState<string | undefined>();
  const [query, setQuery] = useState('');
  const [compose, setCompose] = useState(0);

  // Live mode: load once the person is signed in, and forget everything when they sign out.
  const userId = session.status === 'in' ? session.user?.id : undefined;
  useEffect(() => {
    if (repo.initial) return;
    if (!userId) { setEntries([]); setNext(undefined); setProfile({ name: '', headline: '' }); return; }
    let gone = false;
    setLoading(true);
    Promise.all([repo.profile(), repo.entries()]).then(
      ([p, page]) => { if (!gone) { setProfile(p); setEntries(page.entries); setNext(page.next); setError(null); setLoading(false); } },
      (e) => { if (!gone) { setError(messageOf(e)); setLoading(false); } },
    );
    return () => { gone = true; };
  }, [userId]);

  const value = useMemo<Store>(() => {
    const fail = (e: unknown) => { setError(messageOf(e)); return false; };
    const ok = () => { setError(null); return true; };
    return {
      entries, profile, loading, error, query, setQuery, compose,
      more: next !== undefined,
      loadMore: () => {
        if (next === undefined) return;
        repo.entries(next).then((page) => { setEntries((all) => [...all, ...page.entries.filter((e) => !all.some((a) => a.id === e.id))]); setNext(page.next); setError(null); }, fail);
      },
      askCompose: () => setCompose((n) => n + 1),
      add: (text, kind, tags, project, sensitive) =>
        repo.addEntry({ text, kind, tags, project, sensitive }).then((entry) => { setEntries((all) => [entry, ...all]); return ok(); }, fail),
      update: (id, change) =>
        repo.updateEntry(id, change).then((entry) => { setEntries((all) => all.map((e) => (e.id === id ? entry : e))); return ok(); }, fail),
      remove: (id) =>
        repo.removeEntry(id).then(() => { setEntries((all) => all.filter((e) => e.id !== id)); return ok(); }, fail),
      saveProfile: (change) => repo.saveProfile(change).then((p) => { setProfile(p); return ok(); }, fail),
    };
  }, [entries, profile, loading, error, query, compose, next]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const store = useContext(Ctx);
  if (!store) throw new Error('useStore needs StoreProvider');
  return store;
}
