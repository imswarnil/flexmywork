// The Sections panel: everything on the page as one list, in the places it stands. A handle to drag (or the arrow
// keys, or its menu), an eye to hide, and a press on a name to go there. A section opens to show how it is
// drawn and what is in it, which is moved, hidden and removed the same way.
import './outline.css';

import { useState, type ReactNode } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { Popover } from '@/components/popover';
import { detailInfo } from '@/data/resume-details';
import { KINDS, bullet, detailShown, hasBullets, isBlock, isProject, item as newItem, linesAt, moveBullet, moveItem, moveSection, plain, removeEl, shapeOf, type Bullet, type Column, type Doc, type Item, type Sec, type Sel, type Source } from '@/data/resume-doc';
import { layoutOf, logosFit } from '@/data/resume-layout';

import { ElMenu } from './el-menu';
import { FigurePicks } from './figure-picks';
import { LogoPicker } from './logo-picker';
import { showMarks } from './marks';
import { Btn, IconBtn, Switch, rectOf, type Spot } from './parts';
import { PlainNote } from './plain-note';
import { keyMove, sortList, sortRow, startDrag, type Move } from './sortable';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
export type PanelDo = { change: Change; goTo: (sel: Sel) => void; gone: (what: string) => void };

export const nameOf = (s: Sec) => plain(s.title).trim() || KINDS[s.kind].title;
const Dots = () => <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true">{[2, 8, 14].map((y) => <g key={y}><circle cx="2" cy={y} r="1.5" /><circle cx="8" cy={y} r="1.5" /></g>)}</svg>;

/** The handle of a row: drag it, move it with the arrow keys, or press it for the menu. */
export function Grip({ name, group, move, across, onPress }: { name: string; group: string; move: Move; across?: boolean; onPress?: (at: Spot) => void }) {
  return (
    <button type="button" className="ol-grip" data-sort-grip="" title={onPress ? 'Drag to move. Press for more.' : 'Drag to move'} aria-label={`Move ${name}. Drag it, or use the arrow keys.${onPress ? ' Press for more.' : ''}`}
      onPointerDown={(e) => startDrag(e, group, move)} onKeyDown={(e) => keyMove(e, group, move, !!across)} onClick={(e) => onPress?.(rectOf(e.currentTarget))}><Dots /></button>
  );
}

export function SectionsPanel({ doc, source, act, sel, toDetails, toAdd }: { doc: Doc; source: Source; act: PanelDo; sel: Sel | null; toDetails: () => void; toAdd: () => void }) {
  const layout = layoutOf(doc.design), { change } = act, [open, setOpen] = useState<string | null>(null);
  const move: Move = (id, list, before) => change((d) => moveSection(d, id, list === 'main' || list === 'side' ? list : null, before));
  const regions: { list: Column | 'all'; name: string }[] = !layout.two ? [{ list: 'all', name: 'On the page' }] : (layout.plan === 'left' ? (['side', 'main'] as const) : (['main', 'side'] as const)).map((c) => ({ list: c, name: layout.names[c] }));
  const flip = (id: string) => setOpen(open === id ? null : id);
  return (
    <div className="ol">
      <div className="ol-top"><Btn main icon="plus" onPress={toAdd}>Add a section</Btn></div>
      <Region name="Top of the page">
        <ul className="ol-list"><HeaderRow doc={doc} act={act} open={open === 'header'} flip={() => flip('header')} toDetails={toDetails} /></ul>
      </Region>
      <div data-sort-root="">
        {regions.map((r) => {
          const mine = doc.sections.filter((s) => r.list === 'all' || s.column === r.list);
          return (
            <Region key={r.list} name={r.name}>
              <ul className="ol-list" {...sortList('outline', r.list, { lane: true })}>
                {mine.map((s) => <SectionRow key={s.id} s={s} doc={doc} source={source} act={act} move={move} two={layout.two} on={sel?.sec === s.id} open={open === s.id} flip={() => flip(s.id)} />)}
                {!mine.length && <li className="ol-none">{layout.two ? 'Drag a section here' : 'Nothing here yet. Add a section to begin.'}</li>}
              </ul>
            </Region>
          );
        })}
      </div>
    </div>
  );
}
const Region = ({ name, children }: { name: string; children: ReactNode }) => <section className="ol-region" aria-label={name}><h3>{name}</h3>{children}</section>;

/** One row: its handle or picture, its name, and what stands at its end. */
function Row({ name, note, icon, grip, off, on, open, flip, go, end, edit }: { name: string; note?: string; icon?: ReactNode; grip?: ReactNode; off?: boolean; on?: boolean; open?: boolean; flip?: () => void; go: () => void; end?: ReactNode; edit?: ReactNode }) {
  return (
    <div className={`ol-row${off ? ' is-off' : ''}${on ? ' is-on' : ''}`}>
      {grip}{icon}
      {edit ?? <button type="button" className="ol-name" title={`Go to ${name}`} onClick={go}><span>{name}</span>{note && <small>{note}</small>}</button>}
      <span className="ol-end">{end}</span>
      {flip && <IconBtn size={16} icon={open ? 'chevron-up' : 'chevron-down'} label={open ? `Close ${name}` : `Open ${name}`} onPress={flip} />}
    </div>
  );
}

function HeaderRow({ doc, act, open, flip, toDetails }: { doc: Doc; act: PanelDo; open: boolean; flip: () => void; toDetails: () => void }) {
  const move: Move = (id, _list, before) => act.change((d) => moveBullet(d, id, 'header', null, before));
  return (
    <li>
      <Row name={plain(doc.header.name).trim() || 'Your name'} note={`${doc.header.contact.filter((c) => !c.hidden && plain(c.text).trim()).length || 'No'} details`} icon={<i className="ol-icon"><Icon name="user" size={16} tone="soft" /></i>} open={open} flip={flip} go={toDetails} />
      {open && (
        <div className="ol-in">
          <ul className="ol-items" {...sortList('o-details', 'details', { lane: true })}>
            {doc.header.contact.map((c) => { const { kind, text, name } = detailShown(c); return <LineRow key={c.id} b={c} at={{ sec: 'header', line: c.id }} name={name || text || detailInfo(kind).label} group="o-details" move={move} act={act} icon={<i className="ol-icon"><Icon name={detailInfo(kind).icon} size={14} tone="soft" /></i>} />; })}
          </ul>
          <button type="button" className="ed-link" onClick={toDetails}>Change your details and photo</button>
        </div>
      )}
    </li>
  );
}

function SectionRow({ s, doc, source, act, move, two, on, open, flip }: { s: Sec; doc: Doc; source: Source; act: PanelDo; move: Move; two: boolean; on: boolean; open: boolean; flip: () => void }) {
  const [menu, setMenu] = useState<Spot | null>(null), [naming, setNaming] = useState(false), name = nameOf(s), info = KINDS[s.kind], { change } = act, count = s.items.length || (hasBullets(s.kind) ? s.bullets.filter((b) => plain(b.text).trim()).length : 0);
  const title = (t: string) => change((d) => { const x = d.sections.find((y) => y.id === s.id); if (x) x.title = t; }, `o:${s.id}:t`);
  return (
    <li {...sortRow('outline', s.id)} data-sort-name={name}>
      <Row name={name} note={count > 1 ? String(count) : undefined} off={s.hidden} on={on} open={open} flip={isBlock(s.kind) ? undefined : flip} go={() => act.goTo({ sec: s.id })}
        grip={<Grip name={name} group="outline" move={move} across={two} onPress={setMenu} />} icon={<i className="ol-icon"><Icon name={info.icon as IconName} size={16} tone="soft" /></i>}
        edit={naming ? <input className="ol-input" autoFocus defaultValue={s.title} maxLength={80} placeholder={info.title} aria-label={`Name of ${name}`} onFocus={(e) => e.target.select()} onChange={(e) => title(e.target.value)} onBlur={() => setNaming(false)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') setNaming(false); }} /> : undefined}
        end={<>
          <IconBtn size={16} icon={s.hidden ? 'eye-off' : 'eye'} label={s.hidden ? `Show ${name}` : `Hide ${name}`} on={s.hidden} onPress={() => change((d) => { const x = d.sections.find((y) => y.id === s.id); if (x) x.hidden = !x.hidden; })} />
          <IconBtn size={16} icon="more-horizontal" label={`More for ${name}`} onPress={() => { const el = document.querySelector(`[data-sort-group="outline"][data-sort-id="${s.id}"] .ol-end`); if (el) setMenu(rectOf(el)); }} />
        </>} />
      {open && !isBlock(s.kind) && <Inside s={s} doc={doc} source={source} act={act} />}
      <Popover at={menu} onClose={() => setMenu(null)} width={250}>{menu && <ElMenu doc={doc} of={{ sec: s.id }} act={{ change, gone: () => act.gone(`${name} was removed.`), rename: isBlock(s.kind) ? undefined : () => setNaming(true) }} close={() => setMenu(null)} />}</Popover>
    </li>
  );
}

/** What a section holds, and how it is drawn. */
function Inside({ s, doc, source, act }: { s: Sec; doc: Doc; source: Source; act: PanelDo }) {
  const info = KINDS[s.kind], { change } = act, shape = shapeOf(s), mine = (d: Doc) => d.sections.find((x) => x.id === s.id), fits = logosFit(doc.design), logos = !!s.style?.logos, skills = s.kind === 'skills';
  const items: Move = (id, list, before) => change((d) => moveItem(d, id, list, before)), lines: Move = (id, _l, before) => change((d) => moveBullet(d, id, s.id, null, before));
  const has = s.kind === 'experience' || s.kind === 'education' || s.kind === 'volunteering' || s.kind === 'timeline';
  const add = () => {
    const b = bullet(), one = newItem({ bullets: s.kind === 'education' ? [] : [bullet()] });
    change((d) => { const x = mine(d); if (x) { if (info.items) x.items.push(one); else x.bullets.push(b); } });
    act.goTo(info.items ? { sec: s.id, item: one.id } : { sec: s.id, line: b.id });
  };
  return (
    <div className="ol-in">
      {info.variants && <label className="ed-pick"><span>Show as</span><select value={s.variant ?? info.variants[0].id} onChange={(e) => change((d) => { const x = mine(d); if (x) x.variant = e.target.value; })}>{info.variants.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select></label>}
      {info.items && <Switch on={s.style?.dates !== false} onChange={(dates) => change((d) => { const x = mine(d); if (x) x.style = { ...x.style, dates }; })}>Dates</Switch>}
      {(isProject(s.kind) || !!s.style?.grid) && <Switch on={!!s.style?.grid} onChange={(grid) => change((d) => { const x = mine(d); if (x) x.style = { ...x.style, grid }; })}>Two beside each other</Switch>}
      {s.kind === 'achievements' && <FigurePicks doc={doc} source={source} sec={s.id} put={(add) => change(add)} />}
      {(skills || has) && <Switch on={logos} onChange={(v) => void showMarks(doc, s.id, v, source, change)}>{skills ? 'Logos beside the skills' : s.kind === 'experience' ? 'Company icons' : 'Small icons'}</Switch>}
      {logos && !fits && <PlainNote doc={doc} change={change} what={skills ? 'logos' : 'icons'} />}
      {info.items && <ul className="ol-items" {...sortList('o-items', s.id, { lane: true })}>{s.items.map((i) => <ItemRow key={i.id} i={i} s={s} move={items} act={act} />)}</ul>}
      {shape && s.bullets.length > 0 && <ul className="ol-items" {...sortList(`o-lines:${s.id}`, s.id, { lane: true })}>
        {s.bullets.map((b) => <LineRow key={b.id} b={b} at={{ sec: s.id, line: b.id }} name={[plain(b.label ?? ''), plain(b.text)].map((t) => t.trim()).filter(Boolean).join(': ') || 'Empty'} group={`o-lines:${s.id}`} move={lines} act={act}
          icon={skills && logos && fits && shape !== 'groups' ? <LogoPicker b={b} set={(logo) => change((d) => { const x = mine(d)?.bullets.find((y) => y.id === b.id); if (!x) return; if (logo === undefined) delete x.logo; else x.logo = logo; })} /> : undefined} />)}
      </ul>}
      {(info.items || shape) && <button type="button" className="ed-link" onClick={add}>{s.kind === 'experience' ? 'Add a job' : 'Add one'}</button>}
      {!info.items && !shape && <button type="button" className="ed-link" onClick={() => act.goTo({ sec: s.id })}>Write it on the page</button>}
    </div>
  );
}

/** The eye and the bin of a row. */
const Ends = ({ name, hidden, flip, remove }: { name: string; hidden?: boolean; flip: () => void; remove: () => void }) => <>
  <IconBtn size={15} icon={hidden ? 'eye-off' : 'eye'} label={hidden ? `Show ${name}` : `Hide ${name}`} on={!!hidden} onPress={flip} />
  <IconBtn size={15} icon="trash-2" label={`Remove ${name}`} onPress={remove} />
</>;
function ItemRow({ i, s, move, act }: { i: Item; s: Sec; move: Move; act: PanelDo }) {
  const a = plain(i.title).trim(), b = plain(i.org).trim(), name = a || b || KINDS[s.kind].ph.title || 'Empty', at = { sec: s.id, item: i.id };
  return (
    <li {...sortRow('o-items', i.id)} data-sort-name={name}>
      <Row name={name} note={a ? b : undefined} off={i.hidden} go={() => act.goTo(at)} grip={<Grip name={name} group="o-items" move={move} />}
        end={<Ends name={name} hidden={i.hidden} flip={() => act.change((d) => { const x = d.sections.find((y) => y.id === s.id)?.items.find((y) => y.id === i.id); if (x) x.hidden = !x.hidden; })} remove={() => { act.change((d) => removeEl(d, at)); act.gone(`${name} was removed.`); }} />} />
    </li>
  );
}
function LineRow({ b, at, name, group, move, act, icon }: { b: Bullet; at: Sel; name: string; group: string; move: Move; act: PanelDo; icon?: ReactNode }) {
  return (
    <li {...sortRow(group, b.id)} data-sort-name={name}>
      <Row name={name} icon={icon} off={b.hidden} go={() => act.goTo(at)} grip={<Grip name={name} group={group} move={move} />}
        end={<Ends name={name} hidden={b.hidden} flip={() => act.change((d) => { const x = linesAt(d, at.sec)?.find((y) => y.id === b.id); if (x) x.hidden = !x.hidden; })} remove={() => { act.change((d) => removeEl(d, at)); act.gone(`${name.length > 40 ? `${name.slice(0, 40)}...` : name} was removed.`); }} />} />
    </li>
  );
}
