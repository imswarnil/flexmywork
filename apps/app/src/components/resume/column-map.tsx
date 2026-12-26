// Which section stands in which column, as two short lists beside each other. Each name is dragged to its
// place, moved with the arrow keys, or pressed to go to the other column.
import { KINDS, moveSection, plain, type Column, type Doc } from '@/data/resume-doc';
import { layoutOf } from '@/data/resume-layout';

import { flushEdits } from './sheet';
import { keyMove, sortList, sortRow, startDrag, type Move } from './sortable';

export function ColumnMap({ doc, change }: { doc: Doc; change: (fn: (doc: Doc) => void, key?: string) => void }) {
  const layout = layoutOf(doc.design), order: Column[] = layout.plan === 'left' ? ['side', 'main'] : ['main', 'side'];
  const move: Move = (id, list, before) => change((d) => moveSection(d, id, list === 'side' ? 'side' : 'main', before));
  return (
    <div className="ed-map" data-sort-root="">
      {order.map((c) => {
        const mine = doc.sections.filter((s) => !s.hidden && s.column === c);
        return (
          <div key={c} className={c === 'side' && layout.plan !== 'equal' ? 'is-side' : undefined}>
            <p>{layout.names[c]}</p>
            <ul {...sortList('cols', c)}>
              {mine.map((s) => {
                const name = plain(s.title).trim() || KINDS[s.kind].title, other = c === 'side' ? 'main' : 'side';
                return <li key={s.id} {...sortRow('cols', s.id)}><button type="button" data-sort-grip="" title={`Drag it, or press to move it to the other column`} aria-label={`${name}. Press to move it to the ${layout.names[other].toLowerCase()}, or use the arrow keys.`} onPointerDown={(e) => { flushEdits(); startDrag(e, 'cols', move); }} onKeyDown={(e) => keyMove(e, 'cols', move)} onClick={() => change((d) => moveSection(d, s.id, other, null))}>{name}</button></li>;
              })}
              {!mine.length && <li className="is-none">Drag a section here</li>}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
