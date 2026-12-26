// The console's building blocks. Every page is made from these, so a change here changes every page.
// How each looks is in admin.css. A page never sets a colour or a size of its own; see the names at the top of admin.css.
//
// WORDS        num(1200)  short(1200) '1.2K'  money(3)  when(iso)  day('2026-12-26')  shortDay()  ago(iso)  size(bytes)  plural(3,'person','people')  today()
// ELEMENTS     h('div', { class, onclick }, ...kids)   fill(el, ...kids) empties and refills   icon('mail', 16)  names are in icons.js
// BUTTONS      button(label, kind, run, icon)   kind: 'pri' (one a page) | 'accent' | '' | 'quiet' | 'stop', add 'sm'. run may be async; it waits and shows what went wrong
//              iconButton(label, icon, run)   link(label, href)   confirm(label, 'Sure?', run)   menuButton(label, items, { icon, only, side })
//              menu(anchor, items)   items: [{ label, icon, run, hint, keys, danger, off, on }] or '-' for a line, or { title }
// FORMS        field(label, control, hint | { hint, icon, optional, side })  has .error('what is wrong')
//              input(props) area(props, value) pick(options, value) withIcon('mail', input()) grows(textarea) counter(el, { max })
//              select(options, value, { label, icon, search, onPick })   options: [value, words, icon?, hint?]
//              multi(options, [values], { label, placeholder, onPick })   tagInput([values], { suggest, onChange })
//              toggle(on, run, label)   toggleRow({ title, text, icon, on, run })   seg(options, value, run)   tabs([[text, () => nodes, icon?]])
//              datePick({ value, clear })   choice(options with icons, value)   fileDrop({ accept, multiple, title, text, onFiles })   progress(share, words).set()
// SMALL        pill(state, text)   chip(text)  chips([..])   avatar(name, { size, src, on })   person(name, under, { size })   tip(el, words)   kbd('Esc')   delta(now, before)
// PAGES        card(title, ...kids)  section(title, text, ...actions)  panel({ title, text, icon, actions }, ...kids)
//              stat({ value, label, icon, move, line: [numbers], go, hint }) in a stats([...]) row   facts([[label, value]])
//              detail({ main, side, head })  a whole page about one thing, details on the right   rowList([{ icon, title, text, end, go }])
//              timeline([{ at, icon, title, text, tone, go }])   kanban({ columns, cards, card, onMove })   steps(['Write', 'Send'], 0)
// STATES       empty(title, text, action, icon)  oops(text, again)  wait()  skeleton('table' | 'cards' | 'detail' | 'write' | 'chart' | 'rows')  later(load, draw, text, skeleton)
// DIALOGS      modal(title, cls) / drawer(title): { show(...), close(v), head }   ask({ title, label, ... })   sure({ title, text, go })
// TOASTS       say(text)   say(text, true) for bad news   undo('Card deleted.', putItBack)   fail(error)
// CHARTS       days(list, 'n', 'visits')  lines(list, [['visits', 'Visits']])  bars([[label, n, { icon, go }]])  spark([1,2,3])  meter(share)
//              world([['IN', 120, [['Kerala', 9]]]])  countryName('IN')  flag('IN')   rangePick(run) / range.get() how many days
// TABLE        dataTable({ ... })  see table.js
// THE SHELL    from shell.js: actions(...nodes)  crumb(name, { lede })  names the open thing in the header   open(id, item)   badge(id, n)   leaving(() => true if it is safe)
// THE WRITER   from editor.js: writer({ mount, kind, value, onChange })
import { flexa } from './flexa.js';
import { h, icon, fill, num, day, when, float, listKeys } from './dom.js';
import { field } from './forms.js';
import { spark } from './charts.js';
export { flexa };
export * from './dom.js';
export * from './forms.js';
export * from './charts.js';
export { dataTable } from './table.js';

// ---- small pieces ----
// pill: a state. The state picks the colour: good (on, active, sent, answered, done, published, confirmed), warm (draft, waiting, changed),
// bad (off, unsubscribed, disabled), new, building, plain.
export const pill = (state, text) => h('span', { class: 'pill ' + state }, text);
export const chip = (text, ic) => h('span', { class: 'chip' }, ic && icon(ic, 12), text);
export const chips = (list) => list.length ? h('div', { class: 'chips' }, list.map((x) => chip(x))) : h('span', { class: 'muted' }, 'none');
// avatar('Asha Rao'): the first letters in a colour that stays the same for that name. on: true puts a green dot on it.
export const avatar = (name, { size: px = 32, src, on } = {}) => {
  const words = String(name || '?').replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean), letters = ((words[0]?.[0] || '?') + (words.length > 1 ? words.at(-1)[0] : '')).toUpperCase();
  let n = 0; for (const c of String(name || '')) n = (n * 31 + c.codePointAt(0)) % 997;
  const el = h('span', { class: 'avatar av' + (n % 6), 'aria-hidden': 'true' }, src ? h('img', { src, alt: '', loading: 'lazy' }) : letters, on && h('i'));
  el.style.setProperty('--av', px + 'px'); return el;
};
// person(name, under): a face, a name and a line under it
export const person = (name, under, o = {}) => h('span', { class: 'person' }, avatar(o.key || name, o), h('span', null, h('b', null, name || 'No name'), under && h('small', null, under)));
export const card = (title, ...kids) => h('section', { class: 'card' }, title && h('h2', null, title), ...kids);   // title: text, or a few nodes
// panel: a card with a proper head: an icon, a title, a line of text, and actions on the right
export const panel = ({ title, text, icon: ic, actions = [] }, ...kids) => h('section', { class: 'card panel' }, h('header', { class: 'panel-head' }, ic && h('span', { class: 'panel-ic' }, icon(ic, 17)), h('div', null, h('h2', null, title), text && h('p', null, text)), ...[actions].flat()), ...kids);
export const tile = (value, label, name) => h('div', { class: 'card tile' }, h('span', null, name && icon(name, 15), label), h('b', null, value));
// delta: how a number moved against the days before. good: 'up' (more is better), 'down' (less is better) or '' (neither).
export const delta = (now, before, good = 'up') => {
  if (before == null || now == null) return null;
  if (!before && !now) return h('small', { class: 'delta flat' }, 'same as before');
  if (!before) return h('small', { class: 'delta ' + (good === 'up' ? 'good' : good === 'down' ? 'poor' : 'flat') }, icon('up', 11), 'new');
  const pct = Math.round((now - before) / before * 100), dir = pct > 0 ? 'up' : pct < 0 ? 'down' : '';
  const tone = !dir || !good ? 'flat' : dir === good ? 'good' : 'poor';
  return h('small', { class: 'delta ' + tone, title: `${num(before)} in the days before` }, dir && icon(dir, 11), dir ? `${Math.abs(pct)}%` : 'no change');
};
// stat: one number. { value, label, icon, move: delta(...), line: [numbers for a small line], go: () => {}, hint }
export const stat = ({ value, label, icon: name, move, line, go, hint }) => {
  const kids = [h('span', null, name && icon(name, 15), label), h('div', { class: 'tile-row' }, h('b', null, value), line && spark(line)), (move || hint) && h('div', { class: 'tile-foot' }, move, hint && h('small', { class: 'hint' }, hint))];
  return go ? h('button', { class: 'card tile go', type: 'button', onclick: go, 'aria-label': `${label}: ${value}. Open.` }, ...kids.filter(Boolean), h('i', { class: 'go-arrow', 'aria-hidden': 'true' }, icon('out', 14))) : h('div', { class: 'card tile' }, ...kids);
};
export const stats = (list) => h('div', { class: 'grid stats' }, list.filter(Boolean));
export const empty = (title, text, action, ic) => h('div', { class: 'card empty' }, ic ? h('span', { class: 'empty-ic' }, icon(ic, 24)) : flexa('shy', 64), h('b', null, title), text && h('span', null, text), action);
// oops: a part of a page that could not be read, with a way to try again
export const oops = (text, again) => h('div', { class: 'card empty oops', role: 'alert' }, h('span', { class: 'empty-ic bad' }, icon('warn', 22)), h('b', null, 'This part did not load.'), h('span', null, text || 'That did not work.'), again && button('Try again', '', again, 'refresh'));
// wait: a small part of a page that is still being read
export const wait = (text = 'Loading') => h('div', { class: 'card wait', role: 'status' }, h('i', { 'aria-hidden': 'true' }), h('span', null, text));
// skeleton(kind): the shape of a page before its words arrive
export const skeleton = (kind = 'cards') => {
  const line = (w, c = '') => { const i = h('i', { class: 'sk ' + c }); i.style.width = w; return i; }, tileSk = () => h('div', { class: 'card tile' }, line('45%', 'sm'), line('60%', 'big'), line('35%', 'sm'));
  const row = (n) => h('div', { class: 'sk-row' }, h('i', { class: 'sk round' }), h('div', null, line(28 + (n * 17) % 34 + '%'), line(14 + (n * 11) % 20 + '%', 'sm')), line('64px', 'pilly'), line('90px', 'sm'));
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const table = () => [h('div', { class: 'bar' }, line('15rem', 'box'), line('11rem', 'box'), h('span', { class: 'grow' }), line('5rem', 'sm')), h('div', { class: 'card sk-table' }, many(8, row))];
  const KINDS = {
    table, rows: () => h('div', { class: 'card sk-table' }, many(5, row)),
    chart: () => h('div', { class: 'sk-chart' }, many(24, (i) => { const b = h('i', { class: 'sk' }); b.style.height = 20 + (i * 37) % 70 + '%'; return b; })),
    cards: () => [h('div', { class: 'grid stats' }, many(4, tileSk)), h('div', { class: 'two' }, many(2, () => h('div', { class: 'card' }, line('30%'), KINDS.chart())))],
    gallery: () => h('div', { class: 'grid sk-gallery' }, many(8, () => h('div', { class: 'card' }, h('i', { class: 'sk pic' }), line('60%'), line('40%', 'sm')))),
    detail: () => h('div', { class: 'detail' }, h('div', { class: 'stack-y' }, h('div', { class: 'card' }, line('40%', 'big'), line('90%'), line('75%'), line('82%')), h('div', { class: 'card sk-table' }, many(4, row))), h('div', { class: 'card' }, many(6, (i) => line(50 + (i * 13) % 40 + '%')))),
    write: () => h('div', { class: 'sk-write' }, line('55%', 'huge'), many(7, (i) => line(70 + (i * 19) % 30 + '%')), h('i', { class: 'sk pic' }), many(4, (i) => line(60 + (i * 23) % 40 + '%'))),
  };
  return h('div', { class: 'stack-y skeleton', 'aria-hidden': 'true' }, (KINDS[kind] || KINDS.cards)());
};
// later(load, draw, text, kind): a box that shows a small wait (or skeleton(kind)), then what draw(data) returns, or oops with a way to try again
export const later = (load, draw, text, kind) => {
  const box = h('div', { class: 'stack-y' });
  const go = async () => { fill(box, kind ? skeleton(kind) : wait(text)); try { const d = await load(); fill(box, draw(d)); } catch (e) { if (e.message === 'signed out') return; fill(box, oops(e.message, go)); } };
  go(); box.again = go;
  return box;
};
export const section = (title, text, ...actions) => h('div', { class: 'sec' }, h('h2', null, title), h('p', { class: 'muted' }, text), ...actions);   // a heading inside a page, with its actions on the right
export const pageHead = (title, lede, ...actions) => h('div', { class: 'head' }, h('div', null, h('h1', null, title), h('p', null, lede)), h('div', { class: 'acts' }, ...actions));

// kbd: the name of a key. spot: bring one thing on the page into view and mark it for a moment (a search result that was opened).
export const kbd = (text) => h('kbd', null, text);
export const spot = (el) => { if (!el) return el; el.classList.add('hit'); setTimeout(() => { if (el.isConnected) el.scrollIntoView({ block: 'center' }); }, 60); setTimeout(() => el.classList.remove('hit'), 6000); return el; };
// tip(el, words): words that show beside it on hover and focus. Any element with data-tip does the same.
export const tip = (el, words) => { el.dataset.tip = words; return el; };
{ let up = null, t; const off = () => { clearTimeout(t); up?.remove(); up = null; };
  const on = (e) => { const a = e.target instanceof Element && e.target.closest('[data-tip]'); if (!a || !a.dataset.tip) return; off(); t = setTimeout(() => { if (!a.isConnected) return; up = h('div', { class: 'tooltip', role: 'tooltip', popover: 'manual' }, a.dataset.tip); (a.closest('dialog') || document.body).append(up); up.showPopover?.(); const r = a.getBoundingClientRect(), right = a.dataset.side === 'right'; up.style.left = Math.max(6, Math.min(innerWidth - up.offsetWidth - 6, right ? r.right + 8 : r.left + r.width / 2 - up.offsetWidth / 2)) + 'px'; up.style.top = (right ? r.top + r.height / 2 - up.offsetHeight / 2 : r.bottom + up.offsetHeight + 8 > innerHeight ? r.top - up.offsetHeight - 6 : r.bottom + 6) + 'px'; }, 350); };
  addEventListener('pointerover', on); addEventListener('focusin', (e) => { if (e.target.matches?.(':focus-visible')) on(e); }); addEventListener('pointerout', off); addEventListener('focusout', off); addEventListener('pointerdown', off, true); }

// ---- toast and errors ----
// say(text, bad, { label, run }): the third part adds one button to the toast, such as Undo. It stays a little longer then.
export const say = (text, bad, action) => {
  document.querySelectorAll('.toast').forEach((x) => x.remove());
  const n = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: bad ? 'alert' : 'status', popover: 'manual' }, icon(bad ? 'warn' : 'ok', 17), h('span', null, text));
  if (action) n.append(h('button', { type: 'button', class: 'toast-act', onclick: async () => { n.remove(); try { await action.run(); } catch (e) { fail(e); } } }, action.label));
  n.append(h('button', { type: 'button', class: 'toast-x', 'aria-label': 'Dismiss', onclick: () => n.remove() }, icon('close', 14)));
  (document.querySelector('dialog[open]:last-of-type') || document.body).append(n); n.showPopover?.();   // over everything, also over a dialog
  setTimeout(() => n.remove(), action ? 9000 : bad ? 8000 : 4500);
};
export const undo = (text, run) => say(text, false, { label: 'Undo', run });
// download: hand the owner a file made on the page
export const download = (text, name, type = 'text/plain') => { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
export const fail = (e) => { if (e && e.message !== 'signed out') say(e.message || 'That did not work.', true); };   // what was typed stays on the page
export const copy = (text, what) => navigator.clipboard.writeText(text).then(() => say(what + ' copied.'), () => say(text));

// ---- buttons. kind: 'pri' the one main action of a page, 'accent' the same in orange (rare), '' an ordinary one, 'quiet' a minor one, 'stop' a dangerous one; add 'sm' for a small one ----
export const button = (label, kind, run, ic) => {
  const b = h('button', { class: 'btn ' + (kind || ''), type: 'button', 'data-label': label }, ic && icon(ic, /\bsm\b/.test(kind || '') ? 14 : 16), h('span', null, label));
  if (run) b.addEventListener('click', async () => { b.disabled = true; const slow = setTimeout(() => b.classList.add('busy'), 250); try { await run(b); } catch (e) { fail(e); } clearTimeout(slow); b.classList.remove('busy'); b.disabled = false; });
  return b;
};
// a button that shows only its icon; the words are still there for a screen reader and as a tip
export const iconButton = (label, ic, run, kind = 'quiet') => tip(button(label, kind + ' only', run, ic), label);
export const link = (label, href, kind, ic = 'out') => h('a', { class: 'btn ' + (kind || ''), href, target: '_blank', rel: 'noopener' }, h('span', null, label), ic && icon(ic, 14));
// confirm: the first press asks, the second within four seconds does it
export const confirm = (label, word, run, kind = 'stop', ic) => {
  const b = h('button', { class: 'btn ' + kind, type: 'button' }, ic && icon(ic, 15), h('span', null, label)), text = b.lastChild;
  b.setLabel = (t) => { label = t; if (b.dataset.sure !== '1') text.textContent = t; };
  b.addEventListener('click', async () => {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; text.textContent = word; setTimeout(() => { if (b.isConnected && !b.disabled) { b.dataset.sure = ''; text.textContent = label; } }, 4000); return; }
    b.disabled = true; try { await run(b, text); } catch (e) { fail(e); }
    if (b.isConnected) { b.disabled = false; b.dataset.sure = ''; text.textContent = label; }
  });
  return b;
};
// menu(anchor, items, { side }): a list of actions under a button. items: { label, icon, run, hint, keys, danger, off, on } | '-' | { title }
export const menu = (anchor, items, { side = 'start', onClose } = {}) => {
  const list = h('div', { class: 'menu', role: 'menu' });
  list.append(...items.filter(Boolean).map((x) => (x === '-' ? h('hr') : x.title ? h('p', null, x.title)
    : h('button', { type: 'button', role: x.on == null ? 'menuitem' : 'menuitemcheckbox', class: x.danger ? 'danger' : '', disabled: x.off ? '' : null, ...(x.on == null ? {} : { 'aria-checked': String(!!x.on) }), onclick: async () => { fl.close(); try { await x.run?.(); } catch (e) { fail(e); } } }, x.icon && icon(x.icon, 16), h('span', null, x.label, x.hint && h('small', null, x.hint)), x.on && icon('check', 15), x.keys && h('kbd', null, x.keys)))));
  listKeys(list);
  const fl = float(anchor, list, { side, onClose: () => { anchor.setAttribute('aria-expanded', 'false'); onClose?.(); } });
  anchor.setAttribute('aria-expanded', 'true'); list.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  return fl;
};
// menuButton(label, items or () => items, { icon, only, kind, side }): a button that opens a menu
export const menuButton = (label, items, { icon: ic, only = false, kind = only ? 'quiet' : '', side = 'start' } = {}) => {
  const b = h('button', { type: 'button', class: `btn ${kind}${only ? ' only' : ''}`, 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-label': label }, ic && icon(ic, 16), h('span', null, label), !only && icon('fold', 14));
  let fl = null;
  b.addEventListener('click', (e) => { e.stopPropagation(); if (fl) return fl.close(); fl = menu(b, typeof items === 'function' ? items() : items, { side, onClose: () => { fl = null; } }); });
  return b;
};
// segmented control: a row of choices, one pressed. options: [value, text, icon?]; an option with an icon and no text shows only the icon
export const seg = (options, value, run, label) => {
  const el = h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([v, t, ic, words]) => h('button', { type: 'button', 'data-v': v, 'aria-pressed': String(v === value), ...(t ? {} : { 'aria-label': words, 'data-tip': words }), onclick: () => { el.set(v); run(v); } }, ic && icon(ic, 15), t)));
  el.set = (v) => [...el.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
  return el;
};
// tabs: whole parts of a page. panes: [text, () => nodes, icon?, count?]; a pane is built the first time it is opened. .show(i) opens one
export const tabs = (panes, label, { start = 0, onShow } = {}) => {
  panes = panes.filter(Boolean);
  const box = h('div', { class: 'pane' }), made = [];
  const bar = h('div', { class: 'tabs', role: 'tablist', 'aria-label': label }, panes.map(([t, , ic, n], i) => h('button', { type: 'button', role: 'tab', 'aria-selected': 'false', tabindex: '-1', onclick: () => show(i) }, ic && icon(ic, 15), t, n != null && h('em', null, num(n)))));
  const show = (i) => { [...bar.children].forEach((b, n) => { b.setAttribute('aria-selected', String(n === i)); b.tabIndex = n === i ? 0 : -1; }); made[i] ||= h('div', { class: 'stack-y' }, panes[i][1]()); fill(box, made[i]); onShow?.(i); };
  bar.addEventListener('keydown', (e) => { const all = [...bar.children], i = all.indexOf(document.activeElement), to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null; if (to != null && i >= 0) { e.preventDefault(); const n = (to + all.length) % all.length; show(n); all[n].focus(); } });
  show(start);
  const el = h('div', { class: 'stack-y tabbed' }, bar, box); el.show = show;
  return el;
};
export const steps = (names, at = 0) => h('ol', { class: 'steps' }, names.map((t, i) => h('li', { ...(i === at ? { 'aria-current': 'step' } : {}), class: i < at ? 'past' : '' }, h('b', null, i < at ? icon('check', 12) : i + 1), t)));

// ---- dialogs ----
// modal: a dialog over the page. Returns { dlg, close, show, head }; closing resolves show() with what close() was given (null for Escape).
export const modal = (title, cls = '') => {
  let settle; const done = new Promise((ok) => { settle = ok; }), from = document.activeElement;
  const close = (v = null) => { if (dlg.open) dlg.close(); dlg.remove(); if (from?.isConnected) from.focus?.({ preventScroll: true }); settle(v); };
  const dlg = h('dialog', { class: 'dlg ' + cls, 'aria-label': title });
  let down = null;
  dlg.addEventListener('cancel', (e) => { if (e.target !== dlg) return; e.preventDefault(); close(null); });
  dlg.addEventListener('pointerdown', (e) => { down = e.target; });
  dlg.addEventListener('click', (e) => { if (e.target === dlg && down === dlg) close(null); });   // a press on the dark part around it
  const show = (...kids) => { dlg.append(...kids.flat().filter(Boolean)); document.body.append(dlg); dlg.showModal();
    if (/small/.test(cls) && !dlg.querySelector('[autofocus]')) dlg.querySelector('input:not([type=radio], [type=checkbox], [type=file]), textarea')?.focus();   // a small dialog starts in its first box, not on Close
    return done; };
  return { dlg, close, show, head: h('header', null, h('h2', null, title), iconButton('Close', 'close', () => close(null))) };
};
// ask: a dialog with one box to type in. check(value) returns what is wrong, or ''. Resolves to the value, or null.
// Used for an invitation, and for the "type it again to be sure" before something final.
export const ask = ({ title, text, label, placeholder = '', hint, type = 'text', value = '', icon: ic, go = 'OK', kind = 'pri', check = () => '' }) => {
  const m = modal(title, 'small'), box = h('input', { type, placeholder, autocomplete: 'off', spellcheck: 'false', autofocus: '' }); box.value = value;
  const f = field(label, box, { hint, icon: ic || (type === 'email' ? 'mail' : '') }), ok = button(go, kind, () => { const v = box.value.trim(), wrong = check(v); if (wrong) return void f.error(wrong); m.close(v); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
  return m.show(m.head, [text].flat().filter(Boolean).map((t) => (typeof t === 'string' ? h('p', { class: 'muted' }, t) : t)), f, h('footer', null, h('span', { class: 'grow' }), button('Cancel', 'quiet', () => m.close(null)), ok));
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
export const drawer = (title, cls = '') => modal(title, 'drawer ' + cls);
// facts: a list of label and value. rows: [label, value or node]; a row with no value is left out.
export const facts = (rows) => h('dl', { class: 'facts' }, rows.filter((r) => r && r[1] != null && r[1] !== '').flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]));

// ---- whole pages and long lists ----
// detail({ head, main, side }): a page about one thing. On a phone the side goes under the main part.
export const detail = ({ head, main, side }) => h('div', { class: 'stack-y' }, head && h('div', { class: 'detail-head' }, [head].flat()), h('div', { class: 'detail' }, h('div', { class: 'stack-y' }, [main].flat()), h('aside', { class: 'stack-y' }, [side].flat())));
// rowList([{ icon, title, text, end: node, go }]): things in a card, one a line
export const rowList = (list) => h('div', { class: 'card row-list' }, list.map((x) => h(x.go ? 'button' : 'div', { class: 'rl', ...(x.go ? { type: 'button', onclick: x.go } : {}) }, x.face || (x.icon && h('span', { class: 'rl-ic' }, icon(x.icon, 17))), h('span', { class: 'rl-main' }, h('b', null, x.title), x.text && h('small', null, x.text)), x.end && h('span', { class: 'rl-end' }, x.end), x.go && icon('right', 15))));
// timeline([{ at, icon, title, text, tone, go }]): what happened, newest first, with a heading for each day. tone: '' | good | warm | bad
export const timeline = (list, { none = 'Nothing has happened yet.' } = {}) => {
  if (!list.length) return h('p', { class: 'muted' }, none);
  const el = h('ol', { class: 'timeline' }); let last = '';
  for (const x of list) {
    const d = x.at ? day(new Date(x.at).toISOString()) : '';
    if (d !== last) { last = d; if (d) el.append(h('li', { class: 'tl-day' }, d === day(new Date().toISOString()) ? 'Today' : d)); }
    el.append(h('li', { class: 'tl-item ' + (x.tone || '') }, h('i', null, icon(x.icon || 'activity', 14)), h('div', null, x.go ? h('button', { type: 'button', class: 'link', onclick: x.go }, x.title) : h('b', null, x.title), x.text && h('span', null, x.text)), x.at && h('time', { datetime: x.at, title: when(x.at) }, new Date(x.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))));
  }
  return el;
};
// kanban({ columns: [[id, name, tone?]], cards: [{ id, col }], card: (c) => node, onMove: (id, col, before) => {}, onAdd: (col) => {} }):
// cards in columns, moved by dragging or with Alt and the arrows. `before` is the id of the card it now stands above, or null for the end.
export function kanban({ columns, cards, card: draw, onMove, onAdd }) {
  let list = [...cards], held = null;
  const box = h('div', { class: 'kanban' });
  const move = (id, col, before) => { const c = list.find((x) => x.id === id); if (!c) return; list = list.filter((x) => x !== c); c.col = col; const i = before ? list.findIndex((x) => x.id === before) : -1; if (i < 0) list.push(c); else list.splice(i, 0, c); paint(); box.querySelector(`[data-card="${CSS.escape(String(id))}"]`)?.focus(); onMove?.(id, col, before || null, list); };
  function paint() {
    fill(box, columns.map(([col, name, tone]) => {
      const mine = list.filter((x) => x.col === col), stack = h('div', { class: 'kb-stack' }), drop = h('div', { class: 'kb-drop' });
      const at = (y) => [...stack.querySelectorAll('.kb-card:not(.held)')].find((el) => { const r = el.getBoundingClientRect(); return y < r.top + r.height / 2; });
      const el = h('section', { class: 'kb-col', 'aria-label': name }, h('header', null, h('i', { class: 'kb-dot ' + (tone || '') }), h('b', null, name), h('em', null, String(mine.length)), h('span', { class: 'grow' }), onAdd && iconButton(`Add to ${name}`, 'plus', () => onAdd(col), 'quiet sm')), stack);
      stack.append(...mine.map((c) => {
        const k = h('article', { class: 'kb-card', draggable: 'true', tabindex: '0', 'data-card': c.id }, draw(c));
        k.addEventListener('dragstart', (e) => { held = c.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(c.id)); setTimeout(() => k.classList.add('held')); });
        k.addEventListener('dragend', () => { held = null; paint(); });
        k.addEventListener('keydown', (e) => {
          if (!e.altKey || e.target !== k) return; const ci = columns.findIndex((x) => x[0] === col), i = mine.indexOf(c);
          if (e.key === 'ArrowLeft' && ci > 0) { e.preventDefault(); move(c.id, columns[ci - 1][0]); } else if (e.key === 'ArrowRight' && ci < columns.length - 1) { e.preventDefault(); move(c.id, columns[ci + 1][0]); }
          else if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); move(c.id, col, mine[i - 1].id); } else if (e.key === 'ArrowDown' && i < mine.length - 1) { e.preventDefault(); move(c.id, col, mine[i + 2]?.id); }
        });
        return k;
      }));
      if (!mine.length) stack.append(h('p', { class: 'kb-none' }, 'No cards here.'));
      el.addEventListener('dragover', (e) => { if (held == null) return; e.preventDefault(); const b = at(e.clientY); b ? b.before(drop) : stack.append(drop); el.classList.add('over'); });
      el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) { drop.remove(); el.classList.remove('over'); } });
      el.addEventListener('drop', (e) => { if (held == null) return; e.preventDefault(); const id = held, b = at(e.clientY); held = null; move(id, col, b?.dataset.card); });
      return el;
    }));
  }
  paint(); box.setCards = (next) => { list = [...next]; paint(); };
  return box;
}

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
  const box = h('div', { class: 'stack-y' }), show = (n) => fill(box, draw(Number(n)));
  show(start);
  return { toggle: seg(RANGES.slice(0, 3), start, show, 'How many days to show'), box };
};
export const last = (list, n) => (list || []).slice(-n);

// ---- dark and light ----
// The choice is kept on this computer. Without one the console follows the computer's own setting (js/theme.js sets it before the page is drawn).
export const theme = {
  get: () => document.documentElement.dataset.theme || 'light',
  set: (v) => { document.documentElement.dataset.theme = v; try { localStorage.setItem('fmw-admin-theme', v); } catch { /* this visit only */ } },
  toggle: () => { theme.set(theme.get() === 'dark' ? 'light' : 'dark'); return theme.get(); },
};
