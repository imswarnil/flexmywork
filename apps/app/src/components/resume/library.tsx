// "Add to the page": every kind of section and the smaller pieces that go inside one, as tiles. A tile
// is dragged onto the page, where a line shows the place it will land, or clicked, which puts it at
// the end. A section arrives filled with what the person has saved when there is any; where there is
// none it arrives with empty places that show an example in grey, and those never print.
import { useState } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { KINDS, KIND_GROUPS, SECTION_KINDS, bullet, item as newItem, linesAt, makeSection, placeSection, section, shapeOf, type Column, type Doc, type ListShape, type SectionKind, type Sel, type Source } from '@/data/resume-doc';

import { dragNew, type Drop } from './sortable';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
type Props = { doc: Doc; source: Source; change: Change; sel: Sel | null; select: (sel: Sel | null) => void; wantFocus: (id: string) => void; two: boolean };

/** A tiny drawing of what a tile adds: bars for text, boxes for tags and tiles. */
function Wire({ shape }: { shape: string }) {
  return <span className={`re-wf re-wf-${shape}`} aria-hidden><i /><i /><i /><i /><i /><i /></span>;
}
const wireOf = (kind: SectionKind) => (kind === 'divider' ? 'rule' : kind === 'spacer' ? 'space' : KINDS[kind].items ? 'items' : shapeOf({ kind }) ?? 'text');

type Part = { id: 'job' | 'project' | 'line' | 'tag' | 'tile' | 'link' | 'date'; name: string; says: string; icon: IconName; wire: string; accepts: string; onto?: boolean };
const PARTS: Part[] = [
  { id: 'job', name: 'Job', says: 'A title, a company, dates and lines', icon: 'briefcase', wire: 'items', accepts: 'job' },
  { id: 'project', name: 'Project', says: 'A name, your part, tools and a link', icon: 'folder', wire: 'items', accepts: 'project' },
  { id: 'line', name: 'Bullet', says: 'One line under a job or in a list', icon: 'list', wire: 'lines', accepts: 'line' },
  { id: 'tag', name: 'Tag', says: 'One skill, language or interest', icon: 'tag', wire: 'tags', accepts: 'tag' },
  { id: 'tile', name: 'Metric tile', says: 'A number you typed, and what it counts', icon: 'trending-up', wire: 'tiles', accepts: 'tile' },
  { id: 'link', name: 'Link row', says: 'A name and an address', icon: 'link', wire: 'links', accepts: 'link' },
  { id: 'date', name: 'Date range', says: 'Drop it on a job or a line', icon: 'calendar', wire: 'date', accepts: 'date', onto: true },
];

export function Library({ doc, source, change, sel, select, wantFocus, two }: Props) {
  const [hint, setHint] = useState('');
  const show = (id: string) => requestAnimationFrame(() => document.querySelector(`.re-stage [data-el="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }));

  const addSection = (kind: SectionKind, at: Drop | null) => {
    const s = makeSection(kind, source);
    const column = two ? (at && (at.list === 'main' || at.list === 'side') ? (at.list as Column) : s.column) : null;
    change((d) => placeSection(d, s, column, at?.beforeId ?? null));
    const first = s.items[0];
    select({ sec: s.id });
    if (!at) show(s.id);
    // Put the cursor in the first empty place, so typing can start at once.
    if (KINDS[kind].text && !s.text) wantFocus(`${s.id}:x`);
    else if (first && !first.title) wantFocus(`${first.id}:t`);
    else if (!first && s.bullets[0] && !s.bullets[0].text) wantFocus(shapeOf(s) === 'groups' || shapeOf(s) === 'facts' ? `${s.bullets[0].id}:l` : s.bullets[0].id);
    setHint('');
  };

  /** The first section on the page that can take this piece. */
  const home = (test: (kind: SectionKind, shape: ListShape | null) => boolean) => {
    const picked = sel ? doc.sections.find((s) => s.id === sel.sec) : undefined;
    if (picked && !picked.hidden && test(picked.kind, shapeOf(picked))) return picked;
    return doc.sections.find((s) => !s.hidden && test(s.kind, shapeOf(s)));
  };
  const addPart = (p: Part, at: Drop | null) => {
    setHint('');
    if (p.id === 'date') {
      const id = at?.onto ?? sel?.line ?? sel?.item;
      const sec = doc.sections.find((s) => s.items.some((i) => i.id === id) || s.bullets.some((b) => b.id === id) || s.items.some((i) => i.bullets.some((b) => b.id === id)));
      if (!id || !sec) { setHint('Drop the date range on a job, or on a line in a list.'); return; }
      const job = sec.items.find((i) => i.id === id);
      if (job) {
        wantFocus(`${id}:s`);
        change((d) => { const x = d.sections.find((y) => y.id === sec.id); if (x && x.style?.dates === false) x.style = { ...x.style, dates: true }; }, 'date');
        select({ sec: sec.id, item: id });
        return;
      }
      const inJob = sec.items.find((i) => i.bullets.some((b) => b.id === id));
      wantFocus(`${id}:d`);
      change((d) => { const b = linesAt(d, sec.id, inJob?.id)?.find((x) => x.id === id); if (b && b.date === undefined) b.date = ''; });
      select({ sec: sec.id, item: inJob?.id, line: id });
      return;
    }
    if (p.id === 'job' || p.id === 'project') {
      const one = newItem({ bullets: [bullet()] });
      const project = p.id === 'project';
      const fits = (k: SectionKind) => !!KINDS[k].items && (k === 'projects' || k === 'side' || k === 'opensource') === project;
      const target = at ? doc.sections.find((s) => s.id === at.list) : home(fits);
      wantFocus(`${one.id}:t`);
      if (target) { change((d) => { const x = d.sections.find((y) => y.id === target.id); if (!x) return; const to = at?.beforeId ? x.items.findIndex((i) => i.id === at.beforeId) : -1; x.items.splice(to < 0 ? x.items.length : to, 0, one); }); select({ sec: target.id, item: one.id }); }
      else { const s = section(project ? 'projects' : 'experience'); s.items = [one]; change((d) => placeSection(d, s, two ? s.column : null, null)); select({ sec: s.id, item: one.id }); }
      if (!at) show(one.id);
      return;
    }
    const b = bullet();
    const want: Record<'line' | 'tag' | 'tile' | 'link', { test: (k: SectionKind, sh: ListShape | null) => boolean; make: SectionKind; variant?: string }> = {
      line: { test: (_k, sh) => sh === 'lines', make: 'custom' },
      tag: { test: (_k, sh) => sh === 'tags' || sh === 'groups' || sh === 'bars' || sh === 'rows', make: 'skills' },
      tile: { test: (_k, sh) => sh === 'tiles', make: 'achievements' },
      link: { test: (_k, sh) => sh === 'links', make: 'links' },
    };
    const w = want[p.id];
    let sid = '', iid: string | null = null;
    if (at) { const [a, c] = at.list.split('|'); sid = a; iid = c || null; }
    else {
      // A bullet goes under the picked job, else under the first job of the picked section, else into the first list of lines.
      const picked = sel ? doc.sections.find((x) => x.id === sel.sec && !x.hidden) : undefined;
      const jobs = p.id === 'line' ? (picked?.items.some((i) => !i.hidden) ? picked : undefined) : undefined;
      const s = jobs ?? home(w.test) ?? (p.id === 'line' ? doc.sections.find((x) => !x.hidden && x.items.some((i) => !i.hidden)) : undefined);
      if (s) { sid = s.id; if (p.id === 'line' && shapeOf(s) !== 'lines') iid = (sel?.sec === s.id && sel.item) || s.items.find((i) => !i.hidden)?.id || null; }
    }
    const target = doc.sections.find((s) => s.id === sid);
    const shape = target && !iid ? shapeOf(target) : 'lines';
    wantFocus(shape === 'groups' || shape === 'facts' ? `${b.id}:l` : b.id);
    if (target) {
      change((d) => { const all = linesAt(d, sid, iid); if (!all) return; const to = at?.beforeId ? all.findIndex((x) => x.id === at.beforeId) : -1; all.splice(to < 0 ? all.length : to, 0, b); });
      select({ sec: sid, item: iid ?? undefined, line: b.id });
    } else {
      const s = section(w.make);
      s.bullets = [b];
      change((d) => placeSection(d, s, two ? s.column : null, null));
      select({ sec: s.id, line: b.id });
    }
    if (!at) show(b.id);
  };

  return (
    <div className="re-scroll re-library">
      <div className="re-block">
        <span className="re-label">Add to the page</span>
        <span className="re-note">Drag a tile onto the page, or click it to add it at the end. Grey examples are only there to show the shape: they never print.</span>
      </div>
      {KIND_GROUPS.map((g) => (
        <div className="re-block" key={g}>
          <span className="re-lib-group">{g}</span>
          <div className="re-lib-grid">
            {SECTION_KINDS.filter((k) => KINDS[k].group === g).map((k) => (
              <button type="button" key={k} className="re-lib" data-lib={k} title={KINDS[k].says} aria-label={`Add ${KINDS[k].title}. ${KINDS[k].says}.`}
                onPointerDown={(e) => dragNew(e, { accepts: 'section', label: KINDS[k].title, onDrop: (at) => addSection(k, at) })} onClick={() => addSection(k, null)}>
                <Wire shape={wireOf(k)} />
                <span className="re-lib-name"><Icon name={KINDS[k].icon as IconName} size={12} tone="soft" /><b>{KINDS[k].title}</b></span>
                <span className="re-lib-says">{KINDS[k].says}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="re-rule" />
      <div className="re-block">
        <span className="re-label">Pieces</span>
        <span className="re-note">Smaller parts that go inside a section.</span>
        <div className="re-lib-grid">
          {PARTS.map((p) => (
            <button type="button" key={p.id} className="re-lib is-part" data-lib={p.id} title={p.says} aria-label={`Add ${p.name}. ${p.says}.`}
              onPointerDown={(e) => dragNew(e, { accepts: p.accepts, onto: p.onto, label: p.name, onDrop: (at) => addPart(p, at) })} onClick={() => addPart(p, null)}>
              <Wire shape={p.wire} />
              <span className="re-lib-name"><Icon name={p.icon} size={12} tone="soft" /><b>{p.name}</b></span>
              <span className="re-lib-says">{p.says}</span>
            </button>
          ))}
        </div>
        {hint && <span className="re-note re-lib-hint" role="status">{hint}</span>}
      </div>
    </div>
  );
}
