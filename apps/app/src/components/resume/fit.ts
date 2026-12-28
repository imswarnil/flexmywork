// Making a resume fit: a step tighter, a look at where the words end, the next step. It never touches the
// words, never goes below what reads well, and one undo takes all of it back. When that is not enough it says how
// much is still over, and what could go (`couldGo`): the person hides it, or allows more pages.
import { useEffect, useRef, useState } from 'react';

import type { Design, Doc } from '@/data/resume-doc';
import { tighter } from '@/data/resume-layout';

import type { Measure } from './paginate';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
export const pagesWord = (n: number) => (n === 1 ? 'one page' : n === 2 ? 'two pages' : `${n} pages`);
/** `short`: it did not fit. `lines`: about how many lines are too many, when that is known. */
export type Fit = { note: string; short: boolean; start: (goal: number) => void };

const settings = (g: Design) => `Text ${g.size} pt, line height ${g.line}, margins ${g.margin} mm.`;
/** `now` is how long the resume is. `start(1)` makes it one page when it can. */
export function useFit(doc: Doc, now: Measure, change: Change): Fit {
  const [goal, setGoal] = useState(0), [ended, setEnded] = useState<number>(0), latest = useRef(now);
  useEffect(() => { latest.current = now; }, [now]);
  useEffect(() => {
    if (!goal) return;
    const t = setTimeout(() => {
      const next = latest.current.pages > goal ? tighter(doc.design) : null;
      if (next) { change((d) => { d.design = { ...d.design, ...next }; }, 'fit'); return; }
      setEnded(goal);
      setGoal(0);
    }, 90);
    return () => clearTimeout(t);
  }, [goal, doc, change]);
  // Said from how the page stands now, so it stays true while lines are hidden one by one.
  const short = ended > 0 && now.pages > ended, row = doc.design.size * doc.design.line * (96 / 72), lines = ended === 1 && now.over > 0 ? Math.max(1, Math.ceil(now.over / row)) : 0;
  const note = goal ? 'Making it tighter.' : short ? `${settings(doc.design)} Tighter than this is hard to read, and it is still ${lines ? `about ${lines} ${lines === 1 ? 'line' : 'lines'} too long` : 'too long'}.` : ended ? `It fits on ${pagesWord(ended)}. ${settings(doc.design)}` : '';
  return { note, short, start: (n) => { setEnded(0); setGoal(n); } };
}
