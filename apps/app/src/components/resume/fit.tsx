// The one-page helper. It measures how far the words run past the first page and says what could be
// trimmed, most useful first. It never trims by itself: every change here is a button the person presses.
import { Icon } from '@/components/icon';
import { KINDS, LIMITS, fontsOf, plain, shapeOf, type Doc, type Sel } from '@/data/resume-doc';

import { Btn } from './parts';
import type { Measure } from './sheet';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
type Tip = { id: string; text: string; show?: Sel; act?: { label: string; run: (doc: Doc) => void } };

/** About how many lines of text the words run past the first page. */
export function linesOver(doc: Doc, m: Measure): number {
  const g = doc.design, linePx = g.size * fontsOf(g.fonts).scale * g.line * (96 / 72);
  return m.over > 0 ? Math.max(1, Math.ceil(m.over / linePx)) : 0;
}

export function tipsFor(doc: Doc): Tip[] {
  const tips: Tip[] = [];
  const shown = doc.sections.filter((s) => !s.hidden);
  const jobs = shown.flatMap((s) => s.items.filter((i) => !i.hidden).map((i, n) => ({ s, i, n, lines: i.bullets.filter((b) => !b.hidden && plain(b.text).trim()).length })));
  for (const j of [...jobs].sort((a, b) => b.lines - a.lines).slice(0, 2)) {
    if (j.lines > 4) tips.push({ id: `long:${j.i.id}`, text: `${plain(j.i.org) || plain(j.i.title) || 'One entry'} has ${j.lines} lines. Hide the ones that matter least for this role.`, show: { sec: j.s.id, item: j.i.id } });
  }
  const old = jobs.filter((j) => j.s.kind === 'experience' && j.n >= 2 && j.lines > 2);
  if (old.length) tips.push({ id: 'old', text: `${old.length === 1 ? 'An older job has' : `${old.length} older jobs have`} more than two lines. Older work can be shorter.`, show: { sec: old[0].s.id, item: old[0].i.id } });
  const summary = shown.find((s) => s.kind === 'summary');
  const words = summary ? plain(summary.text).trim().split(/\s+/).filter(Boolean).length : 0;
  if (summary && words > 60) tips.push({ id: 'summary', text: `Your summary is ${words} words. Three lines is plenty.`, show: { sec: summary.id } });
  for (const s of shown) {
    const n = s.bullets.filter((b) => !b.hidden && plain(b.text).trim()).length;
    if (shapeOf(s) === 'tags' && n > 18) tips.push({ id: `tags:${s.id}`, text: `${plain(s.title) || KINDS[s.kind].title} lists ${n}. Keep the ones this job asks for.`, show: { sec: s.id } });
  }
  const last = shown[shown.length - 1];
  if (shown.length > 5 && last && last.kind !== 'experience') tips.push({ id: 'last', text: `${plain(last.title) || KINDS[last.kind].title} is the last section. It could be hidden for this version.`, show: { sec: last.id } });
  const g = doc.design;
  if (g.gap > LIMITS.gap[0] + 2) tips.push({ id: 'gap', text: 'Less room between sections.', act: { label: `${g.gap - 2} pt`, run: (d) => { d.design.gap -= 2; } } });
  if (g.line > 1.28) tips.push({ id: 'line', text: 'Lines a little closer together.', act: { label: (g.line - 0.04).toFixed(2), run: (d) => { d.design.line = Math.round((d.design.line - 0.04) * 100) / 100; } } });
  if (g.margin > 12) tips.push({ id: 'margin', text: 'Narrower margins.', act: { label: `${g.margin - 2} mm`, run: (d) => { d.design.margin -= 2; } } });
  if (g.size > 9) tips.push({ id: 'size', text: 'Text half a point smaller. Below 9 pt gets hard to read.', act: { label: `${g.size - 0.5} pt`, run: (d) => { d.design.size -= 0.5; } } });
  return tips;
}

export function FitPanel({ doc, measure, change, select }: { doc: Doc; measure: Measure; change: Change; select: (sel: Sel | null) => void }) {
  const over = linesOver(doc, measure), fits = measure.pages === 1 && over === 0;
  const tips = fits ? [] : tipsFor(doc);
  return (
    <div className="re-fit-panel">
      <div className="re-fit-head">
        <span className={`re-fit-mark${fits ? ' is-ok' : ''}`}><Icon name={fits ? 'check' : 'scissors'} size={14} color="#fff" /></span>
        <div>
          <b>{fits ? 'It fits on one page' : `About ${over} ${over === 1 ? 'line' : 'lines'} over one page`}</b>
          <span>{fits ? 'Nothing to trim.' : 'Here is what could go, most useful first. Nothing is trimmed for you.'}</span>
        </div>
      </div>
      {tips.map((t) => (
        <div className="re-fit-tip" key={t.id}>
          <span>{t.text}</span>
          {t.show && <Btn small icon="crosshair" onPress={() => select(t.show ?? null)}>Show</Btn>}
          {t.act && <Btn small onPress={() => change(t.act!.run)}>{t.act.label}</Btn>}
        </div>
      ))}
      {!fits && tips.length === 0 && <span className="re-note">Nothing stands out. Two pages are fine when there is that much real work to show.</span>}
      {!fits && <span className="re-note">Every step here can be undone.</span>}
    </div>
  );
}
