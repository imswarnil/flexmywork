// What can be added, each as a small picture of itself: drawn with the person's own words when there are some,
// in the look the resume has now. Hover or focus shows it large; a press puts it where the list above says, a drag
// with the mouse or a finger puts it anywhere on the page.
import './add.css';

import { useDeferredValue, useMemo, useState } from 'react';

import { isEmpty, type Doc, type Source } from '@/data/resume-doc';
import { layoutOf } from '@/data/resume-layout';
import { WIDGETS, WIDGET_GROUPS, makeWidget, type Widget } from '@/data/resume-widgets';

import { rectOf, type Spot } from './parts';
import { SectionPicture } from './section-picture';
import { nameOf } from './sections-panel';
import { dragNew } from './sortable';
import { pictureOf } from './stand-ins';

/** `at` is a place on the page. `after` is the section to stand after, or null for the end. With neither it goes after the one in use. */
export type AddWidget = (w: Widget, at?: { list: string; beforeId: string | null }, after?: string | null) => void;

export function AddPanel({ doc, source, add, large = true }: { doc: Doc; source: Source; add: AddWidget; /** The large picture beside the panel. A phone has no room for it. */ large?: boolean }) {
  const shown = useDeferredValue(doc), [near, setNear] = useState<{ w: Widget; at: Spot } | null>(null), [q, setQ] = useState(''), [place, setPlace] = useState('here');
  const seen = doc.sections.filter((s) => !s.hidden), where = place === 'here' || place === 'top' || place === 'end' || seen.some((s) => s.id === place) ? place : 'here';
  const press = (w: Widget) => {
    setNear(null);
    if (where === 'here') add(w);
    else if (where === 'top') { const list = layoutOf(doc.design).two ? 'main' : 'all'; add(w, { list, beforeId: seen.find((s) => list === 'all' || s.column === 'main')?.id ?? null }); }
    else add(w, undefined, where === 'end' ? null : where);
  };
  // The pictures follow the look and the person's saved words, not every letter typed on the page.
  const design = shown.design, bare = useMemo<Doc>(() => ({ id: 'picture', name: '', updatedAt: 0, v: 3, design, header: { name: '', title: '', contact: [] }, sections: [] }), [design]);
  const pictures = useMemo(() => new Map(WIDGETS.map((w) => [w.id, pictureOf(w, bare, source)])), [bare, source]);
  const find = q.trim().toLowerCase(), all = WIDGETS.filter((w) => !find || `${w.name} ${w.says} ${w.group}`.toLowerCase().includes(find));
  const look = (w: Widget, el: Element) => { if (large) setNear({ w, at: rectOf(el) }); };
  return (
    <div className="ad" onPointerLeave={() => setNear(null)}>
      <input className="ed-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a section" aria-label="Find a section" />
      {large && <p className="ed-note">Drag one onto the page, or press it to put it here:</p>}
      <label className="ed-pick ad-place"><span>{large ? 'Place' : 'Put it'}</span>
        <select value={where} onChange={(e) => setPlace(e.target.value)}>
          <option value="here">{large ? 'After the section you are in' : 'After the section that is open'}</option><option value="top">At the top</option>
          {seen.map((s) => <option key={s.id} value={s.id}>After {nameOf(s)}</option>)}
          <option value="end">At the end</option>
        </select>
      </label>
      {WIDGET_GROUPS.map((g) => {
        const mine = all.filter((w) => w.group === g);
        return mine.length > 0 && (
          <section key={g} className="ad-group" aria-label={g}>
            <h3>{g}</h3>
            <div>
              {mine.map((w) => (
                <button type="button" key={w.id} aria-label={`Add ${w.name}. ${w.says}`} onClick={() => press(w)}
                  onPointerEnter={(e) => { if (e.pointerType === 'mouse') look(w, e.currentTarget); }} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) look(w, e.currentTarget); }} onBlur={() => setNear(null)}
                  onPointerDown={(e) => { if (large) dragNew(e, { accepts: 'section', label: w.name, onDrop: (at) => { if (at) add(w, at); } }); }}>
                  <span className="ad-paper"><SectionPicture doc={bare} sec={pictures.get(w.id)!.sec} wide={78} /></span><b>{w.name}</b>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {!all.length && <p className="ed-note">Nothing by that name. Your own section takes any heading.</p>}
      {near && <Large key={near.w.id} w={near.w} at={near.at} doc={bare} picture={pictures.get(near.w.id)!} empty={isEmpty(makeWidget(near.w, doc, source))} />}
    </div>
  );
}

function Large({ w, at, doc, picture, empty }: { w: Widget; at: Spot; doc: Doc; picture: ReturnType<typeof pictureOf>; empty: boolean }) {
  const panel = document.querySelector('.ed-panel')?.getBoundingClientRect(), space = w.group === 'Space';
  return (
    <div className="ad-large" role="status" style={{ left: (panel?.right ?? at.x + at.w) + 12, top: Math.max(68, Math.min(at.y - 30, window.innerHeight - 380)) }}>
      <span className="ad-paper"><SectionPicture doc={doc} sec={picture.sec} /></span>
      <b>{w.name}</b><span>{w.says}.</span>
      {!space && <small>{picture.yours && !empty ? 'Shown with what you saved. It starts with that.' : picture.yours ? 'Shown with what you saved. That is on the page already, so this one starts empty.' : 'Shown with made-up words. It starts empty.'}</small>}
    </div>
  );
}
