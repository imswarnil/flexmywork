// What was just removed, said for a few seconds with a way back. Any other change ends it, so that its Undo never
// takes back something else.
import { useCallback, useEffect, useState } from 'react';

import type { Doc } from '@/data/resume-doc';

import type { Resumes } from './use-resumes';

const openDoc = (store: Resumes['store']) => { const s = store.get(); return s.list.find((d) => d.id === s.openId) ?? null; };
/** `say` is called right after the change it speaks of. */
export function useGone({ store, doc }: Resumes) {
  const [at, setAt] = useState<{ what: string; doc: Doc | null } | null>(null);
  useEffect(() => { if (!at) return; const t = setTimeout(() => setAt(null), 8000); return () => clearTimeout(t); }, [at]);
  const say = useCallback((what: string) => setAt({ what, doc: openDoc(store) }), [store]);
  return { what: at && at.doc === doc ? at.what : '', say };
}
export function Gone({ what, undo, className = '' }: { what: string; undo: () => void; className?: string }) {
  return what ? <div className={`ed-gone ${className}`} role="status"><span>{what}</span><button type="button" onClick={undo}>Undo</button></div> : null;
}
