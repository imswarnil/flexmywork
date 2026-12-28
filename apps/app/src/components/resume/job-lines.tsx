// "Improve these lines" for one job of the resume that is open: which lines go, and where the ones that were taken land.
import { ImproveLines } from '@/components/writer/improve-lines';
import { plain, type Doc, type Sel } from '@/data/resume-doc';
import { LINES_AT_ONCE, linesToImprove } from '@/data/resume-fit';

import { setLines } from './suggest';

export function JobLines({ doc, at, change, close }: { doc: Doc; at: Sel; change: (fn: (doc: Doc) => void, key?: string) => void; close: () => void }) {
  const it = doc.sections.find((s) => s.id === at.sec)?.items.find((i) => i.id === at.item), all = linesToImprove(it);
  if (!it || !all.length) return null;
  // Our server refuses what belongs to a confidential company, so it is told which company or project this is.
  const ref = it.ref && { [it.ref.kind === 'company' ? 'companyId' : 'projectId']: it.ref.id };
  return <ImproveLines name={plain(it.org).trim() || plain(it.title).trim() || 'this one'} more={Math.max(0, all.length - LINES_AT_ONCE)} close={close} onUse={(lines) => change((d) => setLines(d, lines))}
    lines={all.slice(0, LINES_AT_ONCE).map((b) => ({ id: b.id, text: plain(b.text).trim(), from: b.from?.id, ...ref }))} />;
}
