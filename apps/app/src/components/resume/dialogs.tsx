// The two dialogs of the resume editor. "Pull from your log" lists the person's own entries to tick:
// each one ticked becomes a line, word for word, and keeps the day it was logged. "New resume" starts
// one: empty, or filled from the log, in any of the layouts.
import { useMemo, useState } from 'react';

import { Icon } from '@/components/icon';
import { THEMES, blankDoc, designFor, docFromLog, entriesFor, fromEntry, traceDay, usedEntries, type Doc, type Source, type ThemeId } from '@/data/resume-doc';
import { KIND } from '@/data/sample';

import { Btn, Modal, Seg, Thumb } from './parts';

type Change = (fn: (doc: Doc) => void, key?: string) => void;

export function LogPicker({ doc, source, target, change, onClose }: { doc: Doc; source: Source; target: { sectionId: string; itemId: string }; change: Change; onClose: () => void }) {
  const it = doc.sections.find((s) => s.id === target.sectionId)?.items.find((i) => i.id === target.itemId);
  const related = useMemo(() => entriesFor(source, it?.ref), [source, it?.ref]);
  const [scope, setScope] = useState<'related' | 'all'>(related.length ? 'related' : 'all');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  if (!it) return null;
  const used = usedEntries(doc);
  const q = query.trim().toLowerCase();
  const list = (scope === 'related' ? related : source.entries).filter((e) => !q || e.text.toLowerCase().includes(q) || e.tags.some((t) => t.toLowerCase().includes(q)));
  const name = [it.title, it.org].filter((t) => t.trim()).join(', ') || 'this one';
  const project = (id?: string) => source.projects.find((p) => p.id === id)?.name;
  const add = () => {
    const lines = source.entries.filter((e) => picked.includes(e.id)).map(fromEntry);
    change((d) => d.sections.find((s) => s.id === target.sectionId)?.items.find((i) => i.id === target.itemId)?.bullets.push(...lines));
    onClose();
  };
  const scopes = [{ id: 'related' as const, label: `For this one (${related.length})` }, { id: 'all' as const, label: `Your whole log (${source.entries.length})` }];
  return (
    <Modal title="Pull from your log" lede={`Tick the entries to put under ${name}. They go in as you wrote them.`} onClose={onClose}
      foot={<>
        <span className="re-note">Nothing is reworded. Edit a line on the page if you want it shorter.{source.privateCount > 0 ? ` ${source.privateCount} private ${source.privateCount === 1 ? 'entry is' : 'entries are'} not listed.` : ''}</span>
        <Btn onPress={onClose}>Cancel</Btn>
        <Btn main icon="plus" disabled={!picked.length} onPress={add}>{picked.length ? `Add ${picked.length} ${picked.length === 1 ? 'line' : 'lines'}` : 'Add lines'}</Btn>
      </>}>
      <Seg label="Which entries" options={scopes} value={scope} onChange={setScope} />
      <div className="re-search"><Icon name="search" size={14} tone="soft" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find an entry by a word or a tag" aria-label="Find an entry" /></div>
      {list.length === 0 && <div className="re-empty">{source.entries.length === 0 ? 'Your log has no entries yet. Write one in the work log, then come back.' : scope === 'related' && !q ? 'No entry in your log is tied to this one yet. Look in your whole log.' : 'No entry matches.'}</div>}
      {list.map((e) => {
        const on = picked.includes(e.id), taken = used.has(e.id);
        return (
          <button type="button" key={e.id} className="re-pick" role="checkbox" aria-checked={on || taken} aria-disabled={taken} onClick={() => { if (!taken) setPicked((all) => (on ? all.filter((x) => x !== e.id) : [...all, e.id])); }}>
            <span className="re-box">{(on || taken) && <Icon name="check" size={12} color="#fff" />}</span>
            <span className="re-pick-text">
              <span>{e.text}</span>
              <span className="re-pick-meta">
                <span>{traceDay(e.date)}</span>
                <span className="re-kind"><i style={{ backgroundColor: KIND[e.kind].color }} />{KIND[e.kind].label}</span>
                {project(e.projectId) && <span>{project(e.projectId)}</span>}
                {taken && <b>Already on this resume</b>}
              </span>
            </span>
          </button>
        );
      })}
    </Modal>
  );
}

/** What a new resume starts with and how it looks. `onClose` is left out when this is the whole page (no resume yet). */
export function StartPanel({ source, onCreate }: { source: Source; onCreate: (doc: Doc) => void }) {
  const [fill, setFill] = useState<'log' | 'fresh'>('log');
  const filled = useMemo(() => docFromLog(source), [source]);
  const empty = useMemo(() => blankDoc(source), [source]);
  const make = (theme: ThemeId) => onCreate(fill === 'log' ? docFromLog(source, theme) : blankDoc(source, theme));
  const lines = filled.sections.flatMap((s) => s.items.flatMap((i) => i.bullets)).filter((b) => b.from).length;
  return (
    <>
      <span className="re-label">1. What goes in it</span>
      <div className="re-choice">
        <button type="button" aria-pressed={fill === 'log'} onClick={() => setFill('log')}>
          <Icon name="book-open" size={18} color="#1fa59c" />
          <span><b>Start from my log</b><span>Your profile, {source.companies.length} {source.companies.length === 1 ? 'company' : 'companies'}, {source.projects.length} {source.projects.length === 1 ? 'project' : 'projects'} and {lines} of your newest entries, word for word. You choose what stays.</span></span>
        </button>
        <button type="button" aria-pressed={fill === 'fresh'} onClick={() => setFill('fresh')}>
          <Icon name="file" size={18} tone="soft" />
          <span><b>Start fresh</b><span>An empty page with the usual sections. Type it yourself, or pull lines from your log one job at a time.</span></span>
        </button>
      </div>
      <span className="re-label">2. Pick a layout</span>
      <div className="re-start">
        {THEMES.map((t) => (
          <button type="button" key={t.id} className="re-tile" onClick={() => make(t.id)} aria-label={`${t.name}. ${t.says}`}>
            <Thumb doc={fill === 'log' ? filled : empty} design={designFor(t.id)} />
            <b>{t.name}</b>
            <span>{t.says}</span>
          </button>
        ))}
      </div>
      <span className="re-note">You can change the layout, fonts and colour at any time. We never write a line for you.</span>
    </>
  );
}

export function StartDialog({ source, onCreate, onClose }: { source: Source; onCreate: (doc: Doc) => void; onClose: () => void }) {
  return <Modal wide title="New resume" lede="Choose what it starts with, then a layout." onClose={onClose}><StartPanel source={source} onCreate={onCreate} /></Modal>;
}
