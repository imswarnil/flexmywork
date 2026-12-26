// Guestbook: every note people pinned on the site, as cards. Taking one down removes its words from the public
// page and from our table; the person stays.
import { h, icon, num, fill, when, ago, stat, stats, card, days, seg, select, input, iconButton, plural, empty, sure, say, spot, link } from '../ui.js';
import { api } from '../api.js';
import { actions } from '../shell.js';
import { who } from './people/bits.js';

// how long ago, also for old notes: the exact day stands under it
const longAgo = (at) => { const d = Math.floor((Date.now() - new Date(at).getTime()) / 86400000); return d < 14 ? ago(at) : d < 60 ? `${Math.round(d / 7)} weeks ago` : d < 365 ? `${Math.round(d / 30)} months ago` : `${plural(Math.floor(d / 365), 'year')} ago`; };

async function load({ item } = {}) {
  let notes = (await api('wall')).notes || [], sort = 'new', kind = '', q = '';
  actions(link('Open the guestbook', 'https://flexmywork.com/#wall', 'quiet'));
  if (!notes.length) return [empty('The guestbook is empty.', 'Notes people leave on the site show here.', null, 'guestbook')];
  const box = h('div', { class: 'gb' }), top = h('div', { class: 'gb-top' }), left = h('span', { class: 'muted' });
  const DAY = 86400000, since = (n) => notes.filter((x) => Date.now() - new Date(x.createdAt).getTime() < n * DAY).length;
  const drawTop = () => {
    // one bar a week, twelve weeks, the newest on the right
    const weeks = Array.from({ length: 12 }, (_, i) => { const end = Date.now() - (11 - i) * 7 * DAY, start = end - 7 * DAY; return { day: new Date(start + DAY).toISOString().slice(0, 10), n: notes.filter((x) => { const t = new Date(x.createdAt).getTime(); return t > start && t <= end; }).length }; });
    const chart = days(weeks, 'n', 'notes'); const read = chart.querySelector('.chart-read'); if (read) fill(read, h('b', null, num(weeks.reduce((a, w) => a + w.n, 0))), ' notes in 12 weeks');
    fill(top, stats([stat({ value: num(notes.length), label: 'Notes', icon: 'guestbook' }), stat({ value: num(since(7)), label: 'This week', icon: 'calendar' }), stat({ value: num(notes.filter((n) => n.gif).length), label: 'With a GIF', icon: 'picture' })]), card('Notes per week', chart));
  };
  const down = async (n) => {
    const name = n.name || n.email || 'this person';
    if (!(await sure({ title: `Take down the note from ${name}`, go: 'Take it down', kind: 'stop', text: [h('blockquote', { class: 'quote' }, n.message), 'It leaves the public guestbook at once and its words are deleted. The person stays in Users. This cannot be undone.'] }))) return;
    await api('wall-remove', { id: n.id }); notes = notes.filter((x) => x.id !== n.id); say('The note is taken down.'); drawTop(); draw();
  };
  const cardOf = (n) => h('article', { class: 'card gb-card', 'data-id': n.id }, n.gif && h('img', { src: n.gif, alt: 'The GIF they chose', loading: 'lazy', referrerpolicy: 'no-referrer' }), h('p', null, n.message),
    h('footer', null, n.email ? who(n, n.name ? n.email : '', { size: 30 }) : h('span', { class: 'muted' }, n.name || 'Writer not known'), h('time', { datetime: n.createdAt, title: when(n.createdAt) }, h('b', null, longAgo(n.createdAt)), h('small', null, when(n.createdAt))), iconButton('Take down', 'trash', () => down(n), 'quiet sm')));
  const draw = () => {
    const list = notes.filter((n) => (!kind || (kind === 'gif') === !!n.gif) && (!q || `${n.message} ${n.name || ''} ${n.email || ''}`.toLowerCase().includes(q))).sort((a, b) => (sort === 'new' ? 1 : -1) * String(b.createdAt).localeCompare(String(a.createdAt)));
    left.textContent = list.length === notes.length ? `${num(notes.length)} notes` : `${num(list.length)} of ${num(notes.length)}`;
    fill(box, list.length ? list.map(cardOf) : h('div', { class: 'gb-none' }, empty('No note fits.', 'Try another word.')));
  };
  const search = input({ type: 'search', placeholder: 'Search words or people', 'aria-label': 'Search the notes' }); search.addEventListener('input', () => { q = search.value.trim().toLowerCase(); draw(); });
  drawTop(); draw();
  if (item) spot([...box.children].find((el) => el.dataset.id === item));
  return [top, h('div', { class: 'bar' }, h('span', { class: 'search' }, icon('search'), search), seg([['', 'All'], ['gif', 'With a GIF'], ['plain', 'Words only']], '', (v) => { kind = v; draw(); }, 'Which notes'), select([['new', 'Newest first', 'down'], ['old', 'Oldest first', 'up']], 'new', { label: 'Order', onPick: (v) => { sort = v; draw(); } }), h('span', { class: 'grow' }), left), box];
}
export default { id: 'guestbook', title: 'Guestbook', lede: 'Every note people pinned on the site.', load };
