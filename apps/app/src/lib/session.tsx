// Who is using the app. In sample mode that is always the sample person and nothing leaves the
// device. In live mode on the web there are two ways in. Our own form (components/door/email-form.tsx, lib/cognito.ts) talks to the
// user pool itself. Google, and a server somebody runs themselves, go through the hosted sign-in: the standard code flow with PKCE, no
// secret in the app (as in infra/skeleton/index.html).
// The token lasts an hour and is renewed while the sign-in lasts. Both are kept for this browser tab only, unless the person ticks "Keep me
// signed in on this device": then what renews it is kept in the browser, until they sign out. Never log a token or an email address.
//
// Guest mode: a person can look around without signing in. They get the sample person and the sample
// data, nothing is saved and no call goes to the API. The choice is kept for the browser session only.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { PERSON } from '@/data/sample';

import { pool, type Tokens } from './cognito';
import { config } from './config';

export type SessionUser = { id: string; email: string; name?: string };
export type Session = {
  status: 'loading' | 'out' | 'in';
  user: SessionUser | null;
  token: string | null;
  /** A plain line to show when sign-in could not start or finish. */
  note: string | null;
  /** `with: 'Google'` goes straight to Google through the same hosted sign-in. */
  signIn: (how?: { with?: 'Google' }) => Promise<void>;
  /** In, with what our own form got from the pool. `keep`: also after the browser was closed. */
  enter: (tokens: Tokens, keep: boolean) => void;
  signOut: () => void;
  /** True while a person is looking around without an account, on the sample data. */
  guest: boolean;
  startGuest: () => void;
  /** Back to the sign-in screen. */
  leaveGuest: () => void;
};

// Sample mode: a made-up address, so no screen needs a special case for "no email".
const SAMPLE_USER: SessionUser = { id: 'sample', email: 'you@example.com', name: PERSON.name };
const PKCE = 'pkce', ID = 'id', GUEST = 'guest', RENEW = 'renew', GOOGLE_AGAIN = 'google-again';
/** The user pool, for our own form and for renewing. */
export const cognito = pool({ region: config.poolId.split('_')[0], poolId: config.poolId, clientId: config.clientId });
/** What renews the sign-in: in this tab, or in the browser when they asked to stay signed in. */
const renewer = {
  get: () => { try { return sessionStorage.getItem(RENEW) ?? localStorage.getItem(RENEW); } catch { return null; } },
  put: (refresh: string, keep: boolean) => { try { (keep ? localStorage : sessionStorage).setItem(RENEW, refresh); } catch { /* an hour, then sign in again */ } },
  drop: () => { try { sessionStorage.removeItem(RENEW); localStorage.removeItem(RENEW); } catch { /* nothing was kept */ } },
};
const web = Platform.OS === 'web';
const here = () => location.origin + '/';

type Claims = { sub: string; email?: string; name?: string; exp: number; aud: string };
function claims(jwt: string): Claims | null {
  try {
    const part = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
  } catch { return null; }
}
/** The claims of a token that is ours and has not run out, or null. */
function valid(jwt: string | null): Claims | null {
  const c = jwt ? claims(jwt) : null;
  return c && c.sub && c.exp * 1000 > Date.now() && c.aud === config.clientId ? c : null;
}

const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = () => b64(crypto.getRandomValues(new Uint8Array(32)));

// The token for code outside React (the API client). Null in sample mode and when signed out.
let current: string | null = null;
export function currentToken(): string | null {
  if (current && !valid(current)) current = null;
  return current;
}

// Guest mode for code outside React (the API client refuses to send anything while it is on).
let guestNow = false;
export const isGuest = () => guestNow;
const keepGuest = (on: boolean) => {
  guestNow = on;
  if (!web) return;
  try { if (on) sessionStorage.setItem(GUEST, '1'); else sessionStorage.removeItem(GUEST); } catch { /* asked again next time */ }
};
/** Web: was guest mode chosen in this browser session, or asked for in the address (?guest=1)? */
function wantsGuest(): boolean {
  try {
    const q = new URLSearchParams(location.search);
    if (q.get('guest') === '1') {
      q.delete('guest');
      history.replaceState(null, '', location.pathname + (q.toString() ? `?${q}` : ""));
      return true;
    }
    return sessionStorage.getItem(GUEST) === '1';
  } catch { return false; }
}

// The sign-in page sends the person back with `?code=…&state=…` in the address. They are taken out
// of the address the moment this file loads, before the router reads the address and keeps a copy,
// and held here for `restore`. `BACK_KEYS` is also what `components/clean-address` takes out, should
// the router have read the address first.
export const BACK_KEYS = ['code', 'state', 'error', 'error_description'] as const;
const back = new URLSearchParams();
function takeBack() {
  if (!web || typeof location === 'undefined' || typeof history === 'undefined') return;
  try {
    const q = new URLSearchParams(location.search);
    if (!q.has('code') && !q.has('error')) return;
    for (const k of BACK_KEYS) { const v = q.get(k); if (v !== null) back.set(k, v); q.delete(k); }
    history.replaceState(history.state, '', location.pathname + (q.toString() ? `?${q}` : '') + location.hash);
  } catch { /* the address stays as it was; the sign-in still finishes */ }
}
takeBack();

// The page a person asked for before they were sent to sign in. The sign-in page always sends them back to
// the front page, so the wish is kept in this tab and taken once they are in (components/clean-address).
const WANTED = 'fmw-wanted';
const keepWanted = () => { try { sessionStorage.setItem(WANTED, location.pathname + location.search); } catch { /* they land on Home */ } };
/** The page to go to after signing in, once. Only ever a path of this app. */
export function takeWanted(): string | null {
  if (!web) return null;
  try {
    const path = sessionStorage.getItem(WANTED);
    sessionStorage.removeItem(WANTED);
    return path && /^\/[a-z]/i.test(path) ? path : null;
  } catch { return null; }
}

/** Why the hosted sign-in sent the person back without a sign-in. The words after "error" come from services/signin. */
let refused: 'again' | 'closed' | 'other' | null = null;
/** Off to the hosted sign-in: Google, or the page of a server somebody runs themselves. */
async function toHosted(how?: { with?: 'Google' }, again = false) {
  const verifier = rand(), state = rand();
  sessionStorage.setItem(PKCE, JSON.stringify({ verifier, state }));
  if (again) sessionStorage.setItem(GOOGLE_AGAIN, '1'); else { sessionStorage.removeItem(GOOGLE_AGAIN); keepWanted(); }
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  location.assign(`${config.authDomain}/oauth2/authorize?` + new URLSearchParams({ response_type: 'code', client_id: config.clientId, redirect_uri: here(), scope: 'openid email', state, code_challenge: challenge, code_challenge_method: 'S256', ...(how?.with ? { identity_provider: how.with } : {}) }));
}

/** Web, live: finish a sign-in we were sent back from, then read the token kept for this tab. */
// One at a time: asked twice while the code is being exchanged (the screen can be drawn again while we
// wait), the second caller gets the same answer instead of finding the code already used.
let restoring: Promise<string | null> | null = null;
const restore = () => (restoring ??= finish().finally(() => { restoring = null; }));
async function finish(): Promise<string | null> {
  const q = back;
  const saved = JSON.parse(sessionStorage.getItem(PKCE) || 'null') as { verifier: string; state: string } | null;
  if (q.has('code') && saved && q.get('state') === saved.state) {
    sessionStorage.removeItem(PKCE);
    try {
      const res = await fetch(`${config.authDomain}/oauth2/token`, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', client_id: config.clientId, code: q.get('code')!, redirect_uri: here(), code_verifier: saved.verifier }).toString(),
      });
      const t = await res.json();
      if (res.ok && t.id_token) { sessionStorage.setItem(ID, t.id_token); if (t.refresh_token && !config.self) renewer.put(t.refresh_token, false); sessionStorage.removeItem(GOOGLE_AGAIN); }
    } catch { /* stays signed out */ }
  }
  // Google was joined to the account they had: from now on it works, so it is done once more by itself. Only ever once.
  if (q.has('error')) { const said = q.get('error_description') ?? ''; refused = /FMW_LINKED/.test(said) && !sessionStorage.getItem(GOOGLE_AGAIN) ? 'again' : /FMW_NOT_YET/.test(said) ? 'closed' : 'other'; }
  for (const k of BACK_KEYS) back.delete(k);   // a code works once
  const jwt = sessionStorage.getItem(ID);
  if (valid(jwt)) return jwt;
  sessionStorage.removeItem(ID);
  return renewed();
}
/** A new token with what was kept, or null when the sign-in is over. */
async function renewed(): Promise<string | null> {
  const refresh = renewer.get();
  if (!refresh) return null;
  const jwt = await cognito.renew(refresh);   // throws when we could not ask: then what was kept stays
  if (!valid(jwt)) { renewer.drop(); return null; }
  sessionStorage.setItem(ID, jwt!);
  return jwt;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const live = config.mode !== 'sample';   // preview and live both ask for sign-in
  // Live mode starts as `loading` on every platform, so the page built ahead of time and the
  // browser agree; the token is read after the first paint.
  const [status, setStatus] = useState<Session['status']>(live ? 'loading' : 'in');
  const [token, setToken] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [guest, setGuest] = useState(false);

  useEffect(() => {
    if (!live) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- phones have no sign-in yet, and this must wait for the first paint
    if (!web) { setStatus('out'); return; }
    let gone = false;
    restore().then((jwt) => {
      if (gone) return;
      // A real sign-in wins over guest mode.
      const asGuest = !jwt && wantsGuest();
      keepGuest(asGuest); setGuest(asGuest);
      if (!jwt && refused === 'again') { refused = null; toHosted({ with: 'Google' }, true).catch(() => setStatus('out')); return; }
      if (!jwt && refused) setNote(refused === 'closed' ? 'There is no account with that Google address yet. Accounts open one by one: join the list below and we write when yours is ready.' : 'Google did not sign you in. Try again, or use your email and password.');
      refused = null;
      current = jwt; setToken(jwt); setStatus(jwt ? 'in' : 'out');
    }, () => { if (!gone) setStatus('out'); });
    return () => { gone = true; };
  }, [live]);

  // Shortly before the token runs out it is renewed; when the sign-in is over, back to the sign-in screen instead of failing on the next
  // save. Looked at again when a sleeping tab is opened, because a timer does not count while a computer sleeps.
  useEffect(() => {
    const c = valid(token);
    if (!c) return;
    let gone = false, asking = false;
    const over = () => { current = null; sessionStorage.removeItem(ID); setToken(null); setStatus('out'); setNote('You were signed out. Sign in again to carry on.'); };
    const look = async () => {
      const left = c.exp * 1000 - Date.now();
      if (gone || asking || left > 5 * 60_000) return;
      asking = true;
      try { const jwt = await renewed(); if (gone) return; if (jwt) { current = jwt; setToken(jwt); } else if (left <= 0) over(); }
      catch { if (!gone && left <= 0) over(); }   // no connection: asked again until the token is really over
      asking = false;
    };
    const timer = setInterval(look, 30_000);
    document.addEventListener('visibilitychange', look);
    return () => { gone = true; clearInterval(timer); document.removeEventListener('visibilitychange', look); };
  }, [token]);

  const value = useMemo<Session>(() => {
    if (!live) return { status: 'in', user: SAMPLE_USER, token: null, note: null, signIn: async () => {}, enter: () => {}, signOut: () => {}, guest: false, startGuest: () => {}, leaveGuest: () => {} };
    const c = valid(token);
    const startGuest = () => { keepGuest(true); setGuest(true); setNote(null); };
    const leaveGuest = () => { keepGuest(false); setGuest(false); };
    const signIn = async (how?: { with?: 'Google' }) => {
        // STUB, phones: sign-in on iOS and Android is not built. It needs the system browser and a
        // safe place for the token (expo-web-browser is here; expo-crypto and expo-secure-store are not).
        if (!web) { setNote('Sign-in on phones comes later.'); return; }
        try { await toHosted(how); } catch { setNote('Sign-in could not start. Try again.'); }
    };
    const enter = (t: Tokens, keep: boolean) => {
      try { sessionStorage.setItem(ID, t.id); } catch { /* held in memory until the page is closed */ }
      renewer.drop();
      if (t.refresh) renewer.put(t.refresh, keep);
      keepGuest(false); setGuest(false);
      current = t.id; setNote(null); setToken(t.id); setStatus('in');
    };
    // A guest is "in", as the sample person, with no token: nothing they do can reach an account.
    if (guest && !c) return { status: status === 'loading' ? 'loading' : 'in', user: SAMPLE_USER, token: null, note: null, signIn, enter, signOut: leaveGuest, guest: true, startGuest, leaveGuest };
    return {
      status, token: c ? token : null, note, guest: false, startGuest, leaveGuest,
      user: c ? { id: c.sub, email: c.email ?? '', name: c.name } : null,
      signIn, enter,
      signOut: () => {
        const refresh = renewer.get();
        renewer.drop();
        current = null; setToken(null); setStatus('out'); setNote(null);
        if (!web) return;
        sessionStorage.removeItem(ID); sessionStorage.removeItem(PKCE);
        const leave = () => location.assign(`${config.authDomain}/logout?` + new URLSearchParams({ client_id: config.clientId, logout_uri: here() }));
        // the pool is told first, so that what was kept opens nothing any more; a slow answer does not hold the person up
        if (refresh && !config.self) Promise.race([cognito.end(refresh), new Promise((r) => setTimeout(r, 1500))]).finally(leave); else leave();
      },
    };
  }, [live, status, token, note, guest]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const session = useContext(Ctx);
  if (!session) throw new Error('useSession needs SessionProvider');
  return session;
}

/** True when the screens show a signed-in person's own saved data. False on sample data: the `sample`
 *  and `preview` builds, and guest mode in any build. Decided while the app runs, not when it is built. */
export function useLive() {
  const { guest } = useSession();
  return config.mode === 'live' && !guest;
}
