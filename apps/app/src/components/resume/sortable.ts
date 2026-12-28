// Drag to reorder, and drag something new onto the page, for the web. A list is marked with
// `sortList`, each row in it with `sortRow`, and the grip inside a row calls `startDrag` on pointer
// down and `keyMove` on key down. Rows can move between lists of the same group (the two columns of a
// resume, the lines of two jobs). A list whose rows wrap (tags, tiles) is marked `wrap`: there the
// place is shown with an upright line. `dragNew` is for a tile in the library: it follows the pointer
// and lands in any list that `accepts` it. Works with a mouse, a finger and the keyboard: arrow up
// and down move a row one place, left and right move it to the other list.
import './sortable.css';

import type { KeyboardEvent as ReactKey, PointerEvent as ReactPointer } from 'react';

/** `list` is the list the row ends in; `beforeId` is the row it now stands before, or null for the end. */
export type Move = (id: string, list: string, beforeId: string | null) => void;
/** Where something new was let go. `onto` is the row it was dropped on, for things that join a row. */
export type Drop = { list: string; group: string; beforeId: string | null; onto?: string };

export const sortList = (group: string, list: string, more?: { accepts?: string; wrap?: boolean; /** A list down a narrow panel: the row stays in its lane while it is carried. */ lane?: boolean }) => ({ 'data-sort-list': list, 'data-sort-group': group, 'data-accepts': more?.accepts, 'data-sort-flow': more?.wrap ? 'wrap' : undefined, 'data-sort-lane': more?.lane ? '' : undefined });
export const sortRow = (group: string, id: string) => ({ 'data-sort-id': id, 'data-sort-group': group });

const rowsOf = (list: HTMLElement, group: string) => Array.from(list.querySelectorAll<HTMLElement>(`[data-sort-id][data-sort-group="${group}"]`)).filter((r) => r.closest('[data-sort-list]') === list);
/** The lists of a group. The root may be the one list itself. */
const listsOf = (root: HTMLElement, group: string) => { const is = `[data-sort-list][data-sort-group="${group}"]`; return [...(root.matches(is) ? [root] : []), ...Array.from(root.querySelectorAll<HTMLElement>(is))]; };
const rootOf = (el: HTMLElement): HTMLElement => el.closest<HTMLElement>('[data-sort-root]') ?? document.body;

function say(text: string) {
  let live = document.getElementById('sort-live');
  if (!live) {
    live = document.createElement('div');
    live.id = 'sort-live';
    live.setAttribute('aria-live', 'polite');
    live.className = 'sort-live';
    document.body.appendChild(live);
  }
  live.textContent = text;
}

/** How far a point is from a box: 0 inside it. */
const away = (b: DOMRect, x: number, y: number) => Math.hypot(x < b.left ? b.left - x : x > b.right ? x - b.right : 0, y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0);

type Place = { list: HTMLElement; before: HTMLElement | null; line: string };
/** The list nearest the pointer, the row the thing would stand before, and where to draw the line. */
function locate(lists: HTMLElement[], x: number, y: number, skip?: HTMLElement): Place | null {
  let list: HTMLElement | null = null, best = Infinity;
  for (const l of lists) {
    if (skip && skip !== l && skip.contains(l)) continue;
    const d = away(l.getBoundingClientRect(), x, y);
    if (d < best) { best = d; list = l; }
  }
  if (!list) return null;
  const box = list.getBoundingClientRect();
  const rows = rowsOf(list, list.dataset.sortGroup ?? '').filter((r) => r !== skip);
  if (list.dataset.sortFlow === 'wrap') {
    // Rows that wrap: find the row of tags the pointer is level with, then the tag it is left of.
    let before: HTMLElement | null = null, edge: DOMRect | null = null, after = false;
    const boxes = rows.map((r) => r.getBoundingClientRect());
    let at = boxes.findIndex((b) => y < b.bottom);
    if (at < 0) at = boxes.length;
    else {
      const top = boxes[at].top;
      let i = at;
      while (i < boxes.length && Math.abs(boxes[i].top - top) < boxes[i].height / 2 && x > boxes[i].left + boxes[i].width / 2) i++;
      if (i < boxes.length && Math.abs(boxes[i].top - top) < boxes[i].height / 2) { before = rows[i]; edge = boxes[i]; }
      else { before = rows[i] ?? null; edge = boxes[i - 1] ?? boxes[at]; after = i > at; }
    }
    if (!edge) edge = boxes[boxes.length - 1] ?? null;
    if (at >= boxes.length) after = true;
    const line = edge ? `left:${after ? edge.right + 1 : edge.left - 4}px;top:${edge.top - 2}px;width:3px;height:${edge.height + 4}px` : `left:${box.left}px;top:${box.top}px;width:3px;height:${Math.max(16, box.height)}px`;
    return { list, before, line };
  }
  let before: HTMLElement | null = null;
  for (const r of rows) { const b = r.getBoundingClientRect(); if (y < b.top + b.height / 2) { before = r; break; } }
  const last = rows[rows.length - 1];
  const top = before ? before.getBoundingClientRect().top - 3 : last ? last.getBoundingClientRect().bottom + 2 : box.top + 4;
  return { list, before, line: `left:${box.left}px;width:${box.width}px;top:${top}px;height:3px` };
}

/** Near the top or bottom of a scrolling panel, scroll it, for as long as the pointer stays there. `after` places things again.
 *  `end` is how far `own` could scroll before the drag: the row being carried makes it longer, and must not lead it on. */
function nudger(after: () => void, own?: HTMLElement | null, end = Infinity) {
  let scroller: HTMLElement | null = null, y = 0, frame = 0;
  const step = () => {
    frame = 0;
    if (!scroller) return;
    const s = scroller.getBoundingClientRect(), near = y < s.top + 44 ? y - s.top - 44 : y > s.bottom - 44 ? y - s.bottom + 44 : 0, was = scroller.scrollTop;
    if (!near) return;
    const to = scroller.scrollTop + Math.sign(near) * Math.min(14, 2 + Math.abs(near) / 4);
    scroller.scrollTop = scroller === own ? Math.min(to, Math.max(end, 0)) : to;
    if (scroller.scrollTop === was) return;
    after();
    frame ||= requestAnimationFrame(step);
  };
  return { at: (el: HTMLElement | null, to: number) => { scroller = el; y = to; frame ||= requestAnimationFrame(step); }, stop: () => { scroller = null; cancelAnimationFrame(frame); } };
}
/** A drag ends with a click on whatever is under the pointer: swallow that one. */
function eatClick() {
  const eat = (ev: MouseEvent) => { ev.stopPropagation(); ev.preventDefault(); };
  window.addEventListener('click', eat, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 80);
}

/** `of` is the row, for a grip that is not drawn inside it. */
export function startDrag(e: ReactPointer<HTMLElement>, group: string, onMove: Move, of?: HTMLElement | null) {
  if (e.button !== 0) return;
  const row = of ?? e.currentTarget.closest<HTMLElement>(`[data-sort-id][data-sort-group="${group}"]`);
  const home = row?.closest<HTMLElement>('[data-sort-list]');
  if (!row || !home) return;
  e.preventDefault();
  const root = rootOf(row);
  const id = row.dataset.sortId ?? '';
  const startX = e.clientX, startY = e.clientY;
  const scale = row.offsetWidth ? row.getBoundingClientRect().width / row.offsetWidth || 1 : 1;
  const peers = rowsOf(home, group);
  const wasBefore = peers[peers.indexOf(row) + 1]?.dataset.sortId ?? null;
  const line = document.createElement('div');
  line.className = 'sort-line';
  let moved = false;
  let target: { list: string; beforeId: string | null } | null = null;
  // The row is carried by the pointer, so what the panel scrolls meanwhile is added to its way.
  const own = row.closest<HTMLElement>('[data-sort-scroll]'), from = own?.scrollTop ?? 0, furthest = own ? own.scrollHeight - own.clientHeight : 0;
  let x = startX, y = startY;

  const place = () => {
    row.style.transform = `translate(${home.dataset.sortLane === undefined ? (x - startX) / scale : 0}px, ${(y - startY + (own?.scrollTop ?? 0) - from) / scale}px)`;
    const at = locate(listsOf(root, group), x, y, row);
    if (!at) return;
    line.style.cssText = at.line;
    target = { list: at.list.dataset.sortList ?? '', beforeId: at.before?.dataset.sortId ?? null };
    scroll.at(at.list.closest<HTMLElement>('[data-sort-scroll]'), y);
  };
  const scroll = nudger(place, own, furthest);
  const move = (ev: PointerEvent) => {
    x = ev.clientX; y = ev.clientY;
    if (!moved && Math.hypot(x - startX, y - startY) < 4) return;
    if (!moved) { moved = true; row.classList.add('is-dragging'); document.body.classList.add('is-sorting'); document.body.appendChild(line); }
    place();
  };
  const end = (drop: boolean) => {
    scroll.stop();
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', key);
    row.classList.remove('is-dragging');
    row.style.transform = '';
    document.body.classList.remove('is-sorting');
    line.remove();
    if (!moved) return;
    eatClick();
    if (!drop || !target) return;
    if (target.list === (home.dataset.sortList ?? '') && target.beforeId === wasBefore) return;
    onMove(id, target.list, target.beforeId);
    say('Moved.');
  };
  const up = () => end(true);
  const cancel = () => end(false);
  const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') end(false); };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('keydown', key);
}

/** Drags something that is not on the page yet. It lands between the rows of the nearest list that
 *  accepts it (`accepts`), or, with `onto`, on the nearest row marked `data-onto` with that word.
 *  With `within`, the things that match it are lit up under the pointer, and only a list inside that one is a place to land.
 *  A finger drags it by moving sideways first: up and down still scrolls the panel (`touch-action: pan-y` in the CSS).
 *  `onDrop` gets null when it was let go over the page with no such place on it. */
export function dragNew(e: ReactPointer<HTMLElement>, opts: { accepts: string; label: string; onto?: boolean; within?: string; onDrop: (at: Drop | null) => void }) {
  if (e.button !== 0) return;
  const root = document.querySelector<HTMLElement>('[data-drop-root]');
  const stage = root?.closest<HTMLElement>('[data-sort-scroll]') ?? root;
  if (!root || !stage) return;
  const startX = e.clientX, startY = e.clientY;
  const line = document.createElement('div');
  line.className = 'sort-line';
  const ghost = document.createElement('div');
  ghost.className = 'sort-ghost';
  ghost.textContent = opts.label;
  let moved = false, over = false;
  let target: Drop | null = null;
  let lit: HTMLElement | null = null;
  const light = (el: HTMLElement | null) => { if (lit === el) return; lit?.classList.remove('is-target'); lit = el; lit?.classList.add('is-target'); };

  let last: PointerEvent | null = null;
  const scroll = nudger(() => { if (last) move(last); });
  const move = (ev: PointerEvent) => {
    last = ev;
    const dx = Math.abs(ev.clientX - startX), dy = Math.abs(ev.clientY - startY);
    if (!moved && (Math.hypot(dx, dy) < 5 || (ev.pointerType === 'touch' && dy > dx))) return;
    if (!moved) { moved = true; document.body.classList.add('is-sorting'); document.body.appendChild(ghost); document.body.appendChild(line); }
    ghost.style.transform = `translate(${ev.clientX + 12}px, ${ev.clientY + 10}px)`;
    const s = stage.getBoundingClientRect();
    over = ev.clientX >= s.left && ev.clientX <= s.right && ev.clientY >= s.top && ev.clientY <= s.bottom;
    target = null;
    line.style.display = 'none';
    if (!over) { scroll.stop(); light(null); ghost.classList.remove('is-over'); return; }
    ghost.classList.add('is-over');
    scroll.at(stage, ev.clientY);
    if (opts.onto) {
      let best: HTMLElement | null = null, d = Infinity;
      root.querySelectorAll<HTMLElement>(`[data-onto~="${opts.accepts}"]`).forEach((el) => { const n = away(el.getBoundingClientRect(), ev.clientX, ev.clientY); if (n < d) { d = n; best = el; } });
      light(best);
      const hit = best as HTMLElement | null;
      if (hit) target = { list: hit.closest<HTMLElement>('[data-sort-list]')?.dataset.sortList ?? '', group: '', beforeId: null, onto: hit.dataset.sortId ?? '' };
      return;
    }
    const lists = Array.from(root.querySelectorAll<HTMLElement>(`[data-sort-list][data-accepts~="${opts.accepts}"]`));
    const holder = opts.within ? Array.from(root.querySelectorAll<HTMLElement>(opts.within)).find((el) => away(el.getBoundingClientRect(), ev.clientX, ev.clientY) === 0) ?? null : null, inside = holder ? lists.filter((l) => holder.contains(l)) : [];
    const place = locate(inside.length ? inside : lists, ev.clientX, ev.clientY);
    if (opts.within) light(place?.list.closest<HTMLElement>(opts.within) ?? null);
    if (!place) return;
    line.style.cssText = place.line;
    target = { list: place.list.dataset.sortList ?? '', group: place.list.dataset.sortGroup ?? '', beforeId: place.before?.dataset.sortId ?? null };
  };
  const end = (drop: boolean) => {
    scroll.stop();
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', key);
    document.body.classList.remove('is-sorting');
    light(null);
    line.remove();
    ghost.remove();
    if (!moved) return;
    eatClick();
    if (!drop || !over) return;
    opts.onDrop(target);
    say('Added.');
  };
  const up = () => end(true);
  const cancel = () => end(false);
  const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape') end(false); };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('keydown', key);
}

/** `across` lets the left and right arrows move the row to the list beside its own (the two columns). */
export function keyMove(e: ReactKey<HTMLElement>, group: string, onMove: Move, across = true, of?: HTMLElement | null) {
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const row = of ?? e.currentTarget.closest<HTMLElement>(`[data-sort-id][data-sort-group="${group}"]`);
  const list = row?.closest<HTMLElement>('[data-sort-list]');
  if (!row || !list) return;
  e.preventDefault();
  e.stopPropagation();
  const root = rootOf(row);
  const id = row.dataset.sortId ?? '', here = list.dataset.sortList ?? '';
  const rows = rowsOf(list, group), at = rows.indexOf(row);
  const wrap = list.dataset.sortFlow === 'wrap';
  const back = e.key === 'ArrowUp' || (wrap && e.key === 'ArrowLeft'), on = e.key === 'ArrowDown' || (wrap && e.key === 'ArrowRight');
  let place = '';
  if (back && at > 0) { onMove(id, here, rows[at - 1].dataset.sortId ?? null); place = `Place ${at} of ${rows.length}.`; }
  else if (on && at < rows.length - 1) { onMove(id, here, rows[at + 2]?.dataset.sortId ?? null); place = `Place ${at + 2} of ${rows.length}.`; }
  else if (!wrap && across && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    const lists = listsOf(root, group), other = lists[lists.indexOf(list) + (e.key === 'ArrowRight' ? 1 : -1)];
    if (other) { onMove(id, other.dataset.sortList ?? '', null); place = 'Moved to the other column.'; }
  }
  if (!place) return;
  say(`Moved. ${place}`);
  // The row is drawn again in its new place: give the grip the focus back.
  const within = e.currentTarget.closest<HTMLElement>('[data-sort-root]');
  requestAnimationFrame(() => (within ?? document).querySelector<HTMLElement>(`[data-sort-id="${id}"][data-sort-group="${group}"] [data-sort-grip]`)?.focus());
}
