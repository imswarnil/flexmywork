// The person's site while they change it. Signed in, every change is saved a moment after the last one
// and the page shown is the one the API made; a change of look shows at once. A guest's stays on this
// screen, on made-up data. Saves go one after another, so an older answer never lands on a newer one.
import { useEffect, useRef, useState } from 'react';

import { useNext } from '@/data/next';
import { TAKEN } from '@/data/sample';
import { track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';

import { lookOf, type Look } from './design';
import type { Parts } from './parts';
import { buildSample, sampleSite } from './sample-site';
import { emptySite, hide, siteApi, whole, type Can, type PublicPage, type Site, type SiteAnswer } from './site';

const ALL_ON: Can = { pictures: true, chat: true, mail: true }, NOTHING: Can = { pictures: false, chat: false, mail: false };
const choices = (s: Site) => ({ theme: s.theme, font: s.font, accent: s.accent, order: s.order, design: s.design, find: s.find, sections: s.sections, chat: s.chat });
/** Kept while the tab is open, so a guest finds their changes again after looking at another page. */
let guestSite: Site | null = null;
export const guestAnswers = () => (guestSite ?? sampleSite()).chat;

export type SiteDesk = ReturnType<typeof useSite>;
export function useSite(parts: Parts) {
  const { live } = parts;
  const next = useNext();
  const [site, setSite] = useState<Site>(() => (live ? emptySite() : (guestSite ?? sampleSite())));
  const [page, setPage] = useState<PublicPage | null>(null);
  const [can, setCan] = useState<Can>(live ? NOTHING : ALL_ON);
  const [state, setState] = useState<'loading' | 'failed' | 'ready'>(live ? 'loading' : 'ready');
  const [failed, setFailed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState(0);
  const [media, setMedia] = useState<ReadonlyMap<string, string>>(new Map());
  /** A look being tried (the site file, while it is written): seen in the preview, not kept. */
  const [trial, setTrial] = useState<Look | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const waiting = useRef<Site | null>(null), chain = useRef<Promise<void>>(Promise.resolve()), here = useRef(true);

  useEffect(() => {
    if (!live) return;
    let gone = false;
    siteApi.load().then(
      (a) => { if (!gone) { setSite(whole(a.site)); setPage(a.preview); if (a.can) setCan(a.can); setState('ready'); } },
      (e) => { if (!gone) { setFailed(messageOf(e)); setState('failed'); } },
    );
    return () => { gone = true; };
  }, [live, tries]);

  // A guest's pictures: the drawn ones, and any they picked themselves, by their address in this browser.
  const want = live ? '' : [...site.sections.pictures.items, site.sections.resume.fileId, site.sections.cover.fileId].filter(Boolean).join(',');
  useEffect(() => {
    if (!want) return;
    let gone = false;
    Promise.all(want.split(',').map(async (id) => [id, await next.fileUrl(id).then((f) => f.url, () => '')] as const)).then((all) => { if (!gone) setMedia(new Map(all.filter(([, url]) => url))); });
    return () => { gone = true; };
  }, [want, next]);

  const took = (a: SiteAnswer) => {
    if (!here.current) return;
    // what was typed since is kept: only what the API decides is taken from its answer
    setSite((now) => (waiting.current ? { ...now, handle: a.site.handle, published: a.site.published, publishedAt: a.site.publishedAt } : whole(a.site)));
    setPage(a.preview); if (a.can) setCan(a.can); setError(null);
  };
  /** One call at a time, in the order they were asked for. Answers whether it worked. */
  const inTurn = (run: () => Promise<SiteAnswer>): Promise<boolean> => {
    const done = chain.current.then(run).then((a) => { took(a); return true; }, (e) => { if (here.current) setError(messageOf(e)); return false; });
    chain.current = done.then(() => {});
    return done;
  };
  const flush = (): Promise<boolean> => {
    clearTimeout(timer.current);
    const one = waiting.current;
    if (!one) return chain.current.then(() => true);
    waiting.current = null;
    setSaving(true);
    return inTurn(() => siteApi.save(choices(one))).then((ok) => { if (here.current && !waiting.current) setSaving(false); return ok; });
  };
  const flushNow = useRef(flush);
  useEffect(() => { flushNow.current = flush; });
  // leaving the page saves what was still waiting
  useEffect(() => { here.current = true; return () => { here.current = false; void flushNow.current(); }; }, []);

  const keep = (one: Site) => { if (!live) guestSite = one; setSite(one); };
  const look = trial ?? lookOf(site), made = live ? page : buildSample(site, parts, media);
  return {
    live, site, can, state, failed, error, busy, saving,
    page: made ? hide({ ...made, ...look }, look.design) : null,
    setTrial,
    retry: () => { setState('loading'); setTries((n) => n + 1); },
    change: (fn: (site: Site) => Site) => {
      const one = fn(site);
      keep(one);
      if (!live) return;
      waiting.current = one;
      setSaving(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => { void flushNow.current(); }, 700);
    },
    setHandle: async (handle: string): Promise<boolean> => {
      if (!live) {
        if (TAKEN.includes(handle)) { setError('That handle is not available.'); return false; }
        keep({ ...site, handle }); setError(null); return true;
      }
      setBusy(true);
      await flush();
      const ok = await inTurn(() => siteApi.save({ handle }));
      if (ok) track('website_handle_saved');
      if (here.current) setBusy(false);
      return ok;
    },
    publish: async (published: boolean) => {
      setBusy(true);
      // what is on the screen is what goes public: a change still waiting is saved first, and a change that failed stops it
      if ((await flush()) || !published) { if (await inTurn(() => siteApi.publish(published))) track('website_published', { published }); }
      if (here.current) setBusy(false);
    },
  };
}
