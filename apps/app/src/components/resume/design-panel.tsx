// The Design panel: which template, which colour, which letters, and how tight. Pressing "Make it one page"
// takes the room, the line height, the margins and the size down a step at a time, never below what
// reads well, and stops as soon as it fits. It never touches the words.
import { useDeferredValue, useState } from 'react';

import { ACCENT_PRESETS, BULLET_STYLES, DATE_FORMATS, LIMITS, PAIRINGS, PAPERS, THEMES, arranged, designFor, fontsOf, inOrder, takeTemplate, themeOf, type Design, type Doc, type Paper } from '@/data/resume-doc';

import { GalleryWindow } from './gallery';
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
  const shown = useDeferredValue(doc), g = doc.design, now = themeOf(g.theme), [all, setAll] = useState(false);
  const set = (key: string, part: Partial<Design>) => change((d) => { d.design = { ...d.design, ...part }; }, `g:${key}`);
  return (
    <>
      <Part title="Template" note="Shown with your own words. The words never change." action={<button type="button" className="ed-link" onClick={() => setAll(true)}>See them larger</button>}>
        {!inOrder(doc, g.theme) && <div className="ed-offer"><p><b>{now.name}</b> usually puts the sections in another order. Yours stay where they are unless you want that.</p><Btn small icon="list" onPress={() => change((d) => { d.sections = arranged(d.sections, d.design.theme); })}>Use its order</Btn></div>}
        <div className="ed-looks">
          {THEMES.map((t) => (
            <button type="button" key={t.id} aria-pressed={g.theme === t.id} title={`${t.forWhom}. ${t.says}`} onClick={() => { if (g.theme !== t.id) change((d) => takeTemplate(d, t.id)); }}>
              <Thumb doc={shown} design={g.theme === t.id ? shown.design : designFor(t.id, shown.design)} /><b>{t.name}</b><small>{t.forWhom}</small>
            </button>
          ))}
        </div>
        <p className="ed-note">{now.plain ? `${now.name} is one column with plain headings, which applicant systems read best.` : `For online forms that read your file by program, take a template with one plain column.`}</p>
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
        {now.pages > 0 && pages > now.pages && <p className="ed-note">{now.name} is meant for {now.pages === 1 ? 'one page' : 'two pages'}. Yours is {pages}.</p>}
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
      {all && <GalleryWindow doc={doc} change={change} onClose={() => setAll(false)} />}
    </>
  );
}
