// The resume editor for the web, on a wide window: the page in the middle at its true proportions,
// what is on it on the left, how it looks on the right. Every change is kept as you go and can be
// undone. Printing prints only the page; the copy that prints is laid out the same way as the one
// on screen.
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { Icon } from '@/components/icon';
import { Drop, MenuItem, MenuLabel } from '@/components/popover';
import { track } from '@/lib/analytics';
import { PAPERS, fileName, themeOf, toText, type Doc } from '@/data/resume-doc';

import { ContentPanel } from './content-panel';
import { DesignPanel } from './design-panel';
import { LogPicker, StartDialog, StartPanel } from './dialogs';
import { Btn, IconBtn, Thumb, useInBrowser, useVars, useWidth } from './parts';
import { Sheet } from './sheet';
import type { Resumes } from './use-resumes';

const MM = 96 / 25.4;
const STEPS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 2];

/** The copy of the page that prints. It is always there, off screen, so the browser's own Print works too. */
export function PrintLayer({ doc }: { doc: Doc }) {
  const here = useInBrowser();
  if (!here) return null;
  const paper = PAPERS[doc.design.paper];
  return createPortal(
    <div className="rz-print-host" aria-hidden>
      <main data-printsheet="">
        <style>{`@media print { @page { size: ${paper.w}mm ${paper.h}mm; margin: 0; } }`}</style>
        <Sheet doc={doc} />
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

const editing = (el: EventTarget | null) => el instanceof HTMLElement && el.isContentEditable;

export function CanvasEditor({ r, tabs }: { r: Resumes; tabs?: ReactNode }) {
  const { doc, store, state, source, live } = r;
  const vars = useVars();
  const [rootRef, rootW] = useWidth<HTMLDivElement>();
  const [stageRef, stageW] = useWidth<HTMLDivElement>();
  const [selected, select] = useState<string | null>(null);
  const [target, setTarget] = useState<{ sectionId: string; itemId: string } | null>(null);
  const [starting, setStarting] = useState(false);
  const [zoom, setZoom] = useState<'fit' | number>('fit');
  const [pages, setPages] = useState(1);
  const [tab, setTab] = useState<'content' | 'design'>('content');

  // Undo and redo from the keyboard. Inside text on the page the browser's own undo is left alone.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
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
  const single = rootW > 0 && rootW < 1150;
  const fit = stageW > 0 ? Math.max(0.3, Math.min(1.25, stageW / (paper.w * MM))) : 0.8;
  const z = zoom === 'fit' ? fit : zoom;
  const step = (by: -1 | 1) => { const next = by > 0 ? STEPS.find((s) => s > z + 0.01) : [...STEPS].reverse().find((s) => s < z - 0.01); if (next) setZoom(next); };
  const change = store.change;
  const pull = (sectionId: string, itemId: string) => setTarget({ sectionId, itemId });
  const content = <ContentPanel doc={doc} source={source} change={change} selected={selected} select={select} pull={pull} />;
  const design = <DesignPanel doc={doc} change={change} />;

  return (
    <div className="re" style={vars} ref={rootRef}>
      <div className="re-bar">
        <Drop icon="file-text" label="Resumes" width={300} hint="Your resumes" menu={(close) => <>
          <MenuLabel>Your resumes</MenuLabel>
          {state.list.map((d) => <MenuItem key={d.id} selected={d.id === doc.id} note={themeOf(d.design.theme).name} onPress={() => { store.open(d.id); select(null); close(); }}>{d.name || 'Untitled resume'}</MenuItem>)}
          <MenuItem icon="plus" onPress={() => { close(); setStarting(true); }}>New resume</MenuItem>
          <MenuItem icon="copy" onPress={() => { store.duplicate(doc.id); close(); }}>Duplicate this one</MenuItem>
          <MenuItem icon="trash-2" danger onPress={() => { store.remove(doc.id); select(null); close(); }}>Delete this one</MenuItem>
        </>} />
        <div className="re-bar-name">
          <input className="re-name" value={doc.name} aria-label="Resume name" placeholder="Untitled resume" onChange={(e) => store.rename(doc.id, e.target.value)} />
          <span className="re-saved">
            <Icon name={!live ? 'info' : state.saved ? 'check' : 'more-horizontal'} size={11} tone="soft" />
            {!live ? 'Sample person. Kept until you reload.' : state.saved ? 'Saved on this device' : 'Saving'}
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
        <span className="re-pages"><b>{pages}</b> {pages === 1 ? 'page' : 'pages'}, {paper.label}</span>
        <Btn icon="download" onPress={() => saveText(doc)} label="Download as plain text">Text</Btn>
        <Btn main icon="printer" onPress={printNow}>Print or save as PDF</Btn>
      </div>
      <div className="re-main">
        <div className="re-side">
          {single && (
            <div className="re-tabs" role="tablist">
              <button type="button" role="tab" className="re-tab" aria-selected={tab === 'content'} onClick={() => setTab('content')}>Content</button>
              <button type="button" role="tab" className="re-tab" aria-selected={tab === 'design'} onClick={() => setTab('design')}>Design</button>
            </div>
          )}
          {single && tab === 'design' ? design : content}
        </div>
        <div className="re-stage" onPointerDown={(e) => { if (e.target === e.currentTarget) select(null); }}>
          <div ref={stageRef}>
            <div className="re-fit" style={{ width: paper.w * MM * z, height: paper.h * MM * z * pages }}>
              <div className="re-scale" style={{ transform: `scale(${z})`, ['--rz-zoom' as string]: z }}>
                <Sheet doc={doc} onPages={setPages} edit={{ change, selected, select, pull }} />
                {Array.from({ length: pages - 1 }, (_, i) => <div key={i} className="re-break" style={{ top: `${(i + 1) * paper.h}mm` }}><span>Page {i + 2} starts here</span></div>)}
              </div>
            </div>
          </div>
        </div>
        {!single && <div className="re-side is-right">{design}</div>}
      </div>
      <PrintLayer doc={doc} />
      {target && <LogPicker doc={doc} source={source} target={target} change={change} onClose={() => setTarget(null)} />}
      {starting && <StartDialog source={source} onClose={() => setStarting(false)} onCreate={(d) => { store.add(d); setStarting(false); select(null); }} />}
    </div>
  );
}
