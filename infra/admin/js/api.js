// Sign-in and the one way to call the admin API. The API is on this same address (/api/*) and checks the
// sign-in token and the group itself on every call. Nothing private is in these files.
const meta = (name) => document.querySelector(`meta[name="fmw-${name}"]`)?.content || '';
export const CLIENT = meta('client'), AUTH = meta('auth'), NEEDS = meta('groups').split(',').filter(Boolean);
const HERE = location.origin + '/';
const $ = (id) => document.getElementById(id);
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rand = () => b64(crypto.getRandomValues(new Uint8Array(32)));
export const claims = (jwt) => { try { return JSON.parse(decodeURIComponent(escape(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))))); } catch { return null; } };

export async function signIn() {
  const verifier = rand(), state = rand();
  sessionStorage.setItem('pkce', JSON.stringify({ verifier, state }));
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  location.assign(`${AUTH}/oauth2/authorize?` + new URLSearchParams({ response_type: 'code', client_id: CLIENT, redirect_uri: HERE, scope: 'openid email', state, code_challenge: challenge, code_challenge_method: 'S256' }));
}
export function signOut() {
  sessionStorage.clear();
  location.assign(`${AUTH}/logout?` + new URLSearchParams({ client_id: CLIENT, logout_uri: HERE }));
}
// coming back from the sign-in page with a code: swap it for the token
export async function finishSignIn() {
  const q = new URLSearchParams(location.search), saved = JSON.parse(sessionStorage.getItem('pkce') || 'null');
  if (q.has('code') || q.has('error')) history.replaceState(null, '', '/');
  if (!(q.has('code') && saved && q.get('state') === saved.state)) return;
  sessionStorage.removeItem('pkce');
  try {
    const res = await fetch(`${AUTH}/oauth2/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', client_id: CLIENT, code: q.get('code'), redirect_uri: HERE, code_verifier: saved.verifier }) });
    const t = await res.json();
    if (res.ok && t.id_token) sessionStorage.setItem('id', t.id_token);
  } catch { /* stays signed out */ }
}
export function door(note) { kept.clear(); $('shell').hidden = true; $('door').hidden = false; if (note) $('door-note').textContent = note; }

// Three calls at a time, the rest wait their turn: a page of this console asks for many things at once, and AWS lets the whole
// account run only so many calls at one moment. What we do here must never push a visitor out.
let going = 0; const line = [];
const turn = async (run) => { if (going >= 3) await new Promise((ok) => line.push(ok)); else going++; try { return await run(); } finally { const next = line.shift(); if (next) next(); else going--; } };

// What was read is kept for a minute, in memory only, so going back to a page asks for nothing. Every change made here, and the
// button "Read this page again", forgets all of it. Talks with people are always read fresh.
const kept = new Map(), KEEP = 60000, FRESH = /^(support|case)/;
export const forget = () => kept.clear();
export async function api(path, body) {
  if (body) { forget(); try { return await call(path, body); } finally { forget(); } }
  if (FRESH.test(path)) return call(path);
  const had = kept.get(path);
  if (had && Date.now() - had.at < KEEP) return JSON.parse(await had.text);
  const one = { at: Date.now(), text: call(path).then((d) => JSON.stringify(d)) };
  kept.set(path, one);
  try { return JSON.parse(await one.text); } catch (e) { if (kept.get(path) === one) kept.delete(path); throw e; }
}
async function call(path, body) {
  const headers = { 'x-fmw-token': sessionStorage.getItem('id') || '' };
  let opt = { headers };
  if (body) {
    const text = JSON.stringify(body);   // AWS wants the SHA-256 of a request body that passes through CloudFront
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, '0')).join('');
    opt = { method: 'POST', headers: { ...headers, 'content-type': 'application/json', 'x-amz-content-sha256': hash }, body: text };
  }
  const res = await turn(() => fetch('/api/' + path, opt));
  if (res.status === 401) { sessionStorage.removeItem('id'); door('Your sign-in ran out. Sign in again.'); throw new Error('signed out'); }
  if (!(res.headers.get('content-type') || '').includes('json')) throw new Error('The admin API is not set up yet. Run infra/create-admin-api.sh once.');
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'That did not work.');
  return data;
}

// The same call for something big, such as a picture: progress(share) is told how much has gone up, from 0 to 1.
export async function apiSend(path, body, progress = () => {}) {
  forget();
  const text = JSON.stringify(body);
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, '0')).join('');
  const res = await new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api/' + path);
    for (const [k, v] of Object.entries({ 'x-fmw-token': sessionStorage.getItem('id') || '', 'content-type': 'application/json', 'x-amz-content-sha256': hash })) x.setRequestHeader(k, v);
    x.upload.addEventListener('progress', (e) => { if (e.lengthComputable) progress(e.loaded / e.total); });
    x.addEventListener('load', () => ok(x)); x.addEventListener('error', () => no(new Error('The picture did not go up. Check the connection and try again.')));
    x.send(text);
  });
  if (res.status === 401) { sessionStorage.removeItem('id'); door('Your sign-in ran out. Sign in again.'); throw new Error('signed out'); }
  let data = null;
  try { data = JSON.parse(res.responseText); } catch { /* not ours */ }
  if (!data) throw new Error('The admin API did not answer.');
  if (!data.ok) throw new Error(data.error || 'That did not work.');
  forget(); progress(1);
  return data;
}
