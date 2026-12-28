// Help with a resume that is written by a model and taken by a press: better words for one line, a summary from the
// resume's own lines, and lines that fit one job. Each is shown beside what is there, and "undo" takes it back.
import { useState } from 'react';

import { SeePro } from '@/components/billing/see-pro';
import { FirstTime, Spent, useWriting } from '@/components/writer/improve';
import { bullet, linesAt, plain, section, type Bullet, type Doc, type ForJob, type Item, type SrcEntry } from '@/data/resume-doc';
import { fitBody } from '@/data/resume-fit';
import { saidYes, useWriter } from '@/data/writer';
import { track } from '@/lib/analytics';

import { Btn, Part } from './parts';
import { flushEdits } from './sheet';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
const every = (d: Doc) => d.sections.flatMap((s) => [...s.bullets, ...s.items.flatMap((i) => i.bullets)]);
export const setLine = (d: Doc, id: string, text: string) => { const l = every(d).find((b) => b.id === id); if (l) l.text = text; };
/** Several lines at once: one step to undo. */
export const setLines = (d: Doc, all: { id: string; text: string }[]) => all.forEach((l) => setLine(d, l.id, l.text));
export const setSummary = (d: Doc, text: string) => { let s = d.sections.find((x) => x.kind === 'summary'); if (!s) { s = section('summary'); d.sections.unshift(s); } s.hidden = false; s.text = text; };

function One({ was, text, use, done }: { was?: string; text: string; use: () => void; done: boolean }) {
  return (
    <div className={`ed-fit${done ? ' is-done' : ''}`}>
      {was && <del>{was}</del>}
      <p>{text}</p>
      {done ? <small>On your resume</small> : <Btn small icon="check" onPress={use}>Use this</Btn>}
    </div>
  );
}

export function FitToJob({ doc, job, closed, entries, where, change }: { doc: Doc; job: ForJob; /** What belongs to a confidential company is never sent. */ closed: (i: Item) => boolean; /** Entries that show what the job asks for and are not on the page. */ entries: SrcEntry[]; where: (id: string) => { sec: string; item: string } | null; change: Change }) {
  const { on, costs } = useWriter(), { out, busy, problem, run } = useWriting('tailor');
  const [ok, setOk] = useState(saidYes), [first, setFirst] = useState(false), [taken, setTaken] = useState<string[]>([]), [old, setOld] = useState<Record<string, string>>({});
  if (!on) return null;
  const go = () => {
    flushEdits();
    const body = fitBody(doc, job, entries.map((e) => e.id), closed);
    setOld(Object.fromEntries(body.lines.map((l) => [l.id, l.text]))); setTaken([]);
    run(body);
  };
  const take = (key: string, fn: (d: Doc) => void) => { change(fn); setTaken((all) => [...all, key]); track('writing_taken', { task: 'tailor' }); };
  const add = (id: string, text: string) => take(id, (d) => { const at = where(id), e = entries.find((x) => x.id === id), line: Bullet = bullet(text, e && { id: e.id, date: e.date }); if (at) linesAt(d, at.sec, at.item)?.push(line); });
  return (
    <Part title="Better words for this job" note="We read the job, your lines and your log, and suggest what to say first. Nothing is made up, and nothing changes until you press Use this.">
      {first && !ok ? <FirstTime onYes={() => { setOk(true); go(); }} /> : <Btn small main={!out} icon="feather" disabled={busy} onPress={() => { if (ok) go(); else setFirst(true); }}>{busy ? 'Reading both' : out ? 'Suggest again' : 'Suggest changes'}</Btn>}
      {busy && <p className="ed-note" role="status">This takes up to twenty seconds.</p>}
      {!busy && !out && <p className="ed-note">Uses up to {costs.tailor ?? 17} credits.</p>}
      {problem && <><p className="ed-warn">{problem}</p><SeePro when={problem} /></>}
      {out && !busy && <>
        {out.summary !== '' && <><b className="ed-fit-head">Summary</b><One was={plain(doc.sections.find((s) => s.kind === 'summary')?.text ?? '')} text={out.summary} done={taken.includes('summary')} use={() => take('summary', (d) => setSummary(d, out.summary))} /></>}
        {out.lines.length > 0 && <><b className="ed-fit-head">Lines you have</b>{out.lines.map((l) => <One key={l.id} was={old[l.id]} text={l.text} done={taken.includes(l.id)} use={() => take(l.id, (d) => setLine(d, l.id, l.text))} />)}</>}
        {out.add.some((l) => where(l.id)) && <><b className="ed-fit-head">From your log</b>{out.add.filter((l) => where(l.id)).map((l) => <One key={l.id} was={entries.find((e) => e.id === l.id)?.text} text={l.text} done={taken.includes(l.id)} use={() => add(l.id, l.text)} />)}</>}
        <Spent used={out.credits} />
      </>}
    </Part>
  );
}
