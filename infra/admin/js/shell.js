// The frame around every page: the sidebar, the bar at the top, the page header, which section is open, the search box,
// the keys that work everywhere, and how the console looks (dark or light, how wide).
//
// A SECTION is { load, lede, commands, title? }. load({ item }) returns the nodes of the page; `item` is the one thing to open
// the page on, when it was reached from a search result or a link like #cases/<id>. commands: [[words, label of the header
// button it presses, icon]], offered in the search box. Its name, icon, key and group are in main.js.
//
// WHAT A PAGE MAY CALL
//   open(id, item)            go to a section, or to one thing in it. The browser's Back button works.
//   actions(...nodes)         the page's own buttons, on the right of its title. Calling it again replaces them.
//   crumb(name, { lede })     a page about one thing: its name becomes the title, and the way back shows at the top
//   full(true)                the page takes the whole window under the top bar, for writing. It ends when another page opens.
//   paint(nodes)              put other nodes on the page, under its title
//   badge(id, n)              the small number beside a section in the sidebar
//   leaving(() => true|false) asked before the page is left: false means something is not saved, and the owner is asked first
import { h, icon, kbd, fill, button, iconButton, menu, avatar, oops, empty, skeleton, flexa, modal, sure, theme, say, unfloat, tip } from './ui.js';
import { palette, paletteKeys, remember } from './palette.js';
import { forget, signOut } from './api.js';

const $ = (id) => document.getElementById(id), root = document.documentElement;
const SECTIONS = {};
let old = {}, current = '', item = '', guard = null, turn = 0;

export const paint = (nodes) => { const v = $('view'), head = v.querySelector('.head'); v.textContent = ''; v.append(head, ...[nodes].flat().filter(Boolean)); };
export const actions = (...nodes) => { const slot = document.querySelector('.head .own'); if (slot) fill(slot, nodes.flat()); };
export const badge = (id, n) => { id = old[id] || id; const b = document.querySelector(`#nav [data-id="${id}"]`); if (!b) return; const em = b.querySelector('em'); em.textContent = n || ''; em.hidden = !n; em.setAttribute('aria-label', n ? `${n} waiting` : ''); };
export const leaving = (check) => { guard = check; };
export const full = (on = true) => $('view').classList.toggle('full', on);
export const crumb = (name, { lede = '' } = {}) => {
  const s = SECTIONS[current]; if (!s) return;
  document.title = `${name} · ${s.title} · Flexmywork admin`;
  const h1 = document.querySelector('.head h1'); if (h1) { h1.textContent = name; const p = document.querySelector('.head p'); p.textContent = lede; p.hidden = !lede; }
  crumbs([[s.title, () => open(current)], [name]]);
};
const crumbs = (list) => fill(document.querySelector('.crumbs'), list.map(([name, go], i) => h('li', null, i > 0 && icon('right', 14), go ? h('button', { type: 'button', onclick: go }, name) : h('span', { 'aria-current': 'page' }, name))));

// the address names the section and, after a slash, the one item to open it on
const place = () => { const [id, ...rest] = location.hash.slice(1).split('/'); let it = rest.join('/'); try { it = decodeURIComponent(it); } catch { /* as typed */ } return { id: old[id] || id, item: it }; };
const address = (id, it) => '#' + id + (it ? '/' + encodeURIComponent(it) : '');
const safe = async () => { if (!guard || guard()) return true; const go = await sure({ title: 'Leave without saving?', text: 'Something on this page is not saved yet.', go: 'Leave', kind: 'stop' }); return !!go; };

export async function open(id, it = '', press = '', { from = '' } = {}) {
  id = old[id] || id;
  if (!SECTIONS[id]) { id = 'overview'; it = ''; }
  if (!await safe()) { if (from === 'back') history.pushState(null, '', address(current, item)); return; }
  guard = null; unfloat();
  if (from === 'back') document.querySelectorAll('dialog[open]').forEach((d) => d.dispatchEvent(new Event('cancel', { cancelable: true })));   // a dialog belongs to the page it was opened on
  const mine = ++turn, s = SECTIONS[id], v = $('view');
  current = id; item = it;
  if (location.hash !== address(id, it)) history[location.hash && from !== 'start' ? 'pushState' : 'replaceState'](null, '', address(id, it));
  document.querySelectorAll('#nav button').forEach((b) => b.dataset.id === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  document.querySelector('#nav [aria-current]')?.scrollIntoView({ block: 'nearest' });
  drawer(false); full(false);
  document.title = s.title + ' · Flexmywork admin';
  crumbs([[s.title]]); scrollTo(0, 0);
  const head = h('div', { class: 'head' }, h('div', null, h('h1', null, s.title), h('p', { hidden: s.lede ? null : '' }, s.lede || '')), h('div', { class: 'own' }));
  fill(v, head, skeleton(it && s.shape === 'table' ? 'detail' : s.shape)); v.setAttribute('aria-busy', 'true');
  document.querySelector('.busy-note')?.remove();
  const slow = setTimeout(() => { if (mine === turn) document.body.append(h('div', { class: 'busy-note', role: 'status' }, flexa('write', 30), `Fetching ${s.title.toLowerCase()}`)); }, 900);
  try {
    await ready(s);
    if (mine !== turn) return;
    if (!it) { const p = head.querySelector('p'); if (!p.textContent) { p.textContent = s.lede || ''; p.hidden = !s.lede; } }
    const nodes = await s.load({ item: it });
    if (mine !== turn) return;
    const list = [nodes].flat().filter(Boolean); list.forEach((n) => n.classList?.add('fresh')); paint(list);
    if (press) (document.querySelector(`.head .own [data-label="${press}"]`) || document.querySelector(`#view [data-label="${press}"]`))?.click();
  } catch (e) { if (mine === turn && e.message !== 'signed out') { console.error(e); paint([oops(e.message, () => open(id, it))]); } }
  finally { clearTimeout(slow); if (mine === turn) { v.removeAttribute('aria-busy'); document.querySelector('.busy-note')?.remove(); } }
}
// reads a section's file the first time. A file that is not there yet gives a page that says so, never a broken console.
async function ready(s) {
  if (s.load) return s;
  let made; try { made = await s.read(); } catch (e) { console.warn('section', s.id, e.message); }
  if (!made) { s.load = async () => { s.load = null; return [empty(`${s.title} is not ready yet.`, 'This part is still being made. Everything else works.', button('Go to the overview', '', () => open('overview')))]; }; return s; }
  for (const [k, v] of Object.entries(made)) if (!['id', 'icon', 'key', 'title'].includes(k)) s[k] = v;
  return s;
}

// ---- how it looks ----
const keep = (name, v) => { root.dataset[name] = v; try { localStorage.setItem('fmw-admin-' + name, v); } catch { /* this visit only */ } drawTop(); };
const SIDES = [['full', 'Full sidebar', 'sidefull'], ['icons', 'Icons only', 'sideicons'], ['hidden', 'No sidebar', 'sidehidden']];
const small = () => matchMedia('(max-width: 860px)').matches;
function drawer(on) { const s = $('side'); s.classList.toggle('open', on); $('scrim').hidden = !on; if (on) s.querySelector('nav [aria-current]')?.focus({ preventScroll: true }); }
const nextSide = () => { if (small()) return drawer(!$('side').classList.contains('open')); const all = SIDES.map((x) => x[0]); keep('side', all[(all.indexOf(root.dataset.side) + 1) % 3]); };
const flip = () => { const now = theme.toggle(); drawTop(); say(now === 'dark' ? 'Dark mode.' : 'Light mode.'); };
const flipWidth = () => keep('width', root.dataset.width === 'wide' ? 'narrow' : 'wide');
function drawTop() {
  const top = $('top'), trail = top.querySelector('.crumbs') || h('ol', { class: 'crumbs', 'aria-label': 'Where you are' });
  const dark = theme.get() === 'dark', wide = root.dataset.width === 'wide';
  const side = iconButton('Sidebar: full, icons, none', 'side', nextSide); side.dataset.tip = 'Sidebar ( [ )'; side.id = 'menu'; side.setAttribute('aria-controls', 'side');
  const width = iconButton(wide ? 'Centre the page' : 'Use the full width', wide ? 'narrow' : 'wide', flipWidth, 'quiet wide-only'); width.dataset.tip += ' ( ] )'; width.setAttribute('aria-pressed', String(wide));
  const shade = iconButton(dark ? 'Switch to light mode' : 'Switch to dark mode', dark ? 'sun' : 'moon', flip); shade.dataset.tip = dark ? 'Light mode (t)' : 'Dark mode (t)';
  const again = iconButton('Read this page again', 'refresh', () => { forget(); open(current, item); }); again.dataset.tip += ' (r)';
  fill(top, side, trail, h('div', { class: 'tools' }, tip(iconButton('Search everything', 'search', find, 'quiet small-only'), 'Search (/)'), again, width, shade));
}
const looks = () => [{ title: 'Sidebar' }, ...SIDES.map(([v, t, ic]) => ({ label: t, icon: ic, on: root.dataset.side === v, run: () => keep('side', v) })), { title: 'Page' }, { label: 'Centred', icon: 'narrow', on: root.dataset.width !== 'wide', run: () => keep('width', 'narrow') }, { label: 'Full width', icon: 'wide', on: root.dataset.width === 'wide', run: () => keep('width', 'wide') }, '-',
  { label: theme.get() === 'dark' ? 'Light mode' : 'Dark mode', icon: theme.get() === 'dark' ? 'sun' : 'moon', keys: 'T', run: flip }, { label: 'Keyboard shortcuts', icon: 'keys', keys: '?', run: keysHelp }, { label: 'Open the live site', icon: 'globe', run: () => window.open('https://flexmywork.com', '_blank', 'noopener') }, '-', { label: 'Sign out', icon: 'signout', run: signOut }];

// ---- keys that work on every page ----
const KEYS = [
  ['Anywhere', [[['/'], 'Search everything, and run an action'], [['Ctrl', 'K'], 'The same, also while typing'], [['['], 'Sidebar: full, icons, none'], [[']'], 'Full width or centred'], [['t'], 'Dark or light'], [['r'], 'Read the page again'], [['n'], 'The main button of the page'], [['?'], 'This list'], [['Esc'], 'Close what is open']]],
  ['In a table', [[['Tab'], 'Move through the rows'], [['Enter'], 'Open the row']]],
  ['On a board', [[['Alt', '←', '→'], 'Move a card between columns'], [['Alt', '↑', '↓'], 'Move it up or down']]],
  ['While writing', [[['/'], 'Add a block'], [['Ctrl', 'B'], 'Bold'], [['Ctrl', 'I'], 'Italic'], [['Ctrl', 'K'], 'A link, when words are chosen'], [['Ctrl', 'Z'], 'Undo']]],
];
let helpUp = false;
function keysHelp() {
  if (helpUp) return; helpUp = true;
  const m = modal('Keyboard shortcuts', 'keys');
  const row = ([keys, text]) => h('div', { class: 'key-row' }, h('span', null, text), h('span', { class: 'key-set' }, keys.map((k) => kbd(k))));
  const go = Object.values(SECTIONS).filter((s) => s.key).map((s) => [['g', s.key], s.title]);
  m.show(m.head, h('div', { class: 'key-cols' }, h('section', null, h('h3', null, KEYS[0][0]), KEYS[0][1].map(row)), h('div', { class: 'stack-y' }, KEYS.slice(1).map(([name, rows]) => h('section', null, h('h3', null, name), rows.map(row)))), h('section', { class: 'wide' }, h('h3', null, 'Go to a page: press g, then the letter'), h('div', { class: 'key-grid' }, go.map(row)))),
    h('footer', null, h('span', { class: 'muted grow' }, 'On a Mac, Ctrl is Cmd. Single letters do nothing while you type in a box.'), button('Done', 'pri', () => m.close(true))))
    .then(() => { helpUp = false; });
}
function shortcuts() {
  let g = 0;
  addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open], .float')) return;
    const t = e.target;
    if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (g && Date.now() - g < 1500) {
      g = 0;
      const s = Object.values(SECTIONS).find((x) => x.key === e.key.toLowerCase());
      if (s) { e.preventDefault(); open(s.id); }
      return;
    }
    if (e.key === 'g') { g = Date.now(); return; }
    const act = { '?': keysHelp, r: () => { forget(); open(current, item); }, t: flip, '[': nextSide, ']': flipWidth, n: () => document.querySelector('.head .own .btn.pri')?.click() }[e.key];
    if (act) { e.preventDefault(); act(); }
  });
}

let find = () => {};
// groups: [name, [section]]. Builds the sidebar and opens the section named in the address, or the first.
export function start(groups, email, oldNames = {}) {
  old = oldNames;
  fill($('account'), avatar(email, { size: 30 }), h('span', null, email), icon('unfold', 14)); $('account').title = email;
  $('account').addEventListener('click', () => menu($('account'), looks()));
  $('nav').append(...groups.flatMap(([name, list]) => [name && h('h3', null, name), ...list.map((s) => {
    SECTIONS[s.id] = s;
    const b = h('button', { type: 'button', 'data-id': s.id, 'aria-label': s.title, onclick: () => open(s.id) }, icon(s.icon, 18), h('span', null, s.title), h('em', { hidden: '' }));
    b.addEventListener('pointerenter', () => { if (root.dataset.side === 'icons') { b.dataset.side = 'right'; b.dataset.tip = s.title; } else delete b.dataset.tip; });
    return b;
  })]).filter(Boolean));
  const go = (id, it, press) => { remember.section(id); return open(id, it, press); };
  find = async () => {
    if (document.querySelector('dialog[open]')) return;
    drawer(false);
    palette(Object.values(SECTIONS), go, [
      { title: 'Switch to dark or light mode', detail: 'Kept on this computer', icon: 'moon', run: flip },
      { title: 'Full width or centred page', detail: 'Kept on this computer', icon: 'wide', run: flipWidth },
      { title: 'Show or hide the sidebar', detail: 'Full, icons only, or none', icon: 'side', run: nextSide },
      { title: 'Keyboard shortcuts', detail: 'Every key that does something', icon: 'keys', run: keysHelp },
      { title: 'Open the live site', detail: 'flexmywork.com, in a new tab', icon: 'globe', run: () => window.open('https://flexmywork.com', '_blank', 'noopener') },
      { title: 'Sign out', detail: 'End this session', icon: 'signout', run: signOut },
    ], old);
  };
  drawTop();
  fill($('find'), icon('search', 16), h('span', null, 'Search'), kbd('/')); $('find').addEventListener('click', find);
  $('side-shut').append(icon('close', 16)); $('side-shut').addEventListener('click', () => drawer(false)); $('scrim').addEventListener('click', () => drawer(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('side').classList.contains('open')) drawer(false); });
  addEventListener('scroll', () => $('top').classList.toggle('stuck', scrollY > 6), { passive: true });
  addEventListener('popstate', () => { const p = place(); if (p.id !== current || p.item !== item) open(p.id, p.item, '', { from: 'back' }); });
  addEventListener('beforeunload', (e) => { if (guard && !guard()) e.preventDefault(); });
  paletteKeys(find); shortcuts();
  const p = place(); open(p.id, p.item, '', { from: 'start' });
  // the other sections are read once the first page is up, so the next press is instant and the search box knows their actions
  setTimeout(() => Object.values(SECTIONS).forEach((s) => ready(s)), 1200);
}
