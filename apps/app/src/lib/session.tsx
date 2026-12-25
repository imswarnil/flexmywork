// Who is using the app. In sample mode that is always the sample person and nothing leaves the
// device. In live mode on the web it is the user pool's hosted sign-in: the standard code flow with
// PKCE, no secret in the app (the same flow as the sign-in page in infra/skeleton/index.html).
// The token is kept for the browser tab only. Never log a token or an email address.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { PERSON } from '@/data/sample';

import { config } from './config';

export type SessionUser = { id: string; email: string; name?: string };
export type Session = {
  status: 'loading' | 'out' | 'in';
  user: SessionUser | null;
  token: string | null;
  /** A plain line to show when sign-in could not start or finish. */
  note: string | null;
  signIn: () => Promise<void>;
  signOut: () => void;
};

// Sample mode: a made-up address, so no screen needs a special case for "no email".
const SAMPLE_USER: SessionUser = { id: 'sample', email: 'you@example.com', name: PERSON.name };
const PKCE = 'pkce', ID = 'id';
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

/** Web, live: finish a sign-in we were sent back from, then read the token kept for this tab. */
async function restore(): Promise<string | null> {
  const q = new URLSearchParams(location.search);
  const saved = JSON.parse(sessionStorage.getItem(PKCE) || 'null') as { verifier: string; state: string } | null;
  if (q.has('code') || q.has('error')) history.replaceState(null, '', '/');
  if (q.has('code') && saved && q.get('state') === saved.state) {
    sessionStorage.removeItem(PKCE);
    try {
      const res = await fetch(`${config.authDomain}/oauth2/token`, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', client_id: config.clientId, code: q.get('code')!, redirect_uri: here(), code_verifier: saved.verifier }).toString(),
      });
      const t = await res.json();
      if (res.ok && t.id_token) sessionStorage.setItem(ID, t.id_token);
    } catch { /* stays signed out */ }
  }
  const jwt = sessionStorage.getItem(ID);
  if (jwt && !valid(jwt)) sessionStorage.removeItem(ID);
  return valid(jwt) ? jwt : null;
}

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const live = config.mode !== 'sample';   // preview and live both ask for sign-in
  // Live mode starts as `loading` on every platform, so the page built ahead of time and the
  // browser agree; the token is read after the first paint.
  const [status, setStatus] = useState<Session['status']>(live ? 'loading' : 'in');
  const [token, setToken] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!live) return;
    if (!web) { setStatus('out'); return; }
    let gone = false;
    restore().then((jwt) => {
      if (gone) return;
      current = jwt; setToken(jwt); setStatus(jwt ? 'in' : 'out');
    }, () => { if (!gone) setStatus('out'); });
    return () => { gone = true; };
  }, [live]);

  // When the token runs out, go back to the sign-in screen instead of failing on the next save.
  useEffect(() => {
    const c = valid(token);
    if (!c) return;
    const timer = setTimeout(() => {
      current = null; sessionStorage.removeItem(ID);
      setToken(null); setStatus('out'); setNote('You were signed out. Sign in again to carry on.');
    }, Math.min(c.exp * 1000 - Date.now(), 2 ** 31 - 1));
    return () => clearTimeout(timer);
  }, [token]);

  const value = useMemo<Session>(() => {
    if (!live) return { status: 'in', user: SAMPLE_USER, token: null, note: null, signIn: async () => {}, signOut: () => {} };
    const c = valid(token);
    return {
      status, token: c ? token : null, note,
      user: c ? { id: c.sub, email: c.email ?? '', name: c.name } : null,
      signIn: async () => {
        // STUB, phones: sign-in on iOS and Android is not built. It needs the system browser and a
        // safe place for the token (expo-web-browser is here; expo-crypto and expo-secure-store are not).
        if (!web) { setNote('Sign-in on phones comes later.'); return; }
        try {
          const verifier = rand(), state = rand();
          sessionStorage.setItem(PKCE, JSON.stringify({ verifier, state }));
          const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
          location.assign(`${config.authDomain}/oauth2/authorize?` + new URLSearchParams({ response_type: 'code', client_id: config.clientId, redirect_uri: here(), scope: 'openid email', state, code_challenge: challenge, code_challenge_method: 'S256' }));
        } catch { setNote('Sign-in could not start. Try again.'); }
      },
      signOut: () => {
        current = null; setToken(null); setStatus('out'); setNote(null);
        if (!web) return;
        sessionStorage.removeItem(ID); sessionStorage.removeItem(PKCE);
        location.assign(`${config.authDomain}/logout?` + new URLSearchParams({ client_id: config.clientId, logout_uri: here() }));
      },
    };
  }, [live, status, token, note]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const session = useContext(Ctx);
  if (!session) throw new Error('useSession needs SessionProvider');
  return session;
}
