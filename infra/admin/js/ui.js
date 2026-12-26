// The console's building blocks. Every page is made from these, so a change here changes every page.
// Text that came from visitors or the API is always put on the page as text, never as markup.

import { flexa } from './flexa.js';
export { flexa };

export const h = (tag, props, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (v !== false && v != null) el.setAttribute(k, v); }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
};

// ---- words and numbers ----
export const num = (n) => new Intl.NumberFormat('en').format(Math.round(n || 0));
export const money = (n, cur = 'USD') => n == null ? 'not known' : new Intl.NumberFormat('en', { style: 'currency', currency: cur }).format(n);
export const when = (t) => t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
export const day = (v) => { const t = new Date(String(v).slice(0, 10) + 'T00:00:00'); return v && !isNaN(t) ? t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date'; };
export const size = (b) => b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' KB';
export const today = () => new Date().toISOString().slice(0, 10);

// ---- icons: line drawings on a 24 by 24 grid, drawn here so nothing is fetched ----
const ICONS = {
  overview: 'M4 4h6.5v6.5H4z M13.5 4H20v4h-6.5z M13.5 11.5H20V20h-6.5z M4 14h6.5v6H4z',
  users: 'M9 4.5a3.25 3.25 0 1 0 0 6.5a3.25 3.25 0 0 0 0-6.5z M3 19.5c.5-3 2.9-5 6-5s5.5 2 6 5 M15.5 4.8a3.25 3.25 0 0 1 0 6 M17.5 14.8c1.8.6 3.1 2.3 3.5 4.7',
  guestbook: 'M12 6.5C10.5 5.3 8.2 4.8 4 5v13.5c4.2-.2 6.5.3 8 1.5 1.5-1.2 3.8-1.7 8-1.5V5c-4.2-.2-6.5.3-8 1.5z M12 6.5V20',
  messages: 'M4 5.5h16v11h-9.5l-4 3.5v-3.5H4z M8 9.5h8 M8 12.5h5',
  newsletter: 'M20.5 3.5 3 10.5l6.5 3 3 6.5z M20.5 3.5l-11 10',
  templates: 'M4 4.5h16v15H4z M4 9.5h16 M9.5 9.5v10',
  email: 'M4 7h9 M17 7h3 M15 5v4 M4 12h3 M11 12h9 M9 10v4 M4 17h11 M19 17h1 M17 15v4',
  roadmap: 'M4 4.5h4.5v15H4z M9.75 4.5h4.5v9h-4.5z M15.5 4.5H20v12h-4.5z',
  changelog: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z M12 8v4.5l3 1.8',
  pictures: 'M4 5h16v14H4z M4 16l4.5-4.5 3.5 3.5 3-3 5 5 M9 7.5a1 1 0 1 0 0 2a1 1 0 0 0 0-2z',
  blog: 'M14 4H6v16h12V8z M14 4v4h4 M9 12.5h6 M9 16h4',
  usage: 'M4 20h16 M6.5 20v-7 M11 20V6 M15.5 20v-5 M20 20V9',
  money: 'M3.5 6h17v12h-17z M3.5 10h17 M7 14.5h3',
  tools: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3 M19.5 4v4.5H15',
  search: 'M10.5 4.5a6 6 0 1 0 0 12a6 6 0 0 0 0-12z M15 15l4.5 4.5',
  plus: 'M12 5v14 M5 12h14',
  out: 'M10 5H5v14h14v-5 M14 4h6v6 M20 4l-9 9',
  up: 'M12 19V5 M6 11l6-6 6 6',
  down: 'M12 5v14 M6 13l6 6 6-6',
  trash: 'M5 7h14 M9.5 7V4.5h5V7 M7 7l.8 12.5h8.4L17 7',
  edit: 'M4 20h4L19 9l-4-4L4 16z M13.5 6.5l4 4',
  menu: 'M4 7h16 M4 12h16 M4 17h16',
  signout: 'M14 5H5v14h9 M10 12h10 M17 9l3 3-3 3',
  copy: 'M9 9h10v10H9z M5 15V5h10',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  close: 'M6 6l12 12 M18 6L6 18',
  back: 'M19 12H5 M11 6l-6 6 6 6',
  send: 'M20.5 3.5 3 10.5l6.5 3 3 6.5z M20.5 3.5l-11 10',
  eye: 'M2.5 12c2.5-4.5 5.7-6.5 9.5-6.5s7 2 9.5 6.5c-2.5 4.5-5.7 6.5-9.5 6.5S5 16.5 2.5 12z M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5z',
  globe: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z M4 12h16 M12 4c2.5 2.5 3.5 5 3.5 8s-1 5.5-3.5 8c-2.5-2.5-3.5-5-3.5-8s1-5.5 3.5-8z',
  accounts: 'M9.5 4.5a3.25 3.25 0 1 0 0 6.5a3.25 3.25 0 0 0 0-6.5z M3.5 19.5c.5-3 2.9-5 6-5 1.2 0 2.3.3 3.2.8 M14.5 17.5l2.2 2.2 4.3-4.7',
  app: 'M7.5 3.5h9v17h-9z M10.5 6.5h3 M11 17.5h2',
  grip: 'M9 6.5h.01 M15 6.5h.01 M9 12h.01 M15 12h.01 M9 17.5h.01 M15 17.5h.01',
  text: 'M5 7h14 M5 12h14 M5 17h9',
  heading: 'M6 5v14 M18 5v14 M6 12h12',
  list: 'M9 7h11 M9 12h11 M9 17h11 M4.5 7h.01 M4.5 12h.01 M4.5 17h.01',
  numbered: 'M10 7h10 M10 12h10 M10 17h10 M4 5.5l1.5-.5v4 M4 14.5c.3-1 2.5-1 2.5.2 0 .9-2.5 1.8-2.5 3.3h2.7',
  quote: 'M5 17c2.5-1 3.5-2.7 3.5-5V7H4.5v5h4 M14 17c2.5-1 3.5-2.7 3.5-5V7h-4v5h4',
  divider: 'M4 12h16 M8 6.5h8 M8 17.5h8',
  code: 'M8.5 7.5 4 12l4.5 4.5 M15.5 7.5 20 12l-4.5 4.5',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  cta: 'M4 8h16v8H4z M8.5 12h7',
  focus: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5',
  enter: 'M19 5v8H6 M10 9l-4 4 4 4',
  callout: 'M4 5h16v11H10l-5 4v-4H4z M12 8v3 M12 13.5h.01',
  gallery: 'M3.5 6h7.5v12H3.5z M13 6h7.5v12H13z',
  table: 'M4 5h16v14H4z M4 10h16 M4 14.5h16 M10 5v14',
  undo: 'M8 5 3.5 9.5 8 14 M3.5 9.5h10a6 6 0 0 1 0 12h-3',
  redo: 'M16 5l4.5 4.5L16 14 M20.5 9.5h-10a6 6 0 0 0 0 12h3',
  keys: 'M3 7h18v10H3z M7 11h.01 M11 11h.01 M15 11h.01 M8 14h8',
  outline: 'M4 6h10 M8 11h10 M8 16h7 M4 11h.01 M4 16h.01',
  support: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6z M6.3 6.3l3.6 3.6 M14.1 14.1l3.6 3.6 M17.7 6.3l-3.6 3.6 M9.9 14.1l-3.6 3.6',
  movein: 'M12 4v10 M8 10l4 4 4-4 M5 19h14',
  calendar: 'M4 6h16v14H4z M4 10.5h16 M8.5 3.5v4 M15.5 3.5v4',
  left: 'M14.5 6l-6 6 6 6', right: 'M9.5 6l6 6-6 6', fold: 'M7 10l5 5 5-5',
  feature: 'M12 3.5l2.4 5.3 5.6.6-4.2 3.9 1.2 5.7-5-3-5 3 1.2-5.7L4 9.4l5.6-.6z',
  bug: 'M9 8.5a3 3 0 0 1 6 0 M8 9h8v6a4 4 0 0 1-8 0z M4.5 9.5l3.5 1.5 M19.5 9.5 16 11 M4 15h4 M16 15h4 M5.5 20l3-2.5 M18.5 20l-3-2.5 M12 12v7',
  improvement: 'M4 17l5-5 3.5 3.5L20 8 M14.5 8H20v5.5',
  idea: 'M9.5 17.5h5 M10.5 20.5h3 M8.5 14.5a6 6 0 1 1 7 0c-.7.6-1 1.2-1 3h-5c0-1.8-.3-2.4-1-3z',
  inbox: 'M4 13.5 6.5 5.5h11l2.5 8v5H4z M4 13.5h5a3 3 0 0 0 6 0h5',
  moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z',
  sun: 'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z M12 2.5v2 M12 19.5v2 M2.5 12h2 M19.5 12h2 M5.3 5.3l1.4 1.4 M17.3 17.3l1.4 1.4 M5.3 18.7l1.4-1.4 M17.3 6.7l1.4-1.4',
  help: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z M9.6 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.2 1-1.2 2 M12 16.6h.01',
  activity: 'M3 12h4l2.5-6.5 4 13L16 12h5',
  health: 'M12 20s-7-4.4-7-9.6A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.4C19 15.6 12 20 12 20z',
  download: 'M12 4v11 M7.5 10.5 12 15l4.5-4.5 M5 19.5h14',
  archive: 'M4 5h16v4H4z M5.5 9v10h13V9 M10 13h4',
  tag: 'M4 4h7.5l8.5 8.5-7.5 7.5L4 11.5z M8 8h.01',
  filter: 'M4 5.5h16l-6 7.5v5.5l-4 1.5v-7z',
  star: 'M12 3.5l2.4 5.3 5.6.6-4.2 3.9 1.2 5.7-5-3-5 3 1.2-5.7L4 9.4l5.6-.6z',
  clock: 'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z M12 8v4.5l3 1.8',
  warn: 'M12 4.5 21 19.5H3z M12 10v4.5 M12 17h.01',
  rows: 'M4 6h16 M4 12h16 M4 18h16',
};
const SVG = 'http://www.w3.org/2000/svg';
export const icon = (name, px = 16) => {
  const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: px, height: px, fill: 'none', stroke: 'currentColor', 'stroke-width': px >= 18 ? 2 : 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ic' })) s.setAttribute(k, v);
  p.setAttribute('d', ICONS[name] || ICONS.overview); s.append(p);
  return s;
};

// ---- small pieces ----
// pill: a state. The state picks the colour: active, unsubscribed, new, answered, done, draft, published, sending, sent, on, off, changed, original.
export const pill = (state, text) => h('span', { class: 'pill ' + state }, text);
export const chip = (text) => h('span', { class: 'chip' }, text);
export const chips = (list) => list.length ? h('div', { class: 'chips' }, list.map(chip)) : h('span', { class: 'muted' }, 'none');
export const card = (title, ...kids) => h('section', { class: 'card' }, title && h('h2', null, title), ...kids);   // title: text, or a few nodes
export const tile = (value, label, name) => h('div', { class: 'card tile' }, h('span', null, name && icon(name, 14), label), h('b', null, value));
// delta: how a number moved against the days before. good: 'up' (more is better), 'down' (less is better) or '' (neither).
export const delta = (now, before, good = 'up') => {
  if (before == null || now == null) return null;
  if (!before && !now) return h('small', { class: 'delta flat' }, 'same as before');
  if (!before) return h('small', { class: 'delta ' + (good === 'up' ? 'good' : good === 'down' ? 'poor' : 'flat') }, icon('up', 11), 'new');
  const pct = Math.round((now - before) / before * 100), dir = pct > 0 ? 'up' : pct < 0 ? 'down' : '';
  const tone = !dir || !good ? 'flat' : dir === good ? 'good' : 'poor';
  return h('small', { class: 'delta ' + tone, title: `${num(before)} in the days before` }, dir && icon(dir, 11), dir ? `${Math.abs(pct)}%` : 'no change');
};
// stat: a tile that can say how it moved and open the section it comes from. { value, label, icon, move: node, go: () => {}, hint }
export const stat = ({ value, label, icon: name, move, go, hint }) => {
  const kids = [h('span', null, name && icon(name, 14), label), h('b', null, value), move, hint && h('small', { class: 'hint' }, hint)];
  return go ? h('button', { class: 'card tile go', type: 'button', onclick: go, 'aria-label': `${label}: ${value}. Open.` }, ...kids, h('i', { class: 'go-arrow', 'aria-hidden': 'true' }, icon('right', 14))) : h('div', { class: 'card tile' }, ...kids);
};
export const empty = (title, text, action) => h('div', { class: 'card empty' }, flexa('shy', 64), h('b', null, title), text && h('span', null, text), action);
// oops: a part of a page that could not be read, with a way to try again
export const oops = (text, again) => h('div', { class: 'card empty oops', role: 'alert' }, icon('warn', 22), h('b', null, 'This part did not load.'), h('span', null, text || 'That did not work.'), again && button('Try again', '', again, 'refresh'));
// wait: a part of a page that is still being read
export const wait = (text = 'Loading') => h('div', { class: 'card wait', role: 'status' }, h('i', { 'aria-hidden': 'true' }), h('span', null, text));
// later(load, draw): a box that shows wait, then what draw(data) returns, or oops with a way to try again
export const later = (load, draw, text) => {
  const box = h('div', { class: 'stack-y' });
  const go = async () => { box.textContent = ''; box.append(wait(text)); try { const d = await load(); box.textContent = ''; box.append(...[draw(d)].flat().filter(Boolean)); } catch (e) { if (e.message === 'signed out') return; box.textContent = ''; box.append(oops(e.message, go)); } };
  go();
  return box;
};
export const section = (title, text, ...actions) => h('div', { class: 'sec' }, h('h2', null, title), h('p', { class: 'muted' }, text), ...actions);   // a heading inside a page, with its actions on the right
export const pageHead = (title, lede, ...actions) => h('div', { class: 'head' }, h('div', null, h('h1', null, title), h('p', null, lede)), h('div', { class: 'acts' }, ...actions));

// kbd: the name of a key. spot: bring one thing on the page into view and mark it for a moment (a search result that was opened).
export const kbd = (text) => h('kbd', null, text);
export const spot = (el) => { if (!el) return el; el.classList.add('hit'); setTimeout(() => { if (el.isConnected) el.scrollIntoView({ block: 'center' }); }, 60); setTimeout(() => el.classList.remove('hit'), 6000); return el; };

// ---- toast and errors ----
// say(text, bad, { label, run }): the third part adds one button to the toast, such as Undo. It stays a little longer then.
export const say = (text, bad, action) => {
  document.querySelectorAll('.toast').forEach((x) => x.remove());
  const n = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: bad ? 'alert' : 'status' }, h('span', null, text));
  if (action) n.append(h('button', { type: 'button', class: 'toast-act', onclick: async () => { n.remove(); try { await action.run(); } catch (e) { fail(e); } } }, action.label));
  n.append(h('button', { type: 'button', class: 'toast-x', 'aria-label': 'Dismiss', onclick: () => n.remove() }, icon('close', 13)));
  // inside an open dialog when there is one, so it is not hidden behind it
  (document.querySelector('dialog[open]:last-of-type') || document.body).append(n);
  setTimeout(() => n.remove(), action ? 9000 : bad ? 8000 : 5000);
};
// download: hand the owner a file made on the page
export const download = (text, name, type = 'text/plain') => { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
export const fail = (e) => { if (e && e.message !== 'signed out') say(e.message || 'That did not work.', true); };   // what was typed stays on the page
export const copy = (text, what) => navigator.clipboard.writeText(text).then(() => say(what + ' copied.'), () => say(text));

// ---- buttons. kind: 'pri' the one main action of a page, '' an ordinary one, 'quiet' a minor one, 'stop' a dangerous one; add 'sm' for a small one ----
export const button = (label, kind, run, ic) => {
  const b = h('button', { class: 'btn ' + (kind || ''), type: 'button', 'data-label': label }, ic && icon(ic), h('span', null, label));
  if (run) b.addEventListener('click', async () => { b.disabled = true; try { await run(b); } catch (e) { fail(e); } b.disabled = false; });
  return b;
};
// a button that shows only its icon; the words are still there for a screen reader and as a tip
export const iconButton = (label, ic, run, kind = 'quiet') => { const b = button(label, kind + ' only', run, ic); b.title = label; return b; };
export const link = (label, href, kind, ic = 'out') => h('a', { class: 'btn ' + (kind || ''), href, target: '_blank', rel: 'noopener' }, h('span', null, label), ic && icon(ic, 14));
// confirm: the first press asks, the second within four seconds does it
export const confirm = (label, word, run, kind = 'stop', ic) => {
  const b = h('button', { class: 'btn ' + kind, type: 'button' }, ic && icon(ic), h('span', null, label)), text = b.lastChild;
  b.setLabel = (t) => { label = t; if (b.dataset.sure !== '1') text.textContent = t; };
  b.addEventListener('click', async () => {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; text.textContent = word; setTimeout(() => { if (b.isConnected && !b.disabled) { b.dataset.sure = ''; text.textContent = label; } }, 4000); return; }
    b.disabled = true; try { await run(b, text); } catch (e) { fail(e); }
    if (b.isConnected) { b.disabled = false; b.dataset.sure = ''; text.textContent = label; }
  });
  return b;
};
// segmented toggle: a row of choices, one pressed. options: [value, text]
export const seg = (options, value, run, label) => {
  const el = h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([v, t]) => h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(v === value), onclick: () => { [...el.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === String(v)))); run(v); } }, t)));
  return el;
};
// tabs: the same idea for whole parts of a page. panes: [text, () => nodes]; a pane is built the first time it is opened
export const tabs = (panes, label) => {
  const box = h('div', { class: 'pane' }), made = [];
  const bar = h('div', { class: 'tabs', role: 'tablist', 'aria-label': label }, panes.map(([t], i) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(i === 0), onclick: () => show(i) }, t)));
  const show = (i) => { [...bar.children].forEach((b, n) => b.setAttribute('aria-selected', String(n === i))); made[i] ||= h('div', { class: 'stack-y' }, panes[i][1]()); box.textContent = ''; box.append(made[i]); };
  show(0);
  return h('div', { class: 'stack-y' }, bar, box);
};

// modal: a dialog over the page. Returns { dlg, close }; closing resolves `done` with what close() was given (null for Escape).
export const modal = (title, cls = '') => {
  let settle; const done = new Promise((ok) => { settle = ok; });
  const close = (v = null) => { if (dlg.open) dlg.close(); dlg.remove(); settle(v); };
  const dlg = h('dialog', { class: 'dlg ' + cls, 'aria-label': title });
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(null); });   // a press on the dark part around it
  const show = (...kids) => { dlg.append(...kids.flat().filter(Boolean)); document.body.append(dlg); dlg.showModal(); return done; };
  return { dlg, close, show, head: h('header', null, h('h2', null, title), button('Close', 'quiet sm', () => close(null), 'close')) };
};
// ask: a dialog with one box to type in. check(value) returns what is wrong, or ''. Resolves to the value, or null.
// Used for an invitation, and for the "type it again to be sure" before something final.
export const ask = ({ title, text, label, placeholder = '', hint, type = 'text', go = 'OK', kind = 'pri', check = () => '' }) => {
  const m = modal(title, 'small'), box = h('input', { type, placeholder, autocomplete: 'off', spellcheck: 'false', autofocus: '' }), why = h('p', { class: 'count over', role: 'alert' });
  const ok = button(go, kind, () => { const v = box.value.trim(), wrong = check(v); why.textContent = wrong; if (wrong) { box.focus(); return; } m.close(v); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
  box.addEventListener('input', () => { why.textContent = ''; });
  return m.show(m.head, [text].flat().filter(Boolean).map((t) => (typeof t === 'string' ? h('p', { class: 'muted' }, t) : t)), field(label, box, hint), why, h('footer', null, h('span', { class: 'grow' }), button('Cancel', 'quiet', () => m.close(null)), ok));
};
// sure: a question with more to say than a button can hold. Resolves to true, or null.
// `text` is one line or several; a line may be a node (a list of what will change). `type`: a word that must be typed first.
export const sure = ({ title, text, go = 'Yes', kind = 'pri', type = '' }) => {
  const m = modal(title, 'small'), box = type && h('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', placeholder: type, 'aria-label': `Type ${type} to go on` });
  const ok = button(go, kind, () => m.close(true));
  if (box) { ok.disabled = true; box.addEventListener('input', () => { ok.disabled = box.value.trim().toLowerCase() !== type.toLowerCase(); }); box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !ok.disabled) { e.preventDefault(); ok.click(); } }); }
  const done = m.show(m.head, [text].flat().filter(Boolean).map((t) => (typeof t === 'string' ? h('p', { class: 'muted' }, t) : t)), box && field(h('span', null, 'Type ', h('b', { class: 'type-word' }, type), ' to go on'), box), h('footer', null, h('span', { class: 'grow' }), button('Cancel', 'quiet', () => m.close(null)), ok));
  (box || ok).focus();
  return done;
};
// drawer: a panel from the right, for one thing and its details. Same as modal: { dlg, close, show, head }.
export const drawer = (title) => modal(title, 'drawer');
// facts: a short list of label and value, for a drawer. rows: [label, value or node]; a row with no value is left out.
export const facts = (rows) => h('dl', { class: 'facts' }, rows.filter((r) => r && r[1] != null && r[1] !== '').flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]));

// ---- form fields ----
export const input = (props) => h('input', { type: 'text', ...props });
export const area = (props, value = '') => { const t = h('textarea', props); t.value = value; return t; };
export const pick = (options, value, props) => { const el = h('select', props, options.map(([v, t]) => h('option', { value: v }, t))); el.value = value; return el; };
// ---- a date, chosen from a calendar ----
// One date picker for the whole console. It stands where an <input type="date"> would: it has `.value`
// ('YYYY-MM-DD'), and tells of a change with `input` and `change`. Keys in the calendar: arrows move a day
// or a week, Page Up and Page Down a month, Home and End to the ends of the week, Enter chooses, Escape closes.
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateOf = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); const d = m && new Date(+m[1], +m[2] - 1, +m[3]); return d && !isNaN(d) ? d : null; };
export function datePick({ value = '', name, label = 'Date' } = {}) {
  let now = dateOf(value) ? value : '', at = dateOf(now) || new Date(), pop = null;
  const text = h('span'), box = h('span', { class: 'date' });
  const btn = h('button', { type: 'button', class: 'date-btn', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', ...(name ? { name } : {}) }, icon('calendar', 15), text);
  const say = () => { text.textContent = now ? day(now) : 'Choose a date'; btn.setAttribute('aria-label', `${label}: ${now ? day(now) : 'none chosen'}. Press to change.`); };
  const close = (back = true) => { if (!pop) return; pop.remove(); pop = null; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', away, true); if (back) btn.focus(); };
  const away = (e) => { if (!box.contains(e.target)) close(false); };
  const choose = (v) => { const was = now; now = v; say(); close(); if (was !== v) { box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true })); } };
  const move = (days, months = 0) => { const d = new Date(at); if (months) { const want = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(Math.min(want, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } d.setDate(d.getDate() + days); at = d; paintCal(true); };
  function paintCal(focus) {
    const first = new Date(at.getFullYear(), at.getMonth(), 1), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));   // weeks start on Monday
    const grid = h('div', { class: 'date-grid', role: 'grid', 'aria-label': first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) }, ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => h('span', { class: 'date-wd', 'aria-hidden': 'true' }, d)));
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i); const v = iso(d);
      if (i >= 35 && d.getMonth() !== at.getMonth() && d.getDate() <= 7 && i % 7 === 0) break;   // no sixth row of only next month
      grid.append(h('button', { type: 'button', class: 'date-day' + (d.getMonth() !== at.getMonth() ? ' out' : '') + (v === iso(new Date()) ? ' today' : ''), tabindex: v === iso(at) ? '0' : '-1', 'aria-pressed': String(v === now), 'aria-label': d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), 'data-v': v, onclick: () => choose(v) }, String(d.getDate())));
    }
    pop.textContent = '';
    pop.append(h('div', { class: 'date-head' }, h('button', { type: 'button', class: 'btn quiet sm icon', 'aria-label': 'The month before', onclick: () => move(0, -1) }, icon('left', 15)),
      h('b', { 'aria-live': 'polite' }, first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })), h('button', { type: 'button', class: 'btn quiet sm icon', 'aria-label': 'The month after', onclick: () => move(0, 1) }, icon('right', 15))),
      grid, h('div', { class: 'date-foot' }, h('button', { type: 'button', class: 'btn quiet sm', onclick: () => choose(iso(new Date())) }, 'Today'), h('span', { class: 'muted' }, 'Arrows move, Enter chooses')));
    if (focus) grid.querySelector('[tabindex="0"]')?.focus();
  }
  const KEYS = { ArrowLeft: [-1], ArrowRight: [1], ArrowUp: [-7], ArrowDown: [7], PageUp: [0, -1], PageDown: [0, 1] };
  function open() {
    if (pop) return close();
    at = dateOf(now) || new Date();
    pop = h('div', { class: 'date-pop', role: 'dialog', 'aria-label': 'Choose a date' });
    pop.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return close(); }
      if (!e.target.classList.contains('date-day')) return;
      if (KEYS[e.key]) { e.preventDefault(); move(...KEYS[e.key]); }
      else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); const wd = (at.getDay() + 6) % 7; move(e.key === 'Home' ? -wd : 6 - wd); }
    });
    box.append(pop); btn.setAttribute('aria-expanded', 'true'); paintCal(true);
    const r = pop.getBoundingClientRect(); pop.classList.toggle('up', r.bottom > innerHeight - 8 && r.height < btn.getBoundingClientRect().top); pop.classList.toggle('end', r.right > innerWidth - 8);
    document.addEventListener('pointerdown', away, true);
  }
  btn.addEventListener('click', open);
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && !pop) { e.preventDefault(); open(); } });
  box.append(btn); say();
  Object.defineProperty(box, 'value', { get: () => now, set: (v) => { now = dateOf(v) ? v : ''; say(); } });
  box.focus = () => btn.focus();
  return box;
}

// ---- one of a few things, each with its own icon ----
// options: [value, words, icon name]. Shows the chosen one; opens a list. Up, Down, Enter, Escape. It has `.value`.
export function choice(options, value, { label = 'Choose', onPick = () => {}, small = false } = {}) {
  let now = options.some((o) => o[0] === value) ? value : options[0][0], list = null;
  const box = h('span', { class: 'choice' }), btn = h('button', { type: 'button', class: 'choice-btn' + (small ? ' sm' : ''), 'aria-haspopup': 'listbox', 'aria-expanded': 'false' });
  const say = () => { const o = options.find((x) => x[0] === now); btn.textContent = ''; btn.append(icon(o[2], 15), h('span', null, o[1]), icon('fold', 13)); btn.setAttribute('aria-label', `${label}: ${o[1]}. Press to change.`); box.dataset.v = now; };
  const close = (back = true) => { if (!list) return; list.remove(); list = null; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', away, true); if (back) btn.focus(); };
  const away = (e) => { if (!box.contains(e.target)) close(false); };
  const pickIt = (v) => { const was = now; now = v; say(); close(); if (was !== v) { onPick(v); box.dispatchEvent(new Event('input', { bubbles: true })); } };
  btn.addEventListener('click', () => {
    if (list) return close();
    list = h('div', { class: 'choice-list', role: 'listbox', 'aria-label': label }, options.map(([v, words, ic]) => h('button', { type: 'button', role: 'option', 'aria-selected': String(v === now), 'data-v': v, onclick: () => pickIt(v) }, icon(ic, 15), words)));
    list.addEventListener('keydown', (e) => {
      const all = [...list.children], i = all.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus(); }
      else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); all.at(e.key === 'Home' ? 0 : -1).focus(); }
      else if (e.key === 'Tab') close(false);
    });
    box.append(list); btn.setAttribute('aria-expanded', 'true'); (list.querySelector('[aria-selected=true]') || list.firstChild).focus();
    document.addEventListener('pointerdown', away, true);
  });
  box.append(btn); say();
  Object.defineProperty(box, 'value', { get: () => now, set: (v) => { if (options.some((o) => o[0] === v)) { now = v; say(); } } });
  return box;
}

export const field = (label, el, hint) => h('label', { class: 'f' }, label, el, hint && h('small', null, hint));
// counter: how long the text is against a limit. { min, max } marks it when outside; { aim } only advises
export const counter = (el, { min = 0, max, aim } = {}, word = '') => {
  const out = h('span', { class: 'count' });
  const tell = () => { const n = el.value.length, top = max || aim; out.textContent = top ? `${num(n)} of ${num(top)}` : num(n); out.classList.toggle('over', !!(n && ((max && n > max) || n < min)) || !!(aim && n > aim)); };
  el.addEventListener('input', tell); tell(); el.recount = tell;
  return [h('span', null, word), out];
};

// ---- charts ----
export const bars = (items, fmt = num) => {   // items: [label, value]; the longest bar is the biggest value
  const max = Math.max(1, ...items.map((x) => x[1]));
  return items.length ? h('div', { class: 'bars' }, items.map(([label, v]) => { const bar = h('i'); bar.style.width = Math.max(0, v) / max * 100 + '%'; return h('div', null, h('span', { title: label }, label), bar, h('b', null, fmt(v))); })) : h('p', { class: 'muted' }, 'Nothing yet.');
};
// days: one number per day, as thin bars on one axis. The top of the axis is a round number, the busiest day
// carries its number, and moving over a bar reads it out underneath. "Table" shows the same numbers as rows.
// list: [{ day, [key]: n }]. `second` draws it in the second colour, for the chart under another one.
const shortDay = (v) => { const t = new Date(String(v).slice(0, 10) + 'T00:00:00'); return isNaN(t) ? String(v) : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
const roundUp = (n) => { if (n <= 5) return Math.max(1, Math.ceil(n)); const p = 10 ** Math.floor(Math.log10(n)), f = n / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
export const days = (list, key = 'n', word = '', second, fmt = num) => {
  if (!list || !list.length) return h('p', { class: 'muted' }, 'No numbers yet.');
  const val = (d) => d[key] || 0, peak = Math.max(0, ...list.map(val)), top = roundUp(peak), total = list.reduce((a, d) => a + val(d), 0);
  const at = list.findIndex((d) => val(d) === peak), read = h('span', { class: 'chart-read', 'aria-live': 'off' });
  const rest = () => { read.textContent = `${fmt(total)} ${word} in ${list.length} days`; };
  const cols = list.map((d, i) => {
    const bar = h('i'); bar.style.height = (val(d) / top * 100) + '%';
    return h('span', { class: 'chart-col' + (val(d) ? '' : ' zero'), onpointerenter: () => { read.textContent = `${shortDay(d.day)}: ${fmt(val(d))} ${word}`; } }, peak > 0 && i === at && h('em', { class: i > list.length * 0.8 ? 'end' : i < list.length * 0.2 ? 'start' : '' }, fmt(peak)), bar);
  });
  const plot = h('div', { class: 'chart-plot', onpointerleave: rest }, h('div', { class: 'chart-y', 'aria-hidden': 'true' }, h('span', null, fmt(top)), h('span', null, fmt(top / 2)), h('span', null, '0')), h('div', { class: 'chart-bars' }, cols));
  const mid = list[Math.floor((list.length - 1) / 2)];
  const table = h('div', { class: 'chart-table', hidden: '' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Day'), h('th', { class: 'num' }, word.charAt(0).toUpperCase() + word.slice(1)))), h('tbody', null, [...list].reverse().map((d) => h('tr', null, h('td', null, shortDay(d.day)), h('td', { class: 'num' }, fmt(val(d))))))));
  const flip = h('button', { type: 'button', class: 'link chart-flip', 'aria-pressed': 'false', onclick: () => { const on = table.hidden; table.hidden = !on; plot.hidden = on; axis.hidden = on; flip.textContent = on ? 'Chart' : 'Table'; flip.setAttribute('aria-pressed', String(on)); } }, 'Table');
  const axis = h('div', { class: 'chart-x', 'aria-hidden': 'true' }, h('span', null, shortDay(list[0].day)), list.length > 4 && h('span', null, shortDay(mid.day)), h('span', null, shortDay(list[list.length - 1].day)));
  rest();
  return h('div', { class: 'chart' + (second ? ' b' : ''), role: 'group', 'aria-label': `${word} per day over ${list.length} days. ${fmt(total)} in all, the busiest day had ${fmt(peak)}.` }, plot, axis, table, h('div', { class: 'chart-foot' }, read, flip));
};
export const meter = (share, high) => { const bar = h('i', { class: high ? 'high' : '' }); bar.style.width = Math.min(100, Math.max(0, share)) + '%'; return h('div', { class: 'meter' }, bar); };
// ---- how far back to look: one choice for the whole console, remembered on this computer ----
export const RANGES = [[7, '7 days'], [14, '14 days'], [30, '30 days'], [90, '90 days']];
export const range = {
  get: () => { try { const n = Number(localStorage.getItem('fmw-admin-range')); return RANGES.some((r) => r[0] === n) ? n : 30; } catch { return 30; } },
  set: (n) => { try { localStorage.setItem('fmw-admin-range', String(n)); } catch { /* not kept, still used */ } },
};
// rangePick(run): the row of choices. run(days) is called when another one is pressed.
export const rangePick = (run) => seg(RANGES, range.get(), (v) => { range.set(Number(v)); run(Number(v)); }, 'How many days to show');
// ranged: the same choice over daily numbers already on the page. draw(n) returns the nodes for the last n days.
export const ranged = (draw, start = Math.min(30, range.get())) => {
  const box = h('div', { class: 'stack-y' }), show = (n) => { box.textContent = ''; box.append(...[draw(Number(n))].flat().filter(Boolean)); };
  show(start);
  return { toggle: seg(RANGES.slice(0, 3), start, show, 'How many days to show'), box };
};
export const last = (list, n) => (list || []).slice(-n);

// ---- data table: search, filters, sortable columns, row actions, chosen rows, more rows on request ----
// columns: [{ label, cls, sort: (row) => value, cell: (row, tr) => node or text }]
// filters: [{ kind: 'seg' | 'pick', label, options: [value, text], test: (row, value) => boolean }]; the value '' means all
// mark: (row) => true for the one row to bring into view and mark, when the page was opened from a search result
// select: { key: (row) => id, bar: (chosen rows, clear) => nodes }  a tick box on every row, and a bar of actions over the chosen ones
// onRow: (row) => {}  a press on a row (not on a button in it) opens it
// The element has .setRows(rows), .shown() (the rows that pass the search and filters), .setFilter(i, value) and .filters() (the values).
export function dataTable({ columns, rows, noun = 'rows', search, searchLabel = 'Search', filters = [], none = ['Nothing here yet.', ''], limit = 100, free = false, mark, select, onRow, onFilter, tools = [] }) {
  const q = search && h('input', { type: 'search', placeholder: searchLabel, 'aria-label': searchLabel });
  const st = { sort: null, dir: 1, f: filters.map(() => ''), shown: limit, list: [] };
  const chosen = new Set();
  const body = h('tbody'), count = h('span', { class: 'muted', role: 'status' }), bulk = h('div', { class: 'bulk', hidden: '' });
  const all = select && h('input', { type: 'checkbox', 'aria-label': `Choose every one of the ${noun} shown` });
  const ths = columns.map((c, i) => c.sort ? h('th', { class: c.cls, 'aria-sort': 'none' }, h('button', { type: 'button', class: 'sort', onclick: () => { st.dir = st.sort === i ? -st.dir : 1; st.sort = i; draw(); } }, c.label, h('i'))) : h('th', { class: c.cls }, c.label));
  const drawBulk = () => {
    if (!select) return;
    const picked = rows.filter((r) => chosen.has(select.key(r)));
    bulk.hidden = !picked.length; bulk.textContent = '';
    if (picked.length) bulk.append(h('b', null, `${num(picked.length)} chosen`), ...[select.bar(picked, () => { chosen.clear(); draw(); })].flat().filter(Boolean), h('span', { class: 'grow' }), button('Clear', 'quiet sm', () => { chosen.clear(); draw(); }, 'close'));
    const seen = st.list.slice(0, st.shown), on = seen.filter((r) => chosen.has(select.key(r))).length;
    all.checked = !!seen.length && on === seen.length; all.indeterminate = on > 0 && on < seen.length;
  };
  const draw = () => {
    const term = q ? q.value.trim().toLowerCase() : '';
    let list = rows.filter((r) => (!term || String(search(r)).toLowerCase().includes(term)) && filters.every((f, i) => !st.f[i] || f.test(r, st.f[i])));
    if (st.sort != null) { const key = columns[st.sort].sort; list = [...list].sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * st.dir; }); }
    ths.forEach((th, i) => th.hasAttribute('aria-sort') && th.setAttribute('aria-sort', st.sort === i ? (st.dir > 0 ? 'ascending' : 'descending') : 'none'));
    count.textContent = list.length === rows.length ? `${num(rows.length)} ${noun}` : `${num(list.length)} of ${num(rows.length)} ${noun}`;
    body.textContent = '';
    const hit = mark && list.findIndex(mark);
    if (hit >= st.shown) list.unshift(...list.splice(hit, 1));   // far down a long list: shown first
    st.list = list;
    body.append(...list.slice(0, st.shown).map((r) => {
      const tr = h('tr', onRow ? { class: 'opens', tabindex: '0' } : null);
      if (select) { const id = select.key(r), box = h('input', { type: 'checkbox', 'aria-label': 'Choose this row', ...(chosen.has(id) ? { checked: '' } : {}), onchange: () => { box.checked ? chosen.add(id) : chosen.delete(id); tr.classList.toggle('picked', box.checked); drawBulk(); } }); tr.append(h('td', { class: 'tick' }, box)); tr.classList.toggle('picked', chosen.has(id)); }
      tr.append(...columns.map((c) => h('td', { class: c.cls }, c.cell(r, tr))));
      if (onRow) { tr.addEventListener('click', (e) => { if (!e.target.closest('button, a, input, label, select, .sub')) onRow(r); }); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === tr) { e.preventDefault(); onRow(r); } }); }
      if (mark && mark(r)) { spot(tr); mark = null; }
      return tr;
    }));
    const span = columns.length + (select ? 1 : 0);
    if (!list.length) body.append(h('tr', { class: 'none' }, h('td', { colspan: span }, h('div', { class: 'empty' }, flexa('shy', 56), h('b', null, rows.length ? 'Nothing matches.' : none[0]), h('span', null, rows.length ? 'Try another search or filter.' : none[1]),
      rows.length ? h('button', { type: 'button', class: 'btn sm', onclick: () => { if (q) q.value = ''; st.f = st.f.map(() => ''); resetControls(); draw(); onFilter?.(); } }, 'Clear the search and filters') : null))));
    if (list.length > st.shown) body.append(h('tr', { class: 'none more' }, h('td', { colspan: span }, h('span', { class: 'muted' }, `Showing ${num(st.shown)} of ${num(list.length)}. `), h('button', { type: 'button', class: 'btn sm', onclick: () => { st.shown += limit; draw(); } }, `Show ${num(Math.min(limit, list.length - st.shown))} more`), h('button', { type: 'button', class: 'btn quiet sm', onclick: () => { st.shown = list.length; draw(); } }, 'Show all'))));
    drawBulk();
  };
  if (all) all.addEventListener('change', () => { st.list.slice(0, st.shown).forEach((r) => (all.checked ? chosen.add(select.key(r)) : chosen.delete(select.key(r)))); draw(); });
  if (q) q.addEventListener('input', () => { st.shown = limit; draw(); onFilter?.(); });
  const controls = filters.map((f, i) => f.kind === 'pick' ? pick(f.options, '', { 'aria-label': f.label, onchange: (e) => { st.f[i] = e.target.value; st.shown = limit; draw(); onFilter?.(); } }) : seg(f.options, '', (v) => { st.f[i] = v; st.shown = limit; draw(); onFilter?.(); }, f.label));
  const resetControls = () => controls.forEach((c, i) => { if (c.tagName === 'SELECT') c.value = st.f[i]; else [...c.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === st.f[i]))); });
  draw();
  const el = h('div', { class: 'stack-y' },
    h('div', { class: 'bar' }, q && h('span', { class: 'search' }, icon('search'), q), ...controls, ...tools, h('span', { class: 'grow' }), count),
    bulk,
    h('div', { class: 'card tbl' + (free ? ' free' : '') }, h('table', null, h('thead', null, h('tr', null, all && h('th', { class: 'tick' }, all), ths)), body)));
  el.setRows = (next) => { rows = next; for (const id of [...chosen]) if (!rows.some((r) => select.key(r) === id)) chosen.delete(id); draw(); };
  el.shown = () => st.list;
  el.filters = () => [...st.f];
  el.setFilter = (i, v) => { st.f[i] = v; st.shown = limit; resetControls(); draw(); };
  return el;
}

// ---- dark and light ----
// The choice is kept on this computer. Without one the console follows the computer's own setting (js/theme.js sets it before the page is drawn).
export const theme = {
  get: () => document.documentElement.dataset.theme || 'light',
  set: (v) => { document.documentElement.dataset.theme = v; try { localStorage.setItem('fmw-admin-theme', v); } catch { /* this visit only */ } },
  toggle: () => { theme.set(theme.get() === 'dark' ? 'light' : 'dark'); return theme.get(); },
};
