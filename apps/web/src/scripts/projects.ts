// Draws the project board (pages/projects.astro) and counts, for the people who made the projects, how often a card was
// on a screen and how often it was pressed. The server counts one visitor once a day and keeps numbers only.
// Every word on a card is set as text. A link is used only when it is https, and is a plain link to the project:
// the press is reported beside it, so nobody is sent through us.
import { el } from '../lib/board-view';
import { post } from '../lib/signals';

type Card = { id: string; name: string; line: string; link: string; icon: string; tech: string[]; handle: string; cents: number; place: number };
type Board = { ok: boolean; on: boolean; week: string; ends: string; total: number; items: Card[]; past: Card[] };
const root = document.querySelector<HTMLElement>('[data-projects]');
if (root) {
  const at = (name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)!;
  const marks: Record<string, string> = JSON.parse(root.dataset.marks || '{}');
  const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
  const day = (iso: string, less = 0) => new Date(Date.parse(iso) - less).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const https = (v: string) => { try { const u = new URL(v); return u.protocol === 'https:' ? u : null; } catch { return null; } };
  const good = (c: Card) => /^[0-9a-f]{16}$/.test(c?.id) && typeof c.name === 'string' && typeof c.line === 'string' && !!https(c.link);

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
  /** A press with any button that opens the link. */
  const counts = (a: HTMLAnchorElement, what: string, id: string) => { const go = () => tell(what, [id]); a.addEventListener('click', go); a.addEventListener('auxclick', (e) => { if (e.button === 1) go(); }); };

  // ---- cards ----
  const mark = (name: string) => {
    const box = el('span', '', 'pb-mark'), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); path.setAttribute('d', Object.hasOwn(marks, name) ? marks[name] : marks.star); svg.append(path); box.append(svg);
    return box;
  };
  const link = (c: Card, text: string, cls = '') => { const a = el('a', text, cls); a.href = https(c.link)!.href; a.rel = 'nofollow ugc sponsored noopener'; a.target = '_blank'; counts(a, 'click', c.id); return a; };
  const cardOf = (c: Card) => {
    const li = el('li', '', c.cents > 0 ? 'pb-card is-boosted' : 'pb-card'), title = el('h3'), foot = el('p', '', 'pb-foot');
    li.dataset.id = c.id;
    title.append(link(c, c.name));
    if (c.cents > 0) { const flag = el('p', '', 'pb-flag'); flag.append(el('b', String(c.place)), el('span', `Boosted ${money(c.cents)}`)); li.append(flag); }
    li.append(mark(c.icon), title, el('p', c.line, 'pb-line'));
    if (Array.isArray(c.tech) && c.tech.length) { const tech = el('ul', '', 'pb-tech'); tech.ariaLabel = 'Made with'; tech.append(...c.tech.slice(0, 5).map((t) => el('li', String(t)))); li.append(tech); }
    foot.append(link(c, https(c.link)!.hostname.replace(/^www\./, ''), 'pb-host'));
    if (/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(c.handle)) { const a = el('a', 'Who made it'); a.href = `/${c.handle}`; counts(a, 'maker', c.id); foot.append(a); }
    const report = el('a', 'Report', 'pb-report'); report.href = `/contact?project=${c.id}`; report.rel = 'nofollow'; report.ariaLabel = `Report ${c.name}`; foot.append(report);
    li.append(foot);
    watch?.observe(li);
    return li;
  };
  const fill = (name: string, list: HTMLElement[]) => { at(name).hidden = !list.length; at(`${name}-list`).replaceChildren(...list); };
  const say = (text: string) => { at('wait').hidden = true; at('status').textContent = text; at('status').hidden = !text; };

  fetch('/api/public-projects').then(async (r) => {
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) throw new Error();
    const d: Board = await r.json(), items = (d.items || []).filter(good);
    fill('top', items.filter((c) => c.cents > 0).map(cardOf));
    fill('new', items.filter((c) => !(c.cents > 0)).map(cardOf));
    fill('past', (d.past || []).filter(good).map((c) => { const li = el('li'); li.append(mark(c.icon), link(c, c.name), el('span', money(c.cents))); return li; }));
    at('week').textContent = `Until the end of ${day(d.ends, 1000)}, UTC. Then the amounts start again at zero.`;
    say(!d.on ? 'The board is not open yet.' : !items.length ? 'No project is listed yet. Yours can be the first.' : d.total > items.length ? `The first ${items.length} of ${d.total} projects.` : '');
  }).catch(() => say('The projects did not load. Try again in a minute.'));
}
