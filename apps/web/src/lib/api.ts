// POST JSON to our API. The API is a Lambda Function URL behind CloudFront, and AWS only
// accepts a request body there when the request carries the SHA-256 of that body.
import { visitor } from './consent';
import { action } from './signals';

// Forms that name a person. When the visitor pressed Allow, the id of their browser goes along and is
// tied to that email (services/DATA.md, "Linking"). Without Allow there is no id and nothing is added.
const LINKS = ['/api/subscribe', '/api/wall', '/api/contact'];
export async function postJson(url: string, data: unknown): Promise<Response> {
  const vid = LINKS.includes(url) ? visitor() : '';
  const body = JSON.stringify(vid ? { ...(data as object), vid } : data);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-amz-content-sha256': hash }, body });
  report(url, data, res);
  return res;
}

// What a successful call means: the name we count ourselves (lib/signals.ts) ...
const DONE: Record<string, (d: any) => string> = {
  '/api/subscribe': () => 'join', '/api/wall': () => 'note', '/api/scores': () => 'score',
  '/api/vote': (d) => (d.item && d.on !== false ? 'vote' : ''),
  '/api/contact': (d) => (d.topic === 'idea' ? 'idea' : 'contact'),
};
// ... and the name for the outside services. Only a name and harmless details are sent on.
const EVENTS: Record<string, (d: any) => [string, Record<string, string | number | boolean>] | null> = {
  '/api/subscribe': (d) => ['waitlist_signup', { source: String(d.source || 'landing') }],
  '/api/wall': (d) => ['wall_note', { with_gif: !!d.gif }],
  '/api/scores': (d) => ['game_score', { score: Number(d.score) || 0, wpm: Number(d.wpm) || 0 }],
  '/api/vote': (d) => (d.item ? ['roadmap_vote', { card: String(d.item), on: d.on !== false }] : null),
  '/api/contact': (d) => [d.topic === 'idea' && d.source === 'roadmap' ? 'idea_sent' : 'contact_sent', { topic: String(d.topic || 'other') }],
};
export async function report(url: string, data: unknown, res: Response) {
  const make = EVENTS[url];
  if (!make || !res.ok || !(data as any) || (data as any).website) return;
  try { const body = await res.clone().json(); if (!body?.ok || body.already) return; } catch { return; }
  const done = DONE[url]?.(data); if (done) action(done);
  const ev = make(data); if (ev) (window as any).fmwTrack?.(ev[0], ev[1]);
}
