// The Content panel: how strong the resume is and what to put right, what is on the page in order, and
// what can be added. For one job it turns into the lines of the log that belong to it.
import { useState } from 'react';

import { Icon } from '@/components/icon';
import type { CheckItem, Strength } from '@/data/resume-advice';
import { KINDS, KIND_GROUPS, SECTION_KINDS, fromEntry, isBlock, makeSection, moveSection, placeSection, plain, themeOf, traceDay, usedEntries, type Doc, type Sel, type Source, type SrcEntry } from '@/data/resume-doc';
import { KIND } from '@/data/sample';

import { firstPlace } from './overlay';
import { Btn, IconBtn, Part, Seg } from './parts';
import { relatedTo } from './related';
import type { SheetEdit } from './sheet';
import { keyMove, sortList, sortRow, startDrag, type Move } from './sortable';

export function ContentPanel({ doc, source, edit, strong, goTo }: { doc: Doc; source: Source; edit: SheetEdit; strong: Strength; goTo: (sel: Sel) => void }) {
  const [all, setAll] = useState(false);
  const { change, select, wantFocus } = edit, two = themeOf(doc.design.theme).columns === 2;
  const move: Move = (id, list, before) => change((d) => moveSection(d, id, list === 'main' || list === 'side' ? list : null, before));
  const add = (kind: (typeof SECTION_KINDS)[number]) => { const s = makeSection(kind, source); if (!isBlock(kind)) wantFocus(firstPlace(s)); change((d) => placeSection(d, s, two ? s.column : null, null)); select({ sec: s.id }); };
  const lists = two ? ([['main', 'Wide column'], ['side', 'Narrow column']] as const) : ([['all', '']] as const);
  const has = new Set(doc.sections.map((s) => s.kind)), kinds = SECTION_KINDS.filter((k) => !has.has(k) || KINDS[k].group === 'Blocks');
  const offer = all ? kinds : kinds.filter((k) => ['summary', 'experience', 'projects', 'skills', 'education', 'certificates', 'languages', 'side'].includes(k));
  return (
    <>
      <StrengthPart strong={strong} goTo={goTo} />
      <Part title="On the page" note="Drag to reorder. Press a name to go there.">
        <div data-sort-root="">
          {lists.map(([list, label]) => (
            <div key={list}>
              {label && <p className="ed-column">{label}</p>}
              <ul className="ed-outline" {...sortList('outline', list)}>
                {doc.sections.filter((s) => list === 'all' || s.column === list).map((s) => {
                  const title = plain(s.title).trim() || KINDS[s.kind].title, hiddenIn = s.items.filter((i) => i.hidden).length + s.bullets.filter((b) => b.hidden).length + s.items.reduce((n, i) => n + i.bullets.filter((b) => b.hidden).length, 0);
                  return (
                    <li key={s.id} {...sortRow('outline', s.id)} className={s.hidden ? 'is-off' : undefined}>
                      <button type="button" className="ed-grip" data-sort-grip="" aria-label={`Move ${title}. Use the arrow keys.`} onPointerDown={(e) => startDrag(e, 'outline', move)} onKeyDown={(e) => keyMove(e, 'outline', move, two)}><Icon name="menu" size={13} tone="soft" /></button>
                      <button type="button" className="ed-row-name" onClick={() => goTo({ sec: s.id })}>{title}{s.items.length > 1 && <small>{s.items.length}</small>}</button>
                      {hiddenIn > 0 && !s.hidden && <button type="button" className="ed-link" onClick={() => change((d) => { const x = d.sections.find((y) => y.id === s.id); x?.items.forEach((i) => { i.hidden = false; i.bullets.forEach((b) => { b.hidden = false; }); }); x?.bullets.forEach((b) => { b.hidden = false; }); })}>Show {hiddenIn} hidden</button>}
                      <IconBtn size={14} icon={s.hidden ? 'eye-off' : 'eye'} label={s.hidden ? `Show ${title}` : `Hide ${title}`} onPress={() => change((d) => { const x = d.sections.find((y) => y.id === s.id); if (x) x.hidden = !x.hidden; })} />
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </Part>
      <Part title="Add a section">
        {all ? KIND_GROUPS.map((g) => { const mine = offer.filter((k) => KINDS[k].group === g); return mine.length > 0 && <div key={g}><p className="ed-column">{g}</p><div className="ed-chips">{mine.map((k) => <Btn small key={k} icon={KINDS[k].icon as 'plus'} onPress={() => add(k)}>{KINDS[k].title}</Btn>)}</div></div>; }) : <div className="ed-chips">{offer.map((k) => <Btn small key={k} icon={KINDS[k].icon as 'plus'} onPress={() => add(k)}>{KINDS[k].title}</Btn>)}</div>}
        <button type="button" className="ed-link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : 'More kinds'}</button>
      </Part>
    </>
  );
}

function StrengthPart({ strong, goTo }: { strong: Strength; goTo: (sel: Sel) => void }) {
  const left = strong.checks.filter((c) => !c.ok).sort((a, b) => b.weight - a.weight), ok = strong.checks.filter((c) => c.ok);
  const [open, setOpen] = useState(false);
  return (
    <Part title="Strength" action={<b className="ed-score">{strong.label}</b>}>
      <div className="ed-meter" role="img" aria-label={`${strong.score} of 100`}><i style={{ width: `${strong.score}%` }} /></div>
      {left.length === 0 && <p className="ed-note">Every check passes. Read it aloud once before you send it.</p>}
      {(open ? left : left.slice(0, 4)).map((c) => <CheckRow key={c.id} c={c} goTo={goTo} />)}
      {left.length > 4 && <button type="button" className="ed-link" onClick={() => setOpen(!open)}>{open ? 'Show fewer' : `${left.length - 4} more`}</button>}
      {ok.length > 0 && <p className="ed-note"><Icon name="check" size={12} color="#1fa59c" /> {ok.length} of {strong.checks.length} are fine already.</p>}
    </Part>
  );
}
function CheckRow({ c, goTo }: { c: CheckItem; goTo: (sel: Sel) => void }) {
  const [n, setN] = useState(0), at = c.at ?? [];
  return (
    <button type="button" className="ed-check" disabled={!at.length} onClick={() => { goTo(at[n % at.length]); setN(n + 1); }}>
      <i /><span><b>{c.title}</b><span>{c.how}</span></span>{at.length > 0 && <small>{at.length > 1 ? `Show ${(n % at.length) + 1} of ${at.length}` : 'Show'}</small>}
    </button>
  );
}

/** One entry of the log with a button that puts it on the page, word for word. */
export function EntryLine({ e, on, add, under }: { e: SrcEntry; on: boolean; add: () => void; under?: string }) {
  return (
    <div className={`ed-entry${on ? ' is-on' : ''}`}>
      <span><span>{e.text}</span><small><i style={{ backgroundColor: KIND[e.kind].color }} />{[KIND[e.kind].label, traceDay(e.date) || 'from your resume', under].filter(Boolean).join(' · ')}</small></span>
      {on ? <Icon name="check" size={16} color="#1fa59c" /> : <IconBtn icon="plus" size={15} label={`Add: ${e.text.slice(0, 60)}`} onPress={add} />}
    </div>
  );
}

export function LogPanel({ doc, source, target, edit, back }: { doc: Doc; source: Source; target: { sec: string; item: string }; edit: SheetEdit; back: () => void }) {
  const it = doc.sections.find((s) => s.id === target.sec)?.items.find((i) => i.id === target.item);
  const mine = it ? relatedTo(it, source) : [], [scope, setScope] = useState<'mine' | 'all'>(mine.length ? 'mine' : 'all'), [q, setQ] = useState('');
  if (!it) return null;
  const used = usedEntries(doc), said = new Set(it.bullets.map((b) => plain(b.text).trim())), find = q.trim().toLowerCase();
  const shown = (scope === 'mine' ? mine : source.entries).filter((e) => !find || e.text.toLowerCase().includes(find) || e.tags.some((t) => t.toLowerCase().includes(find)));
  const name = plain(it.org).trim() || plain(it.title).trim() || 'this one';
  return (
    <Part title="From your log" action={<button type="button" className="ed-link" onClick={back}>Back to Content</button>}>
      <p className="ed-note">Lines go under <b>{name}</b> as you wrote them. Change them on the page if you like.</p>
      <Seg label="Which entries" options={[{ id: 'mine', label: `This one (${mine.length})` }, { id: 'all', label: `Whole log (${source.entries.length})` }]} value={scope} onChange={setScope} />
      <input className="ed-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by a word or a tag" aria-label="Find an entry" />
      {shown.slice(0, 80).map((e) => <EntryLine key={e.id} e={e} on={used.has(e.id) || said.has(e.text.trim())} add={() => edit.change((d) => { const x = d.sections.find((s) => s.id === target.sec)?.items.find((i) => i.id === target.item); if (!x) return; x.bullets = x.bullets.filter((b) => plain(b.text).trim()); x.bullets.push(fromEntry(e)); })} />)}
      {!shown.length && <p className="ed-note">{!source.entries.length ? 'Your log has no entries yet.' : scope === 'mine' && !find ? `Nothing in your log is tied to ${name} yet. Look in the whole log.` : 'Nothing matches.'}</p>}
      {source.privateCount > 0 && <p className="ed-note">{source.privateCount} private {source.privateCount === 1 ? 'entry is' : 'entries are'} left out.</p>}
    </Part>
  );
}
