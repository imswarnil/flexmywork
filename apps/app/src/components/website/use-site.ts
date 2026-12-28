// The person's site while they change it. Signed in, every change is saved a moment after the last one
// and the page shown is the one the API made; a change of look shows at once. A guest's stays on this
// screen, on made-up data. A page that is already public stays as it is while the person works: what they change is a
// draft until they publish again, or take it back. Saves go one after another, so an older answer never lands on a newer one.
import { useEffect, useRef, useState } from 'react';

import { useNext } from '@/data/next';
import { TAKEN } from '@/data/sample';
import { track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';

import { lookOf, type Look } from './design';
import type { Parts } from './parts';
import { buildSample, sampleSite } from './sample-site';
import { checkHandle, choicesOf, emptySite, hide, siteApi, whole, type Can, type Choices, type HandleAnswer, type PublicPage, type Site, type SiteAnswer } from './site';

const ALL_ON: Can = { pictures: true, chat: true, mail: true }, NOTHING: Can = { pictures: false, chat: false, mail: false };
/** Kept while the tab is open, so a guest finds their changes again after looking at another page. */
let guestSite: Site | null = null;
let guestLive: Choices = choicesOf(sampleSite());
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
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
  /** What the public page shows while a draft waits. */
  const [pub, setPub] = useState<Choices | null>(() => (live ? null : guestLive));
  /** Pictures no longer chosen that the public page may still show: removed once it does not. */
  const left = useRef<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const waiting = useRef<Site | null>(null), chain = useRef<Promise<void>>(Promise.resolve()), here = useRef(true);

  useEffect(() => {
    if (!live) return;
    let gone = false;
    siteApi.load().then(
      (a) => { if (!gone) { setSite(whole(a.site)); setPage(a.preview); setPub(a.live ?? null); if (a.can) setCan(a.can); setState('ready'); } },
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
    setSite((now) => (waiting.current ? { ...now, handle: a.site.handle, published: a.site.published, publishedAt: a.site.publishedAt, changed: a.site.changed } : whole(a.site)));
    setPage(a.preview); setPub(a.live ?? null); if (a.can) setCan(a.can); setError(null);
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
    return inTurn(() => siteApi.draft(choicesOf(one))).then((ok) => { if (here.current && !waiting.current) setSaving(false); return ok; });
  };
  const flushNow = useRef(flush);
  useEffect(() => { flushNow.current = flush; });
  // leaving the page saves what was still waiting
  useEffect(() => { here.current = true; return () => { here.current = false; void flushNow.current(); }; }, []);

  const keep = (one: Site) => { const now = live ? one : { ...one, changed: one.published && !same(choicesOf(one), guestLive) }; if (!live) guestSite = now; setSite(now); };
  const sweep = (keepId: string) => { for (const id of left.current.splice(0)) if (id !== keepId) next.removeFile(id).catch(() => {}); };
  const change = (fn: (site: Site) => Site, /** Saved at once, for what only the API can show. */ now = false) => {
    const one = fn(site);
    keep(one);
    if (!live) return;
    waiting.current = one;
    setSaving(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flushNow.current(); }, now ? 0 : 700);
  };
  const look = trial ?? lookOf(site), made = live ? page : buildSample(site, parts, media);
  return {
    live, site, can, state, failed, error, busy, saving,
    page: made ? hide({ ...made, ...look }, { ...site, design: look.design }) : null,
    setTrial,
    retry: () => { setState('loading'); setTries((n) => n + 1); },
    change,
    /** The page made again, after something it is made from was changed elsewhere (the profile). */
    fresh: (): Promise<boolean> => (live ? inTurn(() => siteApi.load()) : Promise.resolve(true)),
    /** Something was changed that the public page does not show. */
    waits: site.published && (!!site.changed || saving),
    /** Everything back to what the public page shows. Null when nothing waits. */
    undo: site.published && site.changed && pub ? () => { const drop = site.sections.cover.fileId; if (drop && drop !== pub.sections.cover.fileId) next.removeFile(drop).catch(() => {}); left.current = []; change((now) => ({ ...now, ...pub })); } : null,
    /** A picture that is no longer chosen. It stays while the public page may still show it. */
    leave: (fileId: string) => { if (!fileId) return; if (site.published) left.current.push(fileId); else next.removeFile(fileId).catch(() => {}); },
    /** Whether an address is free. Null when it could not be asked. */
    look: async (handle: string): Promise<HandleAnswer | null> => {
      if (live) return siteApi.look(handle).catch(() => null);
      const free = (h: string) => !checkHandle(h).problem && !TAKEN.includes(h);
      return { handle, free: !!handle && free(handle), ideas: handle && free(handle) ? [] : ['asha-builds', 'asha-lisbon', 'asha-platform'].filter((h) => h !== handle && free(h)) };
    },
    setHandle: async (handle: string): Promise<boolean> => {
      if (!live) {
        if (TAKEN.includes(handle)) { setError('That handle is not available.'); return false; }
        keep({ ...site, handle }); setError(null); return true;
      }
      setBusy(true);
      await flush();
      const ok = await inTurn(() => siteApi.draft({ handle }));
      if (ok) track('website_handle_saved');
      if (here.current) setBusy(false);
      return ok;
    },
    /** Answers whether it worked. A guest's is only pretended: nothing leaves this screen. */
    publish: async (published: boolean): Promise<boolean> => {
      if (!live) { guestLive = choicesOf(site); setPub(guestLive); keep({ ...site, published, publishedAt: published ? new Date().toISOString() : '' }); return true; }
      let ok = false;
      setBusy(true);
      // what is on the screen is what goes public: a change still waiting is saved first, and a change that failed stops it
      if ((await flush()) || !published) { ok = await inTurn(() => siteApi.publish(published)); if (ok) { track('website_published', { published }); sweep(site.sections.cover.fileId); } }
      if (here.current) setBusy(false);
      return ok;
    },
  };
}
