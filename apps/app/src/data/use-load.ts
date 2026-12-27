// One small pattern for a page that loads something when it opens: the thing, whether it is on its
// way or failed (with a plain line), a way to try again, and a way to put a newer copy in place.
import { useEffect, useRef, useState } from 'react';

import { messageOf, reads } from '@/lib/api';

/** `key` says when to load again: a new key, a new load. */
export function useLoad<T>(load: () => Promise<T>, key = '') {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const run = useRef(load);
  useEffect(() => { run.current = load; });
  useEffect(() => {
    let gone = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new load starts
    setLoading(true);
    const paths = new Set<string>();
    // a newer copy of something this page shows came in behind it: read again, which now costs nothing
    const stop = reads.onNewer((path) => { if (!gone && paths.has(path)) reads.noting(paths, () => run.current()).then((out) => { if (!gone) setData(out); }, () => {}); });
    reads.noting(paths, () => run.current()).then(
      (out) => { if (!gone) { setData(out); setError(null); setLoading(false); } },
      (e) => { if (!gone) { setError(e instanceof Error && e.name !== 'ApiError' && e.message ? e.message : messageOf(e)); setLoading(false); } },
    );
    return () => { gone = true; stop(); };
  }, [key, tries]);
  return { data, setData, loading, error, reload: () => setTries((n) => n + 1) };
}

/** A plain line for anything thrown by `data/more` (the API's own line, or the made-up data's). */
export const lineOf = (e: unknown) => (e instanceof Error && e.name !== 'ApiError' && e.message ? e.message : messageOf(e));
