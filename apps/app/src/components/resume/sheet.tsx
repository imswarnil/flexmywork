// The resume page itself, for the web: drawn at its true size (A4 or Letter) with real text, so what is
// on screen is what prints. With `edit` the words can be typed where they stand: Enter makes the next
// line, Backspace at the start joins it to the one before, Tab goes to the next place, the arrows move
// between lines, and a pasted list becomes lines. A place with nothing in it is not drawn, unless the
// person is on it: then it shows a short prompt, which never prints. The handles, the plus and the
// notes are not in here; they float over the page (overlay.tsx), so the page stays a page.
//
// Reading order: the text stands in the document in the order a person reads it, headings are headings
// and lines are list items, so a program that reads resumes gets it whole. Columns are placed by CSS only.
import './resume.css';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';

import { initials } from '@/components/ui';
import { KINDS, LEVELS, PAPERS, bullet, detailShown, fontsOf, isBlock, isEmpty, isProject, item as newItem, itemSaid, joint, linesAt, plain, rowSaid, runs, safeUrl, shapeOf, showDate, themeOf, toYm, type Bullet, type Column, type Design, type Doc, type Item, type ListShape, type Sec, type Sel } from '@/data/resume-doc';
import { detailInfo, retype, tidyDetail } from '@/data/resume-details';
import { columnWidth, headerOf, headingOf, isMark, layoutOf, logosFit, photoOf } from '@/data/resume-layout';
import { readable } from '@/data/resume-templates';

import { Building, DetailIcon } from './icons';
import { skillLogo } from './marks';
import { paginate, type Measure } from './paginate';
import { sortList, sortRow } from './sortable';
import { around, caret, edge, fromDom, pastedLines, tidy, toHtml } from './words';

export type { Measure } from './paginate';
export type Focus = { id: string; at: number | 'end' };
export type SheetEdit = {
  change: (fn: (doc: Doc) => void, key?: string) => void;
  sel: Sel | null;
  select: (sel: Sel | null) => void;
  /** The place to put the cursor in after the next draw (its `data-edit-id`). */
  wantFocus: (id: string, at?: number | 'end') => void;
  /** Answers that place once, then forgets it. */
  takeFocus: () => Focus | null;
};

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

// What is typed is kept a moment after the last key. `flushEdits` keeps it now: before an undo, a move, a print.
const waiting = new Map<string, () => void>();
export const flushEdits = () => { [...waiting.values()].forEach((fn) => fn()); };

type EditProps = {
  can: boolean; id: string; value: string; on: (text: string) => void; prompt: string; className?: string; multiline?: boolean;
  /** Dates and other places where bold and links make no sense. */
  bare?: boolean;
  /** Puts a skill's logo before each of the names in the box. They are pictures only: what is typed is read without them. */
  dress?: boolean;
  enter?: (before: string, after: string) => void;
  /** The person left the box: what is in it now. */
  done?: (text: string) => void;
  /** Backspace with the cursor at the very start. Answers true when it did something. */
  back?: (text: string) => boolean;
  /** Several lines were pasted: the words before and after the cursor, and the lines. */
  paste?: (before: string, lines: string[], after: string) => void;
};
/** The names of a group of skills, each with its logo before it. The words are escaped as everywhere (`toHtml`) and
 *  stay letter for letter; the address of a logo is only ever one of our own files. */
const dressed = (text: string) => (/[*[]/.test(text) ? toHtml(text) : text.split(/(,\s*)/).map((part, n) => {
  const logo = n % 2 ? '' : skillLogo(part);
  return logo ? `<span class="rz-with"><img class="rz-logo" src="${logo}" alt="" draggable="false">${toHtml(part)}</span>` : toHtml(part);
}).join(''));
/** Words that are typed where they stand. */
function Edit({ can, id, value, on, prompt, className = '', multiline, bare, dress, enter, done, back, paste }: EditProps) {
  const ref = useRef<HTMLSpanElement>(null), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const html = (text: string) => (dress ? dressed(text) : toHtml(text)), was = useRef(dress);
  const [first] = useState(() => ({ __html: html(value) }));
  const read = () => (ref.current ? tidy(bare ? ref.current.textContent ?? '' : fromDom(ref.current), multiline) : value);
  const latest = useRef({ on, value });
  const keep = () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = undefined; }
    waiting.delete(id);
    if (ref.current && read() !== latest.current.value) latest.current.on(read());
  };
  useLayoutEffect(() => {
    latest.current = { on, value };
    const el = ref.current;
    if (!el || timer.current) return;
    // The document says something else than the box: an undo, or a line that was joined.
    if (read() !== tidy(value, multiline) || was.current !== dress) { const here = document.activeElement === el ? around(el)?.at ?? 'end' : null; was.current = dress; el.innerHTML = html(value); if (here !== null) caret(el, here); }
  });
  useEffect(() => () => { waiting.delete(id); if (timer.current) clearTimeout(timer.current); }, [id]);
  if (!can) return plain(value).trim() ? (dress ? <span className={className} dangerouslySetInnerHTML={{ __html: dressed(value) }} /> : <span className={className}><Rich text={value} /></span>) : null;
  const blank = !plain(value).trim();
  const act = (fn: () => void) => { if (timer.current) { clearTimeout(timer.current); timer.current = undefined; } waiting.delete(id); fn(); };
  const step = (el: HTMLElement, by: -1 | 1) => {
    const all = Array.from(el.closest('.rz')?.querySelectorAll<HTMLElement>('.rz-edit') ?? []).filter((x) => x.offsetParent), next = all[all.indexOf(el) + by];
    if (next) caret(next, by < 0 ? 'end' : 0);
  };
  const keys = (e: KeyboardEvent<HTMLSpanElement>) => {
    const el = e.currentTarget;
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') { keep(); el.blur(); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (multiline) document.execCommand('insertLineBreak');
      else if (enter) { const a = around(el); act(() => enter(a ? tidy(a.before) : read(), a ? tidy(a.after) : '')); }
      else { keep(); step(el, 1); }
    } else if (e.key === 'Backspace' && back) {
      const s = window.getSelection(), a = s?.isCollapsed ? around(el) : null;
      if (a && a.at === 0) { let did = false; act(() => { did = back(read()); }); if (did) e.preventDefault(); }
    } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey && !e.metaKey && !e.altKey) {
      const at = edge(el);
      if (e.key === 'ArrowUp' ? at.first : at.last) { e.preventDefault(); keep(); step(el, e.key === 'ArrowUp' ? -1 : 1); }
    }
  };
  return (
    <span ref={ref} className={`rz-edit ${className}${blank ? ' is-blank' : ''}`} data-edit-id={id} data-rich={bare ? undefined : ''} data-prompt={prompt} role="textbox" aria-label={prompt} aria-multiline={multiline || undefined} tabIndex={0} spellCheck
      contentEditable={bare ? 'plaintext-only' : true} suppressContentEditableWarning onKeyDown={keys}
      onPaste={(e) => {
        e.preventDefault();
        const text = e.clipboardData.getData('text/plain'), lines = pastedLines(text), a = around(e.currentTarget);
        if (paste && lines.length > 1 && a) { act(() => paste(tidy(a.before), lines, tidy(a.after))); return; }
        document.execCommand('insertText', false, multiline ? text.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n') : lines.join(' ') || text);
      }}
      onInput={(e) => {
        const el = e.currentTarget;
        if (!el.textContent) el.innerHTML = '';
        el.classList.toggle('is-blank', !el.textContent?.trim());
        if (timer.current) clearTimeout(timer.current);
        waiting.set(id, keep);
        timer.current = setTimeout(keep, 350);
      }}
      onBlur={() => { keep(); done?.(read()); if (dress && ref.current) ref.current.innerHTML = html(read()); }}
      dangerouslySetInnerHTML={first} />
  );
}

const PROMPT: Record<ListShape, [string, string]> = {
  lines: ['What did you do, and what came of it?', ''], tags: ['Skill', ''], groups: ['Skill, skill, skill', 'Group'], bars: ['Skill', ''], words: ['Skill', ''], by: ['Who said it, and what they do', ''], rows: ['Language', 'How well'],
  links: ['yoursite.example', 'Name'], tiles: ['Number', 'What it counts'], facts: ['Answer', 'Fact'], strip: ['Answer', 'Fact'],
};
const promptOf = (s: Sec | null, shape: ListShape) => (s?.kind === 'certificates' ? 'Certificate, who gave it, year' : s?.kind === 'interests' ? 'Interest' : s?.kind === 'achievements' && shape === 'lines' ? 'What you are proud of, in one line' : s?.kind === 'skills' ? (shape === 'groups' ? PROMPT.groups[0] : 'Skill') : PROMPT[shape][0]);
const labelPrompt = (s: Sec | null, shape: ListShape) => (s?.kind === 'skills' && shape === 'rows' ? '5 years' : PROMPT[shape][1] || 'Name');
/** Where a line of the log may be dropped: under a job or a project, and in lists of plain lines about work. */
const takesLine = (s: Sec, it: Item | null, shape: ListShape) => shape === 'lines' && (it ? TAKES.has(s.kind) : s.kind === 'custom' || s.kind === 'achievements');
const TAKES = new Set<Sec['kind']>(['experience', 'projects', 'side', 'opensource', 'volunteering', 'timeline']);

/** How wide the column of dates is when it stands on its own, by how the dates are written. */
const DATE_ROOM: Record<Design['dates'], string> = { year: '7em', numbers: '10em', short: '11.6em', long: '11.6em' };

type Props = {
  doc: Doc;
  /** A look to draw the document in, when it is not the document's own (the gallery). */
  design?: Design;
  edit?: SheetEdit;
  /** Never measured, never paged: for small pictures of a page. */
  thumb?: boolean;
  /** Just the sections of one column, without the head and the margins: for a picture of one section. `wide` is how wide, in millimetres. */
  only?: { column: Column; wide?: number };
  onMeasure?: (m: Measure) => void;
};

export function Sheet({ doc, design = doc.design, edit, thumb, only, onMeasure }: Props) {
  const root = useRef<HTMLElement>(null), seen = useRef('');
  const theme = themeOf(design.theme), paper = PAPERS[design.paper], fonts = fontsOf(design.fonts);
  const layout = layoutOf(design), two = layout.two, can = !!edit, [count, setCount] = useState(1);

  const lay = () => {
    const el = root.current;
    if (!el || thumb) return;
    const m = paginate(el, paper.h, design.margin), key = `${m.pages}:${m.over}`;
    if (key !== seen.current) { seen.current = key; setCount(m.pages); onMeasure?.(m); }
  };
  useLayoutEffect(() => {
    lay();
    const want = edit?.takeFocus();
    const el = want ? root.current?.querySelector<HTMLElement>(`[data-edit-id="${want.id}"]`) : null;
    if (el && want) { caret(el, want.at); el.scrollIntoView({ block: 'nearest' }); }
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
  const sel = edit?.sel ?? null, picked = sel ? sel.line ?? sel.item ?? sel.sec : null;
  const sec = (d: Doc, id: string) => d.sections.find((s) => s.id === id);
  const itemOf = (d: Doc, sid: string, iid: string) => sec(d, sid)?.items.find((i) => i.id === iid);
  const focus = (id: string, at: number | 'end' = 'end') => edit?.wantFocus(id, at);

  // ---- Lines, skills, rows, tiles ----
  const logosOn = (s: Sec | null) => !!s?.style?.logos && logosFit(design);
  const row = (s: Sec | null, it: Item | null, b: Bullet, shape: ListShape, last: boolean) => {
    const sid = s?.id ?? 'header', iid = it?.id ?? null, logos = !it && s?.kind === 'skills' && logosOn(s), group = shape === 'lines' ? 'lines' : `${shape}:${sid}`;
    const mine = (d: Doc) => { const all = linesAt(d, sid, iid) ?? []; return { all, at: all.findIndex((y) => y.id === b.id) }; };
    const set = (key: 'text' | 'label' | 'date') => (text: string) => change((d) => { const { all, at } = mine(d); if (at >= 0) all[at][key] = key === 'date' ? toYm(text) : text; }, `t:${b.id}:${key}`);
    const enter = (before: string, after: string) => {
      // Enter on an empty last line leaves the list.
      if (!before && !after && last && it) { change((d) => { const { all, at } = mine(d); if (at >= 0 && all.length > 1) all.splice(at, 1); }); return; }
      const next = bullet(after);
      focus(shape === 'groups' || shape === 'facts' || shape === 'strip' ? `${next.id}:l` : next.id, 0);
      change((d) => { const { all, at } = mine(d); if (at < 0) return; all[at].text = before; all.splice(at + 1, 0, next); });
    };
    const back = (text: string) => {
      const all = (it ? it.bullets : s ? s.bullets : []).filter((y) => !y.hidden), prev = all[all.findIndex((y) => y.id === b.id) - 1];
      if (!prev) { if (plain(text).trim() || all.length > 1) return false; if (it) { focus(`${it.id}:t`); change((d) => { const m = mine(d); if (m.at >= 0) m.all.splice(m.at, 1); }); return true; } return false; }
      const join = plain(prev.text).trim() && plain(text).trim() ? ' ' : '';
      focus(prev.id, plain(prev.text).length + join.length);
      change((d) => { const m = mine(d), p = m.all.find((y) => y.id === prev.id); if (!p || m.at < 0) return; p.text = `${p.text}${join}${text}`; m.all.splice(m.at, 1); });
      return true;
    };
    const paste = (before: string, lines: string[], after: string) => {
      const add = lines.map((l) => bullet(l));
      change((d) => { const { all, at } = mine(d); if (at < 0) return; const rest = [...add]; if (before || !plain(all[at].text).trim()) { const head = rest.shift(); all[at].text = `${before}${before ? ' ' : ''}${head?.text ?? ''}`; if (head && add.length) focus(add.length > 1 ? add[add.length - 1].id : b.id); } if (after && rest.length) rest[rest.length - 1].text += ` ${after}`; all.splice(at + 1, 0, ...rest); });
    };
    if (b.hidden || (!can && !rowSaid(shape, b))) return null;
    const text = <Edit can={can} id={b.id} value={b.text} on={set('text')} prompt={promptOf(s, shape)} enter={enter} back={back} paste={paste} dress={logos && shape === 'groups'} className="rz-v" />;
    const src = logos && shape !== 'groups' ? skillLogo(b.text, b.logo) : '', logo = src && <img className="rz-logo" src={src} alt="" draggable={false} />;
    const label = <Edit can={can} id={`${b.id}:l`} value={b.label ?? ''} on={set('label')} prompt={labelPrompt(s, shape)} className="rz-l" />;
    const cls = { lines: 'rz-b', tags: 'rz-tag', groups: 'rz-group', bars: 'rz-skill', words: 'rz-word', by: 'rz-by', rows: 'rz-row', links: 'rz-link', tiles: 'rz-tile', facts: 'rz-fact', strip: 'rz-bit' }[shape];
    const link = shape === 'links' && !can ? safeUrl(plain(b.text)) : '';
    const empty = can && !rowSaid(shape, b);
    return (
      <li key={b.id} className={`${cls}${picked === b.id ? ' is-on' : ''}${empty ? ' is-empty' : ''}${b.date !== undefined && shape === 'lines' ? ' has-date' : ''}`} data-keep={shape === 'tags' || shape === 'tiles' || shape === 'facts' || shape === 'strip' || (it && s?.style?.grid) ? undefined : ''}
        {...(can ? { ...sortRow(group, b.id), 'data-line': b.id, 'data-el': b.id } : {})}>
        {shape === 'groups' && <>{label}{(can || (plain(b.label ?? '').trim() && plain(b.text).trim())) && <span className="rz-sep">: </span>}{text}</>}
        {shape === 'facts' && <>{label}{text}</>}
        {shape === 'links' && <>{label}{link ? <a className="rz-v" href={link}>{plain(b.text)}</a> : text}</>}
        {shape === 'strip' && <>{label}{(can || plain(b.label ?? '').trim()) && <span className="rz-sep">: </span>}{text}{!last && <span className="rz-sep"> | </span>}</>}
        {(shape === 'rows' || shape === 'tiles') && <>{logo ? <span className="rz-with">{logo}{text}</span> : text}{label}</>}
        {(shape === 'lines' || shape === 'by') && text}
        {shape === 'tags' && <>{logo}{text}{!last && <span className="rz-sep">, </span>}</>}
        {shape === 'words' && <>
          {logo}{text}{!can && b.level && <span className="rz-level">{plain(b.text).trim() ? ', ' : ''}{LEVELS[b.level - 1]}</span>}
          {can && <select className={`rz-pick${b.level ? '' : ' is-none'}`} contentEditable={false} aria-label="How well" value={b.level ?? 0} onChange={(e) => change((d) => { const { all, at } = mine(d); if (at >= 0) all[at].level = Number(e.target.value) || undefined; })}><option value={0}>Choose a level</option>{LEVELS.map((l, n) => <option key={l} value={n + 1}>{l}</option>)}</select>}
        </>}
        {shape === 'bars' && <>
          {logo ? <span className="rz-with">{logo}{text}</span> : text}
          {(can || b.level) && (
            <span className="rz-bar" contentEditable={false} role={can ? 'group' : 'img'} aria-label={b.level ? `Level ${b.level} of 4` : 'No level set'}>
              {[1, 2, 3, 4].map((lv) => can
                ? <button type="button" key={lv} tabIndex={-1} className={lv <= (b.level ?? 0) ? 'is-full' : ''} aria-label={`Set level ${lv} of 4`} aria-pressed={b.level === lv} onClick={() => change((d) => { const { all, at } = mine(d); if (at >= 0) all[at].level = all[at].level === lv ? undefined : lv; })} />
                : <i key={lv} className={lv <= (b.level ?? 0) ? 'is-full' : ''} />)}
            </span>
          )}
        </>}
        {shape === 'lines' && b.date !== undefined && (can || b.date.trim()) && <span className="rz-when"><Edit can={can} bare id={`${b.id}:d`} value={showDate(b.date, design.dates)} on={set('date')} prompt="Date" /></span>}
      </li>
    );
  };
  const list = (s: Sec, it: Item | null, all: Bullet[], shape: ListShape) => {
    const shown = all.filter((b) => !b.hidden && (can || rowSaid(shape, b)));
    if (!shown.length && !(can && it)) return null;
    const wrap = shape === 'tags' || shape === 'tiles' || shape === 'facts' || shape === 'strip', group = shape === 'lines' ? 'lines' : `${shape}:${s.id}`;
    const cls = { lines: 'rz-bullets', tags: 'rz-tags', groups: 'rz-groups', bars: 'rz-skills', words: 'rz-words', by: 'rz-bys', rows: 'rz-rows', links: 'rz-links', tiles: 'rz-tiles', facts: 'rz-facts', strip: 'rz-strip' }[shape];
    return <ul className={`${cls}${shape === 'tags' && s.kind === 'skills' && !it && logosOn(s) ? ' has-logos' : ''}`} data-keep={wrap && !s.style?.grid ? '' : undefined} {...(can ? sortList(group, `${s.id}|${it?.id ?? ''}`, { wrap, accepts: takesLine(s, it, shape) ? 'line' : undefined }) : {})}>{shown.map((b, n) => row(s, it, b, shape, n === shown.length - 1))}</ul>;
  };

  // ---- A job, a project, a degree ----
  const entry = (s: Sec, it: Item) => {
    const info = KINDS[s.kind], dates = s.style?.dates !== false, grid = !!s.style?.grid;
    if (it.hidden || (!can && !itemSaid(it))) return null;
    const has = (t?: string) => !!plain(t ?? '').trim();
    const field = (key: 'title' | 'org' | 'place' | 'tech' | 'link', code: string, prompt: string, cls: string, extra?: Partial<EditProps>) => (
      <Edit can={can} id={`${it.id}:${code}`} value={it[key] ?? ''} on={(text) => change((d) => { const x = itemOf(d, s.id, it.id); if (x) { x[key] = text; if (key === 'org') delete x.mark; } }, `t:${it.id}:${code}`)} prompt={prompt} className={cls} {...extra} />
    );
    const when = (key: 'start' | 'end', code: string, value: string, prompt: string) => <Edit can={can} bare id={`${it.id}:${code}`} value={value} prompt={prompt} on={(text) => change((d) => { const x = itemOf(d, s.id, it.id); if (x) x[key] = toYm(text); }, `t:${it.id}:${code}`)} />;
    // The company's icon, or a plain drawing. It says nothing the name beside it does not, and never as a letter: that would be read as part of the name.
    const mark = !!s.style?.logos && s.kind !== 'skills' && logosFit(design) && (has(it.org) || has(it.title)) && (isMark(it.mark) ? <img className="rz-mark" src={it.mark} alt="" draggable={false} /> : <span className="rz-mark is-shape" contentEditable={false} aria-hidden><Building /></span>);
    const start = showDate(it.start, design.dates), end = it.end ? showDate(it.end, design.dates) : it.start ? 'Present' : '';
    const Title = field('title', 't', info.ph.title ?? 'Title', 'rz-it', { back: (text) => { if (has(text) || itemSaid(it) || s.items.length < 2) return false; const all = s.items, prev = all[all.indexOf(it) - 1]; if (prev) focus(prev.bullets[prev.bullets.length - 1]?.id ?? `${prev.id}:t`); change((d) => { const x = sec(d, s.id); if (x) x.items = x.items.filter((i) => i.id !== it.id); }); return true; } });
    const Org = field('org', 'o', info.ph.org ?? 'Where', 'rz-io');
    const Place = field('place', 'p', 'Place', 'rz-ip');
    const When = dates && (can || start || end) ? (
      <span className={`rz-id-dates${!start && !end ? ' is-blank' : ''}`}>
        {when('start', 's', start, 'Start')}
        {(can || (start && end && start !== end)) && <span className="rz-sep"> – </span>}
        {(can || end !== start) && when('end', 'e', end, 'End, or Present')}
      </span>
    ) : null;
    const comma = (cond: boolean, before = '') => (can || cond) && <span className={`rz-sep${cond ? '' : ' is-blank'}`}>{joint(before)}</span>;
    const href = !can ? safeUrl(plain(it.link ?? '')) : '';
    const extra = isProject(s.kind) && (can || has(it.tech) || has(it.link));
    // Company over title is for jobs and schools. A project or an award is known by its own name.
    // Dates in a column of their own need the whole width: beside another column they go back over the text.
    const how = s.kind === 'timeline' ? 'left' : grid ? 'stack' : (theme.head === 'org' && !['experience', 'education', 'volunteering'].includes(s.kind)) || (theme.head === 'left' && two) ? 'stack' : theme.head;
    // The order here is the order a reader hears them, so it follows how each look sets them.
    const head = {
      stack: <>{Title}{When}{Org}{Place}</>,
      org: <>{Org}{When}{Title}{Place}</>,
      line: <><span className="rz-ihl">{Title}{comma(has(it.title) && has(it.org), it.title)}{Org}{comma(has(it.place) && (has(it.org) || has(it.title)), it.org || it.title)}{Place}</span>{When}</>,
      left: <>{When}<span className="rz-ihl">{Title}{comma(has(it.title) && has(it.org), it.title)}{Org}{comma(has(it.place) && (has(it.org) || has(it.title)), it.org || it.title)}{Place}</span></>,
    }[how];
    const keep = it.bullets.some((b) => !b.hidden && (can || has(b.text))) || (extra && (has(it.tech) || has(it.link))) ? 'next' : '', held = grid ? undefined : keep, top = <div className={`rz-ih rz-ih-${how}`} data-keep={mark ? undefined : held}>{head}</div>;
    return (
      <li key={it.id} className={`rz-item${sel?.item === it.id ? ' is-on' : ''}${!itemSaid(it) ? ' is-empty' : ''}`} {...(can ? { ...sortRow('items', it.id), 'data-item': it.id, 'data-el': it.id } : {})}>
        {mark ? <div className="rz-marked" data-keep={held}>{mark}{top}</div> : top}
        {list(s, it, it.bullets, 'lines')}
        {extra && (
          <p className="rz-more" data-keep={grid ? undefined : ''}>
            {field('tech', 'k', 'Tools used', 'rz-tech')}
            {(can || (has(it.tech) && has(it.link))) && <span className={`rz-sep${has(it.tech) && has(it.link) ? '' : ' is-blank'}`}> | </span>}
            {href ? <a className="rz-url" href={href}>{plain(it.link ?? '')}</a> : field('link', 'u', 'Link', 'rz-url')}
          </p>
        )}
      </li>
    );
  };

  // ---- A section ----
  const block = (s: Sec) => {
    if (s.hidden || (!can && isEmpty(s))) return null;
    const info = KINDS[s.kind], shape = shapeOf(s), st = s.style ?? {}, on = sel?.sec === s.id;
    const heads = headingOf(design);
    const cls = `rz-sec rz-k-${s.kind}${heads !== 'theme' && (!st.title || st.title === 'theme') ? ` rz-hs-${heads}` : ''}${on ? ' is-on' : ''}${can && isEmpty(s) ? ' is-bare' : ''}${st.title && st.title !== 'theme' ? ` rz-ts-${st.title}` : ''}${st.space && st.space !== 'normal' ? ` rz-sp-${st.space}` : ''}${st.compact ? ' rz-compact' : ''}`;
    const attrs = can ? { ...sortRow('sections', s.id), 'data-sec': s.id, 'data-el': s.id } : {};
    if (isBlock(s.kind)) return <section key={s.id} className={cls} {...attrs}>{s.kind === 'divider' ? <div className="rz-rule" data-keep="" role="separator" /> : <div className="rz-space" data-keep="" style={{ height: `${s.size ?? 18}pt` }} />}</section>;
    const lines = s.bullets.some((b) => !b.hidden), textOn = info.text && (plain(s.text).trim() || (can && (!shape || !lines || s.kind === 'quote')));
    const addFirst = () => { const b = bullet(), one = newItem({ bullets: [bullet()] }); focus(info.items ? `${one.id}:t` : b.id); change((d) => { const x = sec(d, s.id); if (x) { if (info.items) x.items.push(one); else x.bullets.push(b); } }); };
    return (
      <section key={s.id} className={cls} {...attrs}>
        {st.title !== 'none' && (can || plain(s.title).trim()) && <h2 className="rz-h" data-keep="next"><Edit can={can} id={`${s.id}:t`} value={s.title} on={(text) => change((d) => { const x = sec(d, s.id); if (x) x.title = text; }, `t:${s.id}:t`)} prompt="Section name" /></h2>}
        <div className="rz-sb">
          {textOn && <p className="rz-p" data-keep=""><Edit can={can} multiline id={`${s.id}:x`} value={s.text} on={(text) => change((d) => { const x = sec(d, s.id); if (x) x.text = text; }, `t:${s.id}:x`)} prompt={info.ph.text ?? 'Write here.'} /></p>}
          {info.items && (s.items.some((i) => !i.hidden) || can) && <ul className={`rz-items${st.grid ? ' is-grid' : ''}`} data-keep={st.grid ? '' : undefined} {...(can ? sortList('items', s.id, { wrap: st.grid }) : {})}>{s.items.map((it) => entry(s, it))}</ul>}
          {shape && list(s, null, s.bullets, shape)}
          {can && ((info.items && !s.items.some((i) => !i.hidden)) || (shape && !lines && !textOn)) && <button type="button" className="rz-first" contentEditable={false} onClick={addFirst}>Add the first one</button>}
        </div>
      </section>
    );
  };

  const h = doc.header;
  const contact = h.contact.filter((c) => !c.hidden && (can || plain(c.text).trim()));
  const contactMine = (d: Doc, id: string) => d.header.contact.findIndex((y) => y.id === id);
  const reach = contact.length > 0 && (
    <ul className={`rz-contact${contact.every((c) => !plain(c.text).trim()) ? ' is-bare' : ''}`} data-keep={layout.beside ? '' : undefined}>
      {contact.map((c, n) => {
        const { kind, text, name, href } = detailShown(c);
        const set = (key: 'text' | 'label') => (typed: string) => change((d) => { const at = contactMine(d, c.id); if (at >= 0) retype(d.header.contact[at], key, typed); }, `t:${c.id}:${key}`);
        return (
          <li key={c.id} className={!text ? 'is-empty' : undefined} {...(can ? { 'data-line': c.id } : {})}>
            {design.icons && !c.bare && (isMark(c.mark) ? <img className="rz-ico is-mark" src={c.mark} alt="" draggable={false} /> : <DetailIcon kind={kind} />)}
            {!can && href ? <a href={href}>{name || text}</a> : name ? <Edit can={can} id={`${c.id}:l`} value={c.label ?? ''} prompt="Name of the link" on={set('label')} /> : (
              <Edit can={can} id={c.id} value={c.text} prompt={c.as ? detailInfo(kind).ph : 'City, email, phone or link'} on={set('text')} done={(typed) => { const short = tidyDetail(kind, typed); if (short !== typed) set('text')(short); }}
                enter={(before, after) => { const next = bullet(after); focus(next.id, 0); change((d) => { const at = contactMine(d, c.id); if (at >= 0) { d.header.contact[at].text = before; d.header.contact.splice(at + 1, 0, next); } }); }}
                back={(typed) => { if (plain(typed).trim() || h.contact.length < 2) return false; const prev = h.contact[h.contact.findIndex((y) => y.id === c.id) - 1]; focus(prev?.id ?? 'h:t'); change((d) => { d.header.contact = d.header.contact.filter((y) => y.id !== c.id); }); return true; }} />
            )}
            {n < contact.length - 1 && !layout.beside && <span className="rz-sep"> | </span>}
          </li>
        );
      })}
    </ul>
  );
  const onHead = sel?.sec === 'header' ? ' is-on' : '', headAttrs = can ? { 'data-sec': 'header' } : {};
  const photo = design.photo ? h.photo : undefined, look = photoOf(design);
  const head = (
    <header className={`rz-header${onHead}`} data-head="" {...headAttrs}>
      {/* A picture says nothing a program could use, so it is passed over when the page is read aloud. */}
      {photo && <img className="rz-photo" src={photo} alt="" draggable={false} />}
      {!photo && design.monogram && plain(h.name).trim() && <span className="rz-monogram" aria-hidden>{initials(plain(h.name))}</span>}
      <div className="rz-id">
        <h1 className="rz-name"><Edit can={can} id="h:n" value={h.name} on={(text) => change((d) => { d.header.name = text; }, 't:h:n')} prompt="Your name" /></h1>
        {(can || plain(h.title).trim()) && <p className="rz-title"><Edit can={can} id="h:t" value={h.title} on={(text) => change((d) => { d.header.title = text; }, 't:h:t')} prompt="What you do, in a few words" /></p>}
      </div>
      {!layout.beside && reach}
    </header>
  );

  const shown = doc.sections.filter((s) => !s.hidden);
  const column = (which: Column | 'all') => {
    let mine = which === 'all' ? shown : shown.filter((s) => s.column === which);
    // On paper, a divider or a spacer with nothing after it in its column is left out: it would only add a page.
    if (!can) { mine = mine.filter((s) => !isEmpty(s)); while (mine.length && isBlock(mine[mine.length - 1].kind)) mine = mine.slice(0, -1); }
    return (
      <div key={which} className={`rz-col ${which !== 'side' ? 'rz-main' : layout.plan === 'equal' ? 'rz-main rz-second' : 'rz-side'}`} data-flow="" {...(can ? sortList('sections', which, { accepts: 'section' }) : {})}>
        {which === 'side' && layout.beside && !only && reach && <div className={`rz-details${onHead}`} {...headAttrs}>{reach}</div>}
        {mine.map(block)}
        {can && mine.length === 0 && <p className="rz-hint" contentEditable={false}>{two ? 'Drag a section or a widget here' : 'Drag a widget here'}</p>}
      </div>
    );
  };

  /** A click or a tab into the page picks what it landed on: the line, else the job, else the section. */
  const pick = (target: EventTarget) => {
    if (!edit || !(target instanceof HTMLElement)) return;
    const s = target.closest<HTMLElement>('[data-sec]');
    const next: Sel | null = s ? { sec: s.dataset.sec ?? '', item: target.closest<HTMLElement>('[data-item]')?.dataset.item, line: target.closest<HTMLElement>('[data-line]')?.dataset.line } : null;
    if (sel?.sec === next?.sec && sel?.item === next?.item && sel?.line === next?.line) return;
    edit.select(next);
  };

  const style = {
    '--rz-accent': readable(design.accent), '--rz-mark': design.accent, '--rz-left': DATE_ROOM[design.dates], '--rz-head': fonts.head, '--rz-body': fonts.body, '--rz-size': design.size * fonts.scale, '--rz-line': design.line,
    '--rz-margin': `${design.margin}mm`, '--rz-gap': `${design.gap}pt`, '--rz-w': `${only ? only.wide ?? columnWidth(design, only.column, paper.w) : paper.w}mm`, '--rz-h': `${paper.h}mm`, ...(design.split !== undefined && { '--rz-split': layout.split }),
  } as CSSProperties;
  // With the details at the side, the short facts are read right after who the person is; otherwise the work comes first.
  const cols = !two ? column('all') : layout.beside ? <>{column('side')}{column('main')}</> : <>{column('main')}{column('side')}</>;
  return (
    <article ref={root} lang="en" style={style} onInput={can ? lay : undefined} data-sort-root={can ? '' : undefined} data-drop-root={can ? '' : undefined} onFocus={can ? (e) => pick(e.target) : undefined}
      className={`rz rz-t-${theme.id} rz-cols-${two ? 2 : 1}${two ? ` rz-side-${layout.plan}` : ''}${layout.beside ? ' rz-beside' : ''}${layout.own ? '' : ' rz-recut'}${theme.set.fonts === design.fonts ? '' : ' rz-other-letters'}${headerOf(design) === 'theme' ? '' : ` rz-hd-${headerOf(design)}`}${photo ? ` rz-has-photo rz-photo-${look.shape} rz-photo-${look.side}` : ''} rz-bul-${design.bullets}${can ? ' rz-editing' : ''}${thumb ? ' rz-thumb' : ''}${only ? ' rz-only' : ''}${count > 1 ? ' is-long' : ''}`}>
      {!only && head}
      <div className="rz-body">{only ? column(two ? only.column : 'all') : cols}</div>
      {theme.folio && !thumb && plain(h.name).trim() && Array.from({ length: count - 1 }, (_, n) => <p key={n} className="rz-folio" contentEditable={false} style={{ top: `${(n + 2) * paper.h - design.margin * 0.62}mm` }}>{plain(h.name).trim()}, page {n + 2} of {count}</p>)}
    </article>
  );
}
