// Making a resume fit: a step tighter, a look at where the words end, the next step. It never touches the
// words, never goes below what reads well, and one undo takes all of it back.
import { useEffect, useRef, useState } from 'react';

import type { Design, Doc } from '@/data/resume-doc';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
/** One step tighter, or null when there is nothing left to take that still reads well. */
export function tighter(g: Design): Partial<Design> | null {
  if (g.gap > 11) return { gap: g.gap - 1 };
  if (g.line > 1.34) return { line: Math.round((g.line - 0.02) * 100) / 100 };
  if (g.margin > 14) return { margin: g.margin - 1 };
  if (g.size > 9.5) return { size: g.size - 0.5 };
  if (g.line > 1.26) return { line: Math.round((g.line - 0.02) * 100) / 100 };
  if (g.margin > 12) return { margin: g.margin - 1 };
  if (g.size > 9) return { size: 9 };
  return g.gap > 8 ? { gap: g.gap - 1 } : null;
}
export const pagesWord = (n: number) => (n === 1 ? 'one page' : n === 2 ? 'two pages' : `${n} pages`);

/** `pages` is how many the resume has now. `start(1)` makes it one page when it can. */
export function useFit(doc: Doc, pages: number, change: Change): { note: string; start: (goal: number) => void } {
  const [goal, setGoal] = useState(0), [said, setSaid] = useState(''), now = useRef(pages);
  useEffect(() => { now.current = pages; }, [pages]);
  useEffect(() => {
    if (!goal) return;
    const t = setTimeout(() => {
      const next = now.current > goal ? tighter(doc.design) : null;
      if (next) { change((d) => { d.design = { ...d.design, ...next }; }, 'fit'); return; }
      setSaid(now.current > goal ? 'This is as tight as it stays readable. Hide an older job or a few lines, or allow more pages.' : `It fits on ${pagesWord(goal)}.`);
      setGoal(0);
    }, 90);
    return () => clearTimeout(t);
  }, [goal, doc, change]);
  return { note: goal ? 'Making it tighter.' : said, start: (n) => { setSaid(''); setGoal(n); } };
}
