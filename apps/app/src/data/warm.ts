// What a page needs, asked for when the pointer rests on its link, so that it is mostly here by the time it is pressed.
// Only in the browser of a signed-in person, and lib/reads makes sure that nothing is asked for twice.
import { router, type Href } from 'expo-router';

import { api } from '@/lib/api';
import { config } from '@/lib/config';
import { currentToken, isGuest } from '@/lib/session';

const NEEDS: Record<string, string[]> = {
  '/jobs': ['/watches', '/jobs', '/jobs-fit'], '/discover': ['/alerts', '/watches', '/jobs'], '/dream': ['/watches', '/jobs', '/journeys'], '/next': ['/jobs', '/jobs-fit', '/resumes', '/watches', '/alerts'], '/tailor': ['/jobs', '/resumes', '/jobs-fit'], '/roadmap': ['/journeys'], '/learn': ['/upskill', '/upskill-ideas'], '/resume': ['/resumes'], '/ask': ['/chats'],
  '/website': ['/site'], '/documents': ['/docs'], '/skills': ['/skill-evidence'], '/prepare': ['/jobs'],
};
export function warm(href: string) {
  try { router.prefetch(href as Href); } catch { /* a page that is not ready is loaded when it is opened */ }
  if (config.mode !== 'live' || isGuest() || !currentToken()) return;
  for (const path of NEEDS[href] ?? []) api.get(path).catch(() => {});
}
