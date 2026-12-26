// What the phone form borrows from the web editor: the whole resume to look at, and the three panels.
import { useEffect, useMemo, useState, type CSSProperties } from 'react';

import { strength } from '@/data/resume-advice';
import { PAPERS, themeOf, type Doc, type Sel } from '@/data/resume-doc';

import { DesignPanel, tighter } from './design-panel';
import { Btn, useVars, useWidth } from './parts';
import { PrintLayer } from './print';
import { Sheet, type Measure } from './sheet';
import { TailorPanel } from './tailor-panel';
import type { Resumes } from './use-resumes';

const MM = 96 / 25.4;
/** Every page, as wide as the screen. */
export function WholePage({ doc }: { doc: Doc }) {
  const [ref, width] = useWidth<HTMLDivElement>(), [pages, setPages] = useState(1), paper = PAPERS[doc.design.paper], scale = width / (paper.w * MM);
  return <div className="ed-whole" ref={ref} style={{ '--ed-paper-h': `${pages * paper.h * MM * scale}px`, '--ed-zoom': scale, '--ed-w': `${paper.w}mm` } as CSSProperties}>{width > 0 && <div className="ed-paper-in"><Sheet doc={doc} onMeasure={(m) => setPages(m.pages)} /></div>}</div>;
}
/** The copy that prints, and how many pages it is. */
export function PhonePrint({ doc, onPages }: { doc: Doc; onPages: (n: number) => void }) { return <PrintLayer doc={doc} onMeasure={(m: Measure) => onPages(m.pages)} />; }

export function PhonePanel({ r, which, pages, open, goTo }: { r: Resumes; which: 'design' | 'tailor' | 'check'; pages: number; open: (id: string) => void; goTo: (sel: Sel) => void }) {
  const doc = r.doc as Doc, vars = useVars(), [fitting, setFitting] = useState(false), change = r.store.change;
  const strong = useMemo(() => strength(doc, pages, themeOf(doc.design.theme).pages), [doc, pages]);
  useEffect(() => {
    if (!fitting) return;
    const t = setTimeout(() => { const next = pages > 1 ? tighter(doc.design) : null; if (next) change((d) => { d.design = { ...d.design, ...next }; }, 'fit'); else setFitting(false); }, 90);
    return () => clearTimeout(t);
  }, [fitting, doc, pages, change]);
  return (
    <div className="ed-phone" style={vars}>
      {which === 'design' && <DesignPanel doc={doc} change={change} pages={pages} fit={() => setFitting(true)} fitNote={fitting ? 'Making it tighter.' : ''} />}
      {which === 'tailor' && <TailorPanel key={doc.id} doc={doc} source={r.source} isLive={r.live} change={change} add={(d) => { r.store.add(d); open(d.id); }} />}
      {which === 'check' && <section className="ed-part">
        <header><h3>Strength</h3><b className="ed-score">{strong.label}</b></header>
        <div className="ed-meter"><i style={{ width: `${strong.score}%` }} /></div>
        {strong.checks.filter((c) => !c.ok).map((c) => <button type="button" className="ed-check" key={c.id} disabled={!c.at?.length} onClick={() => goTo(c.at![0])}><i /><span><b>{c.title}</b><span>{c.how}</span></span>{!!c.at?.length && <small>Show</small>}</button>)}
        <p className="ed-note">{strong.checks.filter((c) => c.ok).length} of {strong.checks.length} are fine already.</p>
        {pages > 1 && <Btn small icon="minimize-2" onPress={() => setFitting(true)}>Make it one page</Btn>}
      </section>}
    </div>
  );
}
