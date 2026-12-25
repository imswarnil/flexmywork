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
export const empty = (title, text, action) => h('div', { class: 'card empty' }, flexa('shy', 64), h('b', null, title), text && h('span', null, text), action);
export const section = (title, text, ...actions) => h('div', { class: 'sec' }, h('h2', null, title), h('p', { class: 'muted' }, text), ...actions);   // a heading inside a page, with its actions on the right
export const pageHead = (title, lede, ...actions) => h('div', { class: 'head' }, h('div', null, h('h1', null, title), h('p', null, lede)), h('div', { class: 'acts' }, ...actions));

// kbd: the name of a key. spot: bring one thing on the page into view and mark it for a moment (a search result that was opened).
export const kbd = (text) => h('kbd', null, text);
export const spot = (el) => { if (!el) return el; el.classList.add('hit'); setTimeout(() => { if (el.isConnected) el.scrollIntoView({ block: 'center' }); }, 60); setTimeout(() => el.classList.remove('hit'), 6000); return el; };

// ---- toast and errors ----
export const say = (text, bad) => { document.querySelectorAll('.toast').forEach((x) => x.remove()); const n = h('p', { class: 'toast' + (bad ? ' bad' : ''), role: bad ? 'alert' : 'status' }, text); document.body.append(n); setTimeout(() => n.remove(), bad ? 8000 : 5000); };
export const fail = (e) => { if (e && e.message !== 'signed out') say(e.message || 'That did not work.', true); };   // what was typed stays on the page
export const copy = (text, what) => navigator.clipboard.writeText(text).then(() => say(what + ' copied.'), () => say(text));

// ---- buttons. kind: 'pri' the one main action of a page, '' an ordinary one, 'quiet' a minor one, 'stop' a dangerous one; add 'sm' for a small one ----
export const button = (label, kind, run, ic) => {
  const b = h('button', { class: 'btn ' + (kind || ''), type: 'button', 'data-label': label }, ic && icon(ic), h('span', null, label));
  if (run) b.addEventListener('click', async () => { b.disabled = true; try { await run(b); } catch (e) { fail(e); } b.disabled = false; });
  return b;
};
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
  return m.show(m.head, [text].flat().map((t) => h('p', { class: 'muted' }, t)), field(label, box, hint), why, h('footer', null, h('span', { class: 'grow' }), button('Cancel', 'quiet', () => m.close(null)), ok));
};
// sure: a question with more to say than a button can hold. Resolves to true, or null.
export const sure = ({ title, text, go = 'Yes', kind = 'pri' }) => {
  const m = modal(title, 'small');
  return m.show(m.head, [text].flat().map((t) => h('p', { class: 'muted' }, t)), h('footer', null, h('span', { class: 'grow' }), button('Cancel', 'quiet', () => m.close(null)), button(go, kind, () => m.close(true))));
};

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
export const days = (list, key = 'n', word = '', dark) => {   // one bar per day; hover a bar for its number
  const max = Math.max(1, ...list.map((d) => d[key] || 0));
  if (!list.length) return h('p', { class: 'muted' }, 'No numbers yet.');
  return h('div', null,
    h('div', { class: 'days' + (dark ? ' b' : ''), role: 'img', 'aria-label': `${word} per day, ${list.length} days, highest ${num(max)}` }, list.map((d) => { const bar = h('i', { title: `${d.day}: ${num(d[key] || 0)} ${word}` }); bar.style.height = (d[key] || 0) / max * 100 + '%'; return bar; })),
    h('div', { class: 'axis' }, h('span', null, list[0].day), h('span', null, `highest day ${num(max)}`), h('span', null, list[list.length - 1].day)));
};
export const meter = (share, high) => { const bar = h('i', { class: high ? 'high' : '' }); bar.style.width = Math.min(100, Math.max(0, share)) + '%'; return h('div', { class: 'meter' }, bar); };
// range: "7 days / 14 days / 30 days" over daily numbers already on the page. draw(n) returns the nodes for the last n days.
export const RANGES = [[7, '7 days'], [14, '14 days'], [30, '30 days']];
export const ranged = (draw, start = 30) => {
  const box = h('div', { class: 'stack-y' }), show = (n) => { box.textContent = ''; box.append(...[draw(Number(n))].flat().filter(Boolean)); };
  show(start);
  return { toggle: seg(RANGES, start, show, 'How many days to show'), box };
};
export const last = (list, n) => (list || []).slice(-n);

// ---- data table: search, filters, sortable columns, row actions, an empty state ----
// columns: [{ label, cls, sort: (row) => value, cell: (row, tr) => node or text }]
// filters: [{ kind: 'seg' | 'pick', label, options: [value, text], test: (row, value) => boolean }]; the value '' means all
// mark: (row) => true for the one row to bring into view and mark, when the page was opened from a search result
export function dataTable({ columns, rows, noun = 'rows', search, searchLabel = 'Search', filters = [], none = ['Nothing here yet.', ''], limit = 300, free = false, mark }) {
  const q = search && h('input', { type: 'search', placeholder: searchLabel, 'aria-label': searchLabel });
  const st = { sort: null, dir: 1, f: filters.map(() => '') };
  const body = h('tbody'), count = h('span', { class: 'muted' });
  const ths = columns.map((c, i) => c.sort ? h('th', { class: c.cls, 'aria-sort': 'none' }, h('button', { type: 'button', class: 'sort', onclick: () => { st.dir = st.sort === i ? -st.dir : 1; st.sort = i; draw(); } }, c.label, h('i'))) : h('th', { class: c.cls }, c.label));
  const draw = () => {
    const term = q ? q.value.trim().toLowerCase() : '';
    let list = rows.filter((r) => (!term || String(search(r)).toLowerCase().includes(term)) && filters.every((f, i) => !st.f[i] || f.test(r, st.f[i])));
    if (st.sort != null) { const key = columns[st.sort].sort; list = [...list].sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * st.dir; }); }
    ths.forEach((th, i) => th.hasAttribute('aria-sort') && th.setAttribute('aria-sort', st.sort === i ? (st.dir > 0 ? 'ascending' : 'descending') : 'none'));
    count.textContent = list.length === rows.length ? `${num(rows.length)} ${noun}` : `${num(list.length)} of ${num(rows.length)} ${noun}`;
    body.textContent = '';
    const hit = mark && list.findIndex(mark);
    if (hit >= limit) list.unshift(...list.splice(hit, 1));   // far down a long list: shown first
    body.append(...list.slice(0, limit).map((r) => { const tr = h('tr'); tr.append(...columns.map((c) => h('td', { class: c.cls }, c.cell(r, tr)))); if (mark && mark(r)) { spot(tr); mark = null; } return tr; }));
    if (!list.length) body.append(h('tr', { class: 'none' }, h('td', { colspan: columns.length }, h('div', { class: 'empty' }, h('b', null, rows.length ? 'Nothing matches.' : none[0]), h('span', null, rows.length ? 'Try another search or filter.' : none[1])))));
    if (list.length > limit) body.append(h('tr', { class: 'none' }, h('td', { colspan: columns.length, class: 'muted' }, `Showing the first ${num(limit)}. Search to narrow it down.`)));
  };
  if (q) q.addEventListener('input', draw);
  const controls = filters.map((f, i) => f.kind === 'pick' ? pick(f.options, '', { 'aria-label': f.label, onchange: (e) => { st.f[i] = e.target.value; draw(); } }) : seg(f.options, '', (v) => { st.f[i] = v; draw(); }, f.label));
  draw();
  return h('div', { class: 'stack-y' },
    h('div', { class: 'bar' }, q && h('span', { class: 'search' }, icon('search'), q), ...controls, h('span', { class: 'grow' }), count),
    h('div', { class: 'card tbl' + (free ? ' free' : '') }, h('table', null, h('thead', null, h('tr', null, ths)), body)));
}
