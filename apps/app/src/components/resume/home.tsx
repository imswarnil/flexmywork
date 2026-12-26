// Where resumes begin: four ways in, the ones a person has, and every template as a finished page. A template
// is shown with the person's own work when there is enough of it, and with a made-up person's, said so, when
// there is not.
import './journey.css';

import { useMemo, useState } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { MenuItem } from '@/components/popover';
import { blankDoc, docFromLog, type Doc, type ThemeId } from '@/data/resume-doc';
import { LENGTHS, PLANS } from '@/data/resume-layout';
import { themeOf } from '@/data/resume-templates';

import { answer, begin, forget, isRich, madeFrom, paperOf, showWith, themeFor, useFresh, type Step } from './fresh';
import { Gallery } from './gallery';
import { Btn, Menu, Thumb, useVars } from './parts';
import { printNow, saveText, saveWord, PrintLayer } from './print';
import { savedLine } from './saved';
import type { Resumes } from './use-resumes';

const ago = (at: number) => { const days = Math.floor((Date.now() - at) / 86400000); return days < 1 ? 'Changed today' : days === 1 ? 'Changed yesterday' : days < 30 ? `Changed ${days} days ago` : `Changed on ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`; };

export function Home({ r, open, importOne, journey }: { r: Resumes; open: (id: string) => void; importOne: () => void; journey: (step: Step) => void }) {
  const { store, state, source, live } = r, vars = useVars(), [naming, setNaming] = useState<string | null>(null), [asking, setAsking] = useState<string | null>(null), [printing, setPrinting] = useState<Doc | null>(null);
  const rich = isRich(source), fresh = useFresh();
  // Everyone's paper stays the one they last used.
  const paper = paperOf(r);
  const { own, docFor } = useMemo(() => showWith(live, source, paper), [live, source, paper]);
  const start = (doc: Doc) => { store.add(doc); open(doc.id); };
  const fromLog = () => start(rich ? docFromLog(source, undefined, 'My resume', 4, paper) : blankDoc(source, undefined, 'My resume', paper));
  // A template picked first: only what to fill it with is left to ask.
  const withTemplate = (theme: ThemeId) => { begin(source, theme); journey('fill'); };
  const toTemplates = () => { const looks = document.getElementById('resume-templates'); looks?.scrollIntoView({ block: 'start', behavior: 'smooth' }); looks?.focus({ preventScroll: true }); };
  const ways: { icon: IconName; title: string; says: string; go: () => void }[] = [
    { icon: 'edit-3', title: 'From my log', says: rich ? `Your ${source.companies.length === 1 ? 'job' : `${source.companies.length} jobs`} and what you logged, already on the page.` : 'Fills itself as you add jobs and entries. For now it starts with your name.', go: () => fromLog() },
    { icon: 'file-plus', title: 'Start fresh', says: 'A few short questions, then a page that fits your answers.', go: () => { begin(source); journey('about'); } },
    { icon: 'grid', title: 'Start with a template', says: 'Pick the look first, then what goes in it.', go: toTemplates },
    { icon: 'upload', title: 'Import a resume', says: 'Bring in the one you have. You check every part before it is saved.', go: importOne },
  ];
  const saved = savedLine(live, state), warn = live && (state.sync === 'offline' || state.sync === 'error');
  const print = (d: Doc) => { setPrinting(d); setTimeout(() => printNow(d), 350); };
  return (
    <div className="ed ed-home" style={vars}>
      <div className="ed-home-in">
        <header className="ed-hello"><h1>Resumes</h1><p>Made from your own work, in your own words.</p></header>
        <div className="ed-ways">{ways.map((w, i) => <button type="button" key={w.title} className={i === 0 ? 'is-first' : undefined} onClick={w.go}><i><Icon name={w.icon} size={18} color={i === 0 ? '#fff' : undefined} /></i><b>{w.title}</b><span>{w.says}</span></button>)}</div>
        {fresh.away && (
          <div className="ed-waiting">
            <span><b>Your new resume is waiting</b><small>{themeOf(themeFor(fresh)).name}. {PLANS.find((p) => p.id === fresh.columns)!.label}. {LENGTHS.find((l) => l.id === fresh.pages)!.label}. {rich ? 'We fill it from what is in your log now.' : 'Bring in your resume, or start it empty.'}</small></span>
            <button type="button" className="ed-link" onClick={forget}>Drop it</button>
            {!rich && <Btn small icon="upload" onPress={importOne}>Bring in my resume</Btn>}
            <Btn main onPress={() => { const doc = madeFrom({ ...fresh, fill: rich ? 'log' : 'empty' }, source, paper); forget(); start(doc); }}>{rich ? 'Make it from my log' : 'Start empty'}</Btn>
            <Btn onPress={() => { answer({ away: false }); journey('about'); }}>Change my answers</Btn>
          </div>
        )}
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
          <div className="ed-looks-head"><h2 id="resume-templates" tabIndex={-1}>Templates</h2><p>Layouts in common use, each made for a kind of work. Change it at any time. Your words stay.</p></div>
          <Gallery docFor={docFor} use={withTemplate} note={own ? 'Shown with your own work.' : 'Shown with made-up people.'} />
        </section>
      </div>
      {printing && <PrintLayer doc={printing} />}
    </div>
  );
}
