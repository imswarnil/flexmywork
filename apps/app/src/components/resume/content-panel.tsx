// The outline of the resume editor: the header and every section, in order. A section can be dragged,
// renamed, hidden, shown again, removed, styled on its own, and opened to edit what is in it. What
// goes into a section comes from the person: typed here, or picked from their companies, projects,
// skills and log. Anything hidden from the page is still listed here, with an eye to show it again.
import { useEffect, useState } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { Drop, MenuItem, MenuLabel } from '@/components/popover';
import { KINDS, LEVELS, bullet, companyItem, hasLabel, isBlock, isProject, item as newItem, moveBullet, moveItem, moveSection, numbersIn, plain, projectItem, shapeOf, showRange, themeOf, toYm, traceDay, type Bullet, type Column, type Doc, type Item, type ListShape, type Sec, type Sel, type Source } from '@/data/resume-doc';

import { Btn, IconBtn } from './parts';
import { keyMove, sortList, sortRow, startDrag, type Move } from './sortable';
import { StylePanel } from './toolbar';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
type Props = { doc: Doc; source: Source; change: Change; sel: Sel | null; select: (sel: Sel | null) => void; pull: (sectionId: string, itemId: string) => void };

function Grip({ group, onMove, label, across }: { group: string; onMove: Move; label: string; across?: boolean }) {
  return (
    <button type="button" className="re-grip" data-sort-grip="" aria-label={`${label} Use the arrow keys to move it.`} title="Drag to move"
      onPointerDown={(e) => startDrag(e, group, onMove)} onKeyDown={(e) => keyMove(e, group, onMove, !!across)}>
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

const LABELS: Partial<Record<ListShape, [string, string]>> = { groups: ['Group', 'Skills in it'], rows: ['How well', 'Language'], links: ['Name', 'Address'], tiles: ['What it counts', 'Number'], facts: ['Fact', 'Value'] };

/** A list of lines: each can be typed in, dragged, hidden and removed. A line from the log shows its day. */
function Lines({ id, list, at, change, ph, shape = 'lines' }: { id: string; list: Bullet[]; at: (doc: Doc) => Bullet[] | undefined; change: Change; ph: string; shape?: ListShape }) {
  const group = `panel-lines:${id}`;
  const move: Move = (bid, _l, before) => change((d) => { const all = at(d); if (!all) return; const from = all.findIndex((x) => x.id === bid); if (from < 0 || before === bid) return; const [one] = all.splice(from, 1); const to = before ? all.findIndex((x) => x.id === before) : -1; all.splice(to < 0 ? all.length : to, 0, one); });
  if (!list.length) return null;
  const names = LABELS[shape];
  const set = (b: Bullet, key: 'text' | 'label') => (value: string) => change((d) => { const x = at(d)?.find((y) => y.id === b.id); if (x) x[key] = value.replace(/\n/g, ' '); }, `${key}:${b.id}`);
  return (
    <div className="re-list" {...sortList(group, 'all')}>
      {list.map((b) => (
        <div key={b.id} className={`re-line${b.hidden ? ' is-hidden' : ''}`} {...sortRow(group, b.id)}>
          <Grip group={group} onMove={move} label="Line." />
          <div className="re-line-main">
            {names && hasLabel(shape) && <input className="re-input is-label" value={b.label ?? ''} placeholder={names[0]} aria-label={names[0]} onChange={(e) => set(b, 'label')(e.target.value)} />}
            <textarea className="re-input" rows={1} value={b.text} placeholder={names ? names[1] : ph} aria-label={names ? names[1] : ph} onChange={(e) => set(b, 'text')(e.target.value)} />
            {shape === 'bars' && (
              <span className="re-select-wrap">
                <select className="re-select" value={b.level ?? 0} aria-label="Level" onChange={(e) => change((d) => { const x = at(d)?.find((y) => y.id === b.id); if (x) x.level = Number(e.target.value) || undefined; })}>
                  <option value={0}>No level</option>
                  {LEVELS.map((l, n) => <option key={l} value={n + 1}>{l}</option>)}
                </select>
                <Icon name="chevron-down" size={14} tone="soft" />
              </span>
            )}
            {b.from && <span className="re-trace" title="Your own words, from your log"><Icon name="book-open" size={11} color="#0f8f86" />from {traceDay(b.from.date)}</span>}
          </div>
          <IconBtn icon={b.hidden ? 'eye-off' : 'eye'} size={13} label={b.hidden ? 'Show on the resume' : 'Hide from the resume'} onPress={() => change((d) => { const x = at(d)?.find((y) => y.id === b.id); if (x) x.hidden = !x.hidden; })} />
          <IconBtn icon="x" size={14} label="Remove this line" onPress={() => change((d) => { const all = at(d); const i = all?.findIndex((y) => y.id === b.id) ?? -1; if (all && i >= 0) all.splice(i, 1); })} />
        </div>
      ))}
    </div>
  );
}

function ItemRow({ s, it, change, pull, open, setOpen }: { s: Sec; it: Item; change: Change; pull: Props['pull']; open: boolean; setOpen: (id: string | null) => void }) {
  const find = (d: Doc) => d.sections.find((x) => x.id === s.id)?.items.find((x) => x.id === it.id);
  const set = (key: 'title' | 'org' | 'place' | 'start' | 'end' | 'tech' | 'link') => (text: string) => change((d) => { const x = find(d); if (x) x[key] = text; }, `${key}:${it.id}`);
  const tidy = (key: 'start' | 'end') => () => { const now = toYm(it[key]); if (now !== it[key]) change((d) => { const x = find(d); if (x) x[key] = now; }); };
  const move: Move = (id, list, before) => change((d) => moveItem(d, id, list, before));
  const title = [it.title, it.org].map(plain).filter((t) => t.trim()).join(', ') || 'Untitled';
  const fromLog = it.bullets.filter((b) => b.from).length;
  const info = KINDS[s.kind];
  return (
    <div className={`re-sub${it.hidden ? ' is-hidden' : ''}`} {...sortRow('panel-items', it.id)}>
      <div className="re-row-head">
        <Grip group="panel-items" onMove={move} label={`${title}.`} />
        <button type="button" className="re-row-title" aria-expanded={open} onClick={() => setOpen(open ? null : it.id)}>{title}</button>
        <span className="re-row-kind">{showRange(it, 'year')}</span>
        <IconBtn icon={it.hidden ? 'eye-off' : 'eye'} size={13} label={it.hidden ? 'Show on the resume' : 'Hide from the resume'} onPress={() => change((d) => { const x = find(d); if (x) x.hidden = !x.hidden; })} />
        <IconBtn icon={open ? 'chevron-up' : 'chevron-down'} label={open ? 'Close' : 'Open'} onPress={() => setOpen(open ? null : it.id)} />
      </div>
      {open && (
        <div className="re-row-body">
          <div className="re-two"><Field label={info.ph.title ?? 'Title'} value={it.title} on={set('title')} /><Field label={info.ph.org ?? 'Where'} value={it.org} on={set('org')} /></div>
          <Field label="Place" value={it.place} on={set('place')} />
          <div className="re-two" onBlur={() => { tidy('start')(); tidy('end')(); }}>
            <Field label="Start" value={it.start} on={set('start')} ph="2024-05 or May 2024" /><Field label="End" value={it.end} on={set('end')} ph="Empty means now" />
          </div>
          {isProject(s.kind) && <div className="re-two"><Field label="Tools used" value={it.tech ?? ''} on={set('tech')} ph="Go, PostgreSQL" /><Field label="Link" value={it.link ?? ''} on={set('link')} ph="yourproject.example" /></div>}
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
  if (!isProject(s.kind)) return <div className="re-actions"><Btn small icon="plus" onPress={() => add(newItem())}>Add one</Btn></div>;
  const left = source.projects.filter((p) => !has('project', p.id));
  const side = left.filter((p) => !p.companyId), work = left.filter((p) => p.companyId);
  return (
    <div className="re-actions">
      <Drop label="Add a project" icon="plus" width={300} menu={(close) => <>
        {side.length > 0 && <MenuLabel>Your side projects</MenuLabel>}
        {side.map((p) => <MenuItem key={p.id} note={p.role} onPress={() => { add(projectItem(p, source)); close(); }}>{p.name}</MenuItem>)}
        {work.length > 0 && <MenuLabel>Your company projects</MenuLabel>}
        {work.map((p) => <MenuItem key={p.id} note={source.companies.find((c) => c.id === p.companyId)?.name} onPress={() => { add(projectItem(p, source)); close(); }}>{p.name}</MenuItem>)}
        <MenuItem icon="plus" onPress={() => { add(newItem()); close(); }}>An empty one</MenuItem>
      </>} />
    </div>
  );
}

/** Tags as chips: drag to reorder, type to add, or take one from what the person has saved. */
function Tags({ s, source, change }: { s: Sec; source: Source; change: Change }) {
  const [text, setText] = useState('');
  const find = (d: Doc) => d.sections.find((x) => x.id === s.id);
  const have = new Set(s.bullets.map((b) => plain(b.text).trim().toLowerCase()));
  const more = (s.kind === 'skills' ? source.skills : []).filter((x) => !have.has(x.toLowerCase()));
  const add = (value: string) => { const t = value.trim(); if (t && !have.has(t.toLowerCase())) change((d) => find(d)?.bullets.push(bullet(t))); };
  const group = `panel-tags:${s.id}`;
  const move: Move = (id, _l, before) => change((d) => moveBullet(d, id, s.id, null, before));
  const word = s.kind === 'skills' ? 'skill' : 'one';
  return (
    <>
      {s.bullets.length > 0 && (
        <div className="re-chips" {...sortList(group, 'all', { wrap: true })}>
          {s.bullets.map((b) => (
            <span key={b.id} className={`re-chip is-drag${b.hidden ? ' is-hidden' : ''}`} {...sortRow(group, b.id)}>
              <button type="button" className="re-chip-grip" data-sort-grip="" aria-label={`${plain(b.text) || 'Empty'}. Use the arrow keys to move it.`} title="Drag to move" onPointerDown={(e) => startDrag(e, group, move)} onKeyDown={(e) => keyMove(e, group, move, false)}><Icon name="more-vertical" size={11} tone="soft" /></button>
              {plain(b.text) || <i>empty</i>}
              <button type="button" className="re-x" aria-label={`Remove ${plain(b.text)}`} onClick={() => change((d) => { const x = find(d); if (x) x.bullets = x.bullets.filter((y) => y.id !== b.id); })}><Icon name="x" size={11} /></button>
            </span>
          ))}
        </div>
      )}
      <input className="re-input" value={text} placeholder={`Type ${word === 'skill' ? 'a skill' : 'one'} and press Enter`} aria-label={`Add ${word === 'skill' ? 'a skill' : 'one'}`}
        onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(text); setText(''); } }} />
      {more.length > 0 && (
        <>
          <span className="re-note">From your skills</span>
          <div className="re-chips">{more.map((x) => <button type="button" key={x} className="re-chip" onClick={() => add(x)}><Icon name="plus" size={11} tone="soft" />{x}</button>)}</div>
        </>
      )}
    </>
  );
}

function SectionRow({ s, two, doc, source, change, sel, select, pull }: Props & { s: Sec; two: boolean }) {
  const [openItem, setOpenItem] = useState<string | null>(null);
  const [styling, setStyling] = useState(false);
  const open = sel?.sec === s.id;
  const info = KINDS[s.kind], shape = shapeOf(s);
  const find = (d: Doc) => d.sections.find((x) => x.id === s.id);
  const move: Move = (id, list, before) => change((d) => moveSection(d, id, list === 'main' || list === 'side' ? (list as Column) : null, before));
  const numbers = shape === 'tiles' && open ? numbersIn(doc).filter((n) => !s.bullets.some((b) => plain(b.text).trim() === n.number)) : [];
  const links = shape === 'links' ? source.links.filter((l) => l.trim() && !s.bullets.some((b) => plain(b.text).trim().toLowerCase() === l.trim().toLowerCase())) : [];
  return (
    <div className={`re-row${open ? ' is-on' : ''}${s.hidden ? ' is-hidden' : ''}`} {...sortRow('sections', s.id)}>
      <div className="re-row-head">
        <Grip across group="sections" onMove={move} label={`${s.title}.`} />
        <span className="re-row-ico" aria-hidden><Icon name={info.icon as IconName} size={13} tone="soft" /></span>
        {isBlock(s.kind)
          ? <button type="button" className="re-row-title" onClick={() => select(open ? null : { sec: s.id })}>{info.title}</button>
          : <input className="re-row-title" value={s.title} aria-label="Section name" placeholder="Section name" onFocus={() => { if (!open) select({ sec: s.id }); }} onChange={(e) => change((d) => { const x = find(d); if (x) x.title = e.target.value; }, `title:${s.id}`)} />}
        {two && <IconBtn icon="columns" size={14} label={s.column === 'main' ? 'Move to the side column' : 'Move to the main column'} onPress={() => change((d) => moveSection(d, s.id, s.column === 'main' ? 'side' : 'main', null))} />}
        <IconBtn icon={s.hidden ? 'eye-off' : 'eye'} size={14} label={s.hidden ? 'Show on the resume' : 'Hide from the resume'} onPress={() => change((d) => { const x = find(d); if (x) x.hidden = !x.hidden; })} />
        <IconBtn icon={open ? 'chevron-up' : 'chevron-down'} label={open ? 'Close' : 'Open'} onPress={() => select(open ? null : { sec: s.id })} />
      </div>
      {open && (
        <div className="re-row-body">
          <span className="re-note">{info.says}.</span>
          {info.text && <Field label={s.kind === 'summary' ? 'Your summary' : 'Text'} tall value={s.text} on={(text) => change((d) => { const x = find(d); if (x) x.text = text; }, `text:${s.id}`)} ph="In your own words." />}
          {s.kind === 'summary' && source.about.trim() && source.about.trim() !== s.text.trim() && <div className="re-actions"><Btn small icon="user" onPress={() => change((d) => { const x = find(d); if (x) x.text = source.about.trim(); })}>Use the about text from your profile</Btn></div>}
          {info.items && (
            <>
              <div className="re-list" {...sortList('panel-items', s.id)}>
                {s.items.map((it) => <ItemRow key={it.id} s={s} it={it} change={change} pull={pull} open={openItem === it.id} setOpen={setOpenItem} />)}
              </div>
              <AddItem s={s} source={source} change={change} opened={setOpenItem} />
            </>
          )}
          {shape === 'tags' && <Tags s={s} source={source} change={change} />}
          {shape && shape !== 'tags' && (
            <>
              <Lines id={s.id} list={s.bullets} at={(d) => find(d)?.bullets} change={change} ph="A line in your own words" shape={shape} />
              <div className="re-actions"><Btn small icon="plus" onPress={() => change((d) => find(d)?.bullets.push(bullet()))}>{shape === 'tiles' ? 'Add a tile' : shape === 'lines' ? 'Add a line' : 'Add a row'}</Btn></div>
            </>
          )}
          {links.length > 0 && <><span className="re-note">From your profile</span><div className="re-chips">{links.map((x) => <button type="button" key={x} className="re-chip" onClick={() => change((d) => find(d)?.bullets.push(bullet(x)))}><Icon name="plus" size={11} tone="soft" />{x}</button>)}</div></>}
          {numbers.length > 0 && (
            <>
              <span className="re-note">Numbers you typed on this resume. Pick one to make it a tile, then say what it counts.</span>
              <div className="re-chips">{numbers.map((n) => <button type="button" key={`${n.number}|${n.line}`} className="re-chip" title={n.line} onClick={() => change((d) => { const x = find(d); if (!x) return; const spare = x.bullets.find((b) => !plain(b.text).trim() && !plain(b.label ?? '').trim()); if (spare) spare.text = n.number; else x.bullets.push(bullet(n.number)); })}><Icon name="plus" size={11} tone="soft" />{n.number}</button>)}</div>
            </>
          )}
          <button type="button" className="re-fold" aria-expanded={styling} onClick={() => setStyling((x) => !x)}><Icon name="sliders" size={12} tone="soft" /><span>Style of this section</span><Icon name={styling ? 'chevron-up' : 'chevron-down'} size={13} tone="soft" /></button>
          {styling && <StylePanel s={s} two={two} change={change} />}
          <div className="re-rule" />
          <div className="re-actions"><Btn small icon="trash-2" onPress={() => { select(null); change((d) => { d.sections = d.sections.filter((x) => x.id !== s.id); }); }}>Remove this section</Btn></div>
        </div>
      )}
    </div>
  );
}

export function ContentPanel(props: Props) {
  const { doc, source, change, sel, select } = props;
  const two = themeOf(doc.design.theme).columns === 2;
  const h = doc.header;
  const headOpen = sel?.sec === 'header';
  const picked = sel?.sec ?? null;
  // A section chosen on the page is brought into view here.
  useEffect(() => {
    if (picked) document.querySelector(`.re-side [data-row="${picked}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [picked]);
  const list = (which: Column | 'all') => {
    const mine = which === 'all' ? doc.sections : doc.sections.filter((s) => s.column === which);
    return (
      <div className="re-list" {...sortList('sections', which)}>
        {mine.map((s) => <div key={s.id} data-row={s.id}><SectionRow {...props} s={s} two={two} /></div>)}
        {mine.length === 0 && <div className="re-empty">Drag a section here.</div>}
      </div>
    );
  };
  const more = [source.place, ...source.links].filter((x) => x.trim() && !h.contact.some((c) => plain(c.text).trim().toLowerCase() === x.trim().toLowerCase()));
  return (
    <div className="re-scroll" data-sort-root="" data-sort-scroll="">
      <div className="re-h"><span className="re-label">On the page</span><span className="re-note">{doc.sections.filter((s) => !s.hidden).length} shown{doc.sections.some((s) => s.hidden) ? `, ${doc.sections.filter((s) => s.hidden).length} hidden` : ''}</span></div>
      <div className={`re-row${headOpen ? ' is-on' : ''}`} data-row="header">
        <div className="re-row-head">
          <span className="re-grip" aria-hidden><Icon name="user" size={13} tone="soft" /></span>
          <button type="button" className="re-row-title" aria-expanded={headOpen} onClick={() => select(headOpen ? null : { sec: 'header' })}>Header</button>
          <span className="re-row-kind">Always first</span>
          <IconBtn icon={headOpen ? 'chevron-up' : 'chevron-down'} label={headOpen ? 'Close' : 'Open'} onPress={() => select(headOpen ? null : { sec: 'header' })} />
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
      <span className="re-note">Drag the handle to reorder. Click any text on the page to edit it there. Bold and links typed on the page show here as stars and brackets.</span>
    </div>
  );
}
