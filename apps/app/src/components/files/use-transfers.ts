// Files on their way up: two at a time, each with how far it is, a way to stop it and to try it again.
// The name and the kind are guessed from the file and can be changed once it is in. A file that looks
// like one the person already has waits for them to say.
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { Stopped } from '@/data/documents';
import { fileProblem, typeOf } from '@/data/next';
import { lineOf } from '@/data/use-load';
import { track } from '@/lib/analytics';

import { cleanName, guessKind, starterIn } from './rules';
import type { FilesDesk } from './use-files';

export type Transfer = { key: string; name: string; size: number; type: string; place: string; state: 'waiting' | 'sending' | 'twin' | 'failed' | 'done'; part: number; error?: string; /** The document that already holds this file. */ twin?: string; docId?: string; /** It can never be sent as it is: the wrong kind, too large. */ never?: boolean };
const AT_ONCE = 2;

export function useTransfers(desk: FilesDesk) {
  const [items, setItems] = useState<Transfer[]>([]);
  const list = useRef<Transfer[]>([]);
  const blobs = useRef(new Map<string, Blob>());
  const stops = useRef(new Map<string, AbortController>());
  const count = useRef(0);
  const set = (next: Transfer[]) => { list.current = next; setItems(next); };
  const change = (key: string, patch: Partial<Transfer>) => set(list.current.map((t) => (t.key === key ? { ...t, ...patch } : t)));
  const forget = (key: string) => { blobs.current.delete(key); stops.current.delete(key); set(list.current.filter((t) => t.key !== key)); };

  const one = async (t: Transfer) => {
    const blob = blobs.current.get(t.key), stop = new AbortController();
    if (!blob) return;
    stops.current.set(t.key, stop);
    let fileId = '';
    try {
      const row = await desk.repo.upload(blob, t.name, { signal: stop.signal, onProgress: (part) => change(t.key, { part }) });
      fileId = row.id;
      if (stop.signal.aborted) throw new Stopped();
      const folder = starterIn(t.place)?.name ?? desk.now.current?.folders.find((f) => f.id === t.place)?.name;
      const doc = await desk.addDoc({ name: cleanName(t.name), kind: guessKind(t.name, folder), fileId }, t.place);
      desk.addFile(row);
      blobs.current.delete(t.key);
      change(t.key, { state: 'done', part: 1, docId: doc.id });
    } catch (e) {
      if (fileId) desk.repo.removeFile(fileId).catch(() => {});
      if (e instanceof Stopped) forget(t.key);
      else { change(t.key, { state: 'failed', error: lineOf(e) }); track('file_upload_failed', { kind: 'document' }); }
    } finally { stops.current.delete(t.key); }
  };
  const pump = () => {
    while (list.current.filter((t) => t.state === 'sending').length < AT_ONCE) {
      const next = list.current.find((t) => t.state === 'waiting');
      if (!next) return;
      change(next.key, { state: 'sending', part: 0, error: undefined });
      one(next).then(pump);
    }
  };

  const start = (files: File[], place: string) => {
    const kept = desk.now.current;
    const seen = list.current.filter((t) => t.state !== 'failed' && t.state !== 'done').map((t) => `${t.name}|${t.size}`);
    const fresh = files.map((f): Transfer => {
      const key = `t${++count.current}`, type = typeOf(f), same = `${f.name}|${f.size}`;
      const base = { key, name: f.name, size: f.size, type, place, part: 0 };
      blobs.current.set(key, f);
      const problem = fileProblem('document', f);
      if (problem) return { ...base, state: 'failed', error: problem, never: true };
      const row = kept?.files.find((x) => x.name === f.name.slice(-120) && x.size === f.size), doc = row && kept?.docs.find((d) => d.fileId === row.id);
      const twin = doc?.id ?? (seen.includes(same) ? '' : undefined);
      seen.push(same);
      return twin === undefined ? { ...base, state: 'waiting' } : { ...base, state: 'twin', twin };
    });
    set([...fresh, ...list.current.filter((t) => t.state !== 'done')]);
    pump();
  };

  // Leaving while something is on its way: the browser asks first.
  const busy = items.some((t) => t.state === 'waiting' || t.state === 'sending');
  useEffect(() => {
    if (!busy || Platform.OS !== 'web') return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [busy]);

  return {
    items, busy, start,
    /** Try again, or send a twin after all. */
    send: (key: string) => { change(key, { state: 'waiting', error: undefined, part: 0 }); pump(); },
    /** Stops one that is on its way, or takes one off the list. */
    stop: (key: string) => { const c = stops.current.get(key); if (c) { c.abort(); forget(key); } else forget(key); pump(); },
    clear: () => { stops.current.forEach((c) => c.abort()); blobs.current.clear(); set([]); },
  };
}
export type Transfers = ReturnType<typeof useTransfers>;
