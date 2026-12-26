// The resume editor for a wide window. The page is the whole point: large, in the middle, written on where
// it stands. One slim bar on top, one panel at a time at the side, closed until asked for. Everything
// that can be done to a part of the page floats beside that part (overlay.tsx).
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { SeePro } from '@/components/billing/see-pro';
import { Icon } from '@/components/icon';
import { MenuItem, MenuLabel } from '@/components/popover';
import { useRoom } from '@/components/frame/use-side';
import { adviseAll, strength } from '@/data/resume-advice';
import { PAPERS, isBlock, type Doc, type Sel } from '@/data/resume-doc';
import { pagesFor } from '@/data/resume-layout';
import { addAfter, addAt, makeWidget, type Widget } from '@/data/resume-widgets';

import { ContentPanel, LogPanel } from './content-panel';
import { DesignPanel } from './design-panel';
import { pagesWord, useFit } from './fit';
import { Overlay, firstPlace } from './overlay';
import { Btn, IconBtn, Menu, useVars, useWidth } from './parts';
import { PrintLayer, printNow, saveText, saveWord } from './print';
import { freshFor } from './related';
import { savedLine } from './saved';
import { Sheet, flushEdits, type Focus, type Measure, type SheetEdit } from './sheet';
import { TailorPanel } from './tailor-panel';
import type { Resumes } from './use-resumes';
import { WidgetMenu, WidgetPanel } from './widgets';

const MM = 96 / 25.4, ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5];
type Panel = 'content' | 'add' | 'design' | 'tailor';
const PANELS: { id: Panel; label: string; icon: 'list' | 'plus-square' | 'droplet' | 'crosshair'; title?: string }[] = [{ id: 'content', label: 'Content', icon: 'list' }, { id: 'add', label: 'Add', title: 'Add to the page', icon: 'plus-square' }, { id: 'design', label: 'Design', icon: 'droplet' }, { id: 'tailor', label: 'Tailor', icon: 'crosshair' }];

export function CanvasEditor({ r, home, open }: { r: Resumes; home: () => void; open: (id: string) => void }) {
  const { store, state, source, live } = r, doc = r.doc as Doc;
  const vars = useVars(), [canvasBox, width] = useWidth<HTMLDivElement>(), canvas = canvasBox, paperBox = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<Panel | null>(null), [log, setLog] = useState<{ sec: string; item: string } | null>(null), [zoom, setZoom] = useState<number | null>(null);
  const [sel, select] = useState<Sel | null>(null), [printed, setPrinted] = useState<Measure>({ pages: 1, over: 0 }), [shown, setShown] = useState(1);
  const want = useRef<Focus | null>(null), change = store.change;

  // The page needs the room: the app's own sidebar is small while a resume is open.
  useRoom();
  const wantFocus = useCallback((id: string, at: number | 'end' = 'end') => { want.current = { id, at }; }, []);
  const takeFocus = useCallback(() => { const f = want.current; want.current = null; return f; }, []);
  const edit = useMemo<SheetEdit>(() => ({ change, sel, select, wantFocus, takeFocus }), [change, sel, wantFocus, takeFocus]);
  const most = pagesFor(doc.design), long = most > 0 && printed.pages > most, fit = useFit(doc, printed.pages, change);
  const advice = useMemo(() => adviseAll(doc), [doc]), strong = useMemo(() => strength(doc, printed.pages, most), [doc, printed.pages, most]);

  const paper = PAPERS[doc.design.paper], wide = Math.max(0.4, Math.min(1.18, (width - 176) / (paper.w * MM))), scale = zoom ?? (width ? wide : 1);
  const step = (by: -1 | 1) => setZoom((by > 0 ? ZOOMS.find((z) => z > scale + 0.01) : [...ZOOMS].reverse().find((z) => z < scale - 0.01)) ?? scale);
  const saved = savedLine(live, state);

  const goTo = (to: Sel) => {
    select(to);
    const el = paperBox.current?.querySelector<HTMLElement>(`[data-el="${to.line ?? to.item ?? to.sec}"], [data-sec="${to.sec}"]`), box = to.line ?? (to.item ? `${to.item}:t` : to.sec === 'header' ? 'h:n' : `${to.sec}:t`);
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    paperBox.current?.querySelector<HTMLElement>(`[data-edit-id="${box}"]`)?.focus({ preventScroll: true });
  };
  // Print, Word and text take what was typed a moment ago too.
  const fresh = () => { flushEdits(); const s = store.get(); return s.list.find((d) => d.id === s.openId) ?? doc; };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const k = e.key.toLowerCase(), typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (k === 'p') { e.preventDefault(); const s = store.get(), d = s.list.find((x) => x.id === s.openId); if (d) printNow(d); }
      else if (!typing && (k === 'z' || k === 'y')) { e.preventDefault(); flushEdits(); if (k === 'y' || e.shiftKey) store.redo(); else store.undo(); }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [store]);

  const makeFit = (goal: number) => { flushEdits(); fit.start(goal); };
  /** Puts a widget where it was let go, or after the section the person is in. */
  const add = (w: Widget, at?: { list: string; beforeId: string | null }, last?: boolean) => {
    const now = fresh(), s = makeWidget(w, now, source);
    if (!isBlock(s.kind)) wantFocus(firstPlace(s));
    change((d) => { if (at) addAt(d, s, at.list, at.beforeId); else addAfter(d, s, last || !sel || sel.sec === 'header' ? null : sel.sec); });
    select({ sec: s.id });
    setTimeout(() => paperBox.current?.querySelector(`[data-sec="${s.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60);
  };
  const toggle = (p: Panel) => { setPanel(panel === p && !log ? null : p); setLog(null); };
  const boxStyle = { '--ed-paper-w': `${paper.w * MM * scale}px`, '--ed-paper-h': `${shown * paper.h * MM * scale}px`, '--ed-zoom': scale, '--ed-w': `${paper.w}mm` } as CSSProperties;
  return (
    <div className="ed" style={vars}>
      <div className="ed-bar">
        <IconBtn icon="arrow-left" label="All resumes" onPress={() => { flushEdits(); home(); }} />
        <NameMenu r={r} doc={doc} open={open} />
        <span className="ed-saved" title={saved.text}><Icon name={saved.icon} size={12} tone="soft" /><span>{saved.text}</span>{saved.retry && <button type="button" className="ed-link" onClick={store.retry}>Try now</button>}<SeePro when={saved.text} /></span>
        <i className="ed-push" />
        <IconBtn icon="rotate-ccw" label="Undo" disabled={!state.canUndo} onPress={() => { flushEdits(); store.undo(); }} />
        <IconBtn icon="rotate-cw" label="Redo" disabled={!state.canRedo} onPress={store.redo} />
        <i className="ed-rule" />
        {PANELS.map((p) => <Btn key={p.id} icon={p.icon} on={panel === p.id} onPress={() => toggle(p.id)}>{p.label}</Btn>)}
        <i className="ed-rule" />
        <Menu label="Download" className="ed-btn is-main" width={270} button={<><Icon name="download" size={15} color="var(--ed-bg)" /><span>Download</span></>}>
          {(close) => <>
            <MenuItem icon="file-text" note="Choose Save as PDF in the window that opens" onPress={() => { close(); printNow(fresh()); }}>PDF</MenuItem>
            <MenuItem icon="file" note="One column, easy to change" onPress={() => { close(); void saveWord(fresh()); }}>Word</MenuItem>
            <MenuItem icon="align-left" note="For forms that ask you to paste it" onPress={() => { close(); saveText(fresh()); }}>Plain text</MenuItem>
          </>}
        </Menu>
      </div>
      {state.conflict && <div className="ed-conflict" role="alert"><span>This resume was changed somewhere else since you opened it.</span><Btn small onPress={() => store.resolve('theirs')}>Take the other one</Btn><Btn small main onPress={() => store.resolve('mine')}>Keep this one</Btn></div>}
      <div className="ed-main">
        <div className="ed-canvas" ref={canvas} data-sort-scroll="" onPointerDown={(e) => { if (e.target === e.currentTarget) select(null); }}>
          <div className="ed-paper" ref={paperBox} style={boxStyle}>
            <div className="ed-paper-in"><Sheet key={doc.id} doc={doc} edit={edit} onMeasure={(m) => setShown(m.pages)} /></div>
            {Array.from({ length: shown - 1 }, (_, i) => <div className="ed-break" key={i} style={{ top: (i + 1) * paper.h * MM * scale }}><span>Page {i + 2}</span></div>)}
            <Overlay paper={paperBox} canvas={canvas} doc={doc} source={source} edit={edit} advice={advice} openLog={(sec, item) => { setLog({ sec, item }); setPanel('content'); }} logCount={(id) => { const it = doc.sections.flatMap((s) => s.items).find((i) => i.id === id); return it ? freshFor(doc, it, source).length : 0; }} />
          </div>
          <div className="ed-under"><Menu label="Add a section" className="ed-add" width={270} button={<><Icon name="plus" size={14} tone="soft" /><span>Add a section</span></>}>{(close) => <WidgetMenu pick={(w) => { add(w, undefined, true); close(); }} />}</Menu></div>
        </div>
        {panel && (
          <aside className="ed-panel" aria-label={PANELS.find((p) => p.id === panel)?.label}>
            <div className="ed-panel-head"><h2>{PANELS.find((p) => p.id === panel)?.title ?? PANELS.find((p) => p.id === panel)?.label}</h2><IconBtn icon="x" label="Close this panel" onPress={() => { setPanel(null); setLog(null); }} /></div>
            {panel === 'content' && (log ? <LogPanel key={log.item} doc={doc} source={source} target={log} edit={edit} back={() => setLog(null)} /> : <ContentPanel doc={doc} source={source} edit={edit} strong={strong} goTo={goTo} toWidgets={() => setPanel('add')} />)}
            {panel === 'add' && <WidgetPanel add={add} />}
            {panel === 'design' && <DesignPanel doc={doc} change={change} pages={printed.pages} fit={makeFit} fitNote={fit.note} />}
            {panel === 'tailor' && <TailorPanel key={doc.id} doc={doc} source={source} isLive={live} change={change} add={(d) => { store.add(d); open(d.id); }} />}
          </aside>
        )}
      </div>
      <div className="ed-foot">
        <button type="button" className="ed-strong" onClick={() => { setPanel('content'); setLog(null); }} title="How strong it is, and what to put right"><i style={{ '--ed-pct': `${strong.score}%` } as CSSProperties} />{strong.label}</button>
        <span className={long ? 'ed-over' : undefined}>{printed.pages} {printed.pages === 1 ? 'page' : 'pages'}{long && `, over the ${pagesWord(most)} you want`}</span>
        {fit.note ? <span className="ed-note" role="status">{fit.note}</span> : printed.pages > 1 && most > 0 && <button type="button" className="ed-link" onClick={() => makeFit(long ? most : 1)}>{long ? `Make it fit ${pagesWord(most)}` : 'Make it one page'}</button>}<i className="ed-push" />
        <IconBtn size={14} icon="minus" label="Smaller" onPress={() => step(-1)} /><button type="button" className="ed-zoom" title="Fit to the window" onClick={() => setZoom(null)}>{Math.round(scale * 100)}%</button><IconBtn size={14} icon="plus" label="Larger" onPress={() => step(1)} />
      </div>
      <PrintLayer doc={doc} onMeasure={setPrinted} />
    </div>
  );
}

/** The name of the resume: change it, copy it, or go to another version. */
function NameMenu({ r, doc, open }: { r: Resumes; doc: Doc; open: (id: string) => void }) {
  const { store, state } = r, others = state.list.filter((d) => d.id !== doc.id);
  return (
    <Menu label="Name and versions" className="ed-name" width={300} button={<><b>{doc.name}</b><Icon name="chevron-down" size={14} tone="soft" /></>}>
      {(close) => <>
        <MenuLabel>Name</MenuLabel>
        <form className="ed-rename" onSubmit={(e) => { e.preventDefault(); close(); }}><input className="ed-input" autoFocus defaultValue={doc.name} maxLength={80} aria-label="Name of this resume" onChange={(e) => store.rename(doc.id, e.target.value.trim() || 'Untitled resume')} /></form>
        <MenuItem icon="copy" note="A second version to change" onPress={() => { close(); store.duplicate(doc.id); const id = store.get().openId; if (id) open(id); }}>Duplicate</MenuItem>
        {others.length > 0 && <MenuLabel>Other versions</MenuLabel>}
        {others.slice(0, 12).map((d) => <MenuItem key={d.id} icon="file-text" note={d.job ? `For ${d.job.company || d.job.title}` : undefined} onPress={() => { close(); open(d.id); }}>{d.name}</MenuItem>)}
      </>}
    </Menu>
  );
}
