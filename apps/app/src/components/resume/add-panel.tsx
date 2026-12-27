// What can be added, each as a small picture of itself: drawn with the person's own words when there are some,
// in the look the resume has now. Hover or focus shows it large; a press, a tap or a drag puts it on the page.
import './add.css';

import { useDeferredValue, useMemo, useState } from 'react';

import { isEmpty, type Doc, type Source } from '@/data/resume-doc';
import { WIDGETS, WIDGET_GROUPS, makeWidget, type Widget } from '@/data/resume-widgets';

import { rectOf, type Spot } from './parts';
import { SectionPicture } from './section-picture';
import { dragNew } from './sortable';
import { pictureOf } from './stand-ins';

export type AddWidget = (w: Widget, at?: { list: string; beforeId: string | null }) => void;

export function AddPanel({ doc, source, add, large = true }: { doc: Doc; source: Source; add: AddWidget; /** The large picture beside the panel. A phone has no room for it. */ large?: boolean }) {
  const shown = useDeferredValue(doc), [near, setNear] = useState<{ w: Widget; at: Spot } | null>(null), [q, setQ] = useState('');
  // The pictures follow the look and the person's saved words, not every letter typed on the page.
  const design = shown.design, bare = useMemo<Doc>(() => ({ id: 'picture', name: '', updatedAt: 0, v: 3, design, header: { name: '', title: '', contact: [] }, sections: [] }), [design]);
  const pictures = useMemo(() => new Map(WIDGETS.map((w) => [w.id, pictureOf(w, bare, source)])), [bare, source]);
  const find = q.trim().toLowerCase(), all = WIDGETS.filter((w) => !find || `${w.name} ${w.says} ${w.group}`.toLowerCase().includes(find));
  const look = (w: Widget, el: Element) => { if (large) setNear({ w, at: rectOf(el) }); };
  return (
    <div className="ad" onPointerLeave={() => setNear(null)}>
      <input className="ed-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a section" aria-label="Find a section" />
      <p className="ed-note">{large ? 'Press one to add it after the section you are in, or drag it onto the page.' : 'Press one to add it.'}</p>
      {WIDGET_GROUPS.map((g) => {
        const mine = all.filter((w) => w.group === g);
        return mine.length > 0 && (
          <section key={g} className="ad-group" aria-label={g}>
            <h3>{g}</h3>
            <div>
              {mine.map((w) => (
                <button type="button" key={w.id} aria-label={`Add ${w.name}. ${w.says}`} onClick={() => { setNear(null); add(w); }}
                  onPointerEnter={(e) => { if (e.pointerType === 'mouse') look(w, e.currentTarget); }} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) look(w, e.currentTarget); }} onBlur={() => setNear(null)}
                  onPointerDown={(e) => { if (large && e.pointerType === 'mouse') dragNew(e, { accepts: 'section', label: w.name, onDrop: (at) => { if (at) add(w, at); } }); }}>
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
