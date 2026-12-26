// The resume page itself, for the web: drawn at its true size (A4 or Letter) with real text, so what
// is on screen is what prints. With `edit` the text can be typed into where it stands, sections,
// jobs, lines and tags can be dragged, and lines that came from the log are marked with the day they
// were logged. Without it the page is only text: that is what is printed and what the small previews
// show. A place with nothing typed in it shows an example in grey while editing, and prints nothing.
//
// Pages: nothing here is cut in half by a page end. After each draw, `paginate` pushes any heading,
// job or line that would cross the end of a page to the top of the next one, and makes the sheet a
// whole number of pages tall. The printed copy is laid out the same way, so the two agree.
import './resume.css';

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';

import { Icon } from '@/components/icon';
import { initials } from '@/components/ui';
import { KINDS, PAPERS, bullet, contactKind, fontsOf, isBlock, isEmpty, isProject, itemSaid, linesAt, moveBullet, moveItem, moveSection, plain, runs, safeUrl, shapeOf, showDate, themeOf, toYm, traceDay, type Bullet, type Column, type Design, type Doc, type Item, type ListShape, type Sec, type Sel } from '@/data/resume-doc';

import { keyMove, sortList, sortRow, startDrag, type Move } from './sortable';

export type SheetEdit = {
  change: (fn: (doc: Doc) => void, key?: string) => void;
  sel: Sel | null;
  select: (sel: Sel | null) => void;
  /** Opens the log picker for one job or project. */
  pull: (sectionId: string, itemId: string) => void;
  /** The text box to put the cursor in after the next draw (its `data-edit-id`). */
  wantFocus: (id: string) => void;
  /** Answers that box once, then forgets it. */
  takeFocus: () => string | null;
};
/** `over` is how far the words run past the end of the first page, in CSS pixels at full size: 0 when they fit. */
export type Measure = { pages: number; over: number };

const MM = 96 / 25.4;

/** Pushes whatever would cross a page end onto the next page. Answers how many pages the sheet now has. */
export function paginate(root: HTMLElement, pageMm: number, marginMm: number): Measure {
  const H = pageMm * MM, margin = marginMm * MM;
  root.style.height = '';
  root.querySelectorAll<HTMLElement>('[data-pushed]').forEach((el) => { el.style.marginTop = ''; el.removeAttribute('data-pushed'); });
  const box = root.getBoundingClientRect();
  const scale = root.offsetWidth ? box.width / root.offsetWidth || 1 : 1;
  const top = (el: Element) => (el.getBoundingClientRect().top - root.getBoundingClientRect().top) / scale;
  const bottom = (el: Element) => (el.getBoundingClientRect().bottom - root.getBoundingClientRect().top) / scale;
  const head = root.querySelector('[data-head]');
  let natural = head ? bottom(head) : 0;
  root.querySelectorAll<HTMLElement>('[data-keep]').forEach((el) => { natural = Math.max(natural, bottom(el)); });
  let lowest = 0;
  const boxed = root.classList.contains('rz-t-cards');
  root.querySelectorAll<HTMLElement>('[data-flow]').forEach((flow) => {
    const blocks = Array.from(flow.querySelectorAll<HTMLElement>('[data-keep]'));
    for (let i = 0; i < blocks.length; i++) {
      const el = blocks[i], t = top(el), b = bottom(el);
      const page = Math.floor((t + 0.5) / H);
      const limit = (page + 1) * H - margin;
      if (b > limit + 0.5 && b - t < H - 2 * margin) {
        // A layout that draws a box round each section keeps the box whole when it fits on a page.
        const card = boxed ? el.closest<HTMLElement>('.rz-sec') : null;
        if (card && flow.contains(card) && !card.hasAttribute('data-pushed') && Math.floor((top(card) + 0.5) / H) === page && bottom(card) - top(card) < H - 2 * margin && top(card) > page * H + margin + 1) {
          const own = parseFloat(getComputedStyle(card).marginTop) || 0;
          card.style.marginTop = `${own + (page + 1) * H + margin - top(card)}px`;
          card.setAttribute('data-pushed', '');
          lowest = Math.max(lowest, bottom(el));
          continue;
        }
        // A heading goes with what follows it: push the heading, not the line under it.
        let j = i;
        while (j > 0 && blocks[j - 1].dataset.keep === 'next' && !blocks[j - 1].hasAttribute('data-pushed') && !blocks[j - 1].closest('[data-pushed]') && Math.floor((top(blocks[j - 1]) + 0.5) / H) === page) j--;
        const first = blocks[j];
        // When it is the first thing in its section, the whole section goes: its box, and a heading that stands beside it.
        const box = first.closest<HTMLElement>('.rz-sec');
        const moved = box && flow.contains(box) && box.querySelector('[data-keep]') === first ? box : first;
        const own = parseFloat(getComputedStyle(moved).marginTop) || 0;
        moved.style.marginTop = `${own + (page + 1) * H + margin - top(first)}px`;
        moved.setAttribute('data-pushed', '');
      }
      lowest = Math.max(lowest, bottom(el));
    }
  });
  if (head) lowest = Math.max(lowest, bottom(head));
  const pages = Math.max(1, Math.ceil((lowest - 1) / H));
  root.style.height = `${pages * pageMm}mm`;
  return { pages, over: Math.max(0, Math.round(natural - (H - margin))) };
}

// ---- Text typed where it stands ----

const tidy = (text: string, multiline?: boolean) => (multiline ? text.replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() : text.replace(/\s+/g, ' ').trim());
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Our text as what the browser edits: only b, i, a and br. */
const toHtml = (text: string) => runs(text).map((r) => {
  let h = esc(r.t).replace(/\n/g, '<br>');
  if (r.b) h = `<b>${h}</b>`;
  if (r.i) h = `<i>${h}</i>`;
  return r.href ? `<a href="${esc(r.href)}">${h}</a>` : h;
}).join('');
/** What the browser holds, back as our text. Anything but bold, italic, links and line ends is dropped. */
export function fromDom(root: Node): string {
  type R = { t: string; b: boolean; i: boolean; href: string };
  const out: R[] = [];
  const walk = (n: Node, b: boolean, i: boolean, href: string) => {
    if (n.nodeType === 3) { out.push({ t: n.textContent ?? '', b, i, href }); return; }
    if (!(n instanceof HTMLElement)) return;
    const tag = n.tagName;
    if (tag === 'BR') { out.push({ t: '\n', b: false, i: false, href: '' }); return; }
    if ((tag === 'DIV' || tag === 'P') && out.length) out.push({ t: '\n', b: false, i: false, href: '' });
    const weight = n.style.fontWeight;
    const nb = (b || tag === 'B' || tag === 'STRONG' || weight === 'bold' || Number(weight) >= 600) && weight !== 'normal';
    const ni = i || tag === 'I' || tag === 'EM' || n.style.fontStyle === 'italic';
    const nh = tag === 'A' ? safeUrl(n.getAttribute('href') ?? '') : href;
    n.childNodes.forEach((c) => walk(c, nb, ni, nh));
  };
  root.childNodes.forEach((c) => walk(c, false, false, ''));
  const merged: R[] = [];
  for (const r of out) { const last = merged[merged.length - 1]; if (last && last.b === r.b && last.i === r.i && last.href === r.href) last.t += r.t; else if (r.t) merged.push({ ...r }); }
  return merged.map((r) => {
    if (!r.b && !r.i && !r.href) return r.t;
    // Spaces at the ends stand outside the marks, so the marks always hug a word.
    const lead = /^\s*/.exec(r.t)?.[0] ?? '', trail = r.t.trim() ? /\s*$/.exec(r.t)?.[0] ?? '' : '';
    const core = r.t.trim().replace(/[*[\]]/g, '');
    if (!core) return r.t;
    const marked = r.b && r.i ? `***${core}***` : r.b ? `**${core}**` : r.i ? `*${core}*` : core;
    return `${lead}${r.href ? `[${marked}](${r.href})` : marked}${trail}`;
  }).join('');
}
/** Our text as words on a page that is not being edited. */
function Rich({ text }: { text: string }) {
  if (!/[*[]/.test(text)) return <>{text}</>;
  return <>{runs(text).map((r, n) => {
    let node: ReactNode = r.t;
    if (r.b) node = <b>{node}</b>;
    if (r.i) node = <i>{node}</i>;
    return r.href ? <a key={n} href={r.href}>{node}</a> : <span key={n}>{node}</span>;
  })}</>;
}

type EditProps = {
  can: boolean; id?: string; value: string; on: (text: string) => void; ph: string; className?: string; multiline?: boolean;
  /** Dates and other places where bold and links make no sense. */
  bare?: boolean;
  /** Enter was pressed: gets the text as it stands. */
  enter?: (text: string) => void;
  /** Backspace was pressed in an empty box. */
  back?: () => void;
};
/** Text that is typed where it stands. Saved when the box is left. */
function Edit({ can, id, value, on, ph, className = '', multiline, bare, enter, back }: EditProps) {
  if (!can) return plain(value).trim() ? <span className={className}><Rich text={value} /></span> : null;
  const read = (el: HTMLElement) => tidy(bare ? el.textContent ?? '' : fromDom(el), multiline);
  const keys = (e: KeyboardEvent<HTMLSpanElement>) => {
    const el = e.currentTarget;
    if (e.key === 'Escape') { el.innerHTML = toHtml(value); el.blur(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (multiline) document.execCommand('insertLineBreak');
      else if (enter) enter(read(el)); else el.blur();
    } else if (e.key === 'Backspace' && back && !(el.textContent ?? '').trim()) { e.preventDefault(); back(); }
  };
  return (
    <span className={`rz-edit ${className}`} data-edit-id={id} data-rich={bare ? undefined : ''} data-ph={ph} role="textbox" aria-label={ph.replace(/^Example: /, '')} aria-multiline={multiline || undefined} tabIndex={0} spellCheck
      contentEditable={bare ? 'plaintext-only' : true} suppressContentEditableWarning onKeyDown={keys}
      onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\r/g, '').replace(multiline ? /\n{3,}/g : /\s*\n\s*/g, multiline ? '\n\n' : ' ')); }}
      onInput={(e) => { if (!e.currentTarget.textContent) e.currentTarget.innerHTML = ''; }}
      onBlur={(e) => { const el = e.currentTarget, text = read(el); if (text !== value) on(text); else if (el.innerHTML !== toHtml(value)) el.innerHTML = toHtml(value); }}
      dangerouslySetInnerHTML={{ __html: toHtml(value) }} />
  );
}

const CONTACT: Record<ReturnType<typeof contactKind>, ReactNode> = {
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  phone: <><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M11 18h2" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>,
  place: <><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></>,
};
const ContactIcon = ({ text }: { text: string }) => <svg className="rz-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{CONTACT[contactKind(plain(text))]}</svg>;

/** The handle a section, a job, a line or a tag is dragged by. Seen while the pointer is on its row. */
function Grip({ group, onMove, label, kind, across }: { group: string; onMove: Move; label: string; kind: 'sec' | 'item' | 'line' | 'chip'; across?: boolean }) {
  return (
    <button type="button" className={`rz-grip rz-grip-${kind}`} data-sort-grip="" contentEditable={false} aria-label={`${label} Use the arrow keys to move it.`} title="Drag to move"
      onPointerDown={(e) => startDrag(e, group, onMove)} onKeyDown={(e) => keyMove(e, group, onMove, !!across)}>
      <Icon name={kind === 'sec' || kind === 'item' ? 'move' : 'more-vertical'} size={kind === 'sec' || kind === 'item' ? 12 : 10} color={kind === 'sec' || kind === 'item' ? '#14161a' : '#8b8f98'} />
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
  onMeasure?: (m: Measure) => void;
};

const ph = (list: string[] | undefined, n: number, or: string) => (list?.length ? list[n % list.length] : or);

export function Sheet({ doc, design = doc.design, edit, thumb, onMeasure }: Props) {
  const root = useRef<HTMLElement>(null);
  const seen = useRef('');
  const theme = themeOf(design.theme);
  const paper = PAPERS[design.paper];
  const fonts = fontsOf(design.fonts);
  const two = theme.columns === 2;
  const can = !!edit;

  const lay = () => {
    const el = root.current;
    if (!el || thumb) return;
    const m = paginate(el, paper.h, design.margin);
    const key = `${m.pages}:${m.over}`;
    if (key !== seen.current) { seen.current = key; onMeasure?.(m); }
  };
  useLayoutEffect(() => {
    lay();
    const id = edit?.takeFocus();
    if (id && root.current) {
      const el = root.current.querySelector<HTMLElement>(`[data-edit-id="${id}"]`);
      if (el) { el.focus(); const s = window.getSelection(); s?.selectAllChildren(el); s?.collapseToEnd(); el.scrollIntoView({ block: 'nearest' }); }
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
  const sel = edit?.sel ?? null;
  const picked = sel ? sel.line ?? sel.item ?? sel.sec : null;
  const on = (id: string) => (can && picked === id ? ' is-on' : '');
  const sec = (d: Doc, id: string) => d.sections.find((s) => s.id === id);
  const itemOf = (d: Doc, sid: string, iid: string) => sec(d, sid)?.items.find((i) => i.id === iid);
  const focus = (id: string) => edit?.wantFocus(id);

  const moveSec: Move = (id, list, before) => change((d) => moveSection(d, id, list === 'main' || list === 'side' ? (list as Column) : null, before));
  const moveLine: Move = (id, list, before) => change((d) => { const [sid, iid] = list.split('|'); moveBullet(d, id, sid, iid || null, before); });
  const moveJob: Move = (id, list, before) => change((d) => moveItem(d, id, list, before));

  // ---- Lines, tags, rows, tiles ----
  const row = (s: Sec | null, it: Item | null, b: Bullet, shape: ListShape, n: number) => {
    const sid = s?.id ?? 'header', iid = it?.id ?? null;
    const info = s ? KINDS[s.kind] : null;
    const group = shape === 'lines' ? 'lines' : `${shape}:${sid}`;
    const find = (d: Doc) => linesAt(d, sid, iid)?.find((y) => y.id === b.id);
    const set = (key: 'text' | 'label' | 'date') => (text: string) => change((d) => { const x = find(d); if (x) x[key] = key === 'date' ? toYm(text) : text; });
    const after = (text: string) => {
      const next = bullet();
      focus(shape === 'groups' || shape === 'facts' ? `${next.id}:l` : next.id);
      change((d) => { const all = linesAt(d, sid, iid); if (!all) return; const at = all.findIndex((y) => y.id === b.id); if (at < 0) return; all[at].text = text; all.splice(at + 1, 0, next); });
    };
    const gone = () => {
      if (plain(b.label ?? '').trim()) return;
      const all = (it ? it.bullets : s ? s.bullets : doc.header.contact).filter((y) => !y.hidden), at = all.findIndex((y) => y.id === b.id);
      if (all[at - 1]) focus(all[at - 1].id);
      change((d) => { const list = linesAt(d, sid, iid); const i = list?.findIndex((y) => y.id === b.id) ?? -1; if (list && i >= 0) list.splice(i, 1); });
    };
    if (b.hidden || (!can && !plain(b.text).trim() && !plain(b.label ?? '').trim())) return null;
    const words = ph(info?.ph.line, n, 'A line in your own words'), name = ph(info?.ph.label, n, 'Label');
    const text = <Edit can={can} id={b.id} value={b.text} on={set('text')} ph={words} enter={after} back={gone} className="rz-v" />;
    const label = <Edit can={can} id={`${b.id}:l`} value={b.label ?? ''} on={set('label')} ph={name} className="rz-l" enter={() => root.current?.querySelector<HTMLElement>(`[data-edit-id="${b.id}"]`)?.focus()} />;
    const cls = { lines: 'rz-b', tags: 'rz-tag', groups: 'rz-group', bars: 'rz-skill', rows: 'rz-row', links: 'rz-link', tiles: 'rz-tile', facts: 'rz-fact' }[shape];
    const grip = can && <Grip kind={shape === 'lines' ? 'line' : 'chip'} group={group} onMove={moveLine} label="This one." />;
    const link = shape === 'links' && !can ? safeUrl(plain(b.text)) : '';
    return (
      <li key={b.id} className={`${cls}${on(b.id)}${b.date !== undefined && shape === 'lines' ? ' has-date' : ''}`} data-keep={shape === 'lines' || shape === 'groups' || shape === 'bars' || shape === 'rows' || shape === 'links' ? '' : undefined}
        {...(can ? { ...sortRow(group, b.id), 'data-line': b.id, 'data-el': b.id, 'data-onto': shape === 'lines' && s ? 'date' : undefined } : {})}>
        {grip}
        {shape === 'groups' && <>{label}{(can || (plain(b.label ?? '').trim() && plain(b.text).trim())) && <span className="rz-sep" aria-hidden>: </span>}{text}</>}
        {shape === 'facts' && <>{label}{text}</>}
        {shape === 'links' && <>{label}{link ? <a className="rz-v" href={link}>{plain(b.text)}</a> : text}</>}
        {(shape === 'rows' || shape === 'tiles') && <>{text}{label}</>}
        {(shape === 'lines' || shape === 'tags') && text}
        {shape === 'bars' && <>
          {text}
          {(can || b.level) && (
            <span className="rz-bar" contentEditable={false} role={can ? 'group' : 'img'} aria-label={b.level ? `Level ${b.level} of 4` : 'No level set'}>
              {[1, 2, 3, 4].map((lv) => can
                ? <button type="button" key={lv} className={lv <= (b.level ?? 0) ? 'is-full' : ''} aria-label={`Set level ${lv} of 4`} aria-pressed={b.level === lv} onClick={() => change((d) => { const x = find(d); if (x) x.level = x.level === lv ? undefined : lv; })} />
                : <i key={lv} className={lv <= (b.level ?? 0) ? 'is-full' : ''} />)}
            </span>
          )}
        </>}
        {shape === 'lines' && b.date !== undefined && (can || b.date.trim()) && <span className="rz-when"><Edit can={can} bare id={`${b.id}:d`} value={showDate(b.date, design.dates)} on={set('date')} ph="Date" /></span>}
        {can && b.from && <span className="rz-trace" contentEditable={false} aria-label={`From your log entry of ${traceDay(b.from.date)}`}><i aria-hidden />from your log, {traceDay(b.from.date)}</span>}
      </li>
    );
  };
  const list = (s: Sec, it: Item | null, all: Bullet[], shape: ListShape) => {
    if (!can && !all.some((b) => !b.hidden && (plain(b.text).trim() || plain(b.label ?? '').trim()))) return null;
    const group = shape === 'lines' ? 'lines' : `${shape}:${s.id}`;
    const accepts = { lines: 'line', tags: 'tag', groups: 'tag', bars: 'tag', rows: 'tag', links: 'link', tiles: 'tile', facts: 'fact' }[shape];
    const wrap = shape === 'tags' || shape === 'tiles' || shape === 'facts';
    const cls = { lines: 'rz-bullets', tags: 'rz-tags', groups: 'rz-groups', bars: 'rz-skills', rows: 'rz-rows', links: 'rz-links', tiles: 'rz-tiles', facts: 'rz-facts' }[shape];
    return <ul className={cls} data-keep={wrap ? '' : undefined} {...(can ? sortList(group, `${s.id}|${it?.id ?? ''}`, { accepts, wrap }) : {})}>{all.map((b, n) => row(s, it, b, shape, n))}</ul>;
  };

  // ---- A job, a project, a degree ----
  const entry = (s: Sec, it: Item) => {
    const info = KINDS[s.kind];
    const set = (key: 'title' | 'org' | 'place' | 'start' | 'end' | 'tech' | 'link') => (text: string) => change((d) => { const x = itemOf(d, s.id, it.id); if (x) x[key] = key === 'start' || key === 'end' ? toYm(text) : text; });
    const start = showDate(it.start, design.dates), end = it.end ? showDate(it.end, design.dates) : it.start ? 'Present' : '';
    const dates = s.style?.dates !== false;
    if (it.hidden || (!can && !itemSaid(it))) return null;
    const href = !can ? safeUrl(plain(it.link ?? '')) : '';
    const extra = isProject(s.kind) && (can || plain(it.tech ?? '').trim() || plain(it.link ?? '').trim());
    return (
      <li key={it.id} className={`rz-item${on(it.id)}`} {...(can ? { ...sortRow('items', it.id), 'data-item': it.id, 'data-el': it.id, 'data-onto': 'date' } : {})}>
        {can && <Grip kind="item" group="items" onMove={moveJob} label={`${plain(it.title) || 'This one'}.`} />}
        <header className="rz-item-head" data-keep="next">
          <span className="rz-item-a">
            <Edit can={can} id={`${it.id}:t`} value={it.title} on={set('title')} ph={info.ph.title ?? 'Title'} className="rz-item-title" />
            {(can || (plain(it.title).trim() && plain(it.org).trim())) && <span className="rz-sep" aria-hidden>, </span>}
            <Edit can={can} id={`${it.id}:o`} value={it.org} on={set('org')} ph={info.ph.org ?? 'Where'} className="rz-item-org" />
          </span>
          <span className="rz-item-b">
            <Edit can={can} id={`${it.id}:p`} value={it.place} on={set('place')} ph="Place" className="rz-item-place" />
            {dates && (can || start || end) && (
              <span className="rz-dates">
                <Edit can={can} bare id={`${it.id}:s`} value={start} on={set('start')} ph="Start" />
                {(can || (start && end && start !== end)) && <span aria-hidden> to </span>}
                {(can || end !== start) && <Edit can={can} bare id={`${it.id}:e`} value={end} on={set('end')} ph="End" />}
              </span>
            )}
          </span>
        </header>
        {list(s, it, it.bullets, 'lines')}
        {extra && (
          <p className="rz-item-more" data-keep="">
            <Edit can={can} id={`${it.id}:k`} value={it.tech ?? ''} on={set('tech')} ph="Example: Go, PostgreSQL, Docker" className="rz-item-tech" />
            {href ? <a className="rz-item-link" href={href}>{plain(it.link ?? '')}</a> : <Edit can={can} id={`${it.id}:u`} value={it.link ?? ''} on={set('link')} ph="Example: yourproject.example" className="rz-item-link" />}
          </p>
        )}
      </li>
    );
  };

  // ---- A section ----
  const block = (s: Sec) => {
    if (s.hidden || (!can && isEmpty(s))) return null;
    const info = KINDS[s.kind], shape = shapeOf(s), st = s.style ?? {};
    const cls = `rz-sec rz-k-${s.kind}${on(s.id)}${st.title && st.title !== 'theme' ? ` rz-ts-${st.title}` : ''}${st.space && st.space !== 'normal' ? ` rz-sp-${st.space}` : ''}${st.compact ? ' rz-compact' : ''}`;
    const attrs = can ? { ...sortRow('sections', s.id), 'data-sec': s.id, 'data-el': s.id } : {};
    const grip = can && <Grip kind="sec" across group="sections" onMove={moveSec} label={`${plain(s.title) || info.title}.`} />;
    if (isBlock(s.kind)) {
      return (
        <section key={s.id} className={cls} {...attrs}>
          {grip}
          {s.kind === 'divider' ? <div className="rz-rule" data-keep="" role="separator" /> : <div className="rz-space" data-keep="" style={{ height: `${s.size ?? 18}pt` }}>{can && <span contentEditable={false}>Space, {s.size ?? 18} pt</span>}</div>}
        </section>
      );
    }
    const textOn = info.text && (plain(s.text).trim() || (can && (picked === s.id || !shape || !s.bullets.length)));
    return (
      <section key={s.id} className={cls} {...attrs}>
        {grip}
        {st.title !== 'none' && <h2 className="rz-h" data-keep="next"><Edit can={can} id={`${s.id}:t`} value={s.title} on={(text) => change((d) => { const x = sec(d, s.id); if (x) x.title = text; })} ph="Section name" /></h2>}
        <section className="rz-sec-body">
          {textOn && <p className="rz-p" data-keep=""><Edit can={can} multiline id={`${s.id}:x`} value={s.text} on={(text) => change((d) => { const x = sec(d, s.id); if (x) x.text = text; })} ph={info.ph.text ?? 'Write here.'} /></p>}
          {info.items && (s.items.some((i) => !i.hidden) || can) && <ul className="rz-items" {...(can ? sortList('items', s.id, { accepts: `item ${isProject(s.kind) ? 'project' : 'job'}` }) : {})}>{s.items.map((it) => entry(s, it))}</ul>}
          {info.items && can && !s.items.some((i) => !i.hidden) && <p className="rz-hint" contentEditable={false}>Nothing here yet. Pick this section and press the plus in its toolbar.</p>}
          {shape && list(s, null, s.bullets, shape)}
          {shape && can && !s.bullets.some((b) => !b.hidden) && !textOn && <p className="rz-hint" contentEditable={false}>Nothing here yet. Pick this section and press the plus in its toolbar.</p>}
        </section>
      </section>
    );
  };

  const h = doc.header;
  const contact = h.contact.filter((c) => !c.hidden && (can || plain(c.text).trim()));
  const head = (
    <header className={`rz-header${on('header')}`} data-head="" {...(can ? { 'data-sec': 'header', 'data-el': 'header' } : {})}>
      {design.monogram && plain(h.name).trim() && <span className="rz-monogram" aria-hidden>{initials(plain(h.name))}</span>}
      <span className="rz-id">
        <h1 className="rz-name"><Edit can={can} id="h:n" value={h.name} on={(text) => change((d) => { d.header.name = text; })} ph="Your name" /></h1>
        {(can || plain(h.title).trim()) && <p className="rz-title"><Edit can={can} id="h:t" value={h.title} on={(text) => change((d) => { d.header.title = text; })} ph="What you do, in one line" /></p>}
      </span>
      {contact.length > 0 && (
        <ul className="rz-contact">
          {contact.map((c) => (
            <li key={c.id} className={on(c.id).trim() || undefined} {...(can ? { 'data-line': c.id, 'data-el': c.id } : {})}>
              {design.icons && <ContactIcon text={c.text} />}
              <Edit can={can} id={c.id} value={c.text} ph="City, email, phone or link"
                on={(text) => change((d) => { if (text) { const x = d.header.contact.find((y) => y.id === c.id); if (x) x.text = text; } else d.header.contact = d.header.contact.filter((y) => y.id !== c.id); })}
                enter={(text) => { const next = bullet(); focus(next.id); change((d) => { const at = d.header.contact.findIndex((y) => y.id === c.id); if (at >= 0) { d.header.contact[at].text = text; d.header.contact.splice(at + 1, 0, next); } }); }}
                back={() => change((d) => { d.header.contact = d.header.contact.filter((y) => y.id !== c.id); })} />
            </li>
          ))}
        </ul>
      )}
    </header>
  );

  const shown = doc.sections.filter((s) => !s.hidden);
  const column = (which: Column | 'all') => {
    let mine = which === 'all' ? shown : shown.filter((s) => s.column === which);
    // On paper, a divider or a spacer with nothing after it in its column is left out: it would only add a page.
    if (!can) { mine = mine.filter((s) => !isEmpty(s)); while (mine.length && isBlock(mine[mine.length - 1].kind)) mine = mine.slice(0, -1); }
    const Tag = which === 'side' ? 'aside' : 'section';
    return (
      <Tag className={`rz-col rz-${which === 'side' ? 'side' : 'main'}`} data-flow="" {...(can ? sortList('sections', which, { accepts: 'section' }) : {})}>
        {which === 'side' && theme.id === 'sidebar' && head}
        {mine.map(block)}
        {can && mine.length === 0 && <p className="rz-hint rz-drop" contentEditable={false}>Drag a section here.</p>}
      </Tag>
    );
  };

  /** A click or a tab into the page picks what it landed on: the line, else the job, else the section. */
  const pick = (target: EventTarget) => {
    if (!edit || !(target instanceof HTMLElement)) return;
    const s = target.closest<HTMLElement>('[data-sec]');
    const next: Sel | null = s ? { sec: s.dataset.sec ?? '', item: target.closest<HTMLElement>('[data-item]')?.dataset.item, line: target.closest<HTMLElement>('[data-line]')?.dataset.line } : null;
    const now = edit.sel;
    if (now?.sec === next?.sec && now?.item === next?.item && now?.line === next?.line) return;
    edit.select(next);
  };

  const style = {
    '--rz-accent': design.accent, '--rz-head': fonts.head, '--rz-body': fonts.body, '--rz-size': design.size * fonts.scale, '--rz-line': design.line,
    '--rz-margin': `${design.margin}mm`, '--rz-gap': `${design.gap}pt`, '--rz-w': `${paper.w}mm`, '--rz-h': `${paper.h}mm`,
  } as CSSProperties;
  return (
    <article ref={root} lang="en" style={style} onInput={can ? lay : undefined} data-sort-root={can ? '' : undefined} data-drop-root={can ? '' : undefined}
      onPointerDown={can ? (e) => pick(e.target) : undefined} onFocus={can ? (e) => pick(e.target) : undefined}
      className={`rz rz-t-${theme.id} rz-cols-${theme.columns}${theme.side ? ` rz-side-${theme.side}` : ''} rz-bul-${design.bullets}${can ? ' rz-editing' : ''}${thumb ? ' rz-thumb' : ''}`}>
      {theme.id !== 'sidebar' && head}
      <section className="rz-body">
        {two ? <>{theme.side === 'left' && column('side')}{column('main')}{theme.side === 'right' && column('side')}</> : column('all')}
      </section>
    </article>
  );
}
