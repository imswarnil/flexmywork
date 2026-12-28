// The canvas: the person's real page (`public/p/`), as wide as the window lets it be, with what can be done to it drawn over it.
// Nothing here is part of the page. We reach into the frame from outside (it is our own file, on the same address), look where
// each section stands, and take every press before the page does: a published page never holds any of this. The page is drawn
// again by its own code after each change (use-page-frame.ts), and we look again when it has.
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as Key, type PointerEvent as Press } from 'react';

import './designer.css';
import { useTheme } from '@/hooks/use-theme';

import { PART_NAME, type SitePart } from '../site';
import { usePageFrame } from '../use-page-frame';
import type { CanvasProps } from './canvas';
import { gapsOf, nearest, type Box, type Gap, type Place, type Spot } from './moves';
import { placeName } from './tools';
import { FIELD_NAME, long, type Field } from './words';
import { TEXTS, writeOn } from './write-on';

const WIDE = 1200, BAR = 52;
const partOf = (id: string) => (id === 'certificates' ? 'education' : id) as SitePart;
/** The section, or the top, that something on the page belongs to. */
function placeOf(target: Element): Place | null {
  if (target.closest('.ws-hero')) return 'top';
  const sec = target.closest('.ws-sec') ?? target.closest('.ws-cell, .ws-row')?.querySelector('.ws-sec');
  return sec ? partOf(sec.id) : null;
}

export function Canvas(props: CanvasProps) {
  const { page, chat, device, side, phone, selected, onSelect, tools, canAdd, adding, onAdding, adder, writing, wordsBar, follow } = props;
  const theme = useTheme();
  const all = useRef<HTMLDivElement>(null), view = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0, /** The room at each side of a phone, where a bar may reach. */ side: 0 }), [spots, setSpots] = useState<Spot[]>([]), [words, setWords] = useState<Box | null>(null);
  const [over, setOver] = useState<Place | null>(null), [drop, setDrop] = useState<Gap | null>(null);
  const ready = usePageFrame(frame, page, chat, !!writing);
  const scale = device === 'desktop' && size.w > 0 && size.w < WIDE ? size.w / WIDE : 1;
  const now = useRef({ ...props, scale, spots, over });
  useLayoutEffect(() => { now.current = { ...props, scale, spots, over }; });
  const field = writing?.field ?? null;

  // ---- Where everything stands ----
  const measure = useCallback(() => {
    const doc = frame.current?.contentDocument;
    if (!doc) return;
    const { scale: s, writing: w } = now.current, all = new Map<Place, Box>();
    const boxOf = (el: Element): Box => { const r = el.getBoundingClientRect(); return { x: r.left * s, y: r.top * s, w: r.width * s, h: r.height * s }; };
    const top = doc.getElementById('top');
    if (top) all.set('top', boxOf(top));
    doc.querySelectorAll('.ws-sec').forEach((sec) => {
      const row = sec.closest('.ws-row'), id = partOf(sec.id), one = boxOf(row && !row.classList.contains('ws-row-two') ? row : sec.closest('.ws-cell') ?? sec), had = all.get(id);
      if (!had) { all.set(id, one); return; }
      const x = Math.min(had.x, one.x), y = Math.min(had.y, one.y);
      all.set(id, { x, y, w: Math.max(had.x + had.w, one.x + one.w) - x, h: Math.max(had.y + had.h, one.y + one.h) - y });
    });
    const next = [...all].map(([id, box]) => ({ id, box })), el = w ? doc.querySelector(TEXTS[w.field]) : null;
    setSpots((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    setWords(el ? boxOf(el) : null);
  }, []);
  /** Brings a section into view, if it is not. */
  const show = useCallback((part: Place) => {
    const doc = frame.current?.contentDocument, win = frame.current?.contentWindow, el = doc?.getElementById(part) ?? (part === 'education' ? doc?.getElementById('certificates') : null);
    if (!el || !win) return;
    const { top, bottom } = el.getBoundingClientRect();
    if (top < 70 || (top > win.innerHeight * 0.6 && bottom > win.innerHeight)) win.scrollTo({ top: win.scrollY + top - 110, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }, []);

  useEffect(() => {
    if (!view.current || !all.current) return;
    const watch = new ResizeObserver(() => { const a = all.current, v = view.current; if (a && v) setSize({ w: v.clientWidth, h: v.clientHeight, side: Math.max(0, (a.clientWidth - v.clientWidth) / 2) }); });
    watch.observe(view.current); watch.observe(all.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => { measure(); }, [measure, size, scale, field]);

  /** Where the words were pressed. */
  const at = useRef<{ x: number; y: number } | null>(null);

  // ---- Reaching into the frame, each time it has begun ----
  const wanted = useRef<Place | null>(null);
  useEffect(() => {
    const doc = frame.current?.contentDocument, win = frame.current?.contentWindow, on = doc?.getElementById('page');
    if (!ready || !doc || !win || !on) return;
    const css = doc.createElement('link');
    css.rel = 'stylesheet'; css.href = '/designer/canvas.css?v=1';
    doc.head.append(css);
    let due = 0;
    const later = () => { if (!due) due = win.requestAnimationFrame(() => { due = 0; measure(); }); };
    /** The page was drawn: nothing on it is reached with the keyboard (the sections are, from outside), and its words can be written on. */
    const drawn = () => {
      doc.querySelectorAll<HTMLElement>('#page a, #page button').forEach((el) => { el.tabIndex = -1; });
      Object.values(TEXTS).forEach((sel) => doc.querySelectorAll<HTMLElement>(sel).forEach((el) => { el.dataset.write = ''; }));
      if (wanted.current) { show(wanted.current); wanted.current = null; }
      later();
    };
    const inside = new MutationObserver(drawn), grown = new ResizeObserver(later);
    inside.observe(on, { childList: true }); grown.observe(on);
    const press = (e: MouseEvent) => {
      const target = e.target as Element, { writing: w, selected: was } = now.current;
      if (target.closest('[contenteditable]')) return;
      if (target.closest('.ws-nav ul a, .ws-me')) return;   // the page's own menu goes to the section
      e.preventDefault(); e.stopPropagation();
      if (w && w.text !== w.was) return;                    // Save or Cancel first
      if (w) now.current.onStop();
      const place = placeOf(target), el = target.closest<HTMLElement>('[data-write]'), f = el && (Object.keys(TEXTS) as Field[]).find((k) => el.matches(TEXTS[k]));
      now.current.onAdding(null);
      now.current.onSelect(place);
      // a finger that only wants the section does not bring the keyboard up: the second press writes
      if (f && ((e as PointerEvent).pointerType !== 'touch' || was === place)) { at.current = { x: e.clientX, y: e.clientY }; now.current.onBegin(f); } else if (place) show(place);
    };
    const move = (e: PointerEvent) => { const place = e.pointerType === 'touch' ? null : placeOf(e.target as Element); if (place !== now.current.over) setOver(place); };
    const out = () => setOver(null), key = (e: KeyboardEvent) => now.current.onKey(e), no = (e: Event) => e.preventDefault();
    doc.addEventListener('click', press, true); doc.addEventListener('pointermove', move); doc.documentElement.addEventListener('pointerleave', out);
    doc.addEventListener('keydown', key); doc.addEventListener('dragstart', no); win.addEventListener('scroll', later, { passive: true });
    drawn();
    return () => {
      inside.disconnect(); grown.disconnect(); css.remove();
      doc.removeEventListener('click', press, true); doc.removeEventListener('pointermove', move); doc.documentElement.removeEventListener('pointerleave', out);
      doc.removeEventListener('keydown', key); doc.removeEventListener('dragstart', no); win.removeEventListener('scroll', later);
    };
  }, [ready, measure, show]);
  useEffect(() => { if (follow) wanted.current = follow.part; }, [follow]);

  // ---- Writing on the page ----
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!doc || !field) return;
    const done = writeOn(doc, { field, label: FIELD_NAME[field], was: now.current.writing?.was ?? '', at: at.current, lines: long(field), onWrite: (text) => now.current.onWrite(text), onKeep: () => now.current.onKeep() });
    return () => { done?.(); };
  }, [field]);

  // ---- Dragging a section by its grip ----
  const pull = useRef<{ y: number; timer: number } | null>(null);
  const place = () => { const box = view.current?.getBoundingClientRect(); if (box && pull.current) setDrop(nearest(gapsOf(now.current.spots), pull.current.y - box.top)); };
  const lift = (e: Press<HTMLButtonElement>) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pull.current = { y: e.clientY, timer: window.setInterval(() => {
      const box = view.current?.getBoundingClientRect(), win = frame.current?.contentWindow;
      if (!box || !win || !pull.current) return;
      const y = pull.current.y - box.top, by = y < 70 ? y - 70 : y > box.height - 70 ? y - box.height + 70 : 0;
      if (by) { win.scrollBy({ top: by / 3, behavior: 'instant' }); measure(); place(); }
    }, 30) };
    place();
  };
  const drag = (e: Press) => { if (pull.current) { pull.current.y = e.clientY; place(); } };
  const land = (e: Press, part: SitePart) => {
    if (!pull.current) return;
    window.clearInterval(pull.current.timer); pull.current = null; setDrop(null);
    if (e.type === 'pointerup' && drop) props.onMove(part, drop.before);
  };
  const nudge = (e: Key, part: SitePart) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); props.onStep(part, e.key === 'ArrowUp' ? -1 : 1); } };

  // ---- What floats, kept inside the window ----
  const seen = (b: Box) => b.y < size.h - 24 && b.y + b.h > 24;
  const across = (b: Box, least: number): CSSProperties => { const full = size.w + size.side * 2 - 16, w = Math.min(full, Math.max(b.w - 16, least)), first = 8 - size.side; return { width: w, left: Math.min(first + full - w, Math.max(first, b.x + b.w / 2 - w / 2)) }; };
  const chosen = spots.find((s) => s.id === selected), gaps = gapsOf(spots), barAt = chosen ? Math.min(size.h - BAR - 8, Math.max(8, chosen.box.y - BAR - 8)) : 0;
  const addAt = adding && gaps.find((g) => g.before === adding.before);
  const gapOf = (g: Gap, i: number) => canAdd && g.y > 8 && g.y < size.h - 8 && !(chosen && tools && seen(chosen.box) && Math.abs(g.y - barAt - BAR / 2) < 46) && (
    <button key={`gap${i}`} type="button" className="dz-plus" data-open={adding?.before === g.before && adding ? '' : undefined} style={{ left: g.x + g.w / 2, top: g.y }} aria-label={g.before ? `Bring a section back, above ${PART_NAME[g.before]}` : 'Bring a section back, at the end'} aria-expanded={adding?.before === g.before && !!adding}
      onClick={() => onAdding(adding && adding.before === g.before ? null : { before: g.before })}><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 1.5v11M1.5 7h11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>
  );
  return (
    <div className="dz-canvas" ref={all} data-device={device} data-phone={phone ? '' : undefined} style={{ '--scale': scale, '--raised': theme.raised, '--ink': theme.text, '--soft': theme.textSecondary, '--line': theme.line, '--hover': theme.backgroundSelected, '--well': theme.sunken, '--float': theme.float } as CSSProperties}>
      <div className="dz-view" ref={view} data-dragging={drop ? '' : undefined}>
        <iframe ref={frame} src="/p/preview.html" title="Your page. Move through its sections with Tab, and press Enter to change one." tabIndex={-1} style={{ colorScheme: side }} />
        <div className="dz-over">
          {spots.map((s) => {
            const on = s.id === selected, room = s.box.x > 14 && s.box.x + s.box.w < size.w - 14 ? 10 : 0, from = Math.min(size.h, Math.max(0, s.box.y - room / 2)), to = Math.min(size.h, s.box.y + s.box.h), edge = { left: s.box.x - room, top: from, width: s.box.w + room * 2, height: Math.max(0, to - from) };   // the words of a section begin at its edge, so the line stands a little outside
            return (
              <Fragment key={s.id}>
                <button type="button" className="dz-spot" data-on={on ? '' : undefined} data-hover={over === s.id && !writing ? '' : undefined} style={edge} aria-pressed={on} aria-label={`${placeName(s.id)}. Press Enter to change it.`} onFocus={() => show(s.id)} onClick={() => { onSelect(on ? null : s.id); if (!on) show(s.id); }}>
                  {!on && <span className="dz-name">{placeName(s.id)}</span>}
                </button>
                {on && tools && !writing && seen(s.box) && (
                  <div className="dz-float" style={{ ...across(s.box, phone ? 0 : 780), top: barAt }} data-up={barAt > size.h * 0.55 ? '' : undefined}>
                    <div className="dz-bar" role="toolbar" aria-label={placeName(s.id)}>
                      {s.id !== 'top' && (
                        <button type="button" className="dz-grip" aria-label={`Move ${PART_NAME[s.id]}. Drag it, or use the arrow keys.`} title="Drag to move" onPointerDown={lift} onPointerMove={drag} onPointerUp={(e) => land(e, s.id as SitePart)} onPointerCancel={(e) => land(e, s.id as SitePart)} onKeyDown={(e) => nudge(e, s.id as SitePart)}>
                          <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true"><circle cx="2" cy="2" r="1.5" /><circle cx="8" cy="2" r="1.5" /><circle cx="2" cy="8" r="1.5" /><circle cx="8" cy="8" r="1.5" /><circle cx="2" cy="14" r="1.5" /><circle cx="8" cy="14" r="1.5" /></svg>
                        </button>
                      )}
                      {tools}
                    </div>
                  </div>
                )}
              </Fragment>
            );
          })}
          {!writing && !drop && gaps.map(gapOf)}
          {addAt && adder && <div className="dz-float dz-add" style={{ ...across({ x: addAt.x, w: addAt.w, y: 0, h: 0 }, 300), ...(addAt.y > size.h * 0.5 ? { bottom: size.h - addAt.y + 20 } : { top: addAt.y + 20 }) }}>{adder}</div>}
          {drop && selected && selected !== 'top' && <div className="dz-drop" style={{ left: drop.x, width: drop.w, top: drop.y }}><span>{PART_NAME[selected]}</span></div>}
          {writing && wordsBar && words && <div className="dz-float" style={{ ...across({ x: words.x, w: 640, y: 0, h: 0 }, 640), justifyContent: 'flex-start', ...(words.y + words.h + 90 > size.h ? { top: Math.max(8, words.y - 84) } : { top: Math.max(8, words.y + words.h + 16) }) }}>{wordsBar}</div>}
        </div>
      </div>
    </div>
  );
}
