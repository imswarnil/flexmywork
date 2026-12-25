// The left panel of the resume editor: the header and every section, in order. A section can be
// dragged, renamed, hidden, removed, moved to the other column, and opened to edit what is in it.
// What goes into a section comes from the person: typed here, or picked from their companies,
// projects, skills and log.
import { useEffect, useState } from 'react';

import { Icon } from '@/components/icon';
import { Drop, MenuItem, MenuLabel } from '@/components/popover';
import { KIND_SAYS, SECTION_KINDS, bullet, companyItem, hasItems, hasText, item as newItem, moveIn, moveSection, projectItem, section, showRange, themeOf, toYm, traceDay, type Bullet, type Column, type Doc, type Item, type Sec, type Source } from '@/data/resume-doc';

import { Btn, IconBtn } from './parts';
import { keyMove, sortList, sortRow, startDrag, type Move } from './sortable';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
type Props = { doc: Doc; source: Source; change: Change; selected: string | null; select: (id: string | null) => void; pull: (sectionId: string, itemId: string) => void };

function Grip({ group, onMove, label }: { group: string; onMove: Move; label: string }) {
  return (
    <button type="button" className="re-grip" data-sort-grip="" aria-label={`${label} Use the arrow keys to move it.`} title="Drag to move"
      onPointerDown={(e) => startDrag(e, group, onMove)} onKeyDown={(e) => keyMove(e, group, onMove)}>
      <Icon name="menu" size={13} tone="soft" />
    </button>
  );
}

function Field({ label, value, on, ph, tall }: { label: string; value: string; on: (text: string) => void; ph?: string; tall?: boolean }) {
  return (
    <label className="re-field">
      <span>{label}</span>
      {tall ? <textarea className="re-input" rows={4} value={value} placeholder={ph} onChange={(e) => on(e.target.value)} /> : <input className="re-input" value={value} placeholder={ph} onChange={(e) => on(e.target.value)} />}
    </label>
  );
}

/** A list of lines: each can be typed in, dragged and removed. A line from the log shows its day. */
function Lines({ id, list, at, change, ph }: { id: string; list: Bullet[]; at: (doc: Doc) => Bullet[] | undefined; change: Change; ph: string }) {
  const group = `lines:${id}`;
  const move: Move = (bid, _l, before) => change((d) => { const all = at(d); if (all) moveIn(all, bid, before); });
  if (!list.length) return null;
  return (
    <div className="re-list" {...sortList(group, 'all')}>
      {list.map((b) => (
        <div key={b.id} className="re-line" {...sortRow(group, b.id)}>
          <Grip group={group} onMove={move} label="Line." />
          <div className="re-line-main">
            <textarea className="re-input" rows={1} value={b.text} placeholder={ph} aria-label={ph}
              onChange={(e) => { const text = e.target.value.replace(/\n/g, ' '); change((d) => { const x = at(d)?.find((y) => y.id === b.id); if (x) x.text = text; }, `line:${b.id}`); }} />
            {b.from && <span className="re-trace" title="Your own words, from your log"><Icon name="book-open" size={11} color="#0f8f86" />from {traceDay(b.from.date)}</span>}
          </div>
          <IconBtn icon="x" size={14} label="Remove this line" onPress={() => change((d) => { const all = at(d); const i = all?.findIndex((y) => y.id === b.id) ?? -1; if (all && i >= 0) all.splice(i, 1); })} />
        </div>
      ))}
    </div>
  );
}

function ItemRow({ s, it, source, change, pull, open, setOpen }: { s: Sec; it: Item; source: Source; change: Change; pull: Props['pull']; open: boolean; setOpen: (id: string | null) => void }) {
  const group = `items:${s.id}`;
  const find = (d: Doc) => d.sections.find((x) => x.id === s.id)?.items.find((x) => x.id === it.id);
  const set = (key: 'title' | 'org' | 'place' | 'start' | 'end') => (text: string) => change((d) => { const x = find(d); if (x) x[key] = text; }, `${key}:${it.id}`);
  const tidy = (key: 'start' | 'end') => () => { const now = toYm(it[key]); if (now !== it[key]) change((d) => { const x = find(d); if (x) x[key] = now; }); };
  const move: Move = (id, _l, before) => change((d) => { const x = d.sections.find((y) => y.id === s.id); if (x) moveIn(x.items, id, before); });
  const title = [it.title, it.org].filter((t) => t.trim()).join(', ') || 'Untitled';
  const fromLog = it.bullets.filter((b) => b.from).length;
  const what = s.kind === 'education' ? ['Degree or course', 'School'] : s.kind === 'projects' ? ['Project', 'Link or company'] : ['Job title', 'Company'];
  return (
    <div className="re-sub" {...sortRow(group, it.id)}>
      <div className="re-row-head">
        <Grip group={group} onMove={move} label={`${title}.`} />
        <button type="button" className="re-row-title" aria-expanded={open} onClick={() => setOpen(open ? null : it.id)}>{title}</button>
        <span className="re-row-kind">{showRange(it, 'year')}</span>
        <IconBtn icon={open ? 'chevron-up' : 'chevron-down'} label={open ? 'Close' : 'Open'} onPress={() => setOpen(open ? null : it.id)} />
      </div>
      {open && (
        <div className="re-row-body">
          <div className="re-two"><Field label={what[0]} value={it.title} on={set('title')} /><Field label={what[1]} value={it.org} on={set('org')} /></div>
          <Field label="Place" value={it.place} on={set('place')} />
          <div className="re-two" onBlur={() => { tidy('start')(); tidy('end')(); }}>
            <Field label="Start" value={it.start} on={set('start')} ph="2024-05 or May 2024" /><Field label="End" value={it.end} on={set('end')} ph="Empty means now" />
          </div>
          <div className="re-h"><span className="re-label">Lines</span>{fromLog > 0 && <span className="re-note">{fromLog} from your log</span>}</div>
          <Lines id={it.id} list={it.bullets} at={(d) => find(d)?.bullets} change={change} ph="A line in your own words" />
          <div className="re-actions">
            <Btn small log icon="book-open" onPress={() => pull(s.id, it.id)}>Pull from your log</Btn>
            <Btn small icon="plus" onPress={() => change((d) => find(d)?.bullets.push(bullet()))}>Add a line</Btn>
            <Btn small icon="trash-2" onPress={() => change((d) => { const x = d.sections.find((y) => y.id === s.id); if (x) x.items = x.items.filter((y) => y.id !== it.id); })}>Remove</Btn>
          </div>
        </div>
      )}
    </div>
  );
}

/** What can be added to a section of jobs or projects: the person's own, or an empty one. */
function AddItem({ s, source, change, opened }: { s: Sec; source: Source; change: Change; opened: (id: string) => void }) {
  const add = (it: Item) => { change((d) => d.sections.find((x) => x.id === s.id)?.items.push(it)); opened(it.id); };
  const has = (kind: 'company' | 'project', id: string) => s.items.some((i) => i.ref?.kind === kind && i.ref.id === id);
  if (s.kind === 'education') return <div className="re-actions"><Btn small icon="plus" onPress={() => add(newItem())}>Add a degree or course</Btn></div>;
  if (s.kind === 'experience') {
    const left = source.companies.filter((c) => !has('company', c.id));
    return (
      <div className="re-actions">
        <Drop label="Add a job" icon="plus" width={290} menu={(close) => <>
          {left.length > 0 && <MenuLabel>From your companies</MenuLabel>}
          {left.map((c) => <MenuItem key={c.id} note={c.role} onPress={() => { add(companyItem(c)); close(); }}>{c.name}</MenuItem>)}
          <MenuItem icon="plus" onPress={() => { add(newItem()); close(); }}>An empty one</MenuItem>
        </>} />
      </div>
    );
  }
  const left = source.projects.filter((p) => !has('project', p.id));
  const side = left.filter((p) => !p.companyId), work = left.filter((p) => p.companyId);
  return (
    <div className="re-actions">
      <Drop label="Add a project" icon="plus" width={300} menu={(close) => <>
        {side.length > 0 && <MenuLabel>Your side projects</MenuLabel>}
        {side.map((p) => <MenuItem key={p.id} onPress={() => { add(projectItem(p, source)); close(); }}>{p.name}</MenuItem>)}
        {work.length > 0 && <MenuLabel>Your company projects</MenuLabel>}
        {work.map((p) => <MenuItem key={p.id} note={source.companies.find((c) => c.id === p.companyId)?.name} onPress={() => { add(projectItem(p, source)); close(); }}>{p.name}</MenuItem>)}
        <MenuItem icon="plus" onPress={() => { add(newItem()); close(); }}>An empty one</MenuItem>
      </>} />
    </div>
  );
}

function Tags({ s, source, change }: { s: Sec; source: Source; change: Change }) {
  const [text, setText] = useState('');
  const find = (d: Doc) => d.sections.find((x) => x.id === s.id);
  const have = new Set(s.bullets.map((b) => b.text.trim().toLowerCase()));
  const pool = s.kind === 'skills' ? source.skills : source.links;
  const more = pool.filter((x) => !have.has(x.toLowerCase()));
  const add = (value: string) => { const t = value.trim(); if (t && !have.has(t.toLowerCase())) change((d) => find(d)?.bullets.push(bullet(t))); };
  return (
    <>
      {s.bullets.length > 0 && (
        <div className="re-chips">
          {s.bullets.map((b) => <span key={b.id} className="re-chip">{b.text}<button type="button" className="re-x" aria-label={`Remove ${b.text}`} onClick={() => change((d) => { const x = find(d); if (x) x.bullets = x.bullets.filter((y) => y.id !== b.id); })}><Icon name="x" size={11} /></button></span>)}
        </div>
      )}
      <input className="re-input" value={text} placeholder={s.kind === 'skills' ? 'Type a skill and press Enter' : 'Type a link and press Enter'} aria-label={s.kind === 'skills' ? 'Add a skill' : 'Add a link'}
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(text); setText(''); } }} />
      {more.length > 0 && (
        <>
          <span className="re-note">{s.kind === 'skills' ? 'From your skills' : 'From your profile'}</span>
          <div className="re-chips">{more.map((x) => <button type="button" key={x} className="re-chip" onClick={() => add(x)}><Icon name="plus" size={11} tone="soft" />{x}</button>)}</div>
        </>
      )}
    </>
  );
}

function SectionRow({ s, two, doc, source, change, selected, select, pull }: Props & { s: Sec; two: boolean }) {
  const [openItem, setOpenItem] = useState<string | null>(null);
  const open = selected === s.id;
  const find = (d: Doc) => d.sections.find((x) => x.id === s.id);
  const move: Move = (id, list, before) => change((d) => moveSection(d, id, list === 'main' || list === 'side' ? (list as Column) : null, before));
  return (
    <div className={`re-row${open ? ' is-on' : ''}${s.hidden ? ' is-hidden' : ''}`} {...sortRow('sections', s.id)}>
      <div className="re-row-head">
        <Grip group="sections" onMove={move} label={`${s.title}.`} />
        <input className="re-row-title" value={s.title} aria-label="Section name" placeholder="Section name" onChange={(e) => change((d) => { const x = find(d); if (x) x.title = e.target.value; }, `title:${s.id}`)} />
        {two && <IconBtn icon="columns" size={14} label={s.column === 'main' ? 'Move to the side column' : 'Move to the main column'} onPress={() => change((d) => moveSection(d, s.id, s.column === 'main' ? 'side' : 'main', null))} />}
        <IconBtn icon={s.hidden ? 'eye-off' : 'eye'} size={14} label={s.hidden ? 'Show on the resume' : 'Hide from the resume'} onPress={() => change((d) => { const x = find(d); if (x) x.hidden = !x.hidden; })} />
        <IconBtn icon={open ? 'chevron-up' : 'chevron-down'} label={open ? 'Close' : 'Open'} onPress={() => select(open ? null : s.id)} />
      </div>
      {open && (
        <div className="re-row-body">
          <span className="re-note">{KIND_SAYS[s.kind]}</span>
          {hasText(s.kind) && <Field label={s.kind === 'summary' ? 'Your summary' : 'Text'} tall value={s.text} on={(text) => change((d) => { const x = find(d); if (x) x.text = text; }, `text:${s.id}`)} ph="In your own words." />}
          {s.kind === 'summary' && source.about.trim() && source.about.trim() !== s.text.trim() && <div className="re-actions"><Btn small icon="user" onPress={() => change((d) => { const x = find(d); if (x) x.text = source.about.trim(); })}>Use the about text from your profile</Btn></div>}
          {hasItems(s.kind) && (
            <>
              <div className="re-list" {...sortList(`items:${s.id}`, 'all')}>
                {s.items.map((it) => <ItemRow key={it.id} s={s} it={it} source={source} change={change} pull={pull} open={openItem === it.id} setOpen={setOpenItem} />)}
              </div>
              <AddItem s={s} source={source} change={change} opened={setOpenItem} />
            </>
          )}
          {(s.kind === 'skills' || s.kind === 'links') && <Tags s={s} source={source} change={change} />}
          {(s.kind === 'certificates' || s.kind === 'custom') && (
            <>
              <Lines id={s.id} list={s.bullets} at={(d) => find(d)?.bullets} change={change} ph="A line in your own words" />
              <div className="re-actions"><Btn small icon="plus" onPress={() => change((d) => find(d)?.bullets.push(bullet()))}>Add a line</Btn></div>
            </>
          )}
          <div className="re-rule" />
          <div className="re-actions"><Btn small icon="trash-2" onPress={() => { select(null); change((d) => { d.sections = d.sections.filter((x) => x.id !== s.id); }); }}>Remove this section</Btn></div>
        </div>
      )}
    </div>
  );
}

export function ContentPanel(props: Props) {
  const { doc, source, change, selected, select } = props;
  const two = themeOf(doc.design.theme).columns === 2;
  const h = doc.header;
  const headOpen = selected === 'header';
  // A section chosen on the page is brought into view here.
  useEffect(() => {
    if (selected) document.querySelector(`.re-side [data-row="${selected}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selected]);
  const list = (which: Column | 'all') => {
    const mine = which === 'all' ? doc.sections : doc.sections.filter((s) => s.column === which);
    return (
      <div className="re-list" {...sortList('sections', which)}>
        {mine.map((s) => <div key={s.id} data-row={s.id}><SectionRow {...props} s={s} two={two} /></div>)}
        {mine.length === 0 && <div className="re-empty">Drag a section here.</div>}
      </div>
    );
  };
  const more = [source.place, ...source.links].filter((x) => x.trim() && !h.contact.some((c) => c.text.trim().toLowerCase() === x.trim().toLowerCase()));
  return (
    <div className="re-scroll" data-sort-root="" data-sort-scroll="">
      <div className="re-h">
        <span className="re-label">On the page</span>
        <Drop label="Add a section" icon="plus" width={280} menu={(close) => SECTION_KINDS.map((k) => (
          <MenuItem key={k} note={KIND_SAYS[k]} onPress={() => { const s = section(k); change((d) => { d.sections.push(s); }); select(s.id); close(); }}>{section(k).title}</MenuItem>
        ))} />
      </div>
      <div className={`re-row${headOpen ? ' is-on' : ''}`} data-row="header">
        <div className="re-row-head">
          <span className="re-grip" aria-hidden><Icon name="user" size={13} tone="soft" /></span>
          <button type="button" className="re-row-title" aria-expanded={headOpen} onClick={() => select(headOpen ? null : 'header')}>Header</button>
          <span className="re-row-kind">Always first</span>
          <IconBtn icon={headOpen ? 'chevron-up' : 'chevron-down'} label={headOpen ? 'Close' : 'Open'} onPress={() => select(headOpen ? null : 'header')} />
        </div>
        {headOpen && (
          <div className="re-row-body">
            <Field label="Name" value={h.name} on={(text) => change((d) => { d.header.name = text; }, 'h:name')} />
            <Field label="What you do, in one line" value={h.title} on={(text) => change((d) => { d.header.title = text; }, 'h:title')} />
            <span className="re-label">Contact lines</span>
            <Lines id="contact" list={h.contact} at={(d) => d.header.contact} change={change} ph="City, email, phone or link" />
            <div className="re-actions"><Btn small icon="plus" onPress={() => change((d) => { d.header.contact.push(bullet()); })}>Add a line</Btn></div>
            {more.length > 0 && <><span className="re-note">From your profile</span><div className="re-chips">{more.map((x) => <button type="button" key={x} className="re-chip" onClick={() => change((d) => { d.header.contact.push(bullet(x)); })}><Icon name="plus" size={11} tone="soft" />{x}</button>)}</div></>}
          </div>
        )}
      </div>
      {two ? (
        <>
          <div className="re-col-label"><Icon name="sidebar" size={12} tone="soft" /><span className="re-label">Main column</span></div>
          {list('main')}
          <div className="re-col-label"><Icon name="columns" size={12} tone="soft" /><span className="re-label">Side column</span></div>
          {list('side')}
        </>
      ) : list('all')}
      <span className="re-note">Drag the handle to reorder. Click any text on the page to edit it there.</span>
    </div>
  );
}
