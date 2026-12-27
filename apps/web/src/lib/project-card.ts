// The pieces of a project's card, shared by the leaderboard and the place where its number 1 is promoted. Strangers wrote these
// words, so everything is set as text. A link is used only when it is https, and is a plain link to the project: a press is
// reported beside it, so nobody is sent through us. The server counts one visitor once a day and keeps numbers only.
import marks from '../../../../packages/shared/project-marks.json';
import { el } from './board-view';
import { post } from './signals';

export type Card = { id: string; name: string; line: string; link: string; icon: string; tech: string[]; handle: string; cents: number; place: number };
export type Board = { ok: boolean; on: boolean; week: string; ends: string; total: number; items: Card[]; past: Card[] };
const drawings = marks as Record<string, string>;

export const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
const https = (v: string) => { try { const u = new URL(v); return u.protocol === 'https:' ? u : null; } catch { return null; } };
export const good = (c: Card) => /^[0-9a-f]{16}$/.test(c?.id) && typeof c.name === 'string' && typeof c.line === 'string' && !!https(c.link);
export const hostOf = (c: Card) => https(c.link)!.hostname.replace(/^www\./, '');

export async function readBoard(): Promise<Board> {
  const r = await fetch('/api/public-projects');
  if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw new Error();
  const d: Board = await r.json();
  return { ...d, items: (d.items || []).filter(good), past: (d.past || []).filter(good) };
}

// ---- counting ----
const tell = (what: string, ids: string[]) => { if (ids.length) post('/api/public-project-seen', { what, ids }).catch(() => {}); };
const told = new Set<string>();
let waiting: string[] = [], timer = 0;
const flush = () => { clearTimeout(timer); timer = 0; while (waiting.length) tell('board', waiting.splice(0, 50)); };
const watch = 'IntersectionObserver' in window ? new IntersectionObserver((list) => {
  for (const e of list) {
    const id = (e.target as HTMLElement).dataset.id || '';
    if (!e.isIntersecting || told.has(id)) continue;
    told.add(id); waiting.push(id); watch!.unobserve(e.target);
    timer ||= window.setTimeout(flush, 1500);
  }
}, { threshold: 0.6 }) : null;
addEventListener('pagehide', flush);
/** Counts this element as a look at the card once most of it was on the screen. */
export const seen = (node: HTMLElement, c: Card) => { node.dataset.id = c.id; watch?.observe(node); };
const counts = (a: HTMLAnchorElement, what: string, id: string) => { const go = () => tell(what, [id]); a.addEventListener('click', go); a.addEventListener('auxclick', (e) => { if (e.button === 1) go(); }); };

// ---- parts ----
export const mark = (name: string) => {
  const box = el('span', '', 'pb-mark'), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', name !== '_about' && Object.hasOwn(drawings, name) ? drawings[name] : drawings.star); svg.append(path); box.append(svg);
  return box;
};
export const link = (c: Card, text: string, cls = '') => {
  const a = el('a', text, cls); a.href = https(c.link)!.href; a.target = '_blank';
  a.rel = `nofollow ugc ${c.cents > 0 ? 'sponsored ' : ''}noopener`; counts(a, 'click', c.id); return a;
};
/** The maker's own page, when there is one. */
export const maker = (c: Card) => { if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(c.handle)) return null; const a = el('a', 'Who made it'); a.href = `/${c.handle}`; counts(a, 'maker', c.id); return a; };
export const report = (c: Card) => { const a = el('a', 'Report', 'pb-report'); a.href = `/contact?project=${c.id}`; a.rel = 'nofollow'; a.ariaLabel = `Report ${c.name}`; return a; };
