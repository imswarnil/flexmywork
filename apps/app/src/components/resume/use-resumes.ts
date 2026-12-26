// The person's resumes and the one that is open, for any screen. The store itself (data/resume-doc)
// is kept per person, so what a guest does on the sample never meets a signed-in person's resumes.
// Only a signed-in person's store is given the account to save to: a guest's lives in memory.
import { useSyncExternalStore } from 'react';

import { resumeApi } from '@/data/resume-api';
import { resumeStore } from '@/data/resume-doc';
import { useLive, useSession } from '@/lib/session';

import { sampleDocs, useSource } from './source';

export function useResumes() {
  const live = useLive();
  const session = useSession();
  const source = useSource();
  const store = resumeStore(live ? `u:${session.user?.id ?? 'none'}` : 'sample', live, () => (live ? [] : sampleDocs(source)), live ? resumeApi : undefined);
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);
  const doc = state.list.find((d) => d.id === state.openId) ?? null;
  return { live, source, store, state, doc };
}
export type Resumes = ReturnType<typeof useResumes>;
