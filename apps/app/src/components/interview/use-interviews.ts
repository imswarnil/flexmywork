// Practice interviews for whoever is here: a signed-in person's own, or the made-up person's for a guest.
import { useMemo } from 'react';

import { sampleDocs, useSource } from '@/components/resume/source';
import { liveInterviews, makeSample, type Interviews } from '@/data/interview';
import { useMore } from '@/data/more';
import type { Doc } from '@/data/resume-doc';
import { useLive } from '@/lib/session';

let sample: Interviews | null = null;
export function useInterviews(): Interviews {
  const live = useLive(), more = useMore(), source = useSource();
  return useMemo(() => {
    if (live) return liveInterviews;
    let docs: Doc[] | null = null;
    return (sample ??= makeSample(more, () => (docs ??= sampleDocs(source))));
  }, [live, more, source]);
}
