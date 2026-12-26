// The one way the app talks to our API. It adds who is asking and turns every failure into one
// kind of error with a plain message that a screen can show as it is.
//
// The API is a Lambda Function URL behind CloudFront, which shapes two headers:
// - the sign-in token goes in `x-fmw-token`, because CloudFront replaces `Authorization`;
// - a request with a body must carry the SHA-256 of that body, or AWS rejects it.
import { config } from './config';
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
  if (!res.ok) {
    const said = (json as { error?: unknown } | null)?.error;
    if (typeof said === 'string' && said && (json as { code?: unknown }).code === 'plan') planLines.add(said);
    throw new ApiError(typeof said === 'string' && said ? said : res.status === 401 ? 'Please sign in again.' : 'Something went wrong. Try again.', res.status);
  }
  return json as T;
}

export const api = {
  get: <T>(path: string) => send<T>('GET', path),
  post: <T>(path: string, body?: unknown) => send<T>('POST', path, body),
};

/** A plain line for any thrown thing. */
export const messageOf = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.');
