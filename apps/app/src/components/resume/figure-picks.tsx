// "Numbers you wrote": the figures on this resume and in the log, to press into the key results. Each is shown in the line it
// stands in, so the person sees what it counts. We never work one out.
import { useMemo } from 'react';

import { Icon } from '@/components/icon';
import { bullet, placeLine, shapeOf, traceDay, type Doc, type Source } from '@/data/resume-doc';
import { figuresFor, type Figure } from '@/data/resume-figures';

import { useVars } from './parts';

/** `sec` is the section of key results they go to. As lines, the whole line goes; as tiles, the number and what it counts. */
export function FigurePicks({ doc, source, sec, put }: { doc: Doc; source: Source; sec: string; /** `place` is where the cursor belongs after it: at what the number counts. */ put: (add: (doc: Doc) => void, place: string) => void }) {
  const all = useMemo(() => figuresFor(doc, source.entries), [doc, source.entries]), s = doc.sections.find((x) => x.id === sec), vars = useVars();
  if (!s) return null;
  const tiles = shapeOf(s) === 'tiles';
  const take = (f: Figure) => { const b = tiles ? { ...bullet(f.number, f.from), label: f.counts } : bullet(f.line, f.from); put((d) => placeLine(d, b, sec, null, null), `${b.id}${tiles ? ':l' : ''}`); };
  return (
    <div className="fp" style={vars}>
      <b>Numbers you wrote</b>
      <p>{all.length ? 'Press one to add it. Then say in a few words what it counts.' : 'There is no number on this resume or in your log yet. Add one yourself when you have a true one.'}</p>
      {all.map((f) => <button type="button" key={f.number + f.line} onClick={() => take(f)} aria-label={`Add ${f.number}, from: ${f.line}`}><strong>{f.number}</strong><span>{f.line}{f.from?.date ? <small>{traceDay(f.from.date)}</small> : null}</span><Icon name="plus" size={14} color="currentColor" /></button>)}
    </div>
  );
}
