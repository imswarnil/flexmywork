// What the home page says about the next job: how many jobs stand where, and the interviews coming up.
// A signed-in person's come from the API; a guest's are the made-up ones.
import { useEffect, useState } from 'react';

import { useLive } from '@/lib/session';

import { live } from './live';
import { JOBS } from './sample';

export type Glance = { saved: number; applied: number; interview: number; offer: number; interviews: { key: string; title: string; company: string }[] };

const SAMPLE: Glance = {
  saved: JOBS.Saved.length, applied: JOBS.Applied.length, interview: JOBS.Interview.length, offer: JOBS.Offer.length,
  interviews: JOBS.Interview.map((j) => ({ key: j.title, title: j.title, company: j.company })),
};

/** Null until it is known, and when it could not be loaded: the page then leaves these parts out. */
export function useGlance(): Glance | null {
  const isLive = useLive();
  const [glance, setGlance] = useState<Glance | null>(null);
  useEffect(() => {
    if (!isLive) return;
    let gone = false;
    live.jobs().then((jobs) => {
      if (gone) return;
      const at = (s: string) => jobs.filter((j) => j.status === s);
      setGlance({ saved: at('saved').length, applied: at('applied').length, interview: at('interview').length, offer: at('offer').length, interviews: at('interview').map((j) => ({ key: j.id, title: j.title, company: j.company })) });
    }, () => {});
    return () => { gone = true; };
  }, [isLive]);
  return isLive ? glance : SAMPLE;
}
