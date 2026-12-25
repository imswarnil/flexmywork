// The frame around every page: the sidebar, the page header, which section is open, and the search box.
// A section is { id, title, lede, icon, load, commands }. load({ item }) returns the nodes of the page;
// `item` is the one thing to open the page on, when it was reached from a search result or a link
// like #messages/<id>. commands: [[words, label of the header button it presses]], offered in the search box.
import { h, icon, kbd, pageHead, button, flexa } from './ui.js';
import { palette, paletteKeys } from './palette.js';
import { signOut } from './api.js';

const $ = (id) => document.getElementById(id);
const SECTIONS = {};
let current = '';

// put nodes on the page under its header
export const paint = (nodes) => { const v = $('view'), head = v.firstChild; v.textContent = ''; v.append(head, ...[nodes].flat().filter(Boolean)); };
// the page's own actions, shown in the header before Refresh. Calling it again replaces them.
export const actions = (...nodes) => { const slot = document.querySelector('.head .own'); if (slot) { slot.textContent = ''; slot.append(...nodes.flat().filter(Boolean)); } };
// the small number beside a section in the sidebar
export const badge = (id, n) => { const b = document.querySelector(`#nav [data-id="${id}"] em`); if (b) { b.textContent = n || ''; b.hidden = !n; } };
// the address names the section and, after a slash, the one item to open it on
const place = () => { const [id, ...rest] = location.hash.slice(1).split('/'); let item = rest.join('/'); try { item = decodeURIComponent(item); } catch { /* as typed */ } return { id, item }; };
const address = (id, item) => '#' + id + (item ? '/' + encodeURIComponent(item) : '');

export async function open(id, item = '', press = '') {
  if (!SECTIONS[id]) { id = 'overview'; item = ''; }
  current = id;
  const s = SECTIONS[id];
  if (location.hash !== address(id, item)) history.replaceState(null, '', address(id, item));
  document.querySelectorAll('#nav button').forEach((b) => b.dataset.id === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  document.querySelector('.side').classList.remove('open'); $('menu').setAttribute('aria-expanded', 'false');
  document.title = s.title + ' · Flexmywork admin';
  const v = $('view'); v.textContent = '';
  v.append(pageHead(s.title, s.lede, h('div', { class: 'own' }), button('Refresh', 'quiet', () => { open(id); }, 'refresh')),
    h('div', { class: 'load', role: 'status' }, flexa('happy', 72), h('span', null, 'Fetching ' + s.title.toLowerCase())));
  try {
    const nodes = await s.load({ item });
    if (current !== id) return;
    paint(nodes);
    if (press) document.querySelector(`.head .own [data-label="${press}"]`)?.click();
  } catch (e) { if (current === id && e.message !== 'signed out') paint([h('p', { class: 'alert', role: 'alert' }, e.message || 'That did not work.')]); }
}

// groups: [name, [section]]. Builds the sidebar and opens the section named in the address, or the first.
export function start(groups, email) {
  $('who').textContent = email; $('who').title = email;
  $('nav').append(...groups.flatMap(([name, list]) => [name && h('h3', null, name), ...list.map((s) => { SECTIONS[s.id] = s; return h('button', { type: 'button', 'data-id': s.id, onclick: () => open(s.id) }, icon(s.icon, 18), h('span', null, s.title), h('em', { hidden: '' })); })]).filter(Boolean));
  $('menu').addEventListener('click', () => $('menu').setAttribute('aria-expanded', String(document.querySelector('.side').classList.toggle('open'))));
  addEventListener('hashchange', () => { const { id, item } = place(); if (SECTIONS[id] && (id !== current || item)) open(id, item); });
  const find = () => palette(Object.values(SECTIONS), open, [{ title: 'Sign out', detail: 'End this session', icon: 'signout', run: signOut }]);
  $('find').append(icon('search', 16), h('span', null, 'Search'), kbd('/'));
  $('find').addEventListener('click', find);
  paletteKeys(find);
  const { id, item } = place();
  open(id, item);
}
