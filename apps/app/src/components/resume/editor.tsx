// The resume editor for a wide window. A rail and one panel at the left, the page large in the rest, written on
// where it stands. The app's own sidebar and top bar step aside while it is open. Everything that can be done
// to a part of the page floats beside that part (overlay.tsx), and is in the Sections panel too.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { SeePro } from '@/components/billing/see-pro';
import { Icon } from '@/components/icon';
import { MenuItem, MenuLabel } from '@/components/popover';
import { useRoom, useRoomSide } from '@/components/frame/use-side';
import { adviseAll, strength } from '@/data/resume-advice';
import { PAPERS, isBlock, type Doc, type Sel } from '@/data/resume-doc';
import { pagesFor } from '@/data/resume-layout';
import { addAfter, addAt, makeWidget } from '@/data/resume-widgets';

import { AddPanel, type AddWidget } from './add-panel';
import { CheckPanel } from './check-panel';
import { DesignPanel } from './design-panel';
import { DetailsPanel } from './details-panel';
import { pagesWord, useFit } from './fit';
import { Gone, useGone } from './gone';
import { LayoutPanel } from './layout-panel';
import { LogAll, LogPanel } from './log-panel';
import { Overlay, firstPlace } from './overlay';
import { Btn, IconBtn, Menu, useVars, useWidth } from './parts';
import { PrintLayer, printNow, saveText, saveWord } from './print';
import { PANELS, Rail, type PanelId } from './rail';
import { freshFor } from './related';
import { savedLine } from './saved';
import { SectionsPanel } from './sections-panel';
import { Sheet, flushEdits, type Focus, type Measure, type SheetEdit } from './sheet';
import { TailorPanel } from './tailor-panel';
import type { Resumes } from './use-resumes';
import { WidgetMenu } from './widgets';

const MM = 96 / 25.4, ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5];
/** What the panel shows in place of its own list: the gallery of sections, or the lines of the log for one job. */
type Inner = { show: 'add' } | { show: 'log'; sec: string; item: string };

export function CanvasEditor({ r, home, open, tailor }: { r: Resumes; home: () => void; open: (id: string) => void; /** Starts with the job it is for beside it. */ tailor?: boolean }) {
  const { store, state, source, live } = r, doc = r.doc as Doc;
  const vars = useVars(), [canvasBox, width] = useWidth<HTMLDivElement>(), canvas = canvasBox, paperBox = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<PanelId | null>(() => (tailor ? 'tailor' : window.innerWidth >= 1000 ? 'sections' : null)), [inner, setInner] = useState<Inner | null>(null), { what: gone, say } = useGone(r), [zoom, setZoom] = useState<number | null>(null);
  const [sel, select] = useState<Sel | null>(null), [printed, setPrinted] = useState<Measure>({ pages: 1, over: 0 }), [shown, setShown] = useState(1);
  const want = useRef<Focus | null>(null), change = store.change;

  // The page needs the room: the app's own sidebar and top bar are away while a resume is open.
  useRoom('all');
  const side = useRoomSide();
  const removed = useCallback((what: string) => { select(null); say(what); }, [say]);
  const wantFocus = useCallback((id: string, at: number | 'end' = 'end') => { want.current = { id, at }; }, []);
  const takeFocus = useCallback(() => { const f = want.current; want.current = null; return f; }, []);
  const edit = useMemo<SheetEdit>(() => ({ change, sel, select, wantFocus, takeFocus }), [change, sel, wantFocus, takeFocus]);
  const most = pagesFor(doc.design), long = most > 0 && printed.pages > most, fit = useFit(doc, printed, change);
  const advice = useMemo(() => adviseAll(doc), [doc]), strong = useMemo(() => strength(doc, printed.pages, most), [doc, printed.pages, most]);

  const paper = PAPERS[doc.design.paper], wide = Math.max(0.4, Math.min(1.18, (width - (width < 760 ? 116 : 176)) / (paper.w * MM))), scale = zoom ?? (width ? wide : 1);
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
  /** Puts a widget where it was let go, after the section that was asked for (null: at the end), or after the one the person is in. */
  const add: AddWidget = (w, at, after) => {
    const now = fresh(), s = makeWidget(w, now, source);
    if (!isBlock(s.kind)) wantFocus(firstPlace(s));
    change((d) => { if (at) addAt(d, s, at.list, at.beforeId); else addAfter(d, s, after !== undefined ? after : !sel || sel.sec === 'header' ? null : sel.sec); });
    select({ sec: s.id });
    setTimeout(() => paperBox.current?.querySelector(`[data-sec="${s.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60);
  };
  const pick = (p: PanelId) => { setPanel(panel === p && !inner ? null : p); setInner(null); };
  const undo = () => { flushEdits(); store.undo(); };
  const todo = strong.checks.filter((c) => !c.ok).length, info = PANELS.find((p) => p.id === panel), title = inner ? (inner.show === 'add' ? 'Add a section' : 'From your log') : info?.label;
  const boxStyle = { '--ed-paper-w': `${paper.w * MM * scale}px`, '--ed-paper-h': `${shown * paper.h * MM * scale}px`, '--ed-zoom': scale, '--ed-w': `${paper.w}mm` } as CSSProperties;
  return (
    <div className="ed" style={vars}>
      <div className="ed-bar">
        <IconBtn icon="sidebar" label={side.open ? 'Close the menu' : 'Open the menu'} on={side.open} onPress={side.flip} />
        <IconBtn icon="arrow-left" label="All resumes" onPress={() => { flushEdits(); home(); }} />
        <NameMenu r={r} doc={doc} open={open} />
        <span className="ed-saved" title={saved.text}><Icon name={saved.icon} size={12} tone="soft" /><span>{saved.text}</span>{saved.retry && <button type="button" className="ed-link" onClick={store.retry}>Try now</button>}<SeePro when={saved.text} /></span>
        <i className="ed-push" />
        <IconBtn icon="rotate-ccw" label="Undo" disabled={!state.canUndo} onPress={undo} />
        <IconBtn icon="rotate-cw" label="Redo" disabled={!state.canRedo} onPress={store.redo} />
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
        <Rail now={panel} pick={pick} todo={todo} />
        {panel && (
          <aside className="ed-panel" aria-label={title}>
            <div className="ed-panel-head">{inner && <IconBtn icon="arrow-left" label={`Back to ${info?.label}`} onPress={() => setInner(null)} />}<h2>{title}</h2><IconBtn icon="chevrons-left" label="Close this panel" onPress={() => { setPanel(null); setInner(null); }} /></div>
            <div className="ed-panel-in" key={inner?.show ?? panel} data-sort-scroll="">
              {inner?.show === 'log' ? <LogPanel key={inner.item} doc={doc} source={source} target={inner} edit={edit} />
                : inner ? <AddPanel doc={doc} source={source} add={add} />
                  : panel === 'log' ? <LogAll doc={doc} source={source} edit={edit} />
                  : panel === 'sections' ? <SectionsPanel doc={doc} source={source} act={{ change, goTo, gone: removed }} sel={sel} toDetails={() => setPanel('details')} toAdd={() => setInner({ show: 'add' })} />
                    : panel === 'layout' ? <LayoutPanel doc={doc} change={change} pages={printed.pages} fit={{ ...fit, start: makeFit }} />
                      : panel === 'design' ? <DesignPanel doc={doc} change={change} />
                        : panel === 'details' ? <DetailsPanel doc={doc} source={source} change={change} gone={removed} />
                          : panel === 'tailor' ? <TailorPanel key={doc.id} doc={doc} source={source} isLive={live} change={change} goTo={goTo} drag add={(d) => { store.add(d); open(d.id); }} />
                            : <CheckPanel doc={doc} strong={strong} goTo={goTo} />}
            </div>
          </aside>
        )}
        <div className="ed-stage">
        <div className="ed-canvas" ref={canvas} data-sort-scroll="" onPointerDown={(e) => { if (e.target === e.currentTarget) select(null); }}>
          <div className="ed-paper" ref={paperBox} style={boxStyle}>
            <div className="ed-paper-in"><Sheet key={doc.id} doc={doc} edit={edit} onMeasure={(m) => setShown(m.pages)} /></div>
            {Array.from({ length: shown - 1 }, (_, i) => <div className="ed-break" key={i} style={{ top: (i + 1) * paper.h * MM * scale }}><span>Page {i + 2}</span></div>)}
            <Overlay paper={paperBox} canvas={canvas} doc={doc} source={source} edit={edit} advice={advice} gone={removed} openLog={(sec, item) => { setInner({ show: 'log', sec, item }); setPanel('sections'); }} logCount={(id) => { const it = doc.sections.flatMap((s) => s.items).find((i) => i.id === id); return it ? freshFor(doc, it, source).length : 0; }} />
          </div>
          <div className="ed-under"><Menu label="Add a section" className="ed-add" width={270} button={<><Icon name="plus" size={14} tone="soft" /><span>Add a section</span></>}>{(close) => <WidgetMenu pick={(w) => { add(w, undefined, null); close(); }} />}</Menu></div>
        </div>
        <Gone what={gone} undo={undo} />
        <div className="ed-pill">
          <button type="button" className={`ed-pages${long ? ' is-over' : ''}`} title="Length and paper" onClick={() => { setPanel('layout'); setInner(null); }}>{pagesWord(printed.pages)}{long && `, over ${most}`}</button>
          <i className="ed-rule" />
          <IconBtn size={15} icon="minus" label="Smaller" onPress={() => step(-1)} /><button type="button" className="ed-zoom" title="Fit to the window" onClick={() => setZoom(null)}>{Math.round(scale * 100)}%</button><IconBtn size={15} icon="plus" label="Larger" onPress={() => step(1)} />
        </div>
        </div>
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
