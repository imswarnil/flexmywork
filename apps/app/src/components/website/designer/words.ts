// The words that can be written on the page itself. All but one are the person's own profile, which the whole app reads: they
// are kept by the same call as the You page, and only when the person says so. What they look for belongs to the page's draft.
import { useState } from 'react';

import type { Profile } from '@/data/repo';
import { useStore } from '@/data/store';

import type { PublicPage } from '../site';
import type { SiteDesk } from '../use-site';
import type { Edit } from './history';

export type Field = 'name' | 'headline' | 'place' | 'about' | 'looking';
export type Writing = { field: Field; /** As it was when it was opened. */ was: string; text: string };
/** The most the API takes (services/app/src/limits.mjs). */
export const MOST: Record<Field, number> = { name: 80, headline: 160, place: 80, about: 1000, looking: 400 };
export const FIELD_NAME: Record<Field, string> = { name: 'Your name', headline: 'What you do', place: 'Where you are', about: 'About you', looking: 'What you look for' };
export const long = (field: Field) => field === 'about' || field === 'looking';
export const problemOf = (field: Field, text: string): string | null => (field === 'name' && !text.trim() ? 'Your page needs a name.' : text.trim().length > MOST[field] ? `That is ${text.trim().length} characters. It takes ${MOST[field]}.` : null);

export function useWords(desk: SiteDesk, profile: Profile, edit: Edit) {
  const store = useStore();
  const [writing, setWriting] = useState<Writing | null>(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  /** What was just kept, shown until the API has made the page again. */
  const [fresh, setFresh] = useState<Partial<Pick<PublicPage, 'name' | 'headline' | 'place' | 'about'>>>({});
  const of = (field: Field) => (field === 'looking' ? desk.site.sections.open.looking : profile[field] ?? '');
  const keep = async (field: Field, raw: string): Promise<boolean> => {
    const text = long(field) ? raw.trim() : raw.replace(/\s+/g, ' ').trim();
    if (problemOf(field, text) || busy) return false;
    if (text === of(field)) { setWriting(null); return true; }
    if (field === 'looking') { edit((s) => ({ ...s, sections: { ...s.sections, open: { show: true, looking: text } } }), { now: true }); setWriting(null); return true; }
    setBusy(true); setFailed(false);
    const ok = await store.saveProfile({ [field]: text });
    if (ok) { setFresh((f) => ({ ...f, [field]: text })); setWriting(null); if (await desk.fresh()) setFresh({}); } else setFailed(true);
    setBusy(false);
    return ok;
  };
  return { writing, busy, problem: failed ? store.error ?? 'We could not save it. Try again.' : null, fresh, of, keep,
    begin: (field: Field) => { setFailed(false); setWriting({ field, was: of(field), text: of(field) }); },
    write: (text: string) => setWriting((w) => w && { ...w, text }), stop: () => { setFailed(false); setWriting(null); } };
}
export type Words = ReturnType<typeof useWords>;
