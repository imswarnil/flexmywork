// The pointer and the keyboard on the Documents page, in the browser. One set of listeners reads the
// marks the page puts on its parts:
//   data-key="d:<id>" or "f:<id>"   something that can be picked, opened and moved
//   data-into="<place>"             somewhere things can be dropped
//   data-canvas                     the empty space where a selection box can start; data-still, a part of it where not
// Moving is done with the pointer itself (not the browser's drag), so the page can say what is moving
// and scroll while it does. Files from the computer come through the browser's drop.
import { useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import type { View } from 'react-native';

import type { DeskEvents } from './desk';

const TOOLS = 'button, input, textarea, a, [role="button"], [role="checkbox"], [role="link"], [role="tab"], [role="menuitem"]';
const at = (t: EventTarget | null, what: string) => (t instanceof Element ? t.closest<HTMLElement>(what) : null);
/** The empty space around the files, where a click clears and a selection box starts. */
const onCanvas = (t: EventTarget | null) => !!at(t, '[data-canvas]') && !at(t, '[data-still], [data-place]');
/** True on a button or a box inside an item, which look after themselves. */
const onTool = (t: EventTarget | null) => { const tool = at(t, TOOLS); return !!tool && !tool.matches('[data-key]'); };
const scrollerOf = (el: HTMLElement | null): HTMLElement | null => { for (let n = el; n; n = n.parentElement) if (/(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1) return n; return null; };
const modalOpen = () => !!document.querySelector('[aria-modal="true"]');
const itemsIn = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[data-key]')];

/** Puts the keyboard on one item, and brings it into view. */
export function focusKey(key: string) {
  const el = document.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: 'nearest' });
}

export function useDesk(ref: RefObject<ComponentRef<typeof View> | null>, events: DeskEvents) {
  const now = useRef(events);
  useEffect(() => { now.current = events; });
  useEffect(() => {
    const root = ref.current as unknown as HTMLElement | null;
    if (!root) return;
    const off = new AbortController();
    const listen = <K extends keyof DocumentEventMap>(el: Document | HTMLElement, what: K, f: (e: DocumentEventMap[K]) => void, more?: AddEventListenerOptions) => el.addEventListener(what, f as EventListener, { ...more, signal: off.signal });
    let touch = false, held = false, quietUntil = 0, over: HTMLElement | null = null;
    const mark = (el: HTMLElement | null) => { if (el === over) return; over?.removeAttribute('data-over'); el?.setAttribute('data-over', ''); over = el; };

    // ---- Pressing: a click, a move, a selection box, or a finger held down ----
    let hold: ReturnType<typeof setTimeout> | undefined;
    listen(root, 'pointerdown', (e) => {
      touch = e.pointerType !== 'mouse';
      clearTimeout(hold); held = false;
      if (!now.current.on || onTool(e.target)) return;
      const item = at(e.target, '[data-key]');
      if (touch) { if (item) hold = setTimeout(() => { held = true; now.current.onHold(item.dataset.key!); }, 480); return; }
      if (e.button !== 0) return;
      if (item) lift(e, item.dataset.key!);
      else if (onCanvas(e.target)) box(e);
    });
    for (const what of ['pointerup', 'pointercancel', 'pointermove'] as const) listen(document, what, (e) => { if (held && what !== 'pointermove') { held = false; quietUntil = Date.now() + 80; } if (what !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 4) clearTimeout(hold); });

    /** Follows the pointer until it is let go. `start` runs once it has really moved; `end(false)` is Escape. */
    const follow = (down: PointerEvent, start: () => void, step: (x: number, y: number) => void, end: (kept: boolean) => void) => {
      const until = new AbortController(), scroller = scrollerOf(root.querySelector('[data-canvas]')), how = { signal: until.signal };
      let going = false, x = down.clientX, y = down.clientY, frame = 0;
      const tick = () => {
        // Near the top or the bottom the page scrolls along.
        if (scroller) { const r = scroller.getBoundingClientRect(), by = y < r.top + 48 ? y - r.top - 48 : y > r.bottom - 48 ? y - r.bottom + 48 : 0; if (by) { scroller.scrollTop += Math.max(-18, Math.min(18, by / 3)); step(x, y); } }
        frame = requestAnimationFrame(tick);
      };
      const stop = (kept: boolean) => {
        until.abort(); cancelAnimationFrame(frame);
        if (going) { quietUntil = Date.now() + 60; end(kept); }   // the click that ends a move is not a click
      };
      document.addEventListener('pointermove', (e) => {
        x = e.clientX; y = e.clientY;
        if (!going) { if (Math.hypot(x - down.clientX, y - down.clientY) < 6) return; going = true; start(); tick(); }
        e.preventDefault(); step(x, y);
      }, how);
      document.addEventListener('pointerup', () => stop(true), how);
      document.addEventListener('pointercancel', () => stop(false), how);
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && going) { e.preventDefault(); e.stopPropagation(); stop(false); } }, { ...how, capture: true });
      off.signal.addEventListener('abort', () => stop(false), how);
    };

    const lift = (down: PointerEvent, key: string) => {
      let keys: string[] = [], ghost: HTMLElement | null = null;
      follow(down, () => {
        const picked = now.current.selected;
        keys = picked.includes(key) ? picked : [key];
        if (!picked.includes(key)) now.current.onBox([key]);
        ghost = document.createElement('div');
        ghost.className = 'fmw-lift'; ghost.textContent = now.current.liftText(keys);
        document.body.append(ghost); root.setAttribute('data-lifting', '');
      }, (x, y) => {
        ghost!.style.transform = `translate(${x + 14}px, ${y + 12}px)`;
        const into = at(document.elementFromPoint(x, y), '[data-into]');
        mark(into && root.contains(into) && now.current.can(keys, into.dataset.into!) ? into : null);
      }, (kept) => {
        const into = over?.dataset.into;
        ghost?.remove(); root.removeAttribute('data-lifting'); mark(null);
        if (kept && into !== undefined) now.current.onMove(keys, into);
      });
    };

    const box = (down: PointerEvent) => {
      const scroller = scrollerOf(root.querySelector('[data-canvas]')), top = scroller?.scrollTop ?? 0, add = down.shiftKey || down.metaKey || down.ctrlKey;
      let frame: HTMLElement | null = null, had: string[] = [];
      follow(down, () => { had = add ? now.current.selected : []; frame = document.createElement('div'); frame.className = 'fmw-box'; document.body.append(frame); getSelection()?.removeAllRanges(); }, (x, y) => {
        const y0 = down.clientY - ((scroller?.scrollTop ?? 0) - top);
        const l = Math.min(down.clientX, x), r = Math.max(down.clientX, x), t = Math.min(y0, y), b = Math.max(y0, y);
        Object.assign(frame!.style, { left: `${l}px`, top: `${t}px`, width: `${r - l}px`, height: `${b - t}px` });
        const hit = itemsIn(root).filter((el) => { const q = el.getBoundingClientRect(); return q.left < r && q.right > l && q.top < b && q.bottom > t; }).map((el) => el.dataset.key!);
        now.current.onBox([...new Set([...had, ...hit])]);
      }, () => frame?.remove());
    };

    listen(root, 'click', (e) => {
      if (held || Date.now() < quietUntil) { e.preventDefault(); e.stopPropagation(); return; }
      if (!now.current.on || onTool(e.target)) return;
      const item = at(e.target, '[data-key]');
      if (item) now.current.onClick(item.dataset.key!, { flip: e.metaKey || e.ctrlKey, span: e.shiftKey, touch });
      else if (onCanvas(e.target)) now.current.onClear();
    }, { capture: true });
    listen(root, 'dblclick', (e) => { const item = at(e.target, '[data-key]'); if (item && now.current.on && !onTool(e.target) && !touch && item.dataset.key!.startsWith('d:')) now.current.onOpen(item.dataset.key!); });
    listen(root, 'contextmenu', (e) => {
      if (!now.current.on || at(e.target, 'input, textarea')) return;
      const item = at(e.target, '[data-key]');
      if (!item && !onCanvas(e.target)) return;
      e.preventDefault();
      if (touch) return;   // a held finger picks, it does not open a menu
      const r = item?.getBoundingClientRect();
      // From the keyboard there is no pointer: the menu opens on the item.
      const byKey = e.clientX === 0 && e.clientY === 0 && r;
      now.current.onMenu(item?.dataset.key ?? null, byKey ? { x: r.left + 24, y: r.top + 24, w: 0, h: 0 } : { x: e.clientX, y: e.clientY, w: 0, h: 0 });
    });

    // ---- Files from the computer, dropped anywhere on the window ----
    let depth = 0, last: string | null | undefined;
    const carries = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
    const hover = (into: string | null | undefined) => { if (into === last) return; last = into; now.current.onHover(into === undefined ? null : { into }); };
    const done = () => { depth = 0; mark(null); hover(undefined); };
    listen(document, 'dragenter', (e) => { if (carries(e)) depth++; });
    listen(document, 'dragleave', (e) => { if (carries(e) && --depth <= 0) done(); });
    listen(document, 'dragover', (e) => {
      if (!carries(e)) return;
      e.preventDefault();   // so a file let go beside the page does not open in its place
      const ok = now.current.on && !modalOpen();
      if (e.dataTransfer) e.dataTransfer.dropEffect = ok ? 'copy' : 'none';
      if (!ok) return;
      const into = at(e.target, '[data-into]');
      mark(into && root.contains(into) ? into : null);
      hover(over?.dataset.into ?? null);
    });
    listen(document, 'drop', (e) => {
      if (!carries(e)) return;
      e.preventDefault();
      const into = over?.dataset.into ?? null, ok = now.current.on && !modalOpen();
      done();
      if (!ok || !e.dataTransfer) return;
      const folders = [...e.dataTransfer.items].map((i) => (i.kind === 'file' ? i.webkitGetAsEntry?.() : null)).filter((x) => x?.isDirectory).map((x) => x!.name);
      now.current.onFiles([...e.dataTransfer.files].filter((f) => !folders.includes(f.name)), into, folders.length);
    });

    // ---- The keyboard ----
    listen(document, 'keydown', (e) => {
      const t = e.target as HTMLElement | null;
      if (!now.current.on || e.defaultPrevented || modalOpen() || !t || t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
      if (t !== document.body && !root.contains(t)) return;
      const cmd = e.metaKey || e.ctrlKey, inTool = onTool(t), item = at(t, '[data-key]');
      const say = (what: Parameters<DeskEvents['onKey']>[0]) => { e.preventDefault(); now.current.onKey(what); };
      if (cmd && e.key.toLowerCase() === 'a') return say('all');
      if (cmd && e.key.toLowerCase() === 'z' && !e.shiftKey) return say('undo');
      if (e.key === 'Escape') return say('escape');
      if (cmd || e.altKey) return;
      if (e.key === 'F2') return say('rename');
      if (e.key === 'Delete' || e.key === 'Backspace') return say('remove');
      if ((e.key === 'Enter' || e.key === ' ') && !inTool && (item || t === document.body)) return say('open');
      if (!/^(Arrow|Home$|End$)/.test(e.key) || (inTool && !item && at(t, '[role="tab"], [role="slider"]'))) return;
      const all = itemsIn(root);
      if (!all.length) return;
      e.preventDefault();
      const here = item ?? all.find((el) => el.dataset.key === now.current.selected.at(-1));
      let to: HTMLElement | undefined;
      if (e.key === 'End') to = all.at(-1);
      else if (!here || e.key === 'Home') to = all[0];
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') to = all[all.indexOf(here) + (e.key === 'ArrowLeft' ? -1 : 1)];
      else {
        const a = here.getBoundingClientRect(), down = e.key === 'ArrowDown', mid = (a.left + a.right) / 2;
        const far = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return (down ? r.top - a.top : a.top - r.top) * 4 + Math.abs((r.left + r.right) / 2 - mid); };
        to = all.filter((el) => { const r = el.getBoundingClientRect(); return down ? r.top >= a.bottom - 4 : r.bottom <= a.top + 4; }).sort((p, q) => far(p) - far(q))[0];
      }
      if (!to) return;
      now.current.onStep(to.dataset.key!, e.shiftKey);
      requestAnimationFrame(() => focusKey(to.dataset.key!));
    });

    return () => { off.abort(); clearTimeout(hold); mark(null); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the listeners read the newest events from `now`
  }, []);
}
