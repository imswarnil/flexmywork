// The Design panel: which look, which colour, which letters, and how tight. Pressing "Make it one page"
// takes the room, the line height, the margins and the size down a step at a time, never below what
// reads well, and stops as soon as it fits. It never touches the words.
import { useDeferredValue } from 'react';

import { ACCENT_PRESETS, BULLET_STYLES, DATE_FORMATS, LIMITS, PAIRINGS, PAPERS, THEMES, designFor, fontsOf, type Design, type Doc, type Paper } from '@/data/resume-doc';

import { Btn, Part, Seg, Slider, Switch, Thumb } from './parts';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
/** One step tighter, or null when there is nothing left to take that still reads well. */
export function tighter(g: Design): Partial<Design> | null {
  if (g.gap > 11) return { gap: g.gap - 1 };
  if (g.line > 1.34) return { line: Math.round((g.line - 0.02) * 100) / 100 };
  if (g.margin > 14) return { margin: g.margin - 1 };
  if (g.size > 9.5) return { size: g.size - 0.5 };
  if (g.line > 1.26) return { line: Math.round((g.line - 0.02) * 100) / 100 };
  if (g.margin > 12) return { margin: g.margin - 1 };
  if (g.size > 9) return { size: 9 };
  return g.gap > 8 ? { gap: g.gap - 1 } : null;
}

export function DesignPanel({ doc, change, pages, fit, fitNote }: { doc: Doc; change: Change; pages: number; fit: () => void; fitNote: string }) {
  const shown = useDeferredValue(doc), g = doc.design;
  const set = (key: string, part: Partial<Design>) => change((d) => { d.design = { ...d.design, ...part }; }, `g:${key}`);
  return (
    <>
      <Part title="Look" note="Shown with your own words. The words never change.">
        <div className="ed-looks">
          {THEMES.map((t) => (
            <button type="button" key={t.id} aria-pressed={g.theme === t.id} title={t.says} onClick={() => change((d) => { d.design = designFor(t.id, d.design); })}>
              <Thumb doc={shown} design={g.theme === t.id ? shown.design : designFor(t.id, shown.design)} /><b>{t.name}</b><small>{t.columns === 1 ? 'One column' : 'Two columns'}</small>
            </button>
          ))}
        </div>
        <p className="ed-note">Every look is real text in reading order with plain headings. One column is the safest with older application systems.</p>
      </Part>
      <Part title="Colour">
        <div className="ed-colours">
          {ACCENT_PRESETS.map((a) => <button type="button" key={a.color} title={a.name} aria-label={a.name} aria-pressed={g.accent.toLowerCase() === a.color} style={{ backgroundColor: a.color }} onClick={() => set('accent', { accent: a.color })} />)}
          <label title="Your own colour"><input type="color" value={g.accent} aria-label="Your own colour" onChange={(e) => set('accent', { accent: e.target.value })} /></label>
        </div>
      </Part>
      <Part title="Letters">
        <div className="ed-fonts">{PAIRINGS.map((p) => <button type="button" key={p.id} aria-pressed={g.fonts === p.id} onClick={() => set('fonts', { fonts: p.id })}><b style={{ fontFamily: fontsOf(p.id).head }}>{p.name}</b><span>{p.says}</span></button>)}</div>
      </Part>
      <Part title="Size and room">
        {pages > 1 && <Btn small icon="minimize-2" onPress={fit}>Make it one page</Btn>}
        {fitNote && <p className="ed-note" role="status">{fitNote}</p>}
        <Slider label="Text" value={g.size} unit=" pt" range={LIMITS.size} onChange={(size) => set('size', { size })} />
        <Slider label="Line height" value={g.line} unit="" range={LIMITS.line} onChange={(line) => set('line', { line })} />
        <Slider label="Margins" value={g.margin} unit=" mm" range={LIMITS.margin} onChange={(margin) => set('margin', { margin })} />
        <Slider label="Between sections" value={g.gap} unit=" pt" range={LIMITS.gap} onChange={(gap) => set('gap', { gap })} />
      </Part>
      <Part title="Details">
        <Seg label="Paper" options={(Object.keys(PAPERS) as Paper[]).map((id) => ({ id, label: PAPERS[id].label }))} value={g.paper} onChange={(paper) => set('paper', { paper })} />
        <label className="ed-pick"><span>Dates</span><select value={g.dates} onChange={(e) => set('dates', { dates: e.target.value as Design['dates'] })}>{DATE_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
        <label className="ed-pick"><span>Line marks</span><select value={g.bullets} onChange={(e) => set('bullets', { bullets: e.target.value as Design['bullets'] })}>{BULLET_STYLES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
        <Switch on={g.icons} onChange={(icons) => set('icons', { icons })}>Small pictures beside your contact details</Switch>
        <Switch on={g.monogram} onChange={(monogram) => set('monogram', { monogram })}>Your initials in a circle</Switch>
      </Part>
    </>
  );
}
