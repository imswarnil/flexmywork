// What every page that writes an email shares: the line in the inbox and the big heading, typed where they stand;
// how the email looks (its theme); and a real email drawn small, for a gallery.
//
//   const top = mailHead({ subject, preheader, heading }, onChange)   -> { top, head, get() -> the three, focus(), need() -> what is missing }
//   themePanel(theme, onChange, { fonts })                            -> nodes for a tab of the writer
//   mailThumb(async () => html)                                       -> a small picture of the finished email, read when it is on screen
import { h, icon, fill, toggleRow, select, field } from './ui.js';

export const THEME = { accent: '#ff5a1f', background: '#f6f4ee', width: 660, font: 'system', header: true, footer: true };
const FONTS = [['system', 'System'], ['arial', 'Arial'], ['georgia', 'Georgia'], ['verdana', 'Verdana'], ['trebuchet', 'Trebuchet'], ['tahoma', 'Tahoma'], ['times', 'Times'], ['courier', 'Courier']];
const ACCENTS = [['#ff5a1f', 'Orange'], ['#1fa59c', 'Teal'], ['#f2b705', 'Sun'], ['#14161b', 'Ink'], ['#3b6fd4', 'Blue'], ['#b3325c', 'Berry']], GROUNDS = [['#f6f4ee', 'Paper'], ['#ffffff', 'White'], ['#eef3f2', 'Mist'], ['#fff3e6', 'Peach'], ['#eceef3', 'Cool'], ['#14161b', 'Ink']];

// words typed where they stand, one line of them
const typed = (cls, label, value, max, onChange, next) => {
  const el = h('div', { class: cls, contenteditable: 'plaintext-only', role: 'textbox', 'aria-label': label, 'data-ph': label, spellcheck: 'true' }); el.textContent = value || '';
  el.addEventListener('input', () => { if (!el.textContent.trim()) el.textContent = ''; if (el.textContent.length > max) { el.textContent = el.textContent.slice(0, max); const s = getSelection(); s.selectAllChildren(el); s.collapseToEnd(); } onChange(); });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); next()?.focus(); } });
  return el;
};
export function mailHead(v, onChange, { heading: big = true, to = '', preheader: pre = true, headingHint = 'Big line at the top' } = {}) {
  let subject, preheader, heading; const count = h('span', { class: 'mi-n' });
  const drawn = () => { const n = subject.textContent.length; count.textContent = n ? `${n} of about 50` : ''; count.classList.toggle('over', n > 60); };
  const changed = () => { drawn(); onChange(); }, body = () => top.closest('.wr')?.querySelector('.wr-col [contenteditable]');
  subject = typed('mi-subject', 'Subject', v.subject, 150, changed, () => (pre ? preheader : big ? heading : body()));
  preheader = typed('mi-pre', 'Preview line: what they read beside the subject', v.preheader, 200, changed, () => (big ? heading : body()));
  heading = typed('mail-h1', headingHint, v.heading, 120, changed, body);
  const top = h('div', { class: 'mail-inbox' }, h('span', { class: 'mi-face', 'aria-hidden': 'true' }, h('span', { class: 'mark' }, h('i'), h('i'), h('i'))), h('div', null, h('div', { class: 'mi-from' }, h('b', null, 'Flexmywork'), h('span', null, to ? `to ${to}` : 'admin@flexmywork.com'), count), subject, pre && preheader));
  drawn();
  const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();
  return { top, head: big ? heading : null, focus: () => subject.focus(), get: () => ({ subject: text(subject), ...(pre ? { preheader: text(preheader) } : {}), ...(big ? { heading: text(heading) } : {}) }),
    set: (x) => { if (x.subject != null) subject.textContent = x.subject; if (x.preheader != null) preheader.textContent = x.preheader; if (x.heading != null) heading.textContent = x.heading; drawn(); },
    need: () => (text(subject).length < 3 ? 'Give the email a subject.' : '') };
}

const dots = (list, now, run, label) => {
  const own = h('input', { type: 'color', value: now, 'aria-label': `${label}: any colour` }), box = h('div', { class: 'swatches', role: 'group', 'aria-label': label });
  const draw = (v) => fill(box, list.map(([hex, name]) => { const b = h('button', { type: 'button', 'aria-label': name, 'data-tip': name, 'aria-pressed': String(hex === v), 'data-c': ['#14161b', '#3b6fd4', '#b3325c'].includes(hex) ? 'ink' : '', onclick: () => { own.value = hex; draw(hex); run(hex); } }, icon('check', 14)); b.style.setProperty('--dot', hex); return b; }), h('span', { class: 'own-dot', 'data-tip': 'Any colour' }, own));
  own.addEventListener('input', () => { box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false')); run(own.value); }); return draw(now);
};
/** The look of an email: colour, ground, width, font, and the lines above and below. onChange(theme) after each change. */
export function themePanel(start, onChange, { fonts } = {}) {
  const t = { ...THEME, ...start }, set = (k) => (v) => { t[k] = v; onChange({ ...t }); }, n = h('span', { class: 'f-side' }, t.width + ' px');
  const range = h('input', { type: 'range', min: 480, max: 720, step: 20, value: t.width, 'aria-label': 'Width of the email' }); range.addEventListener('input', () => { n.textContent = range.value + ' px'; set('width')(Number(range.value)); });
  return [field('Accent', dots(ACCENTS, t.accent, set('accent'), 'Accent'), 'Lines, bullets and accent blocks.'), field('Background', dots(GROUNDS, t.background, set('background'), 'Background'), 'Around the card.'),
    field('Width', range, { side: n }), field('Font', select((fonts || []).length ? fonts.map((f) => [f.id, f.name, 'font']) : FONTS.map(([id, name]) => [id, name, 'font']), t.font, { label: 'Font', wide: true, search: false, onPick: set('font') }), 'Only fonts that every mail app has.'),
    h('div', { class: 'stack-y' }, toggleRow({ title: 'Our name at the top', on: t.header, run: set('header') }), toggleRow({ title: 'Why they get it, and our address', text: 'The link to unsubscribe always stays.', on: t.footer, run: set('footer') }))];
}

// the finished emails of a gallery, drawn small. Each is asked for once it can be seen, three at a time.
const queue = []; let busy = 0;
const next = () => { while (busy < 3 && queue.length) { busy++; queue.shift()().finally(() => { busy--; next(); }); } };
export function mailThumb(read) {
  const box = h('div', { class: 'mail-thumb' }, h('i', { class: 'sk pic' }));
  const see = new IntersectionObserver((list) => { if (!list.some((x) => x.isIntersecting)) return; see.disconnect();
    queue.push(async () => { try { const html = await read(), f = h('iframe', { sandbox: '', tabindex: '-1', 'aria-hidden': 'true', title: 'Small preview' }); f.srcdoc = html.replace('</head>', '<style>html{overflow:hidden}</style></head>'); fill(box, f); new ResizeObserver(() => { f.style.transform = `scale(${box.clientWidth / 700})`; }).observe(box); } catch { fill(box, h('span', null, icon('mail', 26))); } }); next(); }, { rootMargin: '200px' });
  see.observe(box); return box;
}
