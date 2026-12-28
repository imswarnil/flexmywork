// Undo and redo in the designer. What is kept is every choice about the page as it was before each change, in this window only.
// A colour being dragged is many small changes of one thing: those within a second of each other are one step.
import { useRef, useState } from 'react';

import { choicesOf, type Choices, type Site } from '../site';
import type { SiteDesk } from '../use-site';

const MOST = 60;
export type Edit = (fn: (site: Site) => Site, more?: { /** Changes with the same name, one right after the other, are one step. */ as?: string; /** Kept at once: the page needs the answer to show it. */ now?: boolean }) => void;
export function useHistory(desk: SiteDesk) {
  const [past, setPast] = useState<Choices[]>([]), [ahead, setAhead] = useState<Choices[]>([]);
  const last = useRef({ as: '', at: 0 });
  const edit: Edit = (fn, { as = '', now = false } = {}) => {
    const at = Date.now(), one = !!as && last.current.as === as && at - last.current.at < 1000, was = choicesOf(desk.site);
    last.current = { as, at };
    if (!one) setPast((p) => [...p.slice(1 - MOST), was]);
    setAhead([]);
    desk.change(fn, now);
  };
  const go = (from: Choices[], setFrom: typeof setPast, setTo: typeof setPast) => {
    const to = from[from.length - 1], was = choicesOf(desk.site);
    if (!to) return;
    last.current = { as: '', at: 0 };
    setFrom((all) => all.slice(0, -1));
    setTo((all) => [...all, was]);
    desk.change((s) => ({ ...s, ...to }), true);
  };
  return { edit, undo: past.length ? () => go(past, setPast, setAhead) : null, redo: ahead.length ? () => go(ahead, setAhead, setPast) : null };
}
