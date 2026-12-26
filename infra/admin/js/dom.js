// The ground everything else stands on: making an element, words and numbers, icons, and a panel that floats
// beside something (menus, lists, calendars). Import these from ui.js, not from here.
// Text that came from visitors or the API is always put on the page as text, never as markup.
import { ICONS } from './icons.js';

export const h = (tag, props, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (k === 'class') el.className = v || ''; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (v !== false && v != null) el.setAttribute(k, v); }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
};
/** fill(el, ...nodes): empty an element and put these in it. */
export const fill = (el, ...kids) => { el.textContent = ''; el.append(...kids.flat().filter((k) => k != null && k !== false)); return el; };

// ---- words and numbers ----
export const num = (n) => new Intl.NumberFormat('en').format(Math.round(n || 0));
export const short = (n) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n || 0);
export const money = (n, cur = 'USD') => n == null ? 'not known' : new Intl.NumberFormat('en', { style: 'currency', currency: cur }).format(n);
export const when = (t) => t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
export const day = (v) => { const t = new Date(String(v).slice(0, 10) + 'T00:00:00'); return v && !isNaN(t) ? t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date'; };
export const shortDay = (v) => { const t = new Date(String(v).slice(0, 10) + 'T00:00:00'); return isNaN(t) ? String(v) : t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
export const size = (b) => b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round((b || 0) / 1e3) + ' KB';
export const today = () => new Date().toISOString().slice(0, 10);
/** ago('2026-12-26T10:00Z'): "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", then the date. */
export const ago = (t) => {
  if (!t) return '';
  const s = (Date.now() - new Date(t).getTime()) / 1000;
  if (isNaN(s)) return ''; if (s < 45) return 'just now'; if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`; if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.floor(s / 86400); return d < 2 ? 'yesterday' : d < 14 ? `${d} days ago` : day(new Date(t).toISOString());
};
/** plural(3, 'person', 'people'): "3 people" */
export const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;

// ---- icons ----
const SVG = 'http://www.w3.org/2000/svg';
export const icon = (name, px = 16) => {
  const s = document.createElementNS(SVG, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: px, height: px, fill: 'none', stroke: 'currentColor', 'stroke-width': px >= 28 ? 1.5 : 1.85, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ic' })) s.setAttribute(k, v);
  s.innerHTML = ICONS[name] || ICONS.info;   // our own drawings, no words from anyone
  return s;
};
export const hasIcon = (name) => !!ICONS[name];

// ---- a panel that floats beside something ----
// float(anchor, panel, { side: 'start' | 'end', wide, onClose }): shows `panel` under `anchor` (above it when there is no
// room), over everything else, also inside a dialog. A press outside or Escape closes it. Returns { close, place }.
let open = [];
export function float(anchor, panel, { side = 'start', wide = false, onClose = () => {}, back = true } = {}) {
  const home = anchor.closest('dialog') || document.body;
  panel.classList.add('float'); panel.setAttribute('popover', 'manual');
  home.append(panel); panel.showPopover?.();
  const place = () => {
    const a = anchor.getBoundingClientRect(); if (wide) panel.style.minWidth = a.width + 'px';
    const w = panel.offsetWidth, t = panel.offsetHeight, under = innerHeight - a.bottom - 12, over = a.top - 12;
    const up = t > under && over > under;
    panel.style.maxHeight = Math.max(140, up ? over : under) + 'px';
    panel.style.top = (up ? Math.max(8, a.top - Math.min(t, over) - 6) : a.bottom + 6) + 'px';
    panel.style.left = Math.max(8, Math.min(innerWidth - w - 8, side === 'end' ? a.right - w : a.left)) + 'px';
  };
  const away = (e) => { if (!panel.contains(e.target) && !anchor.contains(e.target) && !open.slice(open.indexOf(me) + 1).some((x) => x.panel.contains(e.target))) close(false); };
  const keys = (e) => { if (e.key === 'Escape' && open.at(-1) === me) { e.preventDefault(); e.stopPropagation(); close(); } };
  const moved = (e) => { if (!panel.contains(e.target)) place(); };
  let shut = false;
  const close = (focus = back) => {
    if (shut) return; shut = true;
    open = open.filter((x) => x !== me); panel.remove();
    document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', keys, true); removeEventListener('scroll', moved, true); removeEventListener('resize', place);
    onClose(); if (focus) (anchor.matches('button, input, [tabindex]') ? anchor : anchor.querySelector('button, input'))?.focus();
  };
  const me = { panel, close, place };
  open.push(me); place();
  document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', keys, true); addEventListener('scroll', moved, true); addEventListener('resize', place);
  return me;
}
/** Close every floating panel: a page was left. */
export const unfloat = () => [...open].forEach((x) => x.close(false));
/** listKeys(panel, 'button'): Up, Down, Home, End and the first letter move through the choices of a list. */
export const listKeys = (panel, what = 'button:not(:disabled)') => panel.addEventListener('keydown', (e) => {
  const all = [...panel.querySelectorAll(what)].filter((x) => !x.hidden), i = all.indexOf(document.activeElement); if (!all.length) return;
  const go = (n) => { e.preventDefault(); all[(n + all.length) % all.length].focus(); };
  if (e.key === 'ArrowDown') go(i + 1); else if (e.key === 'ArrowUp') go(i < 0 ? all.length - 1 : i - 1);
  else if (e.target.tagName !== 'INPUT' && e.key === 'Home') go(0); else if (e.target.tagName !== 'INPUT' && e.key === 'End') go(all.length - 1);
});
