// Fills every [data-promoted] with the number 1 of the leaderboard: the same for everyone. Paid for, it says Promoted and how much;
// when nobody paid, it says that it leads the leaderboard. With an empty board the place stays closed. Asked for only when the
// place comes near the screen, and kept in this tab for five minutes, so reading three posts asks once.
import { el } from '../lib/board-view';
import { good, link, maker, mark, money, readBoard, seen, type Card } from '../lib/project-card';

const KEPT = 'fmw-first', FOR = 300_000;
async function first(): Promise<Card | null> {
  try { const k = JSON.parse(sessionStorage.getItem(KEPT) || ''); if (Date.now() - k.at < FOR && (k.card === null || good(k.card))) return k.card; } catch { /* nothing kept */ }
  const card = (await readBoard()).items[0] ?? null;
  try { sessionStorage.setItem(KEPT, JSON.stringify({ at: Date.now(), card })); } catch { /* asked again next time */ }
  return card;
}
const draw = (place: HTMLElement, c: Card) => {
  const box = el('aside', '', 'promo'), top = el('p', '', 'promo-top'), words = el('div', '', 'promo-words'), name = link(c, c.name, 'promo-name'), end = el('p', '', 'promo-end'), all = el('a', 'See the leaderboard');
  box.ariaLabel = c.cents > 0 ? 'Promoted project' : 'First on the leaderboard';
  top.append(el('b', '1'), el('span', c.cents > 0 ? 'Promoted' : 'First on the leaderboard'));
  if (c.cents > 0) top.append(el('em', `paid ${money(c.cents)} this week`));
  all.href = '/leaderboard'; const who = maker(c); end.append(...(who ? [who, all] : [all]));
  words.append(name, el('p', c.line, 'promo-line')); box.append(top, mark(c.icon), words, link(c, 'Take a look', 'promo-go'), end);
  place.replaceChildren(box); seen(box, c);
};
const places = [...document.querySelectorAll<HTMLElement>('[data-promoted]')];
const open = (place: HTMLElement) => { first().then((c) => { if (c) draw(place, c); }).catch(() => {}); };
if ('IntersectionObserver' in window) {
  const near = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { near.unobserve(e.target); open(e.target as HTMLElement); } }, { rootMargin: '700px 0px' });
  places.forEach((p) => near.observe(p));
} else places.forEach(open);
