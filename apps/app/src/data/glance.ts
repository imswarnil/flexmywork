// What the home page says about the next job: how many jobs stand where, and the interviews coming up.
// A signed-in person's come from the API; a guest's are the made-up ones.
import { useEffect, useState } from 'react';

import { useJobs } from './jobs';

export type Glance = { saved: number; applied: number; interview: number; offer: number; interviews: { key: string; title: string; company: string }[] };

/** Null until it is known, and when it could not be loaded: the page then leaves these parts out. A guest's numbers come from the made-up jobs. */
export function useGlance(): Glance | null {
  const jobs = useJobs();
  const [glance, setGlance] = useState<Glance | null>(null);
  useEffect(() => {
    let gone = false;
    jobs.list().then((all) => {
      if (gone) return;
      const at = (s: string) => all.filter((j) => j.status === s);
      setGlance({ saved: at('saved').length, applied: at('applied').length, interview: at('interview').length, offer: at('offer').length, interviews: at('interview').map((j) => ({ key: j.id, title: j.title, company: j.company })) });
    }, () => {});
    return () => { gone = true; };
  }, [jobs]);
  return glance;
}
