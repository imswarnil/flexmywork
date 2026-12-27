// The lines of the person's log that belong to one job on the page. Each is added with a press, word for word.
import { useState } from 'react';

import { Icon } from '@/components/icon';
import { fromEntry, plain, traceDay, usedEntries, type Doc, type Source, type SrcEntry } from '@/data/resume-doc';
import { KIND } from '@/data/sample';

import { IconBtn, Part, Seg } from './parts';
import { relatedTo } from './related';
import type { SheetEdit } from './sheet';

/** One entry of the log with a button that puts it on the page, word for word. */
export function EntryLine({ e, on, add, under }: { e: SrcEntry; on: boolean; add: () => void; under?: string }) {
  return (
    <div className={`ed-entry${on ? ' is-on' : ''}`}>
      <span><span>{e.text}</span><small><i style={{ backgroundColor: KIND[e.kind].color }} />{[KIND[e.kind].label, traceDay(e.date) || 'from your resume', under].filter(Boolean).join(' · ')}</small></span>
      {on ? <Icon name="check" size={16} color="#1fa59c" /> : <IconBtn icon="plus" size={15} label={`Add: ${e.text.slice(0, 60)}`} onPress={add} />}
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
      <p className="ed-note">Lines go under <b>{name}</b> as you wrote them. Change them on the page if you like.</p>
      <Seg label="Which entries" options={[{ id: 'mine', label: `This one (${mine.length})` }, { id: 'all', label: `Whole log (${source.entries.length})` }]} value={scope} onChange={setScope} />
      <input className="ed-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by a word or a tag" aria-label="Find an entry" />
      {shown.slice(0, 80).map((e) => <EntryLine key={e.id} e={e} on={used.has(e.id) || said.has(e.text.trim())} add={() => edit.change((d) => { const x = d.sections.find((s) => s.id === target.sec)?.items.find((i) => i.id === target.item); if (!x) return; x.bullets = x.bullets.filter((b) => plain(b.text).trim()); x.bullets.push(fromEntry(e)); })} />)}
      {!shown.length && <p className="ed-note">{!source.entries.length ? 'Your log has no entries yet.' : scope === 'mine' && !find ? `Nothing in your log is tied to ${name} yet. Look in the whole log.` : 'Nothing matches.'}</p>}
      {source.privateCount > 0 && <p className="ed-note">{source.privateCount} private {source.privateCount === 1 ? 'entry is' : 'entries are'} left out.</p>}
    </Part>
  );
}
