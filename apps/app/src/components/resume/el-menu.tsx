// What can be done with a section, a job or a line: the same menu from its handle on the page (overlay) and from
// its handle in the list of sections.
import { MenuItem, MenuLabel } from '@/components/popover';
import { enough } from '@/components/writer/improve';
import { KINDS, canStep, duplicateEl, hideEl, linesAt, moveSection, plain, removeEl, stepEl, type Doc, type Sec, type Sel } from '@/data/resume-doc';
import { linesToImprove } from '@/data/resume-fit';
import { layoutOf } from '@/data/resume-layout';

import { flushEdits } from './sheet';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
const inDoc = (d: Doc, id: string) => d.sections.find((s) => s.id === id);

export type MenuDo = {
  change: Change;
  /** After it was hidden or removed: what to say, with a way back. */
  gone?: (what: string) => void;
  /** Only where a name can be typed in place. */
  rename?: () => void;
  /** Better words for this line or for all of a job, or a summary from the resume. Only where a suggestion can be shown. */
  improve?: () => void;
};
export function ElMenu({ doc, of, act, close }: { doc: Doc; of: Sel; act: MenuDo; close: () => void }) {
  const s = inDoc(doc, of.sec), whole = !of.item && !of.line, layout = layoutOf(doc.design), two = layout.two, header = of.sec === 'header';
  const run = (fn: (d: Doc) => void, said?: string) => () => { flushEdits(); act.change(fn); close(); if (said) act.gone?.(said); };
  const set = (fn: (x: Sec) => void) => run((d) => { const x = inDoc(d, of.sec); if (x) fn(x); });
  const hidden = of.line ? linesAt(doc, of.sec, of.item)?.find((b) => b.id === of.line)?.hidden : of.item ? s?.items.find((i) => i.id === of.item)?.hidden : s?.hidden;
  const show = run((d) => { const x = of.line ? linesAt(d, of.sec, of.item)?.find((b) => b.id === of.line) : of.item ? inDoc(d, of.sec)?.items.find((i) => i.id === of.item) : inDoc(d, of.sec); if (x) x.hidden = false; });
  const kind = whole && s ? KINDS[s.kind] : undefined, other = s?.column === 'side' ? 'main' : 'side';
  const line = of.line ? linesAt(doc, of.sec, of.item)?.find((b) => b.id === of.line) : undefined, summary = whole && s?.kind === 'summary';
  const lines = !!of.item && !of.line && linesToImprove(s?.items.find((i) => i.id === of.item)).length > 0;
  return (
    <>
      {act.improve && (summary || (line && enough(plain(line.text))) || lines) && <MenuItem icon="feather" onPress={() => { flushEdits(); close(); act.improve!(); }}>{summary ? 'Write it from my resume' : lines ? 'Improve these lines' : 'Improve this line'}</MenuItem>}
      {whole && act.rename && <MenuItem icon="edit-2" onPress={() => { close(); act.rename!(); }}>Rename</MenuItem>}
      {canStep(doc, of, -1, two) && <MenuItem icon="arrow-up" onPress={run((d) => stepEl(d, of, -1, two))}>Move up</MenuItem>}
      {canStep(doc, of, 1, two) && <MenuItem icon="arrow-down" onPress={run((d) => stepEl(d, of, 1, two))}>Move down</MenuItem>}
      {whole && s && two && <MenuItem icon="columns" onPress={run((d) => moveSection(d, s.id, other, null))}>{`Move to the ${layout.names[other].toLowerCase()}`}</MenuItem>}
      {whole && s?.kind === 'spacer' && [6, -6].map((by) => <MenuItem key={by} icon={by > 0 ? 'maximize-2' : 'minimize-2'} onPress={set((x) => { x.size = Math.min(120, Math.max(6, (x.size ?? 18) + by)); })}>{by > 0 ? 'Taller' : 'Shorter'}</MenuItem>)}
      <MenuItem icon="copy" onPress={run((d) => { duplicateEl(d, of); })}>Duplicate</MenuItem>
      {hidden ? <MenuItem icon="eye" onPress={show}>Show on the page</MenuItem> : <MenuItem icon="eye-off" note={header ? undefined : 'It stays in the list of sections'} onPress={run((d) => { hideEl(d, of); })}>Hide</MenuItem>}
      <MenuItem icon="trash-2" danger onPress={run((d) => { removeEl(d, of); }, 'Removed.')}>Remove</MenuItem>
      {kind?.variants && s && <><MenuLabel>Show as</MenuLabel>{kind.variants.map((v) => <MenuItem key={v.id} selected={(s.variant ?? kind.variants![0].id) === v.id} onPress={set((x) => { x.variant = v.id; })}>{v.label}</MenuItem>)}</>}
      {kind?.items && <MenuItem icon={s?.style?.dates === false ? 'square' : 'check-square'} onPress={set((x) => { x.style = { ...x.style, dates: x.style?.dates === false }; })}>Show dates</MenuItem>}
    </>
  );
}
