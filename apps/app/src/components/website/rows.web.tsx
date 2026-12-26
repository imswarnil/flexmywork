// The same list on the web: drag a row by its grip, or move it with the arrow keys while the grip has
// the focus. Rows that are switched off have no grip and stay below.
import './website.css';
import '@/components/resume/sortable.css';
import { keyMove, sortList, sortRow, startDrag, type Move } from '@/components/resume/sortable';
import { useTheme } from '@/hooks/use-theme';

import type { RowsProps } from './rows';

export function Rows({ rows, group, onOrder }: RowsProps) {
  const theme = useTheme();
  const ids = rows.filter((r) => !r.fixed).map((r) => r.id);
  const move: Move = (id, _list, before) => { const next = ids.filter((x) => x !== id), at = before ? next.indexOf(before) : -1; next.splice(at < 0 ? next.length : at, 0, id); onOrder(next); };
  return (
    <div data-sort-root="">
      <ul className="site-rows" {...sortList(group, group)} style={{ '--card': theme.backgroundElement, '--line': theme.line, '--ink': theme.textSecondary } as React.CSSProperties}>
        {rows.map((r) => (
          <li key={r.id} {...(r.fixed ? {} : sortRow(group, r.id))}>
            {r.fixed || ids.length < 2 ? <span className="site-gap" /> : (
              <button type="button" className="site-grip" data-sort-grip="" aria-label={`Move ${r.label}. Use the arrow keys.`} onPointerDown={(e) => startDrag(e, group, move)} onKeyDown={(e) => keyMove(e, group, move, false)}>
                <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true"><circle cx="2" cy="2" r="1.5" /><circle cx="8" cy="2" r="1.5" /><circle cx="2" cy="8" r="1.5" /><circle cx="8" cy="8" r="1.5" /><circle cx="2" cy="14" r="1.5" /><circle cx="8" cy="14" r="1.5" /></svg>
              </button>
            )}
            <div>{r.body}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
