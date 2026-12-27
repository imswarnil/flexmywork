// The one way the app talks to our API. It adds who is asking and turns every failure into one
// kind of error with a plain message that a screen can show as it is.
//
// The API is a Lambda Function URL behind CloudFront, which shapes two headers:
// - the sign-in token goes in `x-fmw-token`, because CloudFront replaces `Authorization`;
// - a request with a body must carry the SHA-256 of that body, or AWS rejects it.
import { config } from './config';
import { makeReads } from './reads';
import { currentToken, isGuest } from './session';

export class ApiError extends Error {
  /** The HTTP status, or 0 when the request never got an answer. */
  status: number;
  constructor(message: string, status = 0) { super(message); this.name = 'ApiError'; this.status = status; }
}

// Lines the server sent because a limit of the plan was met. A page shows them like any other problem, and
// `SeePro` (components/billing/see-pro) puts the way to the plan under them.
const planLines = new Set<string>();
export const isPlanLine = (line: unknown) => typeof line === 'string' && [...planLines].some((l) => line.includes(l));

async function sha256Hex(text: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  // Browsers have this. Phones do not yet: it comes with phone sign-in (expo-crypto).
  if (!subtle) throw new ApiError('Saving from this device comes later.');
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** What a status and a body mean: the body, or an ApiError with a plain line. */
function judged(status: number, json: unknown): unknown {
  if (status >= 200 && status < 300) return json;
  const said = (json as { error?: unknown } | null)?.error;
  if (typeof said === 'string' && said && (json as { code?: unknown }).code === 'plan') planLines.add(said);
  throw new ApiError(typeof said === 'string' && said ? said : status === 401 ? 'Please sign in again.' : 'Something went wrong. Try again.', status);
}

async function send<T>(method: 'GET' | 'POST', path: string, data?: unknown): Promise<T> {
  // Guest mode never talks to the API, whatever a screen asks for.
  if (isGuest()) throw new ApiError('Sign in to do that. Guest mode saves nothing.');
  const headers: Record<string, string> = {};
  const token = currentToken();
  if (token) headers['x-fmw-token'] = token;
  let body: string | undefined;
  if (method === 'POST') {
    body = JSON.stringify(data ?? {});
    headers['Content-Type'] = 'application/json';
    headers['x-amz-content-sha256'] = await sha256Hex(body);
  }
  let res: Response;
  try { res = await fetch(config.apiBase + path, { method, headers, body }); }
  catch { throw new ApiError('We could not reach the server. Check your connection and try again.'); }
  let json: unknown = null;
  try { json = await res.json(); } catch { /* an empty or non-JSON answer */ }
  return judged(res.status, json) as T;
}

// Reads asked for in the same moment travel together. A page needs several things when it opens, and the whole product
// has a set number of calls that may run at one instant, so one call that brings eight answers leaves room for others.
type Waiting = { path: string; ok: (v: unknown) => void; no: (e: unknown) => void };
type Answer = { status: number; body: unknown };
const TOGETHER_MS = 12, MOST = 12;
let waiting: Waiting[] = [];
async function flush() {
  const now = waiting;
  waiting = [];
  for (let i = 0; i < now.length; i += MOST) {
    const some = now.slice(i, i + MOST);
    if (some.length === 1) { send('GET', some[0].path).then(some[0].ok, some[0].no); continue; }
    send<{ answers: Answer[] }>('POST', '/read', { get: some.map((w) => w.path) }).then(
      ({ answers }) => some.forEach((w, n) => {
        try { w.ok(judged(answers[n]?.status ?? 0, answers[n]?.body)); } catch (e) { w.no(e); }
      }),
      (e) => some.forEach((w) => w.no(e)),
    );
  }
}
// Its own call: the export is too large to share one, and payments are another function.
const alone = (path: string) => path.startsWith('/export') || path.startsWith('/billing/');
function read<T>(path: string): Promise<T> {
  if (isGuest() || alone(path)) return send<T>('GET', path);
  return new Promise<T>((ok, no) => {
    if (!waiting.length) setTimeout(flush, TOGETHER_MS);
    waiting.push({ path, ok: ok as Waiting['ok'], no });
  });
}

// What was read is kept for this visit (lib/reads), for the person who is signed in now and nobody else.
export const reads = makeReads((path) => read<unknown>(path));
const whose = () => { try { return String(JSON.parse(atob((currentToken() ?? '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub); } catch { return ''; } };

export const api = {
  get: <T>(path: string) => { if (isGuest()) return read<T>(path); reads.belongsTo(whose()); return reads.get(path) as Promise<T>; },
  post: <T>(path: string, body?: unknown) => send<T>('POST', path, body).finally(() => reads.wrote(path)),
};

/** A plain line for any thrown thing. */
export const messageOf = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
