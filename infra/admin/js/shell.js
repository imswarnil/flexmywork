// The frame around every page: the sidebar, the page header, and which section is open.
// A section is { id, title, lede, icon, load }, where load() returns the nodes of the page.
import { h, icon, pageHead, button } from './ui.js';

const $ = (id) => document.getElementById(id);
const SECTIONS = {};
let current = '';

// put nodes on the page under its header
export const paint = (nodes) => { const v = $('view'), head = v.firstChild; v.textContent = ''; v.append(head, ...[nodes].flat().filter(Boolean)); };
// the page's own actions, shown in the header before Refresh. Calling it again replaces them.
export const actions = (...nodes) => { const slot = document.querySelector('.head .own'); if (slot) { slot.textContent = ''; slot.append(...nodes.flat().filter(Boolean)); } };
// the small number beside a section in the sidebar
export const badge = (id, n) => { const b = document.querySelector(`#nav [data-id="${id}"] em`); if (b) { b.textContent = n || ''; b.hidden = !n; } };

export async function open(id) {
  if (!SECTIONS[id]) id = 'overview';
  current = id;
  const s = SECTIONS[id];
  if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id);
  document.querySelectorAll('#nav button').forEach((b) => b.dataset.id === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  document.querySelector('.side').classList.remove('open'); $('menu').setAttribute('aria-expanded', 'false');
  document.title = s.title + ' · Flexmywork admin';
  const v = $('view'); v.textContent = '';
  v.append(pageHead(s.title, s.lede, h('div', { class: 'own' }), button('Refresh', 'quiet', () => { open(id); }, 'refresh')),
    h('div', { class: 'load', role: 'status' }, h('i'), h('i'), h('i'), h('span', null, 'Loading ' + s.title.toLowerCase())));
  try { const nodes = await s.load(); if (current === id) paint(nodes); }
  catch (e) { if (current === id && e.message !== 'signed out') paint([h('p', { class: 'alert', role: 'alert' }, e.message || 'That did not work.')]); }
}

// groups: [name, [section]]. Builds the sidebar and opens the section named in the address, or the first.
export function start(groups, email) {
  $('who').textContent = email; $('who').title = email;
  $('nav').append(...groups.flatMap(([name, list]) => [name && h('h3', null, name), ...list.map((s) => { SECTIONS[s.id] = s; return h('button', { type: 'button', 'data-id': s.id, onclick: () => open(s.id) }, icon(s.icon, 18), h('span', null, s.title), h('em', { hidden: '' })); })]).filter(Boolean));
  $('menu').addEventListener('click', () => $('menu').setAttribute('aria-expanded', String(document.querySelector('.side').classList.toggle('open'))));
  addEventListener('hashchange', () => { const id = location.hash.slice(1); if (id !== current && SECTIONS[id]) open(id); });
  open(location.hash.slice(1));
}
