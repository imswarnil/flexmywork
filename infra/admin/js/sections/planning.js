// Planning: what to build, mend and polish, for the owner alone. Cards stand under epics and have a priority. The same cards four
// ways: by column, by priority, by epic and as a list. Nothing here is public: what people see is the roadmap.
// On a maintainer's machine `node scripts/plan.mjs` lists the same cards.
import { h, icon, fill, ago, day, plural, pill, button, iconButton, menuButton, choice, select, input, area, grows, field, toggleRow, toggle, kanban, seg, drawer, modal, sure, say, undo, dataTable, empty, progress, timeline } from '../ui.js';
import { api } from '../api.js';
import { open, actions } from '../shell.js';

const TYPES = [['feature', 'Feature', 'feature'], ['request', 'Request', 'inbox'], ['bug', 'Bug', 'bug'], ['task', 'Task', 'ok'], ['epic', 'Epic', 'layers']];
const COLUMNS = [['inbox', 'Inbox', ''], ['ready', 'Ready', 'info'], ['doing', 'Doing', 'hot'], ['review', 'To check', 'warm'], ['done', 'Done', 'good']];
const COLUMN_ICON = { inbox: 'inbox', ready: 'flag', doing: 'play', review: 'eye', done: 'ok' };
const PRIORITY = [['urgent', 'Urgent', 'flag', 'hot'], ['high', 'High', 'up', 'warm'], ['normal', 'Normal', 'minus', 'info'], ['low', 'Low', 'down', '']];
const SIZES = [['', 'No size yet', 'ruler'], ['s', 'Small', 'ruler'], ['m', 'Medium', 'ruler'], ['l', 'Large', 'ruler']];
const TONE = { inbox: 'plain', ready: 'planned', doing: 'building', review: 'warm', done: 'done' }, HOW_URGENT = { urgent: 'high', high: 'warm', normal: 'plain', low: 'plain' };
const KEEP = 'fmw-admin-planning';
const typeOf = (i) => TYPES.find((t) => t[0] === i.type) || TYPES[0], urgent = (i) => PRIORITY.find((p) => p[0] === i.priority) || PRIORITY[2], column = (i) => COLUMNS.find((c) => c[0] === i.status) || COLUMNS[0];
const byUrgency = (a, b) => PRIORITY.indexOf(urgent(a)) - PRIORITY.indexOf(urgent(b)) || a.rank - b.rank;
const look = () => { try { return { view: 'board', epic: '', area: '', polish: false, ...JSON.parse(localStorage.getItem(KEEP)) }; } catch { return { view: 'board', epic: '', area: '', polish: false }; } };
const keep = (st) => { try { localStorage.setItem(KEEP, JSON.stringify(st)); } catch { /* this visit only */ } };

// ---- one card ----
function face(i, d, onOpen) {
  const t = typeOf(i), p = urgent(i), epic = d.byId.get(i.epic), done = i.checks.filter((c) => c.done).length;
  return h('div', { class: 'pl-card' },
    h('div', { class: 'rc-top' }, h('span', { class: 'rc-type ' + t[0] }, icon(t[2], 14), i.key), h('span', { class: 'grow' }), i.priority !== 'normal' && h('span', { class: 'pl-p ' + i.priority }, icon(p[2], 13), p[1])),
    h('button', { type: 'button', class: 'rc-title', onclick: onOpen }, i.title),
    (epic || i.area || i.checks.length > 0 || i.polish) && h('div', { class: 'rc-foot' }, epic && h('span', { class: 'pl-epic' }, icon('layers', 12), epic.title), i.polish && h('span', { class: 'pl-polish' }, icon('sparkle', 12), 'Polish'),
      i.checks.length > 0 && h('span', { class: 'pp-ic', title: 'Done when' }, icon('ok', 13), `${done}/${i.checks.length}`)));
}

// ---- the form ----
/** The things that must be true before a card is done: a line each, ticked off one by one. */
function checklist(start, touch) {
  let list = start.map((c) => ({ ...c })); const box = h('div', { class: 'pl-checks' });
  const draw = (at = -1) => {
    const lines = list.map((c, n) => {
      const text = input({ value: c.text, maxlength: 200, placeholder: 'For example: works on a phone', 'aria-label': `Check ${n + 1}` }), tick = h('input', { type: 'checkbox', 'aria-label': `Check ${n + 1} is true`, ...(c.done ? { checked: '' } : {}) });
      text.addEventListener('input', () => { c.text = text.value; touch(); }); tick.addEventListener('change', () => { c.done = tick.checked; touch(); });
      text.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); list.splice(n + 1, 0, { text: '', done: false }); draw(n + 1); } });
      return h('div', { class: 'pl-check' }, tick, text, iconButton('Take away', 'close', () => { list.splice(n, 1); touch(); draw(); }, 'quiet sm'));
    });
    fill(box, lines, list.length < 20 && button(list.length ? 'Add a line' : 'Say when it is done', 'sm', () => { list.push({ text: '', done: false }); draw(list.length - 1); }, 'plus'));
    if (at >= 0) lines[at]?.querySelector('input:not([type=checkbox])').focus();
  };
  draw(); Object.defineProperty(box, 'value', { get: () => list.filter((c) => c.text.trim()) }); return box;
}
/** One card, open to write. Gives the saved card, 'gone', or null when it was left. */
function cardForm(d, i = {}) {
  const isNew = !i.id, m = drawer(isNew ? 'New card' : i.key, 'cf'); let dirty = false;
  const state = h('span', { class: 'muted grow' }, isNew ? 'A new card' : i.doneAt ? `Done ${ago(i.doneAt)}` : `Changed ${ago(i.updatedAt)}`), touch = () => { dirty = true; state.textContent = 'Not saved yet'; };
  const title = grows(area({ class: 'cf-title', rows: 1, maxlength: 140, placeholder: 'What is it, in a few words', 'aria-label': 'Title' }, i.title || '')), details = grows(area({ rows: 5, maxlength: 6000, placeholder: 'What should happen, for whom, and what is wrong with it today' }, i.details || ''));
  const epics = [['', 'No epic', 'minus'], ...d.epics.filter((e) => e.id !== i.id).map((e) => [e.id, e.title, 'layers'])], epic = select(epics, i.epic || '', { label: 'Epic', onPick: touch }), epicField = field('Epic', epic);
  const type = choice(TYPES, i.type || 'feature', { label: 'Type', onPick: (v) => { touch(); epicField.hidden = v === 'epic'; } }), status = choice(COLUMNS.map((c) => [c[0], c[1], COLUMN_ICON[c[0]]]), i.status || 'inbox', { label: 'Column', onPick: touch }), priority = choice(PRIORITY.map((p) => p.slice(0, 3)), i.priority || 'normal', { label: 'Priority', onPick: touch });
  const part = select([['', 'No part chosen', 'minus'], ...d.areas.map((a) => [a.id, a.name, 'grid'])], i.area || '', { label: 'Part of the product', search: true, onPick: touch }), size = choice(SIZES, i.size || '', { label: 'Size', onPick: touch }), from = input({ value: i.from || '', maxlength: 120, placeholder: 'You, a user, a case number' });
  const checks = checklist(i.checks || [], touch), polish = toggleRow({ title: 'Built, but not good enough yet', text: 'It then shows under Needs polish.', icon: 'sparkle', on: !!i.polish, run: () => touch() });
  epicField.hidden = i.type === 'epic';
  [title, details, from].forEach((el) => el.addEventListener('input', touch)); title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); details.focus(); } });
  const close = m.close, leave = async () => { if (dirty && !(await sure({ title: 'Leave without saving?', text: 'What you changed on this card is lost.', go: 'Leave', kind: 'stop' }))) return; close(null); };
  m.dlg.addEventListener('cancel', (e) => { if (e.target === m.dlg) { e.stopImmediatePropagation(); e.preventDefault(); leave(); } }, true);
  m.dlg.addEventListener('click', (e) => { if (e.target === m.dlg) { e.stopImmediatePropagation(); leave(); } }, true);
  const save = async () => {
    if (title.value.trim().length < 3) { title.focus(); throw new Error('Say what it is, in a few words.'); }
    const r = await api('issue', { ...(isNew ? {} : { id: i.id }), title: title.value, type: type.value, status: status.value, priority: priority.value, epic: type.value === 'epic' ? '' : epic.value, area: part.value, size: size.value, polish: polish.toggle.value, details: details.value, from: from.value, checks: checks.value });
    dirty = false; say(isNew ? `${r.issue.key} added.` : 'Saved.'); close(r.issue);
  };
  const remove = async () => {
    const mine = i.type === 'epic' ? d.issues.filter((x) => x.epic === i.id).length : 0;
    if (!(await sure({ title: `Delete ${i.key}`, go: 'Delete', kind: 'stop', text: [`"${i.title}" is deleted for good.`, mine ? `Its ${plural(mine, 'card')} stay, without an epic.` : ''].filter(Boolean) }))) return;
    await api('issue-remove', { id: i.id }); dirty = false; say('Deleted.'); close('gone');
  };
  const note = grows(area({ rows: 2, maxlength: 2000, placeholder: 'What you found, decided or heard', 'aria-label': 'Add a note' })), past = h('div');
  const drawPast = () => fill(past, timeline([...i.notes].reverse().map((n) => ({ at: n.at, title: n.what, text: n.text, icon: n.text ? 'note' : 'flat' }))));
  if (!isNew) drawPast();
  const addNote = async () => { if (!note.value.trim()) return note.focus(); i = (await api('issue-note', { id: i.id, text: note.value })).issue; note.value = ''; note.refit(); drawPast(); };
  const shown = m.show(h('header', { class: 'cf-head' }, h('b', null, isNew ? 'New card' : i.key), h('span', { class: 'grow' }), iconButton('Close', 'close', leave)), h('div', { class: 'cf-body' }, h('div', { class: 'cf-main' }, title, field('Details', details), field('Done when', checks, 'What you will try before you call it done.'), polish),
    h('div', { class: 'cf-side' }, field('Type', type), field('Priority', priority), epicField, field('Column', status), field('Part of the product', part), h('div', { class: 'cf-dates' }, field('Size', size), field('Who asked', from)),
      !isNew && h('section', { class: 'pl-past' }, h('h3', null, 'Notes and history'), h('div', { class: 'ot-note' }, note, button('Add', '', addNote, 'plus')), past))),
  h('footer', null, !isNew && button('Delete', 'stop', remove, 'trash'), state, button('Close', 'quiet', leave), button(isNew ? 'Add the card' : 'Save', 'pri', save, 'check')));
  setTimeout(() => { title.refit(); details.refit(); if (isNew) title.focus(); }, 30);
  return shown;
}

/** Write everything down first, sort it after: one line is one card. */
function manyForm(d, epicNow) {
  const m = modal('Write many down', 'wide'), text = grows(area({ rows: 9, placeholder: 'One thing on each line. For example:\nJob alerts do not arrive\nA darker theme for the log', 'aria-label': 'One card on each line' }));
  const type = choice(TYPES.slice(0, 4), 'request', { label: 'Type' }), priority = choice(PRIORITY.map((p) => p.slice(0, 3)), 'normal', { label: 'Priority' }), epic = select([['', 'No epic', 'minus'], ...d.epics.map((e) => [e.id, e.title, 'layers'])], epicNow, { label: 'Epic' });
  const out = m.show(m.head, h('p', { class: 'muted' }, 'Each line becomes a card in the Inbox. Up to 50 at a time.'), text, h('div', { class: 'bar' }, type, priority, epic), h('footer', null, h('span', { class: 'grow' }), button('Close', 'quiet', () => m.close(null)), button('Add them', 'pri', async () => {
    if (!text.value.trim()) { text.focus(); throw new Error('Write at least one line.'); }
    const r = await api('issues-add', { text: text.value, type: type.value, priority: priority.value, epic: epic.value }); say(`${plural(r.issues.length, 'card')} added to the Inbox.`); m.close(r.issues);
  }, 'check')));
  text.focus(); return out;
}

// ---- the page ----
export default { id: 'planning', title: 'Planning', lede: 'What to build, mend and polish. Only you see this.', commands: [['Add a planning card', 'Add a card', 'plus'], ['Write many planning cards down', 'Write many down', 'list']], load: async ({ item } = {}) => {
  const d = await api('planning'), st = look(), body = h('div'), line = h('p', { class: 'muted grow' });
  const take = (issues) => { d.issues = issues; d.byId = new Map(issues.map((i) => [i.id, i])); d.epics = issues.filter((i) => i.type === 'epic'); }; take(d.issues);
  if (st.epic && !d.byId.has(st.epic)) st.epic = '';
  const put = (one) => take([...d.issues.filter((i) => i.id !== one.id), one].sort((a, b) => a.rank - b.rank));
  const again = () => open('planning');
  const edit = async (i) => { const out = await cardForm(d, i); if (out === 'gone') return again(); if (out) { put(out); draw(); } };
  const add = async (o = {}) => { const out = await cardForm(d, { epic: st.epic, area: st.area, polish: st.polish, ...o }); if (out) { put(out); draw(); } };
  const many = async () => { if (await manyForm(d, st.epic)) again(); };
  actions(button('Write many down', '', many, 'list'), button('Add a card', 'pri', () => add(), 'plus'));
  if (!d.issues.length) return empty('Nothing planned yet.', 'Write down what you want built, mended or polished, one line each. Sort it after.', button('Write many down', 'pri', many, 'list'), 'layers');

  const fits = (i) => i.type !== 'epic' && (!st.epic || i.epic === st.epic) && (!st.area || i.area === st.area) && (!st.polish || i.polish);
  const board = (by, columns) => { let kb; const draw1 = () => kb.setCards(d.issues.filter(fits).filter((i) => by === 'status' || i.status !== 'done').map((i) => ({ id: i.id, col: i[by] })));
    kb = kanban({ columns, cards: [], card: (c) => face(d.byId.get(c.id), d, () => edit(d.byId.get(c.id))), onAdd: (col) => add({ [by]: col }), onMove: async (id, col, before) => {
      const was = d.byId.get(id); try { put((await api('issue-move', { id, [by]: col, ...(before ? { before } : {}) })).issue); draw1(); count(); if (was[by] !== col) undo(`${was.key} moved to ${columns.find((c) => c[0] === col)[1]}.`, async () => { put((await api('issue-move', { id, [by]: was[by] })).issue); draw1(); count(); }); }
      catch (e) { draw1(); if (e.message !== 'signed out') say(e.message, true); } } });
    draw1(); kb.classList.add('pl-board'); return kb; };
  const epics = () => h('div', { class: 'stack-y' }, [...d.epics].sort(byUrgency).concat([{ id: '', title: 'Without an epic', checks: [] }]).map((e) => {
    const mine = d.issues.filter((i) => fits(i) && (i.epic || '') === e.id).sort((a, b) => (a.status === 'done') - (b.status === 'done') || byUrgency(a, b)), all = d.issues.filter((i) => i.type !== 'epic' && (i.epic || '') === e.id), done = all.filter((i) => i.status === 'done').length;
    if (!e.id && !all.length || st.epic && e.id !== st.epic) return null;
    return h('section', { class: 'card pl-group' }, h('header', null, icon(e.id ? 'layers' : 'minus', 17), e.id ? h('button', { type: 'button', class: 'rc-title', onclick: () => edit(e) }, e.title) : h('b', null, e.title), e.id && e.priority !== 'normal' && pill(HOW_URGENT[e.priority], urgent(e)[1]), h('span', { class: 'grow' }), h('span', { class: 'muted' }, all.length ? `${done} of ${all.length} done` : 'No cards yet'), iconButton(`Add to ${e.title}`, 'plus', () => add({ epic: e.id }), 'quiet sm')),
      all.length > 0 && progress(done / all.length), mine.length > 0 && h('ul', { class: 'pl-rows' }, mine.map((i) => h('li', { class: i.status === 'done' ? 'is-done' : '' }, h('span', { class: 'rc-type ' + i.type, title: typeOf(i)[1] }, icon(typeOf(i)[2], 15)), h('button', { type: 'button', class: 'rc-title', onclick: () => edit(i) }, i.title), i.polish && h('span', { class: 'pl-polish' }, icon('sparkle', 12), 'Polish'), i.priority !== 'normal' && h('span', { class: 'pl-p ' + i.priority }, icon(urgent(i)[2], 13), urgent(i)[1]), pill(TONE[i.status], column(i)[1])))));
  }));
  const list = () => dataTable({ id: 'planning', rows: d.issues.filter(fits), noun: 'cards', search: (i) => [i.key, i.title, i.details, i.from].join(' '), searchLabel: 'Search the cards', onRow: edit, filters: [{ kind: 'select', label: 'Column', icon: 'flag', options: [['', 'Any column'], ...COLUMNS.map((c) => c.slice(0, 2))], test: (i, v) => i.status === v }, { kind: 'select', label: 'Type', icon: 'feature', options: [['', 'Any type'], ...TYPES.slice(0, 4).map((t) => t.slice(0, 2))], test: (i, v) => i.type === v }],
    columns: [{ label: 'Card', fixed: true, sort: (i) => Number(i.id), cell: (i) => h('span', { class: 'pl-name' }, h('small', null, i.key), h('b', null, i.title)) }, { label: 'Priority', sort: (i) => PRIORITY.indexOf(urgent(i)), cell: (i) => pill(HOW_URGENT[i.priority], urgent(i)[1]) }, { label: 'Column', sort: (i) => COLUMNS.indexOf(column(i)), cell: (i) => pill(TONE[i.status], column(i)[1]) }, { label: 'Epic', sort: (i) => d.byId.get(i.epic)?.title || '~', cell: (i) => d.byId.get(i.epic)?.title || '' },
      { label: 'Part', sort: (i) => i.area, cell: (i) => d.areas.find((a) => a.id === i.area)?.name || '' }, { label: 'Added', sort: (i) => i.createdAt, cell: (i) => day(i.createdAt) }] });
  const count = () => { const open1 = d.issues.filter((i) => i.type !== 'epic' && i.status !== 'done'), hot = open1.filter((i) => i.priority === 'urgent' || i.priority === 'high').length, rough = open1.filter((i) => i.polish).length; line.textContent = [`${plural(open1.length, 'card')} open`, hot && `${hot} high or urgent`, rough && `${rough} to polish`].filter(Boolean).join(' · '); };
  const draw = () => { count(); fill(body, st.view === 'priority' ? board('priority', PRIORITY.map((p) => [p[0], p[1], p[3]])) : st.view === 'epics' ? epics() : st.view === 'list' ? list() : board('status', COLUMNS)); };
  const set = (part) => { Object.assign(st, part); keep(st); draw(); };
  draw();
  if (item && d.byId.has(item)) setTimeout(() => edit(d.byId.get(item)));
  return [h('div', { class: 'bar pl-bar' }, seg([['board', 'Board', 'roadmap'], ['priority', 'Priority', 'flag'], ['epics', 'Epics', 'layers'], ['list', 'List', 'rows']], st.view, (view) => set({ view }), 'How to see the cards'),
    select([['', 'Every epic', 'layers'], ...d.epics.map((e) => [e.id, e.title, 'layers'])], st.epic, { label: 'Epic', onPick: (epic) => set({ epic }) }), select([['', 'Every part', 'grid'], ...d.areas.map((a) => [a.id, a.name, 'grid'])], st.area, { label: 'Part of the product', search: true, onPick: (v) => set({ area: v }) }),
    h('label', { class: 'cl-others' }, toggle(st.polish, (on) => set({ polish: on }), 'Only what needs polish'), 'Needs polish'), line), body];
} };
