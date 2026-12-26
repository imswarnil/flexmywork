// The two outside services on the public site, production only. Our own counting is lib/signals.ts.
// PostHog always runs, but without cookies and without storing anything in the
// browser, until the visitor says yes. It tells us pages, countries, sources and which buttons work.
// After a yes it may remember the browser, so a returning visitor counts as one person, and
// Google Analytics (which sets cookies) is loaded too. Without a yes, Google gets nothing.
// The key below is a public identifier that every page shows; it is not a secret.
// No email address, name or message is ever sent to it.
import { choice, keepChoice } from './consent';
import { allow, flush, refuse } from './signals';
const POSTHOG_KEY = 'phc_oQ5a9VTZgzd4NoADLdQDXPhogjis2kAHhVVCnzJq6q7p';
const GA_ID = 'G-F728YY46JH'; // Google Analytics, loaded only after Allow

type Props = Record<string, string | number | boolean>;
declare global { interface Window { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void; fmwTrack?: (n: string, p?: Props) => void } }

let ph: typeof import('posthog-js').default | null = null;
const queue: [string, Props][] = [];
export { choice };

/** Count something a person did: a sign-up, a note, a score. Names are snake_case. */
export function track(name: string, props: Props = {}) {
  if (ph) ph.capture(name, props); else queue.push([name, props]);
  if (choice() === 'yes') window.gtag?.('event', name, props);
}

const googleOff = (off: boolean) => { (window as unknown as Record<string, boolean>)[`ga-disable-${GA_ID}`] = off; };
function loadGoogle() {
  googleOff(false);
  if (window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer!.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID);
  const s = document.createElement('script'); s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(s);
}
/** What the two services left in this browser after an earlier yes. */
function clearTheirs() {
  const theirs = (name: string) => /^(ph_|_ga|__ph)/.test(name);
  try { for (const store of [localStorage, sessionStorage]) for (const k of Object.keys(store)) if (theirs(k)) store.removeItem(k); } catch { /* storage is off */ }
  const host = location.hostname, domains = ['', host, `.${host}`, `.${host.split('.').slice(-2).join('.')}`];
  for (const c of document.cookie.split('; ')) {
    const name = c.split('=')[0];
    if (theirs(name)) for (const d of domains) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ''}`;
  }
}

export async function start() {
  const { default: posthog } = await import('posthog-js');
  const yes = choice() === 'yes'; // read after the wait: the question may have been answered meanwhile
  if (!yes) clearTheirs();
  posthog.init(POSTHOG_KEY, {
    api_host: 'https://us.i.posthog.com',
    persistence: yes ? 'localStorage+cookie' : 'memory',
    person_profiles: 'identified_only',
    capture_pageview: true, capture_pageleave: true, autocapture: true,
    disable_session_recording: !yes,
    mask_all_text: false,
    session_recording: { maskAllInputs: true },
  });
  ph = posthog;
  queue.splice(0).forEach(([n, p]) => posthog.capture(n, p));
  if (yes) loadGoogle();
}

export function decide(yes: boolean) {
  flush(); // what happened before the answer is only counted, never made part of a journey
  keepChoice(yes);
  if (yes) { ph?.set_config({ persistence: 'localStorage+cookie', disable_session_recording: false }); ph?.startSessionRecording(); loadGoogle(); allow(); }
  else {
    googleOff(true);
    ph?.stopSessionRecording(); ph?.set_config({ persistence: 'memory', disable_session_recording: true });
    refuse(); clearTheirs();
  }
  track('analytics_choice', { allowed: yes });
}
window.fmwTrack = track;
