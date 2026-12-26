// The one table: search, filters, sorting, choosing columns, chosen rows with a bar of actions, a menu on each row,
// more rows on request. Import it from ui.js.
//
// dataTable({
//   id        a short name; with it, the columns a person hides are remembered on this computer
//   columns   [{ label, cls, sort: (row) => value, cell: (row, tr) => node or text, fixed: true (can not be hidden), off: true (hidden at first) }]
//   rows, noun: 'people'
//   search    (row) => words to look in;  searchLabel
//   filters   [{ kind: 'seg' | 'pick' | 'select', label, icon, options: [value, text, icon?], test: (row, value) => boolean }]; the value '' means all
//   none      [title, text] when there are no rows;  limit: rows shown before "more"
//   select    { key: (row) => id, bar: (chosen rows, clear) => nodes }   a tick box on every row and a bar of actions
//   menu      (row) => [{ label, icon, run, danger }]   the three dots at the end of a row
//   onRow     (row) => {}   a press on a row opens it
//   mark      (row) => true for one row to bring into view
//   tools     nodes for the right of the bar
//   server    true: the search and filters are not done here; onFilter({ q, f }) asks for new rows
// })
// The element has .setRows(rows), .shown(), .setFilter(i, value), .filters(), .query(), .chosen().
import { h, icon, fill, num, float } from './dom.js';
import { pick, select as choose, multi } from './forms.js';
import { button, flexa, menuButton, seg, spot, fail } from './ui.js';

export function dataTable({ id, columns, rows, noun = 'rows', search, searchLabel = 'Search', filters = [], none = ['Nothing here yet.', ''], limit = 100, free = false, mark, select, menu, onRow, onFilter, tools = [], server = false }) {
  const q = search && h('input', { type: 'search', placeholder: searchLabel, 'aria-label': searchLabel });
  const st = { sort: null, dir: 1, f: filters.map(() => ''), shown: limit, list: [] }, chosen = new Set();
  const STORE = 'fmw-admin-cols-' + id;
  let hidden = columns.map((c, i) => (c.off ? i : -1)).filter((i) => i >= 0);
  if (id) try { const kept = JSON.parse(localStorage.getItem(STORE)); if (Array.isArray(kept)) hidden = kept.filter((i) => columns[i] && !columns[i].fixed); } catch { /* the usual columns */ }
  const seen = () => columns.map((c, i) => [c, i]).filter(([, i]) => !hidden.includes(i));
  const headRow = h('tr'), body = h('tbody'), count = h('span', { class: 'tbl-count', role: 'status' }), bulk = h('div', { class: 'bulk', hidden: '' });
  const all = select && h('input', { type: 'checkbox', 'aria-label': `Choose every one of the ${noun} shown` });
  const drawHead = () => fill(headRow, all && h('th', { class: 'tick' }, all), seen().map(([c, i]) => (c.sort
    ? h('th', { class: c.cls, 'aria-sort': st.sort === i ? (st.dir > 0 ? 'ascending' : 'descending') : 'none' }, h('button', { type: 'button', class: 'sort', onclick: () => { st.dir = st.sort === i ? -st.dir : 1; st.sort = i; drawHead(); draw(); } }, c.label, h('i', null, icon(st.sort === i ? (st.dir > 0 ? 'up' : 'down') : 'unfold', 12))))
    : h('th', { class: c.cls }, c.label))), menu && h('th', { class: 'end', 'aria-label': 'Actions' }));
  const drawBulk = () => {
    if (!select) return;
    const picked = rows.filter((r) => chosen.has(select.key(r))), was = bulk.hidden;
    bulk.hidden = !picked.length; bulk.textContent = '';
    if (picked.length) bulk.append(h('b', null, `${num(picked.length)} chosen`), h('i', { class: 'sep' }), ...[select.bar(picked, () => { chosen.clear(); draw(); })].flat().filter(Boolean), h('span', { class: 'grow' }), button('Clear', 'quiet sm', () => { chosen.clear(); draw(); }, 'close'));
    if (was && !bulk.hidden) bulk.classList.add('in');
    const now = st.list.slice(0, st.shown), on = now.filter((r) => chosen.has(select.key(r))).length;
    all.checked = !!now.length && on === now.length; all.indeterminate = on > 0 && on < now.length;
  };
  const draw = () => {
    const term = q ? q.value.trim().toLowerCase() : '';
    let list = server ? [...rows] : rows.filter((r) => (!term || String(search(r)).toLowerCase().includes(term)) && filters.every((f, i) => !st.f[i] || !st.f[i].length || f.test(r, st.f[i])));
    if (st.sort != null) { const key = columns[st.sort].sort; list = [...list].sort((a, b) => { const x = key(a) ?? '', y = key(b) ?? ''; return (x > y ? 1 : x < y ? -1 : 0) * st.dir; }); }
    count.textContent = list.length === rows.length ? `${num(rows.length)} ${noun}` : `${num(list.length)} of ${num(rows.length)} ${noun}`;
    body.textContent = '';
    const hit = mark && list.findIndex(mark);
    if (hit >= st.shown) list.unshift(...list.splice(hit, 1));   // far down a long list: shown first
    st.list = list;
    const cols = seen();
    body.append(...list.slice(0, st.shown).map((r) => {
      const tr = h('tr', onRow ? { class: 'opens', tabindex: '0' } : null);
      if (select) { const key = select.key(r), box = h('input', { type: 'checkbox', 'aria-label': 'Choose this row', ...(chosen.has(key) ? { checked: '' } : {}), onchange: () => { box.checked ? chosen.add(key) : chosen.delete(key); tr.classList.toggle('picked', box.checked); drawBulk(); } }); tr.append(h('td', { class: 'tick' }, box)); tr.classList.toggle('picked', chosen.has(key)); }
      tr.append(...cols.map(([c]) => h('td', { class: c.cls }, c.cell(r, tr))));
      if (menu) { const items = menu(r); tr.append(h('td', { class: 'end' }, items?.length ? menuButton('Actions', items, { icon: 'more', only: true, side: 'end' }) : null)); }
      if (onRow) { tr.addEventListener('click', (e) => { if (!e.target.closest('button, a, input, label, select, .sub, .float') && !String(getSelection())) onRow(r); }); tr.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === tr) { e.preventDefault(); onRow(r); } }); }
      if (mark && mark(r)) { spot(tr); mark = null; }
      return tr;
    }));
    const span = cols.length + (select ? 1 : 0) + (menu ? 1 : 0), filtered = rows.length || (server && (term || st.f.some((x) => x && x.length)));
    if (!list.length) body.append(h('tr', { class: 'none' }, h('td', { colspan: span }, h('div', { class: 'empty' }, flexa('shy', 56), h('b', null, filtered ? 'Nothing matches.' : none[0]), h('span', null, filtered ? 'Try another search or filter.' : none[1]),
      filtered ? h('button', { type: 'button', class: 'btn sm', onclick: () => { if (q) q.value = ''; st.f = st.f.map(() => ''); resetControls(); draw(); told(); } }, 'Clear the search and filters') : null))));
    if (list.length > st.shown) body.append(h('tr', { class: 'none more' }, h('td', { colspan: span }, h('span', { class: 'muted' }, `Showing ${num(st.shown)} of ${num(list.length)}. `), h('button', { type: 'button', class: 'btn sm', onclick: () => { st.shown += limit; draw(); } }, `Show ${num(Math.min(limit, list.length - st.shown))} more`), h('button', { type: 'button', class: 'btn quiet sm', onclick: () => { st.shown = list.length; draw(); } }, 'Show all'))));
    drawBulk();
  };
  const told = () => { try { onFilter?.({ q: q ? q.value.trim() : '', f: [...st.f] }); } catch (e) { fail(e); } };
  const set = (i, v) => { st.f[i] = v; st.shown = limit; draw(); told(); };
  if (all) all.addEventListener('change', () => { st.list.slice(0, st.shown).forEach((r) => (all.checked ? chosen.add(select.key(r)) : chosen.delete(select.key(r)))); draw(); });
  if (q) q.addEventListener('input', () => { st.shown = limit; draw(); told(); });
  const controls = filters.map((f, i) => (f.kind === 'pick' ? pick(f.options, '', { 'aria-label': f.label, onchange: (e) => set(i, e.target.value) })
    : f.kind === 'select' ? choose(f.options, '', { label: f.label, icon: f.icon, onPick: (v) => set(i, v) })
      : f.kind === 'multi' ? multi(f.options, [], { label: f.label, icon: f.icon, placeholder: f.label, onPick: (v) => set(i, v.length ? v : '') })
        : seg(f.options, '', (v) => set(i, v), f.label)));
  const resetControls = () => controls.forEach((c, i) => { if (c.classList.contains('seg')) [...c.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === st.f[i]))); else c.value = c.classList.contains('multi') ? st.f[i] || [] : st.f[i]; });
  const cols = id && columns.length > 3 && button('Columns', 'quiet', () => {
    const list = h('div', { class: 'pick-list' }, columns.map((c, i) => (c.label && !c.fixed ? h('button', { type: 'button', role: 'menuitemcheckbox', 'aria-checked': String(!hidden.includes(i)), 'aria-selected': String(!hidden.includes(i)), onclick: (e) => { hidden = hidden.includes(i) ? hidden.filter((x) => x !== i) : [...hidden, i]; const on = String(!hidden.includes(i)); e.currentTarget.setAttribute('aria-selected', on); e.currentTarget.setAttribute('aria-checked', on); try { localStorage.setItem(STORE, JSON.stringify(hidden)); } catch { /* this visit only */ } drawHead(); draw(); } }, h('i', { class: 'tickbox' }, icon('check', 12)), h('span', null, c.label)) : null)));
    float(cols, h('div', { class: 'pick-pop many' }, h('p', { class: 'pick-none' }, 'Columns to show'), list), { side: 'end' });
  }, 'columns');
  drawHead(); draw();
  const el = h('div', { class: 'stack-y table' },
    h('div', { class: 'bar' }, q && h('span', { class: 'search' }, icon('search'), q), ...controls, h('span', { class: 'grow' }), count, ...[tools].flat(), cols),
    bulk,
    h('div', { class: 'card tbl' + (free ? ' free' : '') }, h('table', null, h('thead', null, headRow), body)));
  el.setRows = (next) => { rows = next; for (const key of [...chosen]) if (!rows.some((r) => select.key(r) === key)) chosen.delete(key); draw(); };
  el.shown = () => st.list; el.filters = () => [...st.f]; el.query = () => (q ? q.value.trim() : ''); el.chosen = () => rows.filter((r) => select && chosen.has(select.key(r)));
  el.setFilter = (i, v) => { st.f[i] = v; st.shown = limit; resetControls(); draw(); };
  return el;
}
