// The frame around every page: the sidebar, the page header, which section is open, the search box,
// the keys that work everywhere, and dark or light.
// A section is { id, title, lede, icon, key, load, commands }. load({ item }) returns the nodes of the page;
// `item` is the one thing to open the page on, when it was reached from a search result or a link
// like #messages/<id>. commands: [[words, label of the header button it presses]], offered in the search box.
// `key` is the letter that opens it after g (g then u opens Users).
import { h, icon, kbd, pageHead, button, flexa, oops, modal, theme, say } from './ui.js';
import { palette, paletteKeys, remember } from './palette.js';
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

const themeButton = () => {
  const b = h('button', { type: 'button', class: 'btn quiet icon', 'data-label': 'Dark or light' });
  const draw = () => { const dark = theme.get() === 'dark'; b.textContent = ''; b.append(icon(dark ? 'sun' : 'moon', 16)); b.title = dark ? 'Light mode (t)' : 'Dark mode (t)'; b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode'); b.setAttribute('aria-pressed', String(dark)); };
  b.addEventListener('click', () => { theme.toggle(); draw(); });
  draw();
  return b;
};

// from a key or the search box: change it, and redraw the button in the header
const flip = () => { const now = theme.toggle(); document.querySelector('.head [data-label="Dark or light"]')?.replaceWith(themeButton()); say(now === 'dark' ? 'Dark mode.' : 'Light mode.'); };

export async function open(id, item = '', press = '') {
  if (!SECTIONS[id]) { id = 'overview'; item = ''; }
  current = id;
  const s = SECTIONS[id];
  if (location.hash !== address(id, item)) history.replaceState(null, '', address(id, item));
  document.querySelectorAll('#nav button').forEach((b) => b.dataset.id === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  document.querySelector('.side').classList.remove('open'); $('menu').setAttribute('aria-expanded', 'false');
  document.title = s.title + ' · Flexmywork admin';
  const v = $('view'); v.textContent = '';
  const help = h('button', { type: 'button', class: 'btn quiet icon', title: 'Keyboard shortcuts (?)', 'aria-label': 'Keyboard shortcuts', onclick: keysHelp }, icon('keys', 16));
  const fresh = button('Refresh', 'quiet', () => { open(id); }, 'refresh'); fresh.title = 'Read this page again (r)';
  v.append(pageHead(s.title, s.lede, h('div', { class: 'own' }), fresh, themeButton(), help),
    h('div', { class: 'load', role: 'status' }, flexa('happy', 72), h('span', null, 'Fetching ' + s.title.toLowerCase())));
  try {
    const nodes = await s.load({ item });
    if (current !== id) return;
    paint(nodes);
    if (press) (document.querySelector(`.head .own [data-label="${press}"]`) || document.querySelector(`#view [data-label="${press}"]`))?.click();
  } catch (e) { if (current === id && e.message !== 'signed out') paint([oops(e.message, () => open(id, item))]); }
}

// ---- keys that work on every page ----
const KEYS = [
  ['Anywhere', [[['/'], 'Search everything, and run an action'], [['Ctrl', 'K'], 'The same, also while typing'], [['?'], 'This list'], [['r'], 'Read the page again'], [['t'], 'Dark or light'], [['n'], 'The main button of the page: write, invite, add'], [['Esc'], 'Close a dialog or a drawer']]],
  ['In a table', [[['Tab'], 'Move through the rows'], [['Enter'], 'Open the row']]],
  ['On the roadmap', [[['Alt', '←'], 'Move a card to the column on the left'], [['Alt', '→'], 'To the column on the right'], [['Alt', '↑'], 'Up in its column'], [['Alt', '↓'], 'Down in its column']]],
  ['While writing', [[['/'], 'Add a block'], [['Ctrl', 'B'], 'Bold'], [['Ctrl', 'I'], 'Italic'], [['Ctrl', 'K'], 'A link, when words are chosen']]],
];
let helpUp = false;
function keysHelp() {
  if (helpUp) return; helpUp = true;
  const m = modal('Keyboard shortcuts', 'keys');
  const row = ([keys, text]) => h('div', { class: 'key-row' }, h('span', null, text), h('span', { class: 'key-set' }, keys.map((k) => kbd(k))));
  const go = Object.values(SECTIONS).filter((s) => s.key).map((s) => [['g', s.key], s.title]);
  m.show(m.head, h('div', { class: 'key-cols' }, ...KEYS.map(([name, rows]) => h('section', null, h('h3', null, name), rows.map(row))), h('section', { class: 'wide' }, h('h3', null, 'Go to a page: press g, then the letter'), h('div', { class: 'key-grid' }, go.map(row)))),
    h('footer', null, h('span', { class: 'muted grow' }, 'On a Mac, Ctrl is Cmd. Single letters do nothing while you type in a box.'), button('Done', 'pri', () => m.close(true))))
    .then(() => { helpUp = false; });
}
function shortcuts() {
  let g = 0;
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return;
    const t = e.target;
    if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (g && Date.now() - g < 1500) {
      g = 0;
      const s = Object.values(SECTIONS).find((x) => x.key === e.key.toLowerCase());
      if (s) { e.preventDefault(); open(s.id); }
      return;
    }
    if (e.key === 'g') { g = Date.now(); return; }
    if (e.key === '?') { e.preventDefault(); keysHelp(); }
    else if (e.key === 'r') { e.preventDefault(); open(current); }
    else if (e.key === 't') { e.preventDefault(); flip(); }
    else if (e.key === 'n') { const b = document.querySelector('.head .own .btn.pri'); if (b) { e.preventDefault(); b.click(); } }
  });
}

// groups: [name, [section]]. Builds the sidebar and opens the section named in the address, or the first.
export function start(groups, email) {
  $('who').textContent = email; $('who').title = email;
  $('nav').append(...groups.flatMap(([name, list]) => [name && h('h3', null, name), ...list.map((s) => { SECTIONS[s.id] = s; return h('button', { type: 'button', 'data-id': s.id, title: s.key ? `${s.title} (g then ${s.key})` : s.title, onclick: () => open(s.id) }, icon(s.icon, 18), h('span', null, s.title), h('em', { hidden: '' })); })]).filter(Boolean));
  $('menu').addEventListener('click', () => $('menu').setAttribute('aria-expanded', String(document.querySelector('.side').classList.toggle('open'))));
  addEventListener('hashchange', () => { const { id, item } = place(); if (SECTIONS[id] && (id !== current || item)) open(id, item); });
  const go = (id, item, press) => { remember.section(id); return open(id, item, press); };
  const find = () => palette(Object.values(SECTIONS), go, [
    { title: 'Switch to dark or light mode', detail: 'Kept on this computer', icon: 'moon', run: flip },
    { title: 'Keyboard shortcuts', detail: 'Every key that does something', icon: 'keys', run: keysHelp },
    { title: 'Open the live site', detail: 'flexmywork.com, in a new tab', icon: 'globe', run: () => window.open('https://flexmywork.com', '_blank', 'noopener') },
    { title: 'Sign out', detail: 'End this session', icon: 'signout', run: signOut },
  ]);
  $('find').append(icon('search', 16), h('span', null, 'Search or run'), kbd('/'));
  $('find').addEventListener('click', find);
  paletteKeys(find);
  shortcuts();
  const { id, item } = place();
  open(id, item);
}
