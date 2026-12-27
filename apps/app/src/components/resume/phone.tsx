// What the phone form borrows from the web editor: the whole resume to look at, and the panels.
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';

import { strength } from '@/data/resume-advice';
import { PAPERS, type Doc, type Sel } from '@/data/resume-doc';
import { pagesFor } from '@/data/resume-layout';
import type { Widget } from '@/data/resume-widgets';

import { AddPanel } from './add-panel';
import { CheckPanel } from './check-panel';
import { DesignPanel } from './design-panel';
import { DetailsPanel } from './details-panel';
import { useFit } from './fit';
import { Gone, useGone } from './gone';
import { LayoutPanel } from './layout-panel';
import { Btn, useVars, useWidth } from './parts';
import { PrintLayer } from './print';
import { SectionsPanel } from './sections-panel';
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

export type PhoneTab = 'details' | 'arrange' | 'look' | 'check';
export type PhoneProps = { r: Resumes; which: PhoneTab; pages: number; open: (id: string) => void; goTo: (sel: Sel) => void; toAdd: () => void; toDetails: () => void };
export function PhonePanel({ r, which, pages, open, goTo, toAdd, toDetails }: PhoneProps) {
  const doc = r.doc as Doc, vars = useVars(), { change, undo } = r.store, fit = useFit(doc, pages, change), most = pagesFor(doc.design), gone = useGone(r);
  const strong = useMemo(() => strength(doc, pages, most), [doc, pages, most]);
  return (
    <div className={`ed-phone${which === 'details' ? ' is-bare' : ''}`} style={vars}>
      <Gone what={gone.what} undo={undo} className="is-here" />
      {which === 'details' && <DetailsPanel doc={doc} source={r.source} change={change} gone={gone.say} />}
      {which === 'arrange' && <SectionsPanel doc={doc} source={r.source} act={{ change, goTo, gone: gone.say }} sel={null} toAdd={toAdd} toDetails={toDetails} />}
      {which === 'look' && <><DesignPanel doc={doc} change={change} /><LayoutPanel doc={doc} change={change} pages={pages} fit={fit} /></>}
      {which === 'check' && <><CheckPanel strong={strong} goTo={goTo} /><div className="ed-phone-next"><TailorPanel key={doc.id} doc={doc} source={r.source} isLive={r.live} change={change} add={(d) => { r.store.add(d); open(d.id); }} /></div></>}
    </div>
  );
}
/** The gallery of sections, for the sheet it opens in. */
export function PhoneAdd({ r, add }: { r: Resumes; add: (w: Widget) => void }) {
  return <div className="ed-phone is-bare is-tall" style={useVars()}><AddPanel doc={r.doc as Doc} source={r.source} add={add} large={false} /></div>;
}
/** Always a press away while the form is filled in. It hangs on the window itself, as the form scrolls in a box of its own. */
export function PhoneLook({ onPress, pages }: { onPress: () => void; pages: number }) {
  const vars = useVars(), [here, setHere] = useState(false);
  // The tabs keep a page that was left: the button goes with the page.
  useFocusEffect(useCallback(() => { setHere(true); return () => setHere(false); }, []));
  return here && createPortal(<div className="ed-phone-look" style={vars}><Btn main icon="eye" label={`See the page, ${pages} ${pages === 1 ? 'page' : 'pages'}`} onPress={onPress}>See the page</Btn></div>, document.body);
}
