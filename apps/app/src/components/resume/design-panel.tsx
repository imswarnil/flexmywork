// The Design panel: how the page looks. The template first, with every other one a press away in the person's
// own words, then colour, letters, headings and sizes. Nothing here moves or touches the words.
import { useDeferredValue, useState } from 'react';

import { Icon } from '@/components/icon';
import { ACCENT_PRESETS, BULLET_STYLES, DATE_FORMATS, LIMITS, PAIRINGS, THEMES, arranged, designFor, fontsOf, inOrder, pairing, takeTemplate, themeOf, type Design, type Doc } from '@/data/resume-doc';
import { HEADINGS, HEX, contrast, headingOf, layoutOf } from '@/data/resume-layout';

import { GalleryWindow } from './gallery';
import { Btn, Fold, Slider, Thumb } from './parts';
import { HeadingPicture } from './pictures';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
type Set = (key: string, part: Partial<Design>) => void;

export function DesignPanel({ doc, change }: { doc: Doc; change: Change }) {
  const shown = useDeferredValue(doc), g = doc.design, now = themeOf(g.theme), [all, setAll] = useState(false);
  const set: Set = (key, part) => change((d) => { d.design = { ...d.design, ...part }; }, `g:${key}`);
  const heads = headingOf(g), dates = DATE_FORMATS.find((f) => f.id === g.dates)?.label.split(',')[0];
  return (
    <>
      <div className="ed-now">
        <Thumb doc={shown} />
        <div><b>{now.name}</b><span>{now.forWhom}</span><Btn small icon="grid" onPress={() => setAll(true)}>All templates</Btn></div>
      </div>
      {layoutOf(g).own && !inOrder(doc, g.theme) && <div className="ed-offer is-inset"><p><b>{now.name}</b> usually puts the sections in another order. Yours stay where they are unless you want that.</p><Btn small icon="list" onPress={() => change((d) => { d.sections = arranged(d.sections, d.design.theme); })}>Use its order</Btn></div>}

      <Fold title="Templates" now={`${THEMES.length}`}>
        <div className="ed-looks">
          {THEMES.map((t) => (
            <button type="button" key={t.id} aria-pressed={g.theme === t.id} title={`${t.forWhom}. ${t.says}`} onClick={() => { if (g.theme !== t.id) change((d) => takeTemplate(d, t.id)); }}>
              <Thumb doc={shown} design={g.theme === t.id ? shown.design : designFor(t.id, shown.design)} /><b>{t.name}</b><small>{t.forWhom}</small>
            </button>
          ))}
        </div>
      </Fold>
      <Fold title="Colour" now={ACCENT_PRESETS.find((a) => a.color === g.accent.toLowerCase())?.name ?? g.accent}><Colour accent={g.accent} set={set} /></Fold>
      <Fold title="Letters" now={pairing(g.fonts).name}>
        <div className="ed-fonts">{PAIRINGS.map((p) => <button type="button" key={p.id} aria-pressed={g.fonts === p.id} onClick={() => set('fonts', { fonts: p.id })}><b style={{ fontFamily: fontsOf(p.id).head }}>{p.name}</b><span>{p.says}</span></button>)}</div>
      </Fold>
      <Fold title="Headings" now={HEADINGS.find((h) => h.id === heads)!.label}>
        <div className="ed-choices is-three" role="group" aria-label="Headings">
          {HEADINGS.map((h) => <button type="button" key={h.id} aria-pressed={heads === h.id} onClick={() => set('heads', { heads: h.id })}><HeadingPicture kind={h.id} /><span>{h.label}</span></button>)}
        </div>
      </Fold>
      <Fold title="Size of the text" now={`${g.size} pt`}>
        <Slider label="Text" value={g.size} unit=" pt" range={LIMITS.size} onChange={(size) => set('size', { size })} />
        <Slider label="Line height" value={g.line} unit="" range={LIMITS.line} onChange={(line) => set('line', { line })} />
        <button type="button" className="ed-link" onClick={() => { const { size, line } = designFor(g.theme); set('reset', { size, line }); }}>Back to how {now.name} has it</button>
      </Fold>
      <Fold title="Dates and lines" now={dates ?? ''}>
        <label className="ed-pick"><span>Dates</span><select value={g.dates} onChange={(e) => set('dates', { dates: e.target.value as Design['dates'] })}>{DATE_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
        <label className="ed-pick"><span>Line marks</span><select value={g.bullets} onChange={(e) => set('bullets', { bullets: e.target.value as Design['bullets'] })}>{BULLET_STYLES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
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
