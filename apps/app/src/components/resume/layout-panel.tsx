// The Layout panel: where things stand. Columns, the top of the page, the paper and the room on it, as drawings
// to choose from. A choice shows on the page at once, and no word is ever lost by it.
import { Icon } from '@/components/icon';
import { KINDS, LIMITS, PAPERS, designFor, themeOf, type Design, type Doc, type Paper } from '@/data/resume-doc';
import { HEADERS, PLANS, SPLIT, headerOf, layoutOf, pagesFor, takeColumns, type Pages } from '@/data/resume-layout';

import { pagesWord } from './fit';
import { Btn, Part, Seg, Slider } from './parts';
import { ColumnsPicture, HeaderPicture, LengthPicture } from './pictures';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
/** Making it fit, and what came of it. */
export type Fit = { note: string; start: (goal: number) => void };
const LONG: { pages: Pages; label: string }[] = [{ pages: 1, label: 'One page' }, { pages: 2, label: 'Two pages' }, { pages: 0, label: 'Any length' }];

export function LayoutPanel({ doc, change, pages, fit }: { doc: Doc; change: Change; pages: number; fit: Fit }) {
  const g = doc.design, layout = layoutOf(g), top = headerOf(g), most = pagesFor(g), over = most > 0 && pages > most;
  const set = (key: string, part: Partial<Design>) => change((d) => { d.design = { ...d.design, ...part }; }, `g:${key}`);
  return (
    <>
      <Part title="Columns">
        <div className="ed-choices is-two" role="group" aria-label="Columns">
          {PLANS.map((p) => <button type="button" key={p.id} aria-pressed={layout.plan === p.id} title={p.says} onClick={() => { if (layout.plan !== p.id) change((d) => takeColumns(d, p.id, (s) => !!KINDS[s.kind].side)); }}><ColumnsPicture plan={p.id} /><span>{p.label}</span></button>)}
        </div>
        <div className="ed-note">{layout.plain ? <><Icon name="check" size={13} color="var(--ed-ok)" /> Applicant systems read this one best.</> : layout.two ? 'Some applicant systems mix two columns up. For online forms, one column is safer.' : 'For online forms, a template with plain headings is the safest.'}</div>
        {layout.two && layout.plan !== 'equal' && <Slider label="Width of the side column" value={layout.split} unit="%" range={SPLIT} onChange={(split) => set('split', { split })} />}
      </Part>
      <Part title="Top of the page">
        <div className="ed-choices is-two" role="group" aria-label="Top of the page">
          {HEADERS.map((h) => <button type="button" key={h.id} aria-pressed={top === h.id} onClick={() => set('top', { top: h.id })}><HeaderPicture kind={h.id} /><span>{h.label}</span></button>)}
        </div>
        {top === 'split' && layout.beside && <p className="ed-note">Your contact details stand in the side column here, so this looks like the plain one.</p>}
      </Part>
      <Part title="Length and paper">
        <div className="ed-choices is-three" role="group" aria-label="How long it should be">
          {LONG.map((l) => <button type="button" key={l.pages} aria-pressed={most === l.pages} onClick={() => set('pages', { pages: l.pages })}><LengthPicture pages={l.pages} /><span>{l.label}</span></button>)}
        </div>
        <p className={over ? 'ed-warn' : 'ed-note'} role="status">{fit.note || (over ? `It is ${pagesWord(pages)} now, over the ${pagesWord(most)} you want.` : `It is ${pagesWord(pages)} now.`)}</p>
        {pages > 1 && <div><Btn small icon="minimize-2" onPress={() => fit.start(over ? most : 1)}>{over ? `Make it fit ${pagesWord(most)}` : 'Make it one page'}</Btn></div>}
        <Seg label="Paper" options={(Object.keys(PAPERS) as Paper[]).map((id) => ({ id, label: PAPERS[id].label }))} value={g.paper} onChange={(paper) => set('paper', { paper })} />
      </Part>
      <Part title="Room on the page">
        <Slider label="Margins" value={g.margin} unit=" mm" range={LIMITS.margin} onChange={(margin) => set('margin', { margin })} />
        <Slider label="Between sections" value={g.gap} unit=" pt" range={LIMITS.gap} onChange={(gap) => set('gap', { gap })} />
        <button type="button" className="ed-link" onClick={() => { const { gap, margin } = designFor(g.theme); set('room', { gap, margin }); }}>Back to how {themeOf(g.theme).name} has it</button>
      </Part>
    </>
  );
}
