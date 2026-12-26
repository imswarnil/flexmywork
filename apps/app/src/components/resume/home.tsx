// Where resumes begin: three ways in, the ones a person has, and every look as a finished page. A look is
// shown with the person's own work when there is enough of it, and with a made-up person's, said so, when
// there is not.
import { useMemo, useState } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { MenuItem } from '@/components/popover';
import { THEMES, blankDoc, designFor, docFromLog, type Doc, type ThemeId } from '@/data/resume-doc';

import { Btn, Menu, Thumb, useVars } from './parts';
import { printNow, saveText, saveWord, PrintLayer } from './print';
import { savedLine } from './saved';
import { sampleDocs } from './source';
import type { Resumes } from './use-resumes';

const ago = (at: number) => { const days = Math.floor((Date.now() - at) / 86400000); return days < 1 ? 'Changed today' : days === 1 ? 'Changed yesterday' : days < 30 ? `Changed ${days} days ago` : `Changed on ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`; };

export function Home({ r, open, importOne }: { r: Resumes; open: (id: string) => void; importOne: () => void }) {
  const { store, state, source, live } = r, vars = useVars(), [columns, setColumns] = useState<0 | 1 | 2>(0), [naming, setNaming] = useState<string | null>(null), [asking, setAsking] = useState<string | null>(null), [printing, setPrinting] = useState<Doc | null>(null);
  const rich = source.companies.length > 0 && source.entries.length + source.companies.length > 1;
  const shown = useMemo(() => (live && rich ? docFromLog(source) : sampleDocs({ entries: [] })[0]), [live, rich, source]);
  const start = (doc: Doc) => { store.add(doc); open(doc.id); };
  const fromLog = (theme?: ThemeId) => start(rich ? docFromLog(source, theme, theme ? `${THEMES.find((t) => t.id === theme)?.name} resume` : 'My resume') : blankDoc(source, theme, 'My resume'));
  const ways: { icon: IconName; title: string; says: string; go: () => void }[] = [
    { icon: 'edit-3', title: 'From my log', says: rich ? `Your ${source.companies.length === 1 ? 'job' : `${source.companies.length} jobs`} and what you logged, already on the page.` : 'Fills itself as you add jobs and entries. For now it starts with your name.', go: () => fromLog() },
    { icon: 'upload', title: 'Import a resume', says: 'Bring in the one you have. You check every part before it is saved.', go: importOne },
    { icon: 'file-plus', title: 'Start fresh', says: 'The usual sections, ready to write in.', go: () => start(blankDoc(source, 'modern', 'My resume')) },
  ];
  const saved = savedLine(live, state), warn = live && (state.sync === 'offline' || state.sync === 'error');
  const print = (d: Doc) => { setPrinting(d); setTimeout(() => printNow(d), 350); };
  return (
    <div className="ed ed-home" style={vars}>
      <div className="ed-home-in">
        <header className="ed-hello"><h1>Resumes</h1><p>Made from your own work, in your own words.</p></header>
        <div className="ed-ways">{ways.map((w, i) => <button type="button" key={w.title} className={i === 0 ? 'is-first' : undefined} onClick={w.go}><i><Icon name={w.icon} size={18} color={i === 0 ? '#fff' : undefined} /></i><b>{w.title}</b><span>{w.says}</span></button>)}</div>
        {warn && <p className="ed-warn">{saved.text} <button type="button" className="ed-link" onClick={store.retry}>Try now</button></p>}
        {state.list.length > 0 && (
          <section>
            <h2>Your resumes</h2>
            <ul className="ed-files">
              {state.list.map((d) => (
                <li key={d.id}>
                  <button type="button" className="ed-file" aria-label={`Open ${d.name}`} onClick={() => open(d.id)}><Thumb doc={d} /></button>
                  <div>
                    {naming === d.id ? <form onSubmit={(e) => { e.preventDefault(); setNaming(null); }}><input className="ed-input" autoFocus defaultValue={d.name} maxLength={80} aria-label="Name of this resume" onChange={(e) => store.rename(d.id, e.target.value.trim() || 'Untitled resume')} onBlur={() => setNaming(null)} /></form>
                      : <button type="button" className="ed-file-name" onClick={() => open(d.id)}>{d.name}</button>}
                    <Menu label={`More for ${d.name}`} className="ed-icon" button={<Icon name="more-horizontal" size={17} />}>
                      {(close) => <>
                        <MenuItem icon="edit-2" onPress={() => { close(); setNaming(d.id); }}>Rename</MenuItem>
                        <MenuItem icon="copy" onPress={() => { close(); store.duplicate(d.id); }}>Duplicate</MenuItem>
                        <MenuItem icon="file-text" onPress={() => { close(); print(d); }}>PDF</MenuItem>
                        <MenuItem icon="file" onPress={() => { close(); void saveWord(d); }}>Word</MenuItem>
                        <MenuItem icon="align-left" onPress={() => { close(); saveText(d); }}>Plain text</MenuItem>
                        <MenuItem icon="trash-2" danger onPress={() => { close(); setAsking(d.id); }}>Remove</MenuItem>
                      </>}
                    </Menu>
                  </div>
                  {asking === d.id ? <p className="ed-ask">Remove it for good? <Btn small onPress={() => { setAsking(null); store.remove(d.id); }}>Remove</Btn><Btn small onPress={() => setAsking(null)}>Keep</Btn></p> : <small>{d.job ? `For ${d.job.company || d.job.title}. ` : ''}{ago(d.updatedAt)}</small>}
                </li>
              ))}
            </ul>
          </section>
        )}
        <section>
          <div className="ed-looks-head">
            <div><h2>Pick a look</h2><p>{live && rich ? 'Shown with your own work.' : live ? 'Shown with a made-up person. Yours fills in as you log your work.' : 'Shown with a made-up person.'} You can change it at any time.</p></div>
            <div className="ed-seg" role="group" aria-label="Columns">{([[0, 'All'], [1, 'One column'], [2, 'Two columns']] as const).map(([n, label]) => <button type="button" key={n} aria-pressed={columns === n} onClick={() => setColumns(n)}>{label}</button>)}</div>
          </div>
          <ul className="ed-gallery">
            {THEMES.filter((t) => !columns || t.columns === columns).map((t) => (
              <li key={t.id}><button type="button" onClick={() => fromLog(t.id)} aria-label={`Start with the ${t.name} look`}><Thumb doc={shown} design={designFor(t.id)} /><span className="ed-use">Use this look</span></button><b>{t.name}</b><small>{t.columns === 1 ? 'One column' : 'Two columns'}. {t.says}</small></li>
            ))}
          </ul>
        </section>
      </div>
      {printing && <PrintLayer doc={printing} />}
    </div>
  );
}
