// The right panel of the resume editor: the look. A layout, the paper, one colour, a pair of fonts,
// sizes and spacing, how dates and bullets are written, and two switches. "Shuffle" tries another
// pair of fonts with a colour that suits it: one press, one step to undo.
import { Icon } from '@/components/icon';
import { ACCENT_PRESETS, BULLET_STYLES, DATE_FORMATS, LIMITS, PAIRINGS, PAPERS, THEMES, designFor, fontsOf, pairing, shuffled, type Design, type Doc, type Paper } from '@/data/resume-doc';

import { Btn, Seg, Switch, Thumb } from './parts';

type Change = (fn: (doc: Doc) => void, key?: string) => void;

function Slider({ label, unit, value, limits, on }: { label: string; unit: string; value: number; limits: readonly [number, number, number]; on: (n: number) => void }) {
  return (
    <label className="re-slider">
      <span>{label}</span><output>{Number.isInteger(limits[2]) ? value : value.toFixed(limits[2] < 0.1 ? 2 : 1)}{unit}</output>
      <input type="range" min={limits[0]} max={limits[1]} step={limits[2]} value={value} onChange={(e) => on(Number(e.target.value))} />
    </label>
  );
}

export function DesignPanel({ doc, change }: { doc: Doc; change: Change }) {
  const g = doc.design;
  const set = <K extends keyof Design>(key: K, value: Design[K]) => change((d) => { d.design[key] = value; }, `design:${key}`);
  const papers = (Object.keys(PAPERS) as Paper[]).map((id) => ({ id, label: PAPERS[id].label }));
  return (
    <div className="re-scroll">
      <div className="re-block">
        <span className="re-label">Layout</span>
        <div className="re-tiles">
          {THEMES.map((t) => (
            <button type="button" key={t.id} className="re-tile" aria-pressed={g.theme === t.id} title={t.says} onClick={() => change((d) => { d.design = designFor(t.id, d.design); })}>
              <Thumb doc={doc} design={designFor(t.id, g)} />
              <b>{t.name}</b>
            </button>
          ))}
        </div>
        <span className="re-note">A layout sets its own fonts, colour and spacing. Change any of them below.</span>
      </div>
      <div className="re-rule" />
      <div className="re-block">
        <span className="re-label">Paper</span>
        <Seg label="Paper" options={papers} value={g.paper} onChange={(v) => set('paper', v)} />
      </div>
      <div className="re-block">
        <div className="re-h"><span className="re-label">Fonts and colour</span><Btn small icon="shuffle" label="Shuffle: try another pair of fonts and a colour" onPress={() => { const pick = Math.random(); change((d) => { const next = shuffled(d.design, pick); d.design.fonts = next.fonts; d.design.accent = next.accent; }); }}>Shuffle</Btn></div>
        <span className="re-note">Now: {pairing(g.fonts).name}, {ACCENT_PRESETS.find((a) => a.color === g.accent.toLowerCase())?.name ?? 'your own colour'}.</span>
        <div className="re-swatches">
          {ACCENT_PRESETS.map((c) => <button type="button" key={c.color} className="re-swatch" style={{ backgroundColor: c.color }} aria-pressed={g.accent.toLowerCase() === c.color} aria-label={`Colour: ${c.name}`} title={c.name} onClick={() => set('accent', c.color)} />)}
          <input type="color" className="re-color" value={g.accent} aria-label="Any other colour" title="Any other colour" onChange={(e) => set('accent', e.target.value)} />
        </div>
      </div>
      <div className="re-block">
        <div className="re-fonts">
          {PAIRINGS.map((p) => {
            const f = fontsOf(p.id);
            return (
              <button type="button" key={p.id} className="re-font" aria-pressed={g.fonts === p.id} onClick={() => set('fonts', p.id)}>
                <b style={{ fontFamily: f.head }}>{p.name}</b>
                <span style={{ fontFamily: f.body }}>{p.says}</span>
              </button>
            );
          })}
        </div>
        <span className="re-note">All free, open-licence fonts, served from here.</span>
      </div>
      <div className="re-rule" />
      <div className="re-block">
        <span className="re-label">Size and space</span>
        <Slider label="Text size" unit=" pt" value={g.size} limits={LIMITS.size} on={(n) => set('size', n)} />
        <Slider label="Line height" unit="" value={g.line} limits={LIMITS.line} on={(n) => set('line', n)} />
        <Slider label="Margins" unit=" mm" value={g.margin} limits={LIMITS.margin} on={(n) => set('margin', n)} />
        <Slider label="Space between sections" unit=" pt" value={g.gap} limits={LIMITS.gap} on={(n) => set('gap', n)} />
      </div>
      <div className="re-rule" />
      <div className="re-block">
        <span className="re-label">Dates</span>
        <div className="re-select-wrap">
          <select className="re-select" value={g.dates} aria-label="How dates are written" onChange={(e) => set('dates', e.target.value as Design['dates'])}>
            {DATE_FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
          <Icon name="chevron-down" size={14} tone="soft" />
        </div>
      </div>
      <div className="re-block">
        <span className="re-label">Bullets</span>
        <Seg label="Bullets" options={BULLET_STYLES} value={g.bullets} onChange={(v) => set('bullets', v)} />
      </div>
      <div className="re-block">
        <Switch on={g.icons} onChange={(on) => set('icons', on)}>Small icons beside contact lines</Switch>
        <Switch on={g.monogram} onChange={(on) => set('monogram', on)}>Your initials in the header</Switch>
        <span className="re-note">The header never carries a photo.</span>
      </div>
      <div className="re-rule" />
      <div className="re-actions"><Btn small icon="rotate-ccw" onPress={() => change((d) => { d.design = designFor(d.design.theme, d.design); })}>Back to this layout&apos;s own look</Btn></div>
    </div>
  );
}
