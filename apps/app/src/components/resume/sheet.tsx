// The resume page itself, for the web: drawn at its true size (A4 or Letter) with real text, so what
// is on screen is what prints. With `edit` the text can be typed into where it stands, sections,
// jobs and lines can be dragged, and lines that came from the log show the day they were logged.
// Without it the page is only text: that is what is printed and what the small previews show.
//
// Pages: nothing here is cut in half by a page end. After each draw, `paginate` pushes any heading,
// job or line that would cross the end of a page to the top of the next one, and makes the sheet a
// whole number of pages tall. The printed copy is laid out the same way, so the two agree.
import './resume.css';

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { initials } from '@/components/ui';
import { PAPERS, bullet, contactKind, fontsOf, hasBullets, hasItems, hasText, isEmpty, item as newItem, moveIn, moveSection, showDate, stepSection, themeOf, toYm, traceDay, type Bullet, type Column, type Design, type Doc, type Item, type Sec } from '@/data/resume-doc';

import { keyMove, sortList, sortRow, startDrag, type Move } from './sortable';

export type SheetEdit = {
  change: (fn: (doc: Doc) => void, key?: string) => void;
  selected: string | null;
  select: (id: string | null) => void;
  /** Opens the log picker for one job or project. */
  pull: (sectionId: string, itemId: string) => void;
};

const MM = 96 / 25.4;
const INK = '#14161a';

/** Pushes whatever would cross a page end onto the next page. Answers how many pages the sheet now has. */
export function paginate(root: HTMLElement, pageMm: number, marginMm: number): number {
  const H = pageMm * MM, margin = marginMm * MM;
  root.style.height = '';
  root.querySelectorAll<HTMLElement>('[data-pushed]').forEach((el) => { el.style.marginTop = ''; el.removeAttribute('data-pushed'); });
  const box = root.getBoundingClientRect();
  const scale = root.offsetWidth ? box.width / root.offsetWidth || 1 : 1;
  const top = (el: Element) => (el.getBoundingClientRect().top - root.getBoundingClientRect().top) / scale;
  const bottom = (el: Element) => (el.getBoundingClientRect().bottom - root.getBoundingClientRect().top) / scale;
  let lowest = 0;
  root.querySelectorAll<HTMLElement>('[data-flow]').forEach((flow) => {
    const blocks = Array.from(flow.querySelectorAll<HTMLElement>('[data-keep]'));
    for (let i = 0; i < blocks.length; i++) {
      const el = blocks[i], t = top(el), b = bottom(el);
      const page = Math.floor((t + 0.5) / H);
      const limit = (page + 1) * H - margin;
      if (b > limit + 0.5 && b - t < H - 2 * margin) {
        // A heading goes with what follows it: push the heading, not the line under it.
        let j = i;
        while (j > 0 && blocks[j - 1].dataset.keep === 'next' && !blocks[j - 1].hasAttribute('data-pushed') && Math.floor((top(blocks[j - 1]) + 0.5) / H) === page) j--;
        const first = blocks[j];
        const own = parseFloat(getComputedStyle(first).marginTop) || 0;
        first.style.marginTop = `${own + (page + 1) * H + margin - top(first)}px`;
        first.setAttribute('data-pushed', '');
      }
      lowest = Math.max(lowest, bottom(el));
    }
  });
  const head = root.querySelector('[data-head]');
  if (head) lowest = Math.max(lowest, bottom(head));
  const pages = Math.max(1, Math.ceil((lowest - 1) / H));
  root.style.height = `${pages * pageMm}mm`;
  return pages;
}

const clean = (text: string, multiline?: boolean) => (multiline ? text.replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : text.replace(/\s+/g, ' ').trim());

type EditProps = {
  can: boolean; id?: string; value: string; on: (text: string) => void; ph: string; className?: string; multiline?: boolean;
  /** Enter was pressed: gets the text as it stands. */
  enter?: (text: string) => void;
  /** Backspace was pressed in an empty box. */
  back?: () => void;
};
/** Text that is typed where it stands. Saved when the box is left. */
function Edit({ can, id, value, on, ph, className = '', multiline, enter, back }: EditProps) {
  if (!can) return value.trim() ? <span className={className}>{value}</span> : null;
  const keys = (e: KeyboardEvent<HTMLSpanElement>) => {
    const el = e.currentTarget, text = clean(el.textContent ?? '', multiline);
    if (e.key === 'Escape') { el.textContent = value; el.blur(); }
    else if (e.key === 'Enter' && !multiline) { e.preventDefault(); if (enter) enter(text); else el.blur(); }
    else if (e.key === 'Backspace' && back && text === '') { e.preventDefault(); back(); }
  };
  return (
    <span className={`rz-edit ${className}`} data-edit-id={id} data-ph={ph} role="textbox" aria-label={ph} aria-multiline={multiline || undefined} tabIndex={0} spellCheck
      contentEditable="plaintext-only" suppressContentEditableWarning onKeyDown={keys}
      onInput={(e) => { if (!e.currentTarget.textContent) e.currentTarget.innerHTML = ''; }}
      onBlur={(e) => { const text = clean(e.currentTarget.textContent ?? '', multiline); if (text !== value) on(text); else if (e.currentTarget.textContent !== value) e.currentTarget.textContent = value; }}>
      {value}
    </span>
  );
}

const CONTACT: Record<ReturnType<typeof contactKind>, ReactNode> = {
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  phone: <><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M11 18h2" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>,
  place: <><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></>,
};
const ContactIcon = ({ text }: { text: string }) => <svg className="rz-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{CONTACT[contactKind(text)]}</svg>;

/** A small round button on the page, seen only while editing. */
function Tool({ icon, label, onPress, grip }: { icon: IconName; label: string; onPress?: () => void; grip?: { group: string; onMove: Move } }) {
  return (
    <button type="button" className={`rz-tool${grip ? ' rz-grip' : ''}`} title={label} aria-label={label} onClick={onPress} data-sort-grip={grip ? '' : undefined}
      onPointerDown={grip ? (e) => startDrag(e, grip.group, grip.onMove) : undefined} onKeyDown={grip ? (e) => keyMove(e, grip.group, grip.onMove) : undefined}>
      <Icon name={icon} size={13} color={INK} />
    </button>
  );
}

type Props = {
  doc: Doc;
  /** A look to draw the document in, when it is not the document's own (the small previews of each theme). */
  design?: Design;
  edit?: SheetEdit;
  /** Draws the first page only and never measures: for small previews. */
  thumb?: boolean;
  onPages?: (pages: number) => void;
};

export function Sheet({ doc, design = doc.design, edit, thumb, onPages }: Props) {
  const root = useRef<HTMLElement>(null);
  const focusNext = useRef<string | null>(null);
  const pagesSeen = useRef(0);
  const theme = themeOf(design.theme);
  const paper = PAPERS[design.paper];
  const fonts = fontsOf(design.fonts);
  const two = theme.columns === 2;
  const can = !!edit;

  const lay = () => {
    const el = root.current;
    if (!el || thumb) return;
    const pages = paginate(el, paper.h, design.margin);
    if (pages !== pagesSeen.current) { pagesSeen.current = pages; onPages?.(pages); }
  };
  useLayoutEffect(() => {
    lay();
    const id = focusNext.current;
    if (id && root.current) {
      focusNext.current = null;
      const el = root.current.querySelector<HTMLElement>(`[data-edit-id="${id}"]`);
      if (el) { el.focus(); const sel = window.getSelection(); sel?.selectAllChildren(el); sel?.collapseToEnd(); }
    }
  });
  // Fonts arrive after the first draw and change where lines end.
  useEffect(() => {
    if (thumb || typeof document === 'undefined' || !document.fonts) return;
    let gone = false;
    const again = () => { if (!gone) lay(); };
    document.fonts.ready.then(again, () => {});
    document.fonts.addEventListener('loadingdone', again);
    return () => { gone = true; document.fonts.removeEventListener('loadingdone', again); };
  });

  const change = edit?.change ?? (() => {});
  const sec = (d: Doc, id: string) => d.sections.find((s) => s.id === id);
  const itemOf = (d: Doc, sid: string, iid: string) => sec(d, sid)?.items.find((i) => i.id === iid);
  const listOf = (d: Doc, sid: string, iid: string | null) => (iid ? itemOf(d, sid, iid)?.bullets : sec(d, sid)?.bullets);

  const moveSec: Move = (id, list, before) => change((d) => moveSection(d, id, list === 'main' || list === 'side' ? (list as Column) : null, before));

  // ---- Lines ----
  const line = (s: Sec, it: Item | null, b: Bullet, tag: boolean) => {
    const group = `lines:${it?.id ?? s.id}`;
    const set = (text: string) => change((d) => { const all = listOf(d, s.id, it?.id ?? null); if (!all) return; if (text) { const x = all.find((y) => y.id === b.id); if (x) x.text = text; } else { const at = all.findIndex((y) => y.id === b.id); if (at >= 0) all.splice(at, 1); } });
    const after = (text: string) => {
      const next = bullet();
      focusNext.current = next.id;
      change((d) => { const all = listOf(d, s.id, it?.id ?? null); if (!all) return; const at = all.findIndex((y) => y.id === b.id); if (at < 0) return; all[at].text = text; all.splice(at + 1, 0, next); });
    };
    const gone = () => {
      const all = it ? it.bullets : s.bullets, at = all.findIndex((y) => y.id === b.id);
      focusNext.current = all[at - 1]?.id ?? null;
      change((d) => { const list = listOf(d, s.id, it?.id ?? null); const i = list?.findIndex((y) => y.id === b.id) ?? -1; if (list && i >= 0) list.splice(i, 1); });
    };
    if (!can && !b.text.trim()) return null;
    return (
      <li key={b.id} className={tag ? 'rz-tag' : 'rz-b'} data-keep={tag ? undefined : ''} {...(can ? sortRow(group, b.id) : {})}>
        {can && !tag && <button type="button" className="rz-linegrip rz-grip" data-sort-grip="" aria-label="Move this line. Use the arrow keys." title="Drag to move"
          onPointerDown={(e) => startDrag(e, group, (id, _l, before) => change((d) => { const all = listOf(d, s.id, it?.id ?? null); if (all) moveIn(all, id, before); }))}
          onKeyDown={(e) => keyMove(e, group, (id, _l, before) => change((d) => { const all = listOf(d, s.id, it?.id ?? null); if (all) moveIn(all, id, before); }))}><Icon name="more-vertical" size={11} color="#8b8f98" /></button>}
        <Edit can={can} id={b.id} value={b.text} on={set} ph={tag ? 'Skill' : 'A line in your own words'} enter={after} back={gone} />
        {can && b.from && !tag && <span className="rz-trace" contentEditable={false} title={`Your own words, from your log entry of ${traceDay(b.from.date)}`}>from {traceDay(b.from.date)}</span>}
      </li>
    );
  };
  const lines = (s: Sec, it: Item | null, all: Bullet[], tag: boolean) => {
    if (!can && !all.some((b) => b.text.trim())) return null;
    return <ul className={tag ? 'rz-tags' : 'rz-bullets'} data-keep={tag ? '' : undefined} {...(can ? sortList(`lines:${it?.id ?? s.id}`, 'all') : {})}>{all.map((b) => line(s, it, b, tag))}</ul>;
  };
  const addLine = (s: Sec, it: Item | null) => {
    const next = bullet();
    focusNext.current = next.id;
    change((d) => listOf(d, s.id, it?.id ?? null)?.push(next));
  };

  // ---- A job, a project, a degree ----
  const entry = (s: Sec, it: Item) => {
    const set = (key: 'title' | 'org' | 'place' | 'start' | 'end') => (text: string) => change((d) => { const x = itemOf(d, s.id, it.id); if (x) x[key] = key === 'start' || key === 'end' ? toYm(text) : text; });
    const start = showDate(it.start, design.dates), end = it.end ? showDate(it.end, design.dates) : it.start ? 'Present' : '';
    const group = `items:${s.id}`;
    const moveItem: Move = (id, _l, before) => change((d) => { const x = sec(d, s.id); if (x) moveIn(x.items, id, before); });
    if (!can && !it.title.trim() && !it.org.trim() && !it.bullets.some((b) => b.text.trim())) return null;
    return (
      <li key={it.id} className="rz-item" {...(can ? sortRow(group, it.id) : {})}>
        {can && (
          <span className="rz-tools rz-tools-item" contentEditable={false}>
            <Tool icon="move" label="Drag to move. With the keyboard, use the arrow keys." grip={{ group, onMove: moveItem }} />
            <Tool icon="book-open" label="Pull lines from your log" onPress={() => edit.pull(s.id, it.id)} />
            <Tool icon="plus" label="Add a line" onPress={() => addLine(s, it)} />
            <Tool icon="trash-2" label="Remove this one" onPress={() => change((d) => { const x = sec(d, s.id); if (x) x.items = x.items.filter((y) => y.id !== it.id); })} />
          </span>
        )}
        <header className="rz-item-head" data-keep="next">
          <span className="rz-item-a">
            <Edit can={can} value={it.title} on={set('title')} ph={s.kind === 'education' ? 'Degree or course' : s.kind === 'projects' ? 'Project' : 'Job title'} className="rz-item-title" />
            {(can || (it.title.trim() && it.org.trim())) && <span className="rz-sep" aria-hidden>, </span>}
            <Edit can={can} value={it.org} on={set('org')} ph={s.kind === 'education' ? 'School' : s.kind === 'projects' ? 'Link or company' : 'Company'} className="rz-item-org" />
          </span>
          <span className="rz-item-b">
            <Edit can={can} value={it.place} on={set('place')} ph="Place" className="rz-item-place" />
            {(can || start || end) && (
              <span className="rz-dates">
                <Edit can={can} value={start} on={set('start')} ph="Start" />
                {(can || (start && end && start !== end)) && <span aria-hidden> to </span>}
                {(can || end !== start) && <Edit can={can} value={end} on={set('end')} ph="End" />}
              </span>
            )}
          </span>
        </header>
        {lines(s, it, it.bullets, false)}
      </li>
    );
  };

  // ---- A section ----
  const block = (s: Sec) => {
    if (s.hidden || (!can && isEmpty(s))) return null;
    const on = can && edit.selected === s.id;
    return (
      <section key={s.id} className={`rz-sec rz-k-${s.kind}${on ? ' is-on' : ''}`} {...(can ? { ...sortRow('sections', s.id), onPointerDown: () => edit.select(s.id) } : {})}>
        {can && (
          <span className="rz-tools rz-tools-sec" contentEditable={false}>
            <Tool icon="move" label={`Drag to move ${s.title}. With the keyboard, use the arrow keys.`} grip={{ group: 'sections', onMove: moveSec }} />
            <Tool icon="arrow-up" label="Move up" onPress={() => change((d) => stepSection(d, s.id, -1, two))} />
            <Tool icon="arrow-down" label="Move down" onPress={() => change((d) => stepSection(d, s.id, 1, two))} />
            {hasItems(s.kind) && <Tool icon="plus" label="Add one" onPress={() => change((d) => sec(d, s.id)?.items.push(newItem()))} />}
            {hasBullets(s.kind) && <Tool icon="plus" label="Add a line" onPress={() => addLine(s, null)} />}
            <Tool icon="eye-off" label="Hide this section" onPress={() => change((d) => { const x = sec(d, s.id); if (x) x.hidden = true; })} />
          </span>
        )}
        <h2 className="rz-h" data-keep="next"><Edit can={can} value={s.title} on={(text) => change((d) => { const x = sec(d, s.id); if (x) x.title = text; })} ph="Section name" /></h2>
        <section className="rz-sec-body">
          {hasText(s.kind) && (s.text.trim() || (can && (on || s.kind === 'summary' || !s.bullets.length))) && <p className="rz-p" data-keep=""><Edit can={can} multiline value={s.text} on={(text) => change((d) => { const x = sec(d, s.id); if (x) x.text = text; })} ph={s.kind === 'summary' ? 'A few lines about you, in your own words.' : 'Write here.'} /></p>}
          {hasItems(s.kind) && (s.items.length > 0 || can) && <ul className="rz-items" {...(can ? sortList(`items:${s.id}`, 'all') : {})}>{s.items.map((it) => entry(s, it))}</ul>}
          {hasItems(s.kind) && can && s.items.length === 0 && <p className="rz-hint" contentEditable={false}>Nothing here yet. Add one from the panel on the left.</p>}
          {hasBullets(s.kind) && lines(s, null, s.bullets, s.kind === 'skills')}
        </section>
      </section>
    );
  };

  const h = doc.header;
  const contact = h.contact.filter((c) => can || c.text.trim());
  const head = (
    <header className="rz-header" data-head="">
      {can && (
        <span className="rz-tools rz-tools-head" contentEditable={false}>
          <Tool icon="plus" label="Add a contact line" onPress={() => { const next = bullet(); focusNext.current = next.id; change((d) => d.header.contact.push(next)); }} />
        </span>
      )}
      {design.monogram && h.name.trim() && <span className="rz-monogram" aria-hidden>{initials(h.name)}</span>}
      <span className="rz-id">
        <h1 className="rz-name"><Edit can={can} value={h.name} on={(text) => change((d) => { d.header.name = text; })} ph="Your name" /></h1>
        {(can || h.title.trim()) && <p className="rz-title"><Edit can={can} value={h.title} on={(text) => change((d) => { d.header.title = text; })} ph="What you do, in one line" /></p>}
      </span>
      {contact.length > 0 && (
        <ul className="rz-contact">
          {contact.map((c) => (
            <li key={c.id}>
              {design.icons && <ContactIcon text={c.text} />}
              <Edit can={can} id={c.id} value={c.text} ph="City, email, phone or link"
                on={(text) => change((d) => { if (text) { const x = d.header.contact.find((y) => y.id === c.id); if (x) x.text = text; } else d.header.contact = d.header.contact.filter((y) => y.id !== c.id); })}
                back={() => change((d) => { d.header.contact = d.header.contact.filter((y) => y.id !== c.id); })} />
            </li>
          ))}
        </ul>
      )}
    </header>
  );

  const shown = doc.sections.filter((s) => !s.hidden);
  const column = (which: Column | 'all') => {
    const mine = which === 'all' ? shown : shown.filter((s) => s.column === which);
    const Tag = which === 'side' ? 'aside' : 'section';
    return (
      <Tag className={`rz-col rz-${which === 'side' ? 'side' : 'main'}`} data-flow="" {...(can ? sortList('sections', which) : {})}>
        {which === 'side' && theme.id === 'sidebar' && head}
        {mine.map(block)}
        {can && mine.length === 0 && <p className="rz-hint rz-drop" contentEditable={false}>Drag a section here.</p>}
      </Tag>
    );
  };

  const style = {
    '--rz-accent': design.accent, '--rz-head': fonts.head, '--rz-body': fonts.body, '--rz-size': design.size * fonts.scale, '--rz-line': design.line,
    '--rz-margin': `${design.margin}mm`, '--rz-gap': `${design.gap}pt`, '--rz-w': `${paper.w}mm`, '--rz-h': `${paper.h}mm`,
  } as CSSProperties;
  return (
    <article ref={root} lang="en" style={style} onInput={can ? lay : undefined} data-sort-root={can ? '' : undefined}
      className={`rz rz-t-${theme.id} rz-cols-${theme.columns}${theme.side ? ` rz-side-${theme.side}` : ''} rz-bul-${design.bullets}${can ? ' rz-editing' : ''}${thumb ? ' rz-thumb' : ''}`}>
      {theme.id !== 'sidebar' && head}
      <section className="rz-body">
        {two ? <>{theme.side === 'left' && column('side')}{column('main')}{theme.side === 'right' && column('side')}</> : column('all')}
      </section>
    </article>
  );
}
