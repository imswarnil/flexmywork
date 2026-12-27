// The Details panel: who it is, how to reach them, and the photo. Each detail is one row with its own small picture:
// dragged into order, hidden, or shown without its icon. Addresses are written the short way.
import './outline.css';

import { useRef, useState } from 'react';

import { Icon } from '@/components/icon';
import { MenuItem, MenuLabel } from '@/components/popover';
import { DETAILS, detailInfo, detailOf, retype, siteOf, tidyDetail, type DetailKind } from '@/data/resume-details';
import { bullet, detail, moveBullet, plain, type Bullet, type Doc, type Source } from '@/data/resume-doc';
import { PHOTO_SHAPES, PHOTO_SIDES, headerOf, layoutOf, logosFit, photoOf } from '@/data/resume-layout';

import { iconForLink, markFrom } from './marks';
import { Btn, IconBtn, Menu, Part, Seg, Switch } from './parts';
import { photoFrom } from './photo';
import { PlainNote } from './plain-note';
import { Grip } from './sections-panel';
import { sortList, sortRow, type Move } from './sortable';

type Change = (fn: (doc: Doc) => void, key?: string) => void;

export function DetailsPanel({ doc, source, change, gone }: { doc: Doc; source: Source; change: Change; gone: (what: string) => void }) {
  const h = doc.header, d = doc.design, fits = logosFit(d), [fresh, setFresh] = useState<string | null>(null), [asked, setAsked] = useState(false);
  const kinds = h.contact.map((c) => detailOf(c.as, plain(c.text))), left = DETAILS.filter((k) => k.id === 'link' || !kinds.includes(k.id));
  const move: Move = (id, _list, before) => change((x) => moveBullet(x, id, 'header', null, before));
  const have = new Set(h.contact.map((c) => plain(c.text).trim().toLowerCase())), known = [source.place, ...source.links].map((t) => t.trim()).filter(Boolean).map((t) => detail(t)).filter((b) => !have.has(b.text.toLowerCase()));
  const add = (as: DetailKind) => { const one: Bullet = { ...bullet(), as }; setFresh(one.id); change((x) => { x.header.contact.push(one); }); };
  const icons = (on: boolean) => { if (on && !fits) { setAsked(true); return; } setAsked(false); change((x) => { x.design = { ...x.design, icons: on }; }); };
  return (
    <>
      <Part>
        <label className="ed-field"><span>Your name</span><input className="ed-input" value={plain(h.name)} maxLength={120} onChange={(e) => change((x) => { x.header.name = e.target.value; }, 'd:n')} /></label>
        <label className="ed-field"><span>What you do</span><input className="ed-input" value={plain(h.title)} maxLength={160} placeholder="In a few words" onChange={(e) => change((x) => { x.header.title = e.target.value; }, 'd:t')} /></label>
      </Part>
      <Part title="How to reach you">
        <Seg label="How they are shown" options={[{ id: 'icons', label: 'Icon and text' }, { id: 'text', label: 'Text only' }]} value={d.icons ? 'icons' : 'text'} onChange={(v) => icons(v === 'icons')} />
        {asked && !fits && !d.icons && <PlainNote doc={doc} change={change} what="icons" />}
        <ul className="dt" data-sort-root="" {...sortList('dt', 'details', { lane: true })}>
          {h.contact.map((c, n) => <DetailRow key={c.id} c={c} kind={kinds[n]} icons={d.icons} fresh={fresh === c.id} source={source} move={move} change={change} remove={() => { change((x) => { x.header.contact = x.header.contact.filter((y) => y.id !== c.id); }); gone(`${detailInfo(kinds[n]).label} was removed.`); }} />)}
        </ul>
        {known.length > 0 && <div className="ed-chips"><span className="ed-note">From your profile</span>{known.map((b) => <Btn small key={b.text} icon="plus" onPress={() => change((x) => { x.header.contact.push(b); })}>{b.text}</Btn>)}</div>}
        <div className="ed-chips" role="group" aria-label="Add a detail">{left.map((k) => <button type="button" className="dt-add" key={k.id} onClick={() => add(k.id)}><Icon name={k.icon} size={15} tone="soft" />{k.label}</button>)}</div>
      </Part>
      <Photo doc={doc} change={change} />
    </>
  );
}

function DetailRow({ c, kind, icons, fresh, source, move, change, remove }: { c: Bullet; kind: DetailKind; icons: boolean; fresh: boolean; source: Source; move: Move; change: Change; remove: () => void }) {
  const info = detailInfo(kind), text = plain(c.text), named = kind === 'link' || kind === 'portfolio' || !!c.label;
  const set = (fn: (b: Bullet) => void, key?: string) => change((d) => { const b = d.header.contact.find((x) => x.id === c.id); if (b) fn(b); }, key);
  const icon = kind === 'website' || kind === 'portfolio' || kind === 'link' ? iconForLink(text, source) : '';
  const takeMark = async () => { const mark = await markFrom(icon); if (mark) set((b) => { b.mark = mark; }); };
  return (
    <li {...sortRow('dt', c.id)} data-sort-name={text || info.label} className={c.hidden ? 'is-off' : undefined}>
      <Grip name={text || info.label} group="dt" move={move} />
      <Menu label={`${info.label}. What it is, and its icon`} className={`dt-kind${icons && !c.bare ? ' is-on' : ''}`} width={236} button={c.mark ? <img src={c.mark} alt="" /> : <Icon name={info.icon} size={16} color="currentColor" />}>
        {(close) => <>
          <MenuItem icon={c.bare ? 'square' : 'check-square'} note={icons ? undefined : 'Icons are off for all of them now'} onPress={() => { set((b) => { if (b.bare) delete b.bare; else b.bare = true; }); close(); }}>Show its icon</MenuItem>
          {!!icon && !c.mark && <MenuItem icon="image" note={siteOf(text)} onPress={() => { void takeMark(); close(); }}>Use the icon of the site</MenuItem>}
          {!!c.mark && <MenuItem icon="rotate-ccw" onPress={() => { set((b) => { delete b.mark; }); close(); }}>Use the drawing again</MenuItem>}
          <MenuLabel>What it is</MenuLabel>
          {DETAILS.map((k) => <MenuItem key={k.id} icon={k.icon} selected={kind === k.id} onPress={() => { set((b) => { b.as = k.id; }); close(); }}>{k.label}</MenuItem>)}
        </>}
      </Menu>
      <span className="dt-in">
        <input aria-label={info.label} autoFocus={fresh} value={text} maxLength={200} placeholder={info.ph} onChange={(e) => set((b) => { retype(b, 'text', e.target.value); b.as = kind; }, `d:${c.id}`)} onBlur={() => { const short = tidyDetail(kind, text); if (short !== c.text) set((b) => { b.text = short; }, `d:${c.id}`); }} />
        {named && <input aria-label={`Words shown for ${text || info.label}`} value={c.label ?? ''} maxLength={60} placeholder="Words shown instead, if any" onChange={(e) => set((b) => { b.label = e.target.value; }, `d:${c.id}:l`)} />}
      </span>
      <IconBtn size={15} icon={c.hidden ? 'eye-off' : 'eye'} label={c.hidden ? `Show ${info.label}` : `Hide ${info.label}`} on={!!c.hidden} onPress={() => set((b) => { b.hidden = !b.hidden; })} />
      <IconBtn size={15} icon="trash-2" label={`Remove ${info.label}`} onPress={remove} />
    </li>
  );
}

function Photo({ doc, change }: { doc: Doc; change: Change }) {
  const pick = useRef<HTMLInputElement>(null), [problem, setProblem] = useState(''), g = doc.design, on = !!g.photo, has = doc.header.photo, look = photoOf(g), centred = headerOf(g) === 'centre';
  const set = (part: Partial<Doc['design']>) => change((d) => { d.design = { ...d.design, ...part }; });
  const take = async (file?: File) => {
    if (!file) return;
    setProblem('');
    try { const photo = await photoFrom(file); change((d) => { d.header.photo = photo; d.design = { ...d.design, photo: true }; }); } catch (e) { setProblem((e as Error).message); }
  };
  return (
    <Part title="Photo">
      <Switch on={on} onChange={(photo) => set({ photo })}>Show a photo</Switch>
      {on && <>
        <div className="dt-photo">
          <button type="button" className={`is-${look.shape}`} aria-label={has ? 'Change the photo' : 'Choose a photo'} onClick={() => pick.current?.click()}>{has ? <img src={has} alt="" /> : <Icon name="camera" size={20} tone="soft" />}</button>
          <div><Btn small icon="image" onPress={() => pick.current?.click()}>{has ? 'Change it' : 'Choose a photo'}</Btn>{has && <Btn small icon="trash-2" onPress={() => change((d) => { delete d.header.photo; })}>Remove it</Btn>}</div>
        </div>
        <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} />
        {problem && <p className="ed-warn" role="alert">{problem}</p>}
        <Seg label="Shape of the photo" options={PHOTO_SHAPES} value={look.shape} onChange={(photoShape) => set({ photoShape })} />
        {centred ? <p className="ed-note">With a centred top, the photo stands above your name.</p> : <Seg label="Where the photo stands" options={PHOTO_SIDES} value={look.side} onChange={(photoSide) => set({ photoSide })} />}
        <p className="ed-note">Many countries advise against a photo, among them the US, the UK, Canada and Australia. Add one only when the notice asks for it. The Word file leaves it out.</p>
      </>}
      {!(on && has) && <Switch on={g.monogram} onChange={(monogram) => set({ monogram })}>Your initials in a circle</Switch>}
      {layoutOf(g).beside && <p className="ed-note">In this template your details stand in the side column.</p>}
    </Part>
  );
}
