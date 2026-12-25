// Analytics for the public site, production only.
// One tool, PostHog. It always runs, but without cookies and without storing anything in the
// browser, until the visitor says yes. It tells us pages, countries, sources and which buttons work.
// After a yes it may remember the browser, so a returning visitor counts as one person.
// The key below is a public identifier that every page shows; it is not a secret.
// No email address, name or message is ever sent to it.
const POSTHOG_KEY = 'phc_oQ5a9VTZgzd4NoADLdQDXPhogjis2kAHhVVCnzJq6q7p';
const KEY = 'fmw-analytics'; // 'yes' | 'no'

type Props = Record<string, string | number | boolean>;
declare global { interface Window { fmwTrack?: (n: string, p?: Props) => void } }

let ph: typeof import('posthog-js').default | null = null;
const queue: [string, Props][] = [];
export const choice = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } };

/** Count something a person did: a sign-up, a note, a score. Names are snake_case. */
export function track(name: string, props: Props = {}) {
  if (ph) ph.capture(name, props); else queue.push([name, props]);
}

export async function start() {
  const yes = choice() === 'yes';
  const { default: posthog } = await import('posthog-js');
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
}

export function decide(yes: boolean) {
  try { localStorage.setItem(KEY, yes ? 'yes' : 'no'); } catch { /* asked again next time */ }
  if (yes) { ph?.set_config({ persistence: 'localStorage+cookie', disable_session_recording: false }); ph?.startSessionRecording(); }
  track('analytics_choice', { allowed: yes });
}
window.fmwTrack = track;
