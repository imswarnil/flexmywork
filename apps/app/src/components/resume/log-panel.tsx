// The person's log beside the page: every entry that may be shown, or only those of one job. Each is put on the page word for
// word, with the entry it came from kept on it: by a press, or dragged to the exact place under a job or a project.
import { useState } from 'react';

import { Icon } from '@/components/icon';
import { fromEntry, placeLine, plain, traceDay, usedEntries, type Doc, type Source, type SrcEntry } from '@/data/resume-doc';
import { KIND } from '@/data/sample';

import { IconBtn, Part, Seg } from './parts';
import { homeFor, relatedTo } from './related';
import { flushEdits, type SheetEdit } from './sheet';
import { dragNew } from './sortable';

type Change = SheetEdit['change'];
/** One entry of the log with a button that puts it on the page, word for word. With `drop` it can be dragged there too. */
export function EntryLine({ e, on, add, under, drop }: { e: SrcEntry; on: boolean; add?: () => void; under?: string; drop?: Change }) {
  const drag = drop && !on ? (ev: React.PointerEvent<HTMLElement>) => dragNew(ev, { accepts: 'line', within: '.rz-item', label: e.text.length > 46 ? `${e.text.slice(0, 44).trim()}...` : e.text, onDrop: (at) => { if (!at) return; flushEdits(); const [sec, item] = at.list.split('|'); drop((d) => placeLine(d, fromEntry(e), sec, item || null, at.beforeId)); } }) : undefined;
  return (
    <div className={`ed-entry${on ? ' is-on' : ''}${drag ? ' is-drag' : ''}`} onPointerDown={drag}>
      <span><span>{e.text}</span><small><i style={{ backgroundColor: KIND[e.kind].color }} />{[KIND[e.kind].label, traceDay(e.date) || 'from your resume', under].filter(Boolean).join(' · ')}</small></span>
      {on ? <Icon name="check" size={16} color="#1fa59c" /> : add && <IconBtn icon="plus" size={15} label={`Add: ${e.text.slice(0, 60)}`} onPress={add} />}
    </div>
  );
}

export function LogPanel({ doc, source, target, edit }: { doc: Doc; source: Source; target: { sec: string; item: string }; edit: SheetEdit }) {
  const it = doc.sections.find((s) => s.id === target.sec)?.items.find((i) => i.id === target.item);
  const mine = it ? relatedTo(it, source) : [], [scope, setScope] = useState<'mine' | 'all'>(mine.length ? 'mine' : 'all'), [q, setQ] = useState('');
  if (!it) return null;
  const used = usedEntries(doc), said = new Set(it.bullets.map((b) => plain(b.text).trim())), find = q.trim().toLowerCase();
  const shown = (scope === 'mine' ? mine : source.entries).filter((e) => !find || e.text.toLowerCase().includes(find) || e.tags.some((t) => t.toLowerCase().includes(find)));
  const name = plain(it.org).trim() || plain(it.title).trim() || 'this one';
  return (
    <Part>
      <p className="ed-note">Lines go under <b>{name}</b> as you wrote them. Press the plus, or drag one to its place on the page.</p>
      <Seg label="Which entries" options={[{ id: 'mine', label: `This one (${mine.length})` }, { id: 'all', label: `Whole log (${source.entries.length})` }]} value={scope} onChange={setScope} />
      <input className="ed-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by a word or a tag" aria-label="Find an entry" />
      {shown.slice(0, 80).map((e) => <EntryLine key={e.id} e={e} on={used.has(e.id) || said.has(e.text.trim())} drop={edit.change} add={() => edit.change((d) => { placeLine(d, fromEntry(e), target.sec, target.item, null); })} />)}
      {!shown.length && <p className="ed-note">{!source.entries.length ? 'Your log has no entries yet.' : scope === 'mine' && !find ? `Nothing in your log is tied to ${name} yet. Look in the whole log.` : 'Nothing matches.'}</p>}
      {source.privateCount > 0 && <p className="ed-note">{source.privateCount} private {source.privateCount === 1 ? 'entry is' : 'entries are'} left out.</p>}
    </Part>
  );
}

/** The whole log beside the page. What is not on this resume yet comes first: that is what was forgotten. */
export function LogAll({ doc, source, edit }: { doc: Doc; source: Source; edit: SheetEdit }) {
  const [scope, setScope] = useState<'new' | 'all'>('new'), [q, setQ] = useState('');
  const used = usedEntries(doc), find = q.trim().toLowerCase(), left = source.entries.filter((e) => !used.has(e.id)), item = edit.sel?.item;
  const jobs = doc.sections.flatMap((s) => (['experience', 'projects', 'side', 'opensource', 'volunteering'].includes(s.kind) ? s.items.map((i) => ({ s, i })) : [])), now = item ? jobs.find(({ i }) => i.id === item) : undefined;
  const where = (e: SrcEntry) => { const home = now ? { sec: now.s.id, item: now.i.id } : homeFor(doc, e.id, source), it = home && jobs.find(({ i }) => i.id === home.item)?.i; return { home, name: it ? plain(it.org).trim() || plain(it.title).trim() : '' }; };
  const shown = (scope === 'new' ? left : source.entries).filter((e) => !find || e.text.toLowerCase().includes(find) || e.tags.some((t) => t.toLowerCase().includes(find)));
  return (
    <Part>
      <p className="ed-note">{source.entries.length ? 'Drag an entry under a job or a project, to the line where you want it. Or press the plus, and it goes where it belongs.' : 'What you log is offered here, to put on your resume word for word. Your log has no entries yet.'}</p>
      {source.entries.length > 0 && <><Seg label="Which entries" options={[{ id: 'new', label: `Not on it yet (${left.length})` }, { id: 'all', label: `All (${source.entries.length})` }]} value={scope} onChange={setScope} />
        <input className="ed-input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by a word or a tag" aria-label="Find an entry" /></>}
      {shown.slice(0, 80).map((e) => { const { home, name } = where(e); return <EntryLine key={e.id} e={e} on={used.has(e.id)} drop={edit.change} under={!used.has(e.id) && name ? `plus puts it under ${name}` : undefined} add={home ? () => edit.change((d) => placeLine(d, fromEntry(e), home.sec, home.item, null)) : undefined} />; })}
      {shown.length > 80 && <p className="ed-note">The 80 newest are shown. Find older ones by a word.</p>}
      {source.entries.length > 0 && !shown.length && <p className="ed-note">{find ? 'Nothing matches.' : 'Everything in your log is on this resume.'}</p>}
      {source.privateCount > 0 && <p className="ed-note">{source.privateCount} private {source.privateCount === 1 ? 'entry is' : 'entries are'} left out.</p>}
    </Part>
  );
}
