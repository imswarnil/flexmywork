// Drag to reorder, for the web. A list is marked with `sortList`, each row in it with `sortRow`, and
// the grip inside a row calls `startDrag` on pointer down and `keyMove` on key down. Rows can move
// between lists of the same group (the two columns of a resume). Works with a mouse, a finger and
// the keyboard: arrow up and down move a row one place, left and right move it to the other list.
import type { KeyboardEvent as ReactKey, PointerEvent as ReactPointer } from 'react';

/** `list` is the list the row ends in; `beforeId` is the row it now stands before, or null for the end. */
export type Move = (id: string, list: string, beforeId: string | null) => void;

export const sortList = (group: string, list: string) => ({ 'data-sort-list': list, 'data-sort-group': group });
export const sortRow = (group: string, id: string) => ({ 'data-sort-id': id, 'data-sort-group': group });

const rowsOf = (list: HTMLElement, group: string) => Array.from(list.querySelectorAll<HTMLElement>(`[data-sort-id][data-sort-group="${group}"]`)).filter((r) => r.closest('[data-sort-list]') === list);
const listsOf = (root: ParentNode, group: string) => Array.from(root.querySelectorAll<HTMLElement>(`[data-sort-list][data-sort-group="${group}"]`));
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

export function startDrag(e: ReactPointer<HTMLElement>, group: string, onMove: Move) {
  if (e.button !== 0) return;
  const row = e.currentTarget.closest<HTMLElement>(`[data-sort-id][data-sort-group="${group}"]`);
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

  const move = (ev: PointerEvent) => {
    const dx = ev.clientX - startX, dy = ev.clientY - startY;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    if (!moved) { moved = true; row.classList.add('is-dragging'); document.body.classList.add('is-sorting'); document.body.appendChild(line); }
    row.style.transform = `translate(${dx / scale}px, ${dy / scale}px)`;
    // The list under the pointer, or the nearest one sideways.
    let list = home, best = Infinity;
    for (const l of listsOf(root, group)) {
      const b = l.getBoundingClientRect();
      const d = ev.clientX < b.left ? b.left - ev.clientX : ev.clientX > b.right ? ev.clientX - b.right : 0;
      if (d < best) { best = d; list = l; }
    }
    const box = list.getBoundingClientRect();
    const rows = rowsOf(list, group).filter((r) => r !== row);
    let before: HTMLElement | null = null;
    for (const r of rows) { const b = r.getBoundingClientRect(); if (ev.clientY < b.top + b.height / 2) { before = r; break; } }
    const last = rows[rows.length - 1];
    const y = before ? before.getBoundingClientRect().top - 3 : last ? last.getBoundingClientRect().bottom + 2 : box.top + 4;
    line.style.cssText = `left:${box.left}px;width:${box.width}px;top:${y}px`;
    target = { list: list.dataset.sortList ?? '', beforeId: before?.dataset.sortId ?? null };
    // Near the top or bottom of a scrolling panel, scroll it.
    const scroller = list.closest<HTMLElement>('[data-sort-scroll]');
    if (scroller) {
      const s = scroller.getBoundingClientRect();
      if (ev.clientY < s.top + 36) scroller.scrollTop -= 14;
      else if (ev.clientY > s.bottom - 36) scroller.scrollTop += 14;
    }
  };
  const end = (drop: boolean) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', key);
    row.classList.remove('is-dragging');
    row.style.transform = '';
    document.body.classList.remove('is-sorting');
    line.remove();
    if (!moved) return;
    // A drag ends with a click on whatever is under the pointer: swallow that one.
    const eat = (ev: MouseEvent) => { ev.stopPropagation(); ev.preventDefault(); };
    window.addEventListener('click', eat, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', eat, { capture: true }), 80);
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

export function keyMove(e: ReactKey<HTMLElement>, group: string, onMove: Move) {
  if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const row = e.currentTarget.closest<HTMLElement>(`[data-sort-id][data-sort-group="${group}"]`);
  const list = row?.closest<HTMLElement>('[data-sort-list]');
  if (!row || !list) return;
  e.preventDefault();
  e.stopPropagation();
  const root = rootOf(row);
  const id = row.dataset.sortId ?? '', here = list.dataset.sortList ?? '';
  const rows = rowsOf(list, group), at = rows.indexOf(row);
  let place = '';
  if (e.key === 'ArrowUp' && at > 0) { onMove(id, here, rows[at - 1].dataset.sortId ?? null); place = `Place ${at} of ${rows.length}.`; }
  else if (e.key === 'ArrowDown' && at < rows.length - 1) { onMove(id, here, rows[at + 2]?.dataset.sortId ?? null); place = `Place ${at + 2} of ${rows.length}.`; }
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const lists = listsOf(root, group), other = lists[lists.indexOf(list) + (e.key === 'ArrowRight' ? 1 : -1)];
    if (other) { onMove(id, other.dataset.sortList ?? '', null); place = 'Moved to the other column.'; }
  }
  if (!place) return;
  say(`Moved. ${place}`);
  // The row is drawn again in its new place: give the grip the focus back.
  const within = e.currentTarget.closest<HTMLElement>('[data-sort-root]');
  requestAnimationFrame(() => (within ?? document).querySelector<HTMLElement>(`[data-sort-id="${id}"][data-sort-group="${group}"] [data-sort-grip]`)?.focus());
}
