// The Design panel: the template on top, then one quiet group for each thing that can be changed about the
// look, closed until it is asked for, with what is chosen now beside its name. Nothing here touches the words.
import { useDeferredValue, useRef, useState } from 'react';

import { Icon } from '@/components/icon';
import { ACCENT_PRESETS, BULLET_STYLES, DATE_FORMATS, KINDS, LIMITS, PAIRINGS, PAPERS, THEMES, arranged, designFor, fontsOf, inOrder, pairing, takeTemplate, themeOf, type Design, type Doc, type Paper } from '@/data/resume-doc';
import { HEADERS, HEADINGS, HEX, PLANS, SPLIT, contrast, headerOf, headingOf, layoutOf, pagesFor, takeColumns, type Pages } from '@/data/resume-layout';

import { ColumnMap } from './column-map';
import { pagesWord } from './fit';
import { GalleryWindow } from './gallery';
import { Btn, Fold, Seg, Slider, Switch, Thumb } from './parts';
import { photoFrom } from './photo';
import { ColumnsPicture, HeaderPicture, HeadingPicture } from './pictures';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
type Set = (key: string, part: Partial<Design>) => void;

export function DesignPanel({ doc, change, pages, fit, fitNote }: { doc: Doc; change: Change; pages: number; fit: (goal: number) => void; fitNote: string }) {
  const shown = useDeferredValue(doc), g = doc.design, now = themeOf(g.theme), layout = layoutOf(g), [all, setAll] = useState(false), most = pagesFor(g);
  const set: Set = (key, part) => change((d) => { d.design = { ...d.design, ...part }; }, `g:${key}`);
  const top = headerOf(g), heads = headingOf(g), dates = DATE_FORMATS.find((f) => f.id === g.dates)?.label.split(',')[0];
  return (
    <>
      <div className="ed-now">
        <Thumb doc={shown} />
        <div><b>{now.name}</b><span>{now.forWhom}</span><Btn small icon="grid" onPress={() => setAll(true)}>Change template</Btn></div>
      </div>
      {layout.own && !inOrder(doc, g.theme) && <div className="ed-offer is-inset"><p><b>{now.name}</b> usually puts the sections in another order. Yours stay where they are unless you want that.</p><Btn small icon="list" onPress={() => change((d) => { d.sections = arranged(d.sections, d.design.theme); })}>Use its order</Btn></div>}

      <Fold title="Columns" now={PLANS.find((p) => p.id === layout.plan)!.label}>
        <div className="ed-choices is-four" role="group" aria-label="Columns">
          {PLANS.map((p) => <button type="button" key={p.id} aria-pressed={layout.plan === p.id} aria-label={p.label} title={p.says} onClick={() => { if (layout.plan !== p.id) change((d) => takeColumns(d, p.id, (s) => !!KINDS[s.kind].side)); }}><ColumnsPicture plan={p.id} /></button>)}
        </div>
        <div className="ed-note">{layout.plain ? <><Icon name="check" size={12} color="var(--ed-ok)" /> One column with plain headings. Applicant systems read this best.</> : layout.two ? 'Some applicant systems mix two columns up. Use one column for online forms, two when a person opens it.' : 'One column. For online forms, a template with plain headings is the safest.'}</div>
        {layout.two && <>
          {layout.plan !== 'equal' && <Slider label="Width of the side column" value={layout.split} unit="%" range={SPLIT} onChange={(split) => set('split', { split })} />}
          <ColumnMap doc={doc} change={change} />
          <p className="ed-note">Drag a section to the other column, here or on the page. A press moves it too.</p>
        </>}
      </Fold>

      <Fold title="Top of the page" now={HEADERS.find((h) => h.id === top)!.label}>
        <div className="ed-choices is-three" role="group" aria-label="Top of the page">
          {HEADERS.map((h) => <button type="button" key={h.id} aria-pressed={top === h.id} onClick={() => set('top', { top: h.id })}><HeaderPicture kind={h.id} /><span>{h.label}</span></button>)}
        </div>
        {top === 'split' && layout.beside && <p className="ed-note">Your contact details stand in the side column here, so this looks like the plain one.</p>}
        <Switch on={g.icons} onChange={(icons) => set('icons', { icons })}>Small pictures beside your contact details</Switch>
        <Switch on={g.monogram} onChange={(monogram) => set('monogram', { monogram })}>Your initials in a circle</Switch>
        <Photo doc={doc} change={change} />
      </Fold>

      <Fold title="Headings" now={HEADINGS.find((h) => h.id === heads)!.label}>
        <div className="ed-choices is-three" role="group" aria-label="Headings">
          {HEADINGS.map((h) => <button type="button" key={h.id} aria-pressed={heads === h.id} onClick={() => set('heads', { heads: h.id })}><HeadingPicture kind={h.id} /><span>{h.label}</span></button>)}
        </div>
      </Fold>

      <Fold title="Colour" now={ACCENT_PRESETS.find((a) => a.color === g.accent.toLowerCase())?.name ?? g.accent}><Colour accent={g.accent} set={set} /></Fold>

      <Fold title="Letters" now={pairing(g.fonts).name}>
        <div className="ed-fonts">{PAIRINGS.map((p) => <button type="button" key={p.id} aria-pressed={g.fonts === p.id} onClick={() => set('fonts', { fonts: p.id })}><b style={{ fontFamily: fontsOf(p.id).head }}>{p.name}</b><span>{p.says}</span></button>)}</div>
      </Fold>

      <Fold title="Size and spacing" now={`${g.size} pt`}>
        <Slider label="Text" value={g.size} unit=" pt" range={LIMITS.size} onChange={(size) => set('size', { size })} />
        <Slider label="Line height" value={g.line} unit="" range={LIMITS.line} onChange={(line) => set('line', { line })} />
        <Slider label="Between sections" value={g.gap} unit=" pt" range={LIMITS.gap} onChange={(gap) => set('gap', { gap })} />
        <Slider label="Margins" value={g.margin} unit=" mm" range={LIMITS.margin} onChange={(margin) => set('margin', { margin })} />
        <button type="button" className="ed-link" onClick={() => { const { size, line, gap, margin } = designFor(g.theme); set('reset', { size, line, gap, margin }); }}>Back to how {now.name} has it</button>
      </Fold>

      <Fold title="Page" now={`${PAPERS[g.paper].label}, ${most ? pagesWord(most) : 'any length'}`} warn={most > 0 && pages > most}>
        <Seg label="Paper" options={(Object.keys(PAPERS) as Paper[]).map((id) => ({ id, label: PAPERS[id].label }))} value={g.paper} onChange={(paper) => set('paper', { paper })} />
        <Seg label="How long it should be" options={[{ id: '1', label: 'One page' }, { id: '2', label: 'Two pages' }, { id: '0', label: 'Any length' }]} value={String(most) as '0' | '1' | '2'} onChange={(v) => set('pages', { pages: Number(v) as Pages })} />
        {most > 0 && pages > most ? <p className="ed-warn" role="status">It is {pagesWord(pages)} now, over the {pagesWord(most)} you want.</p> : <p className="ed-note">It is {pagesWord(pages)} now.</p>}
        {most > 0 && pages > most ? <Btn small icon="minimize-2" onPress={() => fit(most)}>{`Make it fit ${pagesWord(most)}`}</Btn> : pages > 1 && <Btn small icon="minimize-2" onPress={() => fit(1)}>Make it one page</Btn>}
        {fitNote && <p className="ed-note" role="status">{fitNote}</p>}
      </Fold>

      <Fold title="Dates and lines" now={dates ?? ''}>
        <label className="ed-pick"><span>Dates</span><select value={g.dates} onChange={(e) => set('dates', { dates: e.target.value as Design['dates'] })}>{DATE_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
        <label className="ed-pick"><span>Line marks</span><select value={g.bullets} onChange={(e) => set('bullets', { bullets: e.target.value as Design['bullets'] })}>{BULLET_STYLES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
      </Fold>

      <Fold title="Try another template" now={`${THEMES.length}`}>
        <p className="ed-note">Shown with your own words. Columns, top and headings follow the template you take. Undo brings the old look back.</p>
        <div className="ed-looks">
          {THEMES.map((t) => (
            <button type="button" key={t.id} aria-pressed={g.theme === t.id} title={`${t.forWhom}. ${t.says}`} onClick={() => { if (g.theme !== t.id) change((d) => takeTemplate(d, t.id)); }}>
              <Thumb doc={shown} design={g.theme === t.id ? shown.design : designFor(t.id, shown.design)} /><b>{t.name}</b><small>{t.forWhom}</small>
            </button>
          ))}
        </div>
      </Fold>
      {all && <GalleryWindow doc={doc} change={change} onClose={() => setAll(false)} />}
    </>
  );
}

function Colour({ accent, set }: { accent: string; set: Set }) {
  const [typed, setTyped] = useState<string | null>(null), c = contrast(accent), take = (v: string) => set('accent', { accent: v.toLowerCase() });
  return (
    <>
      <div className="ed-colours">
        {ACCENT_PRESETS.map((a) => <button type="button" key={a.color} title={a.name} aria-label={a.name} aria-pressed={accent.toLowerCase() === a.color} style={{ backgroundColor: a.color }} onClick={() => { setTyped(null); take(a.color); }} />)}
      </div>
      <div className="ed-own">
        <label title="Pick your own colour"><input type="color" value={accent} aria-label="Pick your own colour" onChange={(e) => { setTyped(null); take(e.target.value); }} /></label>
        <input className="ed-input" aria-label="Your own colour, as six letters and numbers" spellCheck={false} maxLength={7} value={typed ?? accent} onChange={(e) => { const v = e.target.value.trim(); setTyped(v); if (HEX.test(v)) take(v.startsWith('#') ? v : `#${v}`); }} onBlur={() => setTyped(null)} />
        <span className={c.ok ? 'is-ok' : 'is-low'}><Icon name={c.ok ? 'check' : 'alert-triangle'} size={13} color="currentColor" />{c.ok ? 'Easy to read' : 'Too light for words'}</span>
      </div>
      <p className="ed-note">{c.ok ? `Contrast on white paper is ${c.ratio} to 1. 4.5 is the least for words.` : `Contrast on white paper is ${c.ratio} to 1 and words need 4.5. We print headings in a darker shade of it, ${c.used}.`}</p>
    </>
  );
}

function Photo({ doc, change }: { doc: Doc; change: Change }) {
  const pick = useRef<HTMLInputElement>(null), [problem, setProblem] = useState(''), on = !!doc.design.photo, has = !!doc.header.photo;
  const take = async (file?: File) => {
    if (!file) return;
    setProblem('');
    try { const photo = await photoFrom(file); change((d) => { d.header.photo = photo; d.design = { ...d.design, photo: true }; }); } catch (e) { setProblem((e as Error).message); }
  };
  return (
    <>
      <Switch on={on} onChange={(photo) => change((d) => { d.design = { ...d.design, photo }; })}>A photo</Switch>
      {on && <>
        <p className="ed-note">Many countries advise against a photo, among them the US, the UK, Canada and Australia. Add one only when the notice asks for it. The Word file leaves it out.</p>
        <div className="ed-chips"><Btn small icon="image" onPress={() => pick.current?.click()}>{has ? 'Change the photo' : 'Choose a photo'}</Btn>{has && <Btn small icon="trash-2" onPress={() => change((d) => { delete d.header.photo; })}>Remove it</Btn>}</div>
        <input ref={pick} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} />
        {problem && <p className="ed-warn" role="alert">{problem}</p>}
      </>}
    </>
  );
}
