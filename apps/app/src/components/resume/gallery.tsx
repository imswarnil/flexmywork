// The gallery of templates: twelve formats, found by field and by where a person is in their work, each with
// a large preview that says what it is for and in which order it goes. It is used in two places: where
// resumes begin (home.tsx), and in a window over a resume that is open, where taking a template changes the
// look, and the order of the sections only when the person asks for it.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { Icon } from '@/components/icon';
import { PAPERS, arranged, designFor, inOrder, plain, takeTemplate, type Doc, type ThemeId } from '@/data/resume-doc';
import { FIELDS, STAGES, THEMES, pagesSaid, templatesFor, themeOf, type Field, type Stage, type Theme } from '@/data/resume-templates';

import { Btn, IconBtn, Thumb, useVars, useWidth } from './parts';
import { Sheet } from './sheet';

const MM = 96 / 25.4;
/** A window over the page. The browser keeps the keyboard inside it, and Escape closes it. */
function Window({ label, onClose, children, className = '' }: { label: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null), vars = useVars();
  useEffect(() => { const el = ref.current; if (el && !el.open) el.showModal(); return () => el?.close(); }, []);
  return <dialog ref={ref} className={`ed-window ${className}`} style={vars} aria-label={label} onCancel={(e) => { e.preventDefault(); e.stopPropagation(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}><div className="ed-window-in">{children}</div></dialog>;
}

const Facts = ({ t }: { t: Theme }) => <span className="ed-facts"><span>{pagesSaid(t)}</span><span>{t.columns === 1 ? 'One column' : 'Two columns'}</span>{t.plain && <span className="is-plain"><Icon name="check" size={11} color="var(--ed-ok)" />Reads best in applicant systems</span>}</span>;

type Props = {
  /** The resume a template is shown with. */
  docFor: (id: ThemeId) => Doc;
  /** `order` is true when the template's order of sections is wanted too. */
  use: (id: ThemeId, order: boolean) => void;
  /** The template in use, when a resume is open. Then its order is only offered. */
  current?: ThemeId;
  note: string;
};
export function Gallery({ docFor, use, current, note }: Props) {
  const [field, setField] = useState<Field | null>(null), [stage, setStage] = useState<Stage | null>(null), [simple, setSimple] = useState(false), [at, setAt] = useState<ThemeId | null>(null);
  const shown = templatesFor({ field, stage, plain: simple });
  const chips = <V extends string>(label: string, all: readonly { id: V; label: string }[], value: V | null, set: (v: V | null) => void, any: string) => (
    <div className="ed-filter" role="group" aria-label={label}>{[{ id: null, label: any }, ...all].map((o) => <button type="button" key={o.id ?? 'any'} aria-pressed={value === o.id} onClick={() => set(o.id)}>{o.label}</button>)}</div>
  );
  return (
    <>
      <div className="ed-filters">
        {chips('Field', FIELDS, field, setField, 'Every field')}
        {chips('Where you are in your work', STAGES, stage, setStage, 'Any stage')}
        <label className="ed-tick"><input type="checkbox" checked={simple} onChange={(e) => setSimple(e.target.checked)} />Only those that read best in applicant systems</label>
      </div>
      <p className="ed-note" role="status">{shown.length} of {THEMES.length} templates. {note}</p>
      {shown.length > 0 ? (
        <ul className="ed-gallery">
          {shown.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => setAt(t.id)} aria-label={`Look at ${t.name}: ${t.forWhom}`} aria-current={current === t.id || undefined}><Thumb doc={docFor(t.id)} design={current === t.id ? undefined : designFor(t.id, current && docFor(t.id).design)} /><span className="ed-use">Look closer</span></button>
              <b>{t.name}{current === t.id && <i>In use</i>}</b><strong>{t.forWhom}</strong><small>{t.says}</small><Facts t={t} />
            </li>
          ))}
        </ul>
      ) : <p className="ed-none">No template fits all of that. <button type="button" className="ed-link" onClick={() => { setField(null); setStage(null); setSimple(false); }}>Show every template</button></p>}
      {at && <Closer key={at} id={at} doc={docFor(at)} current={current} all={(shown.some((t) => t.id === at) ? shown : THEMES).map((t) => t.id)} go={setAt} use={use} onClose={() => setAt(null)} />}
    </>
  );
}

/** One template, large: every page of it, what it is for, and its order. */
function Closer({ id, doc, current, all, go, use, onClose }: { id: ThemeId; doc: Doc; current?: ThemeId; all: ThemeId[]; go: (id: ThemeId) => void; use: Props['use']; onClose: () => void }) {
  const t = themeOf(id), open = current !== undefined, differs = open && !inOrder(doc, id), [order, setOrder] = useState(false), [pages, setPages] = useState(1), [box, width] = useWidth<HTMLDivElement>();
  const design = open ? (current === id ? doc.design : designFor(id, doc.design)) : { ...designFor(id), paper: doc.design.paper }, paper = PAPERS[design.paper], scale = width / (paper.w * MM);
  const shown: Doc = { ...doc, design, sections: !open || order ? arranged(doc.sections, id) : doc.sections };
  const step = (by: number) => go(all[(all.indexOf(id) + by + all.length) % all.length]);
  const names = arranged(doc.sections, id).filter((s) => !s.hidden && plain(s.title).trim() && s.kind !== 'divider' && s.kind !== 'spacer').map((s) => plain(s.title).trim());
  return (
    <Window label={`${t.name}, a resume template`} onClose={onClose} className="ed-closer">
      <div className="ed-closer-page" tabIndex={0} role="group" aria-label={`Preview of ${t.name}`}>
        <div className="ed-closer-paper" ref={box} style={{ '--ed-paper-h': `${pages * paper.h * MM * scale}px`, '--ed-zoom': scale, '--ed-w': `${paper.w}mm` } as CSSProperties}>
          {width > 0 && <div className="ed-paper-in" inert><Sheet doc={shown} onMeasure={(m) => setPages(m.pages)} /></div>}
          {Array.from({ length: pages - 1 }, (_, n) => <i key={n} className="ed-closer-end" style={{ top: (n + 1) * paper.h * MM * scale }} />)}
        </div>
      </div>
      <div className="ed-closer-side">
        <header><IconBtn icon="chevron-left" label="The one before" onPress={() => step(-1)} /><IconBtn icon="chevron-right" label="The next one" onPress={() => step(1)} /><i className="ed-push" /><IconBtn icon="x" label="Close" onPress={onClose} /></header>
        <h2>{t.name}</h2>
        <strong>{t.forWhom}</strong>
        <p>{t.says}</p>
        <Facts t={t} />
        <h3>Good to know</h3>
        <ul className="ed-tips">{t.tips.map((x) => <li key={x}>{x}</li>)}</ul>
        <h3>{open ? 'Its usual order, with your sections' : 'The order here'}</h3>
        <p>{names.join(', ')}.</p>
        {differs && <label className="ed-tick"><input type="checkbox" checked={order} onChange={(e) => setOrder(e.target.checked)} />Put my sections in this order too</label>}
        {open && <p className="ed-note">Your words stay as they are. Undo brings the old look back.</p>}
        <div className="ed-closer-do"><Btn main onPress={() => use(id, !open || order)}>{current === id ? 'Keep this template' : 'Use this template'}</Btn></div>
      </div>
    </Window>
  );
}

/** The gallery over a resume that is open. */
export function GalleryWindow({ doc, change, onClose }: { doc: Doc; change: (fn: (doc: Doc) => void, key?: string) => void; onClose: () => void }) {
  const now = doc.design.theme;
  return (
    <Window label="Templates" onClose={onClose} className="ed-all">
      <header className="ed-all-head"><h2>Templates</h2><IconBtn icon="x" label="Close" onPress={onClose} /></header>
      <Gallery docFor={() => doc} current={now} note="Shown with your own words."
        use={(id, order) => { if (id !== now) change((d) => takeTemplate(d, id, order)); else if (order) change((d) => { d.sections = arranged(d.sections, id); }); onClose(); }} />
    </Window>
  );
}
