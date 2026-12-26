// The steps of a signed-in person's visit, kept only after Allow: which page, for how long, and the names
// of a few actions (services/DATA.md, section 2). Sent to our own API and nowhere else. NEVER what was
// written, a name, an address or an id of anything. `track()` in analytics.ts calls these, so no screen
// has to. Without a yes, in guest mode and signed out, nothing is made, kept or sent.
import { api } from './api';
import { currentToken, isGuest } from './session';

const VID = 'fmw-vid', FORGET = 'fmw-forget', VISIT = 'fmw-visit-id';
/** What `track()` may pass on. The full list, for the site too, is services/api/src/signals.mjs. */
const ACTIONS = new Set(['signed_in', 'entry_added', 'entry_edited', 'voice_used', 'company_saved', 'project_saved', 'skill_saved', 'job_saved', 'resume_imported', 'resume_created', 'resume_printed',
  'website_published', 'doc_saved', 'file_uploaded', 'search_used', 'ask_sent', 'goal_saved', 'watch_saved', 'prepare_opened', 'support_sent', 'data_exported']);

type Step = { type: 'view' | 'action'; page?: string; name?: string; secs?: number; at: number };
let queue: Step[] = [], timer: ReturnType<typeof setTimeout> | undefined, view: Step | null = null, going: Promise<unknown> = Promise.resolve();

const get = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const set = (key: string, value: string | null) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* nothing is kept, so nothing is sent */ } };
const random = (bytes: number) => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function visitor(): string {
  let id = get(VID) ?? '';
  if (!/^[A-Za-z0-9_-]{22}$/.test(id)) { id = random(16); set(VID, id); }
  return get(VID) === id ? id : '';
}
function visit(): { id?: string; first?: boolean } {
  try {
    const have = sessionStorage.getItem(VISIT);
    if (have) return { id: have };
    const id = random(8); sessionStorage.setItem(VISIT, id);
    return { id, first: true };
  } catch { return {}; }
}
function flush() {
  clearTimeout(timer); timer = undefined;
  if (!queue.length) return;
  const batch = queue.splice(0, 20);
  if (!currentToken() || isGuest()) return;
  const vid = visitor(), v = visit();
  if (!vid) return;
  const events = batch.map(({ at, ...e }) => ({ ...e, ago: (Date.now() - at) / 1000 || undefined }));
  going = Promise.all([going, api.post('/signal', { events, consent: true, vid, visit: v.id, first: v.first }).catch(() => {})]);
  if (queue.length) flush();
}
function add(step: Step) { queue.push(step); if (queue.length >= 20) flush(); else timer ??= setTimeout(flush, 1500); }
// a page is sent when it is left, with the time it was open
function leave() { if (view) { add({ ...view, secs: Math.round((Date.now() - view.at) / 1000) || undefined }); view = null; } }

export function pageSeen(route: string) { leave(); view = { type: 'view', page: route === 'other' ? '/other' : route, at: Date.now() }; }
export function actionDone(name: string) { if (ACTIONS.has(name)) add({ type: 'action', name, page: view?.page, at: Date.now() }); }

/** No was pressed, or the account was removed: the id leaves this browser and what was kept under it is deleted. */
export function forgetMe() {
  queue = []; view = null;
  const vid = get(VID);
  if (vid) set(FORGET, vid);   // kept only until the server has said it is done
  set(VID, null);
  try { sessionStorage.removeItem(VISIT); } catch { /* nothing kept */ }
  void finishForgetting();
}
export async function finishForgetting() {
  const vid = get(FORGET);
  if (!vid || isGuest()) return;
  await going;   // a step still on its way must not land after its rows were deleted
  try {
    for (let i = 0; i < 20; i++) if ((await api.post<{ done?: boolean }>('/forget-visitor', { vid })).done !== false) { set(FORGET, null); return; }
  } catch { /* tried again when the app next opens */ }
}
/** Call once, in the browser: sends what is waiting when the tab is hidden or closed. */
export function watchTab() { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { leave(); flush(); } }); }
