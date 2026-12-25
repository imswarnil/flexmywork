// What the screens share while the app has no account and no server: the list of entries, the
// search box's text, and a signal that asks the work log to open its composer.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { ENTRIES, type Entry, type Kind } from './sample';

type Store = { entries: Entry[]; add: (text: string, kind: Kind, tags: string[], project?: string, sensitive?: boolean) => void; query: string; setQuery: (q: string) => void; compose: number; askCompose: () => void };
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState(ENTRIES);
  const [query, setQuery] = useState('');
  const [compose, setCompose] = useState(0);
  const value = useMemo<Store>(() => ({
    entries, query, setQuery, compose,
    askCompose: () => setCompose((n) => n + 1),
    add: (text, kind, tags, project, sensitive) => setEntries((all) => [{ id: `n${all.length + 1}`, daysAgo: 0, time: new Date().toTimeString().slice(0, 5), text, kind, tags, project, sensitive }, ...all]),
  }), [entries, query, compose]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const store = useContext(Ctx);
  if (!store) throw new Error('useStore needs StoreProvider');
  return store;
}
