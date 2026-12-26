// The resume editor for the web, on a wide window: the page in the middle at its true proportions,
// what can be added to it and what is on it on the left, how it looks on the right. Whatever is
// picked on the page gets a small toolbar floating over it. Every change is kept as you go and can be
// undone. Printing prints only the page; the copy that prints is laid out the same way as the one
// on screen.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { Icon } from '@/components/icon';
import { Drop, MenuItem, MenuLabel } from '@/components/popover';
import { track } from '@/lib/analytics';
import { PAPERS, fileName, themeOf, toText, type Doc, type ResumeState, type Sel } from '@/data/resume-doc';

import { ContentPanel } from './content-panel';
import { DesignPanel } from './design-panel';
import { FitPanel, linesOver } from './fit';
import { Library } from './library';
import { LogPicker, StartDialog, StartPanel } from './dialogs';
import { Btn, IconBtn, Thumb, useInBrowser, useVars, useWidth } from './parts';
import { Sheet, type Measure } from './sheet';
import { Toolbar } from './toolbar';
import type { Resumes } from './use-resumes';

const MM = 96 / 25.4;
const STEPS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 2];

/** The copy of the page that prints. It is always there, off screen, so the browser's own Print works too. */
export function PrintLayer({ doc, onMeasure }: { doc: Doc; onMeasure?: (m: Measure) => void }) {
  const here = useInBrowser();
  if (!here) return null;
  const paper = PAPERS[doc.design.paper];
  return createPortal(
    <div className="rz-print-host" aria-hidden>
      <main data-printsheet="">
        <style>{`@media print { @page { size: ${paper.w}mm ${paper.h}mm; margin: 0; } }`}</style>
        <Sheet doc={doc} onMeasure={onMeasure} />
      </main>
    </div>,
    document.body,
  );
}
export const printNow = () => { if (typeof window !== 'undefined') { track('resume_printed'); window.print(); } };
export function saveText(doc: Doc) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([toText(doc)], { type: 'text/plain;charset=utf-8' }));
  link.download = `${fileName(doc)}.txt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

/** A resume, small and not editable: the phone editor shows what the page looks like with this. */
export function Preview({ doc }: { doc: Doc }) {
  return <div className="re-preview"><Thumb doc={doc} /></div>;
}

const editing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');

/** Where the resume is kept right now, in a few words. */
export function savedLine(live: boolean, state: ResumeState): { icon: 'info' | 'check' | 'more-horizontal' | 'cloud' | 'cloud-off' | 'alert-circle'; text: string; retry?: boolean } {
  if (!live) return { icon: 'info', text: 'Sample person. Kept until you reload.' };
  if (state.conflict) return { icon: 'alert-circle', text: 'Changed somewhere else. Choose below.' };
  switch (state.sync) {
    case 'loading': return { icon: 'more-horizontal', text: 'Reading your account' };
    case 'waiting': case 'saving': return { icon: 'more-horizontal', text: 'Saving' };
    case 'saved': return { icon: 'cloud', text: 'Saved to your account' };
    case 'offline': return { icon: 'cloud-off', text: 'Saved on this device. We will send it when your account can be reached.', retry: true };
    case 'error': return { icon: 'alert-circle', text: `Saved on this device only. ${state.note || 'Your account did not take it.'}`, retry: true };
    default: return { icon: state.saved ? 'check' : 'more-horizontal', text: state.saved ? 'Saved on this device' : 'Saving' };
  }
}

export function CanvasEditor({ r, tabs }: { r: Resumes; tabs?: ReactNode }) {
  const { doc, store, state, source, live } = r;
  const vars = useVars();
  const [rootRef, rootW] = useWidth<HTMLDivElement>();
  const [stageRef, stageW] = useWidth<HTMLDivElement>();
  const [sel, select] = useState<Sel | null>(null);
  const [target, setTarget] = useState<{ sectionId: string; itemId: string } | null>(null);
  const [starting, setStarting] = useState(false);
  const [zoom, setZoom] = useState<'fit' | number>('fit');
  // Two counts of pages: the copy that prints (what the bar and the one-page helper speak of), and the
  // page on screen, which is a little longer while it shows grey examples that never print.
  const [measure, setMeasure] = useState<Measure>({ pages: 1, over: 0 });
  const [drawn, setDrawn] = useState(1);
  const [tab, setTab] = useState<'add' | 'outline' | 'design'>('add');
  const focusRef = useRef<string | null>(null);
  const wantFocus = (id: string) => { focusRef.current = id; };
  const takeFocus = () => { const id = focusRef.current; focusRef.current = null; return id; };

  // Undo and redo from the keyboard. Inside text the browser's own undo is left alone. Escape lets go of what is picked.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !editing(e.target)) { select(null); return; }
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || editing(e.target)) return;
      e.preventDefault();
      if (e.shiftKey) store.redo(); else store.undo();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [store]);

  if (!doc) {
    return (
      <div className="re" style={vars} ref={rootRef}>
        {tabs && <div className="re-bar">{tabs}</div>}
        <div className="re-first">
          <div className="re-dialog is-wide">
            <div className="re-dialog-head"><div><h2>Make your first resume</h2><p>It is built from what you have saved here: your profile, companies, projects, skills and log. Nothing is made up.</p></div></div>
            <div className="re-dialog-body"><StartPanel source={source} onCreate={store.add} /></div>
          </div>
        </div>
      </div>
    );
  }

  const paper = PAPERS[doc.design.paper];
  const pages = measure.pages;
  const two = themeOf(doc.design.theme).columns === 2;
  const single = rootW > 0 && rootW < 1150;
  const fit = stageW > 0 ? Math.max(0.3, Math.min(1.25, stageW / (paper.w * MM))) : 0.8;
  const z = zoom === 'fit' ? fit : zoom;
  const step = (by: -1 | 1) => { const next = by > 0 ? STEPS.find((s) => s > z + 0.01) : [...STEPS].reverse().find((s) => s < z - 0.01); if (next) setZoom(next); };
  const change = store.change;
  const pull = (sectionId: string, itemId: string) => setTarget({ sectionId, itemId });
  const shown = single ? tab : tab === 'design' ? 'add' : tab;
  const saved = savedLine(live, state);
  const over = linesOver(doc, measure);
  const tabsOf: { id: typeof tab; label: string; icon: 'plus-square' | 'layers' | 'droplet' }[] = [{ id: 'add', label: 'Add', icon: 'plus-square' }, { id: 'outline', label: 'Outline', icon: 'layers' }, ...(single ? [{ id: 'design' as const, label: 'Design', icon: 'droplet' as const }] : [])];

  return (
    <div className="re" style={vars} ref={rootRef}>
      <div className="re-bar">
        <Drop icon="file-text" label="Resumes" width={300} hint="Your resumes" menu={(close) => <>
          <MenuLabel>Your resumes</MenuLabel>
          {state.list.map((d) => <MenuItem key={d.id} selected={d.id === doc.id} note={themeOf(d.design.theme).name} onPress={() => { store.open(d.id); select(null); close(); }}>{d.name || 'Untitled resume'}</MenuItem>)}
          <MenuItem icon="plus" onPress={() => { close(); setStarting(true); }}>New resume</MenuItem>
          <MenuItem icon="copy" onPress={() => { store.duplicate(doc.id); select(null); close(); }}>Duplicate this one</MenuItem>
          <MenuItem icon="trash-2" danger onPress={() => { store.remove(doc.id); select(null); close(); }}>Delete this one</MenuItem>
        </>} />
        <div className="re-bar-name">
          <input className="re-name" value={doc.name} aria-label="Resume name" placeholder="Untitled resume" onChange={(e) => store.rename(doc.id, e.target.value)} />
          <span className="re-saved" role="status">
            <Icon name={saved.icon} size={11} tone="soft" />
            <span>{saved.text}</span>
            {saved.retry && <button type="button" className="re-link" onClick={store.retry}>Try now</button>}
          </span>
        </div>
        {tabs}
        <div className="re-group">
          <IconBtn icon="rotate-ccw" label="Undo" disabled={!state.canUndo} onPress={store.undo} />
          <IconBtn icon="rotate-cw" label="Redo" disabled={!state.canRedo} onPress={store.redo} />
        </div>
        <div className="re-group">
          <IconBtn icon="zoom-out" label="Zoom out" onPress={() => step(-1)} />
          <button type="button" className="re-zoom-n" title="Fit the page to the window" aria-label={`Zoom ${Math.round(z * 100)} percent. Press to fit the page.`} onClick={() => setZoom('fit')}>{Math.round(z * 100)}%</button>
          <IconBtn icon="zoom-in" label="Zoom in" onPress={() => step(1)} />
        </div>
        <Drop bare width={360} hint="Pages, and what to trim to fit one page"
          label={(open) => <span className={`re-pages${pages > 1 ? ' is-over' : ''}${open ? ' is-open' : ''}`}><Icon name={pages > 1 ? 'scissors' : 'check-circle'} size={13} tone="soft" /><b>{pages}</b> {pages === 1 ? 'page' : 'pages'}, {paper.label}{pages > 1 && over > 0 ? `, ${over} ${over === 1 ? 'line' : 'lines'} over` : ''}<Icon name={open ? 'chevron-up' : 'chevron-down'} size={13} tone="soft" /></span>}
          menu={(close) => <div style={vars}><FitPanel doc={doc} measure={measure} change={change} select={(x) => { select(x); close(); }} /></div>} />
        <Btn icon="download" onPress={() => saveText(doc)} label="Download as plain text">Text</Btn>
        <Btn main icon="printer" onPress={printNow}>Print or save as PDF</Btn>
      </div>
      {live && state.conflict && (
        <div className="re-clash" role="alert">
          <Icon name="alert-circle" size={16} color="#b45309" />
          <span><b>This resume was changed in another tab or on another device.</b> Nothing was overwritten. Load the other one to see it, or keep this one and save it over the other.</span>
          <Btn small onPress={() => { select(null); store.resolve('theirs'); }}>Load the other one</Btn>
          <Btn small main onPress={() => store.resolve('mine')}>Keep this one</Btn>
        </div>
      )}
      <div className="re-main">
        <div className="re-side">
          <div className="re-tabs" role="tablist">
            {tabsOf.map((t) => <button type="button" key={t.id} role="tab" className="re-tab" aria-selected={shown === t.id} onClick={() => setTab(t.id)}><Icon name={t.icon} size={13} tone={shown === t.id ? 'text' : 'soft'} />{t.label}</button>)}
          </div>
          {shown === 'design' ? <DesignPanel doc={doc} change={change} />
            : shown === 'outline' ? <ContentPanel doc={doc} source={source} change={change} sel={sel} select={select} pull={pull} />
              : <Library doc={doc} source={source} change={change} sel={sel} select={select} wantFocus={wantFocus} two={two} />}
        </div>
        <div className="re-stage" data-sort-scroll="" onPointerDown={(e) => { if (e.target === e.currentTarget) select(null); }}>
          <div ref={stageRef}>
            <div className="re-fit" style={{ width: paper.w * MM * z, height: paper.h * MM * z * drawn }}>
              <div className="re-scale" style={{ transform: `scale(${z})`, ['--rz-zoom' as string]: z }}>
                <Sheet doc={doc} onMeasure={(m) => setDrawn(m.pages)} edit={{ change, sel, select, pull, wantFocus, takeFocus }} />
                {Array.from({ length: drawn - 1 }, (_, i) => <div key={i} className="re-break" style={{ top: `${(i + 1) * paper.h}mm` }}><span>Page {i + 2} starts here</span></div>)}
              </div>
            </div>
          </div>
        </div>
        {!single && <div className="re-side is-right"><DesignPanel doc={doc} change={change} /></div>}
      </div>
      <Toolbar doc={doc} sel={sel} select={select} change={change} pull={pull} two={two} wantFocus={wantFocus} />
      <PrintLayer doc={doc} onMeasure={setMeasure} />
      {target && <LogPicker doc={doc} source={source} target={target} change={change} onClose={() => setTarget(null)} />}
      {starting && <StartDialog source={source} onClose={() => setStarting(false)} onCreate={(d) => { store.add(d); setStarting(false); select(null); }} />}
    </div>
  );
}
