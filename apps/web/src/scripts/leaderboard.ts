// Draws the leaderboard (pages/leaderboard.astro) from GET /api/public-projects: the first three on the podium, the rest in a
// list, and last week's three. Nothing here is made up: a place nobody has stands empty and says so.
import { el } from '../lib/board-view';
import { hostOf, link, maker, mark, money, readBoard, report, seen, type Card } from '../lib/project-card';

const root = document.querySelector<HTMLElement>('[data-board]');
if (root) {
  const at = (name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)!;
  const day = (iso: string, less = 0) => new Date(Date.parse(iso) - less).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const paid = (c: Card) => el('span', c.cents > 0 ? money(c.cents) : 'New', c.cents > 0 ? 'pb-paid' : 'pb-new');
  const foot = (c: Card) => { const p = el('p', '', 'pb-foot'); p.append(...[link(c, hostOf(c), 'pb-host'), maker(c), report(c)].filter((n) => !!n)); return p; };

  const step = (c: Card | undefined, place: number, open: boolean) => {
    const li = el('li', '', `pb-step is-${place}`), box = el('div', '', c ? 'pb-card' : 'pb-card is-free'), block = el('div', '', 'pb-block');
    block.append(el('b', String(place)));
    if (c) { const h = el('h3'); h.append(link(c, c.name)); box.append(mark(c.icon), h, el('p', c.line, 'pb-line'), paid(c), foot(c)); seen(box, c); }
    else { box.append(el('p', open ? 'This place is free' : 'Opens soon', 'pb-line')); if (open) { const a = el('a', 'Take it'); a.href = 'https://app.flexmywork.com/boost'; box.append(a); } }
    li.append(box, block);
    return li;
  };
  const rowOf = (c: Card, place: number) => {
    const li = el('li', '', 'pb-row'), words = el('div', '', 'pb-words'), h = el('h3');
    h.append(link(c, c.name)); words.append(h, el('p', c.line, 'pb-line'));
    if (Array.isArray(c.tech) && c.tech.length) { const tech = el('ul', '', 'pb-tech'); tech.ariaLabel = 'Made with'; tech.append(...c.tech.slice(0, 5).map((t) => el('li', String(t)))); words.append(tech); }
    words.append(foot(c)); li.append(el('span', String(place), 'pb-place'), mark(c.icon), words, paid(c)); seen(li, c);
    return li;
  };
  const fill = (name: string, list: HTMLElement[]) => { at(name).hidden = !list.length; at(`${name}-list`).replaceChildren(...list); };
  const say = (text: string) => { at('status').textContent = text; at('status').hidden = !text; };
  const podium = (items: Card[], open: boolean) => { at('podium').replaceChildren(...[0, 1, 2].map((i) => step(items[i], i + 1, open))); at('podium').removeAttribute('aria-busy'); };

  readBoard().then((d) => {
    podium(d.items, d.on);
    fill('rest', d.items.slice(3).map((c, i) => rowOf(c, i + 4)));
    fill('past', d.past.map((c, i) => { const li = el('li'); li.append(el('b', String(i + 1)), mark(c.icon), link(c, c.name), el('span', money(c.cents))); return li; }));
    at('week').textContent = d.on ? `This week ends on ${day(d.ends, 1000)}. Then every amount starts again at zero.` : '';
    say(!d.on ? 'The leaderboard is not open yet.' : !d.items.length ? 'No project is listed yet. Yours can be the first.'
      : !d.items[0].cents ? 'Nobody has boosted a project this week, so the newest stand first.' : d.total > d.items.length ? `The first ${d.items.length} of ${d.total} projects.` : '');
  }).catch(() => { podium([], false); say('The projects did not load. Try again in a minute.'); });
}
