// Everything a person types into or chooses from. Import these from ui.js, which lists them with how to call each.
// Each control has `.value`, and tells of a change with `input` and `change` events, like the browser's own.
import { h, icon, fill, num, day, float, listKeys } from './dom.js';

const tell = (box) => { box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true })); };
let ids = 0;

// ---- the browser's own boxes ----
export const input = (props) => h('input', { type: 'text', ...props });
export const area = (props, value = '') => { const t = h('textarea', props); t.value = value; return t; };
export const pick = (options, value, props) => { const el = h('select', props, options.map(([v, t]) => h('option', { value: v }, t))); el.value = value; return el; };
/** withIcon('mail', input({...})): the box with a small drawing in it. The box keeps its own .value; this is only the frame. */
export const withIcon = (name, el, after) => h('span', { class: 'in-ic' }, icon(name, 16), el, after);
/** grows(textarea): it gets taller as the text does, up to `max` pixels. */
export const grows = (t, max = 420) => { const fit = () => { t.style.height = 'auto'; t.style.height = Math.min(max, t.scrollHeight + 2) + 'px'; }; t.addEventListener('input', fit); requestAnimationFrame(fit); t.refit = fit; return t; };

// ---- a labelled control ----
// field(label, control, hint)   or   field(label, control, { hint, icon, optional, side })
// The element has .error(text): says what is wrong under the box, '' takes it away. Typing takes it away too.
export const field = (label, el, more) => {
  const o = more && typeof more === 'object' && !(more instanceof Node) && !Array.isArray(more) ? more : { hint: more };
  const own = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || ''), id = 'f' + (++ids);
  const small = o.hint ? h('small', { class: 'f-hint', id: id + 'h' }, o.hint) : null, bad = h('small', { class: 'f-bad', id: id + 'e', role: 'alert', hidden: '' });
  const head = h('span', { class: 'f-label' }, h('span', null, label), o.optional && h('i', null, 'optional'), o.side && h('span', { class: 'f-side' }, o.side));
  const box = h(own ? 'label' : 'div', { class: 'f', ...(own ? {} : { role: 'group' }) }, head, o.icon && own ? withIcon(o.icon, el) : el, small, bad);
  if (own && small) el.setAttribute('aria-describedby', id + 'h');
  box.error = (text = '') => { fill(bad, text && icon('warn', 13), text); bad.hidden = !text; box.classList.toggle('wrong', !!text); if (own) { text ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid'); el.setAttribute('aria-describedby', text ? id + 'e' : id + 'h'); if (text) el.focus(); } return !text; };
  box.addEventListener('input', () => { if (!bad.hidden) box.error(''); });
  return box;
};
// counter: how long the text is against a limit. { min, max } marks it when outside; { aim } only advises
export const counter = (el, { min = 0, max, aim } = {}, word = '') => {
  const out = h('span', { class: 'count' });
  const say = () => { const n = el.value.length, top = max || aim; out.textContent = top ? `${num(n)} of ${num(top)}` : num(n); out.classList.toggle('over', !!(n && ((max && n > max) || n < min)) || !!(aim && n > aim)); };
  el.addEventListener('input', say); say(); el.recount = say;
  return [h('span', null, word), out];
};

// ---- on or off ----
// toggle(on, run, label): run(on) may be async; while it runs the switch waits, and if it fails the switch goes back.
export const toggle = (on, run = () => {}, label = 'On or off') => {
  const b = h('button', { type: 'button', role: 'switch', class: 'switch', 'aria-checked': String(!!on), 'aria-label': label }, h('i'));
  Object.defineProperty(b, 'value', { get: () => b.getAttribute('aria-checked') === 'true', set: (v) => b.setAttribute('aria-checked', String(!!v)) });
  b.addEventListener('click', async () => { const want = !b.value; b.value = want; b.disabled = true; try { if (await run(want) === false) b.value = !want; } catch (e) { b.value = !want; const { fail } = await import('./ui.js'); fail(e); } b.disabled = false; });
  return b;
};
// toggleRow({ title, text, icon, on, run }): a switch with what it does written beside it
export const toggleRow = ({ title, text, icon: ic, on, run }) => { const s = toggle(on, run, title); const el = h('div', { class: 'toggle-row' }, ic && h('span', { class: 'tr-ic' }, icon(ic, 17)), h('div', null, h('b', null, title), text && h('span', null, text)), s); el.toggle = s; return el; };

// ---- choose one, or several, from a list ----
// select(options, value, { label, icon, search, placeholder, small, onPick, wide })   options: [value, words, icon?, hint?]
// `search` adds a box to type in; it is there by itself when there are more than 9 choices.
export function select(options, value, { label = 'Choose', icon: ic, search, placeholder = 'Choose', small = false, onPick = () => {}, wide = false, kind = '' } = {}) {
  let now = value, fl = null, opts = options;
  const box = h('span', { class: 'choice' + (wide ? ' wide' : '') }), btn = h('button', { type: 'button', class: 'choice-btn' + (small ? ' sm' : '') + (kind ? ' ' + kind : ''), 'aria-haspopup': 'listbox', 'aria-expanded': 'false' });
  const say = () => { const o = opts.find((x) => x[0] === now), name = o?.[2] || ic; fill(btn, name && icon(name, 15), h('span', { class: o ? '' : 'ph' }, o ? o[1] : placeholder), icon('fold', 14)); btn.setAttribute('aria-label', `${label}: ${o ? o[1] : 'none chosen'}. Press to change.`); box.dataset.v = now ?? ''; };
  const show = () => {
    if (fl) return fl.close();
    const list = h('div', { class: 'pick-list', role: 'listbox', 'aria-label': label }), q = (search ?? opts.length > 9) && h('input', { type: 'search', placeholder: 'Find', 'aria-label': 'Find in the list' });
    const none = h('p', { class: 'pick-none', hidden: '' }, 'Nothing by that name.');
    list.append(...opts.map(([v, words, name, hint]) => h('button', { type: 'button', role: 'option', 'aria-selected': String(v === now), 'data-v': v, 'data-words': `${words} ${hint || ''}`.toLowerCase(), onclick: () => { const was = now; now = v; say(); fl.close(); if (was !== v) { onPick(v); tell(box); } } }, name && icon(name, 16), h('span', null, words, hint && h('small', null, hint)), icon('check', 15))));
    if (q) q.addEventListener('input', () => { const w = q.value.trim().toLowerCase(); let n = 0; [...list.children].forEach((b) => { b.hidden = !b.dataset.words.includes(w); if (!b.hidden) n++; }); none.hidden = !!n; });
    if (q) q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); [...list.children].find((b) => !b.hidden)?.click(); } });
    const panel = h('div', { class: 'pick-pop' }, q && h('div', { class: 'pick-q' }, icon('search', 15), q), list, none);
    listKeys(panel); btn.setAttribute('aria-expanded', 'true');
    fl = float(btn, panel, { wide: true, onClose: () => { fl = null; btn.setAttribute('aria-expanded', 'false'); } });
    const at = list.querySelector('[aria-selected=true]'); at?.scrollIntoView({ block: 'nearest' }); (q || at || list.firstChild)?.focus({ preventScroll: true });
  };
  btn.addEventListener('click', show); btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && !fl) { e.preventDefault(); show(); } });
  box.append(btn); say();
  Object.defineProperty(box, 'value', { get: () => now, set: (v) => { now = v; say(); } });
  box.setOptions = (next) => { opts = next; say(); }; box.focus = () => btn.focus();
  return box;
}
// choice(options, value, { label, onPick, small }): select with an icon on every choice; the first is chosen when `value` is not one of them
export const choice = (options, value, o = {}) => select(options, options.some((x) => x[0] === value) ? value : options[0][0], { search: false, ...o });
// multi(options, [values], { label, icon, placeholder, onPick, all })   .value is a list. `all`: the words shown when none is chosen.
export function multi(options, values = [], { label = 'Choose', icon: ic, placeholder = 'Any', onPick = () => {}, small = false, search } = {}) {
  let now = [...values], fl = null;
  const box = h('span', { class: 'choice multi' }), btn = h('button', { type: 'button', class: 'choice-btn' + (small ? ' sm' : ''), 'aria-haspopup': 'listbox', 'aria-expanded': 'false' });
  const say = () => { const names = options.filter((o) => now.includes(o[0])).map((o) => o[1]); fill(btn, ic && icon(ic, 15), h('span', { class: names.length ? '' : 'ph' }, !names.length ? placeholder : names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ')), icon('fold', 14)); btn.setAttribute('aria-label', `${label}: ${names.join(', ') || placeholder}. Press to change.`); };
  const change = () => { say(); onPick([...now]); tell(box); };
  btn.addEventListener('click', () => {
    if (fl) return fl.close();
    const list = h('div', { class: 'pick-list', role: 'listbox', 'aria-label': label, 'aria-multiselectable': 'true' }), q = (search ?? options.length > 9) && h('input', { type: 'search', placeholder: 'Find', 'aria-label': 'Find in the list' });
    list.append(...options.map(([v, words, name, hint]) => { const b = h('button', { type: 'button', role: 'option', 'aria-selected': String(now.includes(v)), 'data-words': words.toLowerCase(), onclick: () => { now = now.includes(v) ? now.filter((x) => x !== v) : [...now, v]; b.setAttribute('aria-selected', String(now.includes(v))); change(); } }, h('i', { class: 'tickbox' }, icon('check', 12)), name && icon(name, 16), h('span', null, words, hint && h('small', null, hint))); return b; }));
    if (q) q.addEventListener('input', () => { const w = q.value.trim().toLowerCase(); [...list.children].forEach((b) => { b.hidden = !b.dataset.words.includes(w); }); });
    const panel = h('div', { class: 'pick-pop many' }, q && h('div', { class: 'pick-q' }, icon('search', 15), q), list, h('div', { class: 'pick-foot' }, h('button', { type: 'button', class: 'btn quiet sm', onclick: () => { now = []; [...list.children].forEach((b) => b.setAttribute('aria-selected', 'false')); change(); } }, 'Clear'), h('button', { type: 'button', class: 'btn sm', onclick: () => fl.close() }, 'Done')));
    listKeys(panel, '.pick-list button'); btn.setAttribute('aria-expanded', 'true');
    fl = float(btn, panel, { wide: true, onClose: () => { fl = null; btn.setAttribute('aria-expanded', 'false'); } });
    (q || list.firstChild)?.focus({ preventScroll: true });
  });
  box.append(btn); say();
  Object.defineProperty(box, 'value', { get: () => [...now], set: (v) => { now = [...(v || [])]; say(); } });
  return box;
}

// ---- words as tags ----
// tagInput([values], { placeholder, suggest: [words], max, length, onChange, label })   Enter or a comma adds one. .value is a list.
export function tagInput(values = [], { placeholder = 'Add a tag', suggest = [], max = 20, length = 24, onChange = () => {}, label = 'Tags' } = {}) {
  let now = [...values];
  const listId = 'tags' + (++ids), q = h('input', { type: 'text', placeholder, maxlength: length, 'aria-label': label, autocomplete: 'off', ...(suggest.length ? { list: listId } : {}) }), box = h('div', { class: 'tags-in' }), options = h('datalist', { id: listId });
  const draw = () => { fill(options, suggest.filter((x) => !now.includes(x)).map((x) => h('option', { value: x }))); fill(box, now.map((t) => h('span', { class: 'chip tag' }, t, h('button', { type: 'button', 'aria-label': `Take away ${t}`, onclick: () => { now = now.filter((x) => x !== t); draw(); changed(); q.focus(); } }, icon('close', 12)))), now.length < max && q, options); };
  const changed = () => { onChange([...now]); tell(box); };
  const add = () => { const t = q.value.trim().replace(/,+$/, '').replace(/\s+/g, ' '); if (!t) return; q.value = ''; if (!now.includes(t)) { now.push(t); draw(); changed(); q.focus(); } };
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } else if (e.key === 'Backspace' && !q.value && now.length) { now.pop(); draw(); changed(); q.focus(); } });
  q.addEventListener('change', (e) => { e.stopPropagation(); add(); }); q.addEventListener('input', (e) => { e.stopPropagation(); if (e.inputType === 'insertReplacementText' || !e.inputType) add(); });
  box.addEventListener('click', (e) => { if (e.target === box) q.focus(); });
  draw();
  Object.defineProperty(box, 'value', { get: () => { add(); return [...now]; }, set: (v) => { now = [...(v || [])]; draw(); } });
  return box;
}

// ---- a date, chosen from a calendar ----
// It stands where an <input type="date"> would: .value is 'YYYY-MM-DD'. Keys in the calendar: arrows move a day
// or a week, Page Up and Page Down a month, Home and End to the ends of the week, Enter chooses, Escape closes.
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateOf = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''); const d = m && new Date(+m[1], +m[2] - 1, +m[3]); return d && !isNaN(d) ? d : null; };
export function datePick({ value = '', name, label = 'Date', clear = false, placeholder = 'Choose a date' } = {}) {
  let now = dateOf(value) ? value : '', at = dateOf(now) || new Date(), fl = null, pop = null;
  const text = h('span'), box = h('span', { class: 'date' });
  const btn = h('button', { type: 'button', class: 'date-btn', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', ...(name ? { name } : {}) }, icon('calendar', 15), text);
  const say = () => { text.textContent = now ? day(now) : placeholder; text.className = now ? '' : 'ph'; btn.setAttribute('aria-label', `${label}: ${now ? day(now) : 'none chosen'}. Press to change.`); };
  const choose = (v) => { const was = now; now = v; say(); fl?.close(); if (was !== v) tell(box); };
  const move = (days, months = 0) => { const d = new Date(at); if (months) { const want = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(Math.min(want, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } d.setDate(d.getDate() + days); at = d; paintCal(true); };
  function paintCal(focus) {
    const first = new Date(at.getFullYear(), at.getMonth(), 1), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));   // weeks start on Monday
    const name = first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const grid = h('div', { class: 'date-grid', role: 'grid', 'aria-label': name }, ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => h('span', { class: 'date-wd', 'aria-hidden': 'true' }, d)));
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i); const v = iso(d);
      if (i >= 35 && d.getMonth() !== at.getMonth() && d.getDate() <= 7 && i % 7 === 0) break;   // no sixth row of only next month
      grid.append(h('button', { type: 'button', class: 'date-day' + (d.getMonth() !== at.getMonth() ? ' out' : '') + (v === iso(new Date()) ? ' today' : ''), tabindex: v === iso(at) ? '0' : '-1', 'aria-pressed': String(v === now), 'aria-label': d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), 'data-v': v, onclick: () => choose(v) }, String(d.getDate())));
    }
    fill(pop, h('div', { class: 'date-head' }, h('button', { type: 'button', class: 'btn quiet sm icon', 'aria-label': 'The month before', onclick: () => move(0, -1) }, icon('left', 15)),
      h('b', { 'aria-live': 'polite' }, name), h('button', { type: 'button', class: 'btn quiet sm icon', 'aria-label': 'The month after', onclick: () => move(0, 1) }, icon('right', 15))),
    grid, h('div', { class: 'date-foot' }, h('button', { type: 'button', class: 'btn quiet sm', onclick: () => choose(iso(new Date())) }, 'Today'), clear && now ? h('button', { type: 'button', class: 'btn quiet sm', onclick: () => choose('') }, 'No date') : h('span', { class: 'muted' }, 'Arrows move, Enter chooses')));
    if (focus) grid.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
  }
  const KEYS = { ArrowLeft: [-1], ArrowRight: [1], ArrowUp: [-7], ArrowDown: [7], PageUp: [0, -1], PageDown: [0, 1] };
  function open() {
    if (fl) return fl.close();
    at = dateOf(now) || new Date();
    pop = h('div', { class: 'date-pop', role: 'dialog', 'aria-label': 'Choose a date' }); paintCal(false);
    pop.addEventListener('keydown', (e) => {
      if (!e.target.classList.contains('date-day')) return;
      if (KEYS[e.key]) { e.preventDefault(); move(...KEYS[e.key]); }
      else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); const wd = (at.getDay() + 6) % 7; move(e.key === 'Home' ? -wd : 6 - wd); }
    });
    btn.setAttribute('aria-expanded', 'true');
    fl = float(btn, pop, { onClose: () => { fl = null; btn.setAttribute('aria-expanded', 'false'); } });
    pop.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
  }
  btn.addEventListener('click', open);
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' && !fl) { e.preventDefault(); open(); } });
  box.append(btn); say();
  Object.defineProperty(box, 'value', { get: () => now, set: (v) => { now = dateOf(v) ? v : ''; say(); } });
  box.focus = () => btn.focus();
  return box;
}

// ---- files ----
// fileDrop({ accept, multiple, title, text, icon, onFiles }): a place to drop, paste or choose files. onFiles([File]) gets them.
export function fileDrop({ accept = '', multiple = false, title = 'Drop a file here', text = 'or press to choose one', icon: ic = 'cloud', onFiles = () => {}, small = false } = {}) {
  const file = h('input', { type: 'file', hidden: '', accept, ...(multiple ? { multiple: '' } : {}) });
  const el = h('div', { class: 'drop' + (small ? ' sm' : ''), role: 'button', tabindex: '0', 'aria-label': `${title}. ${text}` }, h('span', { class: 'drop-ic' }, icon(ic, small ? 18 : 22)), h('b', null, title), h('span', null, text), file);
  const give = (list) => { const all = [...(list || [])]; if (all.length) onFiles(multiple ? all : all.slice(0, 1)); };
  let depth = 0;
  el.addEventListener('click', (e) => { if (e.target !== file) file.click(); }); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
  file.addEventListener('change', () => { give(file.files); file.value = ''; });
  el.addEventListener('dragenter', (e) => { e.preventDefault(); depth++; el.classList.add('dropping'); }); el.addEventListener('dragover', (e) => e.preventDefault());
  el.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; el.classList.remove('dropping'); } });
  el.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); depth = 0; el.classList.remove('dropping'); give(e.dataTransfer.files); });
  el.addEventListener('paste', (e) => give(e.clipboardData?.files));
  el.choose = () => file.click();
  return el;
}
// progress(share, words): a bar from 0 to 1. .set(share, words) moves it; .set(null) shows it working without a number.
export const progress = (share = 0, words = '') => {
  const bar = h('i'), text = h('span', null, words), el = h('div', { class: 'progress' }, h('div', { class: 'progress-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': words || 'Progress' }, bar), text);
  el.set = (v, w) => { el.classList.toggle('busy', v == null); if (v != null) { bar.style.width = Math.round(Math.min(1, Math.max(0, v)) * 100) + '%'; bar.parentNode.setAttribute('aria-valuenow', String(Math.round(v * 100))); } if (w != null) text.textContent = w; };
  el.set(share); return el;
};
