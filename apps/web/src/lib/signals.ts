// What we count on the site, with no other company involved (services/DATA.md, section 2).
//
// For everyone: that a page was opened, which page came before it, which named buttons were pressed and
// where the visit ended. The server adds one to a number and forgets who it was. Nothing is stored in
// the browser for it, except a mark in the tab that this visit was counted.
// Only after Allow: a random id goes along (lib/consent.ts), so the steps of one visit can be read together.
//
// To count a button or a link, name it in the page: data-signal="film_play". To count that something was
// seen: data-signal-seen="blog_end". The names are the fixed list in services/api/src/signals.mjs; the
// server drops any other. Things that are done, not pressed (a form that went through), call action().
import { choice, visitor, visit, dropVisitor, toForget, forgotten } from './consent';
import { sha256 } from './sha256';

type Event = { type: 'view' | 'action' | 'exit' | 'time'; page?: string; before?: string; name?: string; key?: string; secs?: number; again?: boolean };
const AT_ONCE = 20, WAIT = 1500;

/** POST that still goes out while the page is closing. */
export const post = (path: string, data: unknown) => {
  const body = JSON.stringify(data);
  return fetch(path, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'x-amz-content-sha256': sha256(body) }, body });
};
const clean = (path: string) => (path === '/' ? path : path.replace(/\/(index\.html)?$/, '') || '/');
const page = typeof location === 'undefined' ? '/' : clean(location.pathname);
/** Where the visit came from: the name of the site, or the `utm_source` of the link. */
export const cameFrom = () => {
  const tagged = new URLSearchParams(location.search).get('utm_source');
  if (tagged) return tagged.slice(0, 80);
  try { return document.referrer ? new URL(document.referrer).hostname : ''; } catch { return ''; }
};

let going: Promise<unknown> = Promise.resolve(); // what is on its way to the server
let queue: (Event & { at: number })[] = [], timer = 0;
let viewKey = '', fresh = false; // the row of this page's view, and whether this visit still has to be begun
let shown = 0, since = 0; // how long this page has been on screen
const seconds = () => Math.round((shown + (since ? Date.now() - since : 0)) / 1000);

function add(e: Event) {
  queue.push({ ...e, at: Date.now() });
  if (queue.length >= AT_ONCE) flush(); else timer ||= window.setTimeout(flush, WAIT);
}
export function flush() {
  clearTimeout(timer); timer = 0;
  if (!queue.length) return;
  const batch = queue.splice(0, AT_ONCE), vid = visitor(), first = fresh;
  const who = vid ? { consent: true, vid, visit: visit().id || undefined, first: first || undefined, from: first ? cameFrom() : undefined } : {};
  if (vid) fresh = false;
  const events = batch.map(({ at, ...e }) => ({ ...e, ago: (Date.now() - at) / 1000 || undefined }));
  const sent = post('/api/signal', { events, ...who }).then((r) => r.json()).then((d) => {
    if (vid && vid !== visitor()) return; // No was pressed while this was on its way
    const i = batch.findIndex((e) => e.type === 'view');
    if (i >= 0 && d?.keys?.[i]) viewKey = d.keys[i];
  }).catch(() => { if (vid && first) fresh = true; });
  going = Promise.all([going, sent]);
  if (queue.length) flush();
}
/** Count something that was done. */
export const action = (name: string) => add({ type: 'action', name, page });

/** Allow was pressed. The page was counted already; now it also begins the journey. */
export function allow() { if (!visitor()) return; visit(); fresh = true; add({ type: 'view', page, again: true }); }
/** No was pressed: the id leaves the browser and everything kept under it is deleted. */
export function refuse() { queue = queue.filter((e) => e.type !== 'time'); viewKey = ''; fresh = false; dropVisitor(); void forget(); }
async function forget() {
  const vid = toForget();
  if (!vid) return;
  await going; // a step still on its way must not land after its rows were deleted
  try {
    for (let i = 0; i < 20; i++) {
      const res = await post('/api/forget-visitor', { vid }), d = await res.json();
      if (!res.ok || !d?.ok) return; // tried again when the next page opens
      if (d.done) { forgotten(); return; }
    }
  } catch { /* the same */ }
}

function nameOf(el: Element): string {
  if (el.closest('figure.video[data-video] a')) return 'video_play';
  const named = el.closest<HTMLElement>('[data-signal]');
  if (named) return named.dataset.signal || '';
  const link = el.closest<HTMLAnchorElement>('a[href]');
  if (!link) return '';
  if (link.protocol === 'mailto:') return 'email_link';
  if (!/^https?:$/.test(link.protocol) || link.origin === location.origin) return '';
  return link.hostname === 'app.flexmywork.com' ? 'app_open' : link.hostname === 'github.com' ? 'out_github' : 'out_link';
}

export function startSignals() {
  const from = document.referrer;
  let before = '';
  try { const u = new URL(from); if (u.origin === location.origin) before = clean(u.pathname); } catch { /* came from nowhere */ }
  if (visitor()) fresh = visit().isNew;
  since = document.visibilityState === 'visible' ? Date.now() : 0;
  add({ type: 'view', page, before: before && before !== page ? before : undefined });
  void forget(); // something from last time that did not go through

  let staying = 0; // a link inside the site was just pressed: the visit goes on
  document.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target : null;
    if (!el) return;
    const link = el.closest<HTMLAnchorElement>('a[href]');
    if (link && link.origin === location.origin && link.target !== '_blank') staying = Date.now();
    const name = nameOf(el);
    if (name) action(name);
  }, true);

  const seen = document.querySelectorAll<HTMLElement>('[data-signal-seen]');
  if (seen.length && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((all) => all.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); action((e.target as HTMLElement).dataset.signalSeen!); } }), { threshold: 0.3 });
    seen.forEach((el) => io.observe(el));
  }

  const time = () => { const secs = seconds(); if (secs && viewKey && choice() === 'yes') add({ type: 'time', key: viewKey, secs }); else { const v = queue.find((e) => e.type === 'view'); if (v && secs) v.secs = secs; } };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { since = Date.now(); return; }
    if (since) { shown += Date.now() - since; since = 0; }
    time(); flush();
  });
  window.addEventListener('pagehide', () => {
    // the last page of a visit, as near as a page can know: it closed without a link inside the site
    if (Date.now() - staying > 5000) add({ type: 'exit', page });
    flush();
  });
}
