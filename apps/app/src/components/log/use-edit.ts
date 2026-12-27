// Saving one change to one entry, and the line about it: "Saved", with an undo, or what went wrong with
// what was typed still kept. The line is held here by the entry's id and not in the entry on screen,
// because a changed day moves the entry to another card and the line has to go with it.
import { useSyncExternalStore } from 'react';

import type { EntryDraft } from '@/data/repo';
import type { Entry } from '@/data/sample';
import { useStore } from '@/data/store';

type Change = Partial<EntryDraft>;
export type Note = { state: 'saving' | 'saved' | 'undone' } | { state: 'failed'; why: string; change: Change };
type Kept = { note: Note; undo?: Change; timer?: ReturnType<typeof setTimeout> };

const kept = new Map<string, Kept>(), watchers = new Set<() => void>();
const put = (id: string, one: Kept | null, forMs?: number) => {
  clearTimeout(kept.get(id)?.timer);
  if (one) kept.set(id, forMs ? { ...one, timer: setTimeout(() => put(id, null), forMs) } : one); else kept.delete(id);
  watchers.forEach((f) => f());
};
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };

const pad = (n: number) => String(n).padStart(2, '0');
export function dayOf(daysAgo: number) {
  const d = new Date();
  d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** The change that puts an entry back as it is now, for the same fields. */
export function backOf(e: Entry, change: Change): Change {
  const now: Required<Omit<Change, 'link'>> = {
    text: e.text, kind: e.kind, tags: e.tags, links: e.links ?? (e.link ? [e.link] : []), project: e.project ?? '', projectId: e.projectId ?? '', companyId: e.companyId ?? '',
    sensitive: !!e.sensitive, skills: e.skills ?? [], gif: e.gif ?? '', date: dayOf(e.daysAgo),
  };
  return Object.fromEntries(Object.keys(change).map((k) => [k, now[k as keyof typeof now]]));
}

export function useEdit(entry: Entry) {
  const { change } = useStore();
  const one = useSyncExternalStore(watch, () => kept.get(entry.id), () => undefined);
  const send = async (what: Change, undo?: Change) => {
    const mine: Kept = { note: { state: 'saving' } };
    // A change that failed before and is not part of this one is still not saved: its line comes back after.
    const before = kept.get(entry.id)?.note, lost = before?.state === 'failed' && Object.keys(before.change).some((k) => !(k in what)) ? before : null;
    put(entry.id, mine);
    const why = await change(entry.id, what);
    // A later change has its own line by now; only a failure is still worth saying.
    if (why) put(entry.id, { note: { state: 'failed', why, change: what } });
    else if (kept.get(entry.id) !== mine) return;
    else if (lost) put(entry.id, { note: lost });
    else put(entry.id, { note: { state: undo ? 'saved' : 'undone' }, undo }, undo ? 7000 : 2500);
  };
  return {
    note: one?.note ?? null,
    save: (what: Change) => send(what, backOf(entry, what)),
    undo: one?.undo ? () => send(one.undo!) : undefined,
    forget: () => put(entry.id, null),
  };
}
export type Edit = ReturnType<typeof useEdit>;
