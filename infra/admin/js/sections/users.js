// Users: everyone on the newsletter list. Not the people who can sign in (that is Accounts). The API still calls them people (routes people, person, person-remove).
// A press on a row opens the person: what the list knows of them, and what can be changed. Tick rows to
// change many at once. A filter worth keeping can be saved as a segment. The whole list leaves the
// console only as a file the owner asks for.
import { h, num, when, day, pill, chips, button, pick, dataTable, drawer, facts, sure, ask, say, later, download, icon } from '../ui.js';
import { api, claims } from '../api.js';
import { open, actions } from '../shell.js';

const isOwner = () => (claims(sessionStorage.getItem('id') || '')?.['cognito:groups'] || []).includes('owner');
const people = (n) => (n === 1 ? 'one user' : `${num(n)} users`);
const F = { status: 0, what: 1, source: 2, note: 3 };   // where each filter sits in the table

// one person, in a drawer
function person(d, p, again) {
  const m = drawer('A user');
  const boxes = (all, have, name) => all.map((x) => h('label', { class: 'c' }, h('input', { type: 'checkbox', name, value: x, ...(have.includes(x) ? { checked: '' } : {}) }), x));
  const form = h('form', { class: 'stack-y tight ed', onsubmit: (e) => e.preventDefault() }, h('div', { class: 'set' }, h('b', null, 'Gets'), boxes(d.topics, p.topics, 'topics')), h('div', { class: 'set' }, h('b', null, 'Labels'), boxes(d.segments, p.segments, 'segments')));
  const checked = (name) => [...form.querySelectorAll(`[name=${name}]:checked`)].map((x) => x.value);
  const done = (word, undo) => { m.close(true); say(word, false, undo); again(); };
  const flip = async () => {
    const leaving = p.status === 'active';
    if (leaving && p.note && !(await sure({ title: 'Unsubscribe this user', go: 'Unsubscribe', kind: 'stop', text: [`${p.email} gets no more email from us.`, 'Their guestbook note comes down and their score leaves the board. Subscribing them again does not bring those back.'] }))) return;
    await api('person', { email: p.email, status: leaving ? 'unsubscribed' : 'active' });
    done(leaving ? 'Unsubscribed.' : 'Subscribed again.', { label: 'Undo', run: async () => { await api('person', { email: p.email, status: leaving ? 'active' : 'unsubscribed' }); say('Put back.'); again(); } });
  };
  const remove = async () => {
    if (!(await sure({ title: 'Delete this user', go: 'Delete for good', kind: 'stop', type: 'delete', text: [`${p.email} is taken off the list for good, with their guestbook note and score.`, 'This cannot be undone. If they only want no more email, unsubscribe them instead: then we still know not to write to them.'] }))) return;
    await api('person-remove', { email: p.email });
    done('Deleted.');
  };
  const history = later(() => api('person-read', { email: p.email }), ({ person: x }) => [
    facts([['Joined', x.joined ? `${when(x.joined)}, from ${x.source}` : `From ${x.source}`], ['Agreed to email', x.agreedAt && when(x.agreedAt)], ['Left', x.leftAt && when(x.leftAt)],
      ['Welcome email', x.welcomeAt ? 'Sent ' + when(x.welcomeAt) : 'Not sent'], ['Emails sent', x.sent ? `${num(x.sent)}. The last was "${x.lastEmail || 'not named'}", ${when(x.lastSentAt)}` : 'None yet'],
      ['Guestbook note', x.note ? h('div', null, h('p', { class: 'body' }, x.note.message), h('small', null, when(x.note.at) + (x.note.gif ? ' · with a GIF' : ''))) : 'None'],
      ['Typing score', x.score ? `${num(x.score.score)} points` + (x.score.wpm != null ? `, ${num(x.score.wpm)} words a minute` : '') + (x.score.at ? `, ${when(x.score.at)}` : '') + (x.score.onBoard ? '' : '. Not on the board') : 'None'],
      ['Roadmap votes', 'Not known. Votes are counted without knowing who voted.']]),
    h('p', { class: 'muted' }, 'Each email is not listed one by one: only the count and the last one are kept.')], 'Reading their history');
  m.show(m.head,
    h('div', { class: 'who-head' }, h('b', { class: 'clip', title: p.email }, p.email), pill(p.status === 'active' ? 'active' : 'unsubscribed', p.status === 'active' ? 'Active' : 'Unsubscribed'), button('Copy', 'quiet sm', () => navigator.clipboard.writeText(p.email).then(() => say('Address copied.')), 'copy')),
    h('h3', null, 'History'), history,
    h('h3', null, 'What they get'), form,
    h('footer', null, button('Delete', 'stop', remove, 'trash'), h('span', { class: 'grow' }), button(p.status === 'active' ? 'Unsubscribe' : 'Subscribe again', '', flip), button('Save', 'pri', async () => { await api('person', { email: p.email, topics: checked('topics'), segments: checked('segments') }); done('Saved.'); }, 'check')));
}

export default { id: 'users', title: 'Users', icon: 'users', key: 'u', commands: [['Export the list as a file', 'Export', 'download']], lede: 'Everyone on the newsletter list: what they get, and whether they still get it. Who can sign in is under Accounts.', load: async ({ item } = {}) => {
  const d = await api('people');
  let saved = d.saved || [];
  const again = () => open('users');
  const sources = [...new Set(d.people.map((p) => p.source))].sort();

  // many at once
  const bulk = (rows, clear) => {
    const emails = rows.map((p) => p.email), label = pick([['', 'A label'], ...d.segments.map((g) => [g, g])], '', { 'aria-label': 'The label to add or take off' });
    const run = async (body, word) => { const r = await api('people-bulk', { emails, ...body }); clear(); say(`${word} ${people(r.done)}.` + (r.skipped ? ` ${num(r.skipped)} were already so.` : '')); again(); };
    const withLabel = (action, word) => async () => { if (!label.value) { label.focus(); throw new Error('Choose the label first.'); } await run({ action, segment: label.value }, word); };
    return [label, button('Add label', 'sm', withLabel('add-segment', 'Label added to'), 'tag'), button('Take label off', 'sm', withLabel('remove-segment', 'Label taken off')),
      button('Unsubscribe', 'sm', async () => {
        const active = rows.filter((p) => p.status === 'active').length, notes = rows.filter((p) => p.note).length;
        if (!(await sure({ title: `Unsubscribe ${people(active)}`, go: 'Unsubscribe', kind: 'stop', text: [`${people(active)} of the ${num(rows.length)} chosen get no more email from us.`, notes ? `${num(notes)} of them have a guestbook note. It comes down, and does not come back.` : 'They stay in the table, so we know not to write to them.'] }))) return;
        await run({ action: 'unsubscribe' }, 'Unsubscribed');
      }),
      isOwner() && button('Export these', 'sm', () => exportFile(emails), 'download'),
      button('Delete', 'sm stop', async () => {
        const word = `delete ${rows.length}`;
        if (!(await sure({ title: `Delete ${people(rows.length)}`, go: 'Delete for good', kind: 'stop', type: word, text: [`${people(rows.length)} are taken off the list for good, with their guestbook notes and scores.`, 'This cannot be undone. To only stop the email, unsubscribe them instead.'] }))) return;
        await run({ action: 'delete', confirm: word }, 'Deleted');
      }, 'trash')];
  };
  const exportFile = async (emails) => {
    const n = emails ? emails.length : d.people.length;
    if (!(await sure({ title: 'Export the list as a file', go: 'Make the file', text: [`A file with ${people(n)} is saved to this computer: address, status, what they get, labels, when they joined and from where, and how many emails they got.`, 'It holds people\'s addresses. Keep it somewhere safe and delete it when you are done. The export is written to the activity log, as a count.'] }))) return;
    const r = await api('people-export', emails ? { emails } : {});
    download(r.csv, `flexmywork-list-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv');
    say(`Saved a file with ${people(r.rows)}.`);
  };
  const out = button('Export', '', () => { const shown = table.shown(); return exportFile(shown.length === d.people.length ? null : shown.map((p) => p.email)); }, 'download');
  out.title = isOwner() ? 'Save the users shown below as a file' : 'Only the owner can export the list';
  out.disabled = !isOwner();
  actions(out);

  const table = dataTable({ rows: d.people, noun: 'users', search: (p) => p.email, searchLabel: 'Search an address', none: ['No users yet.', 'People who join from the site show here.'], mark: item && ((p) => p.email === item),
    select: { key: (p) => p.email, bar: bulk }, onRow: (p) => person(d, p, again), onFilter: () => drawSaved(),
    filters: [{ kind: 'seg', label: 'Status', options: [['', 'All'], ['active', 'Active'], ['unsubscribed', 'Unsubscribed']], test: (p, v) => p.status === v },
      { kind: 'pick', label: 'Topic or label', options: [['', 'Any topic or label'], ...d.topics.map((t) => ['t:' + t, 'Gets: ' + t]), ...d.segments.map((g) => ['g:' + g, 'Label: ' + g])], test: (p, v) => v.startsWith('t:') ? p.topics.includes(v.slice(2)) : p.segments.includes(v.slice(2)) },
      { kind: 'pick', label: 'Where they joined', options: [['', 'Joined anywhere'], ...sources.map((s) => [s, 'Joined from: ' + s])], test: (p, v) => p.source === v },
      { kind: 'pick', label: 'Guestbook note', options: [['', 'Note or not'], ['yes', 'Has a note'], ['no', 'No note']], test: (p, v) => (v === 'yes') === !!p.note }],
    columns: [
      { label: 'Address', sort: (p) => p.email, cell: (p) => h('span', { class: 'clip', title: p.email }, p.email) },
      { label: 'Status', sort: (p) => p.status, cell: (p) => pill(p.status === 'active' ? 'active' : 'unsubscribed', p.status === 'active' ? 'Active' : 'Unsubscribed') },
      { label: 'Gets', cell: (p) => chips(p.topics) },
      { label: 'Labels', cell: (p) => chips(p.segments) },
      { label: 'Joined', cls: 'nw', sort: (p) => p.joined || '', cell: (p) => [day(p.joined), h('small', null, p.source)] },
      { label: 'Emails sent', cls: 'num', sort: (p) => p.sent || 0, cell: (p) => [num(p.sent), h('small', null, p.lastEmail ? 'last: ' + p.lastEmail : 'none yet')] },
      { label: '', cls: 'acts', cell: (p) => h('button', { class: 'btn quiet sm', type: 'button', 'aria-label': 'Open this user', onclick: () => person(d, p, again) }, 'Open', icon('right', 13)) },
    ] });

  // saved segments: a filter kept by name
  const now = () => { const f = table.filters(), w = f[F.what]; return { status: f[F.status], topic: w.startsWith('t:') ? w.slice(2) : '', segment: w.startsWith('g:') ? w.slice(2) : '', source: f[F.source], note: f[F.note] }; };
  const same = (a, b) => ['status', 'topic', 'segment', 'source', 'note'].every((k) => (a[k] || '') === (b[k] || ''));
  const use = (v) => { table.setFilter(F.status, v.status || ''); table.setFilter(F.what, v.topic ? 't:' + v.topic : v.segment ? 'g:' + v.segment : ''); table.setFilter(F.source, sources.includes(v.source) ? v.source : ''); table.setFilter(F.note, v.note || ''); drawSaved(); };
  const count = (v) => d.people.filter((p) => (!v.status || p.status === v.status) && (!v.topic || p.topics.includes(v.topic)) && (!v.segment || p.segments.includes(v.segment)) && (!v.source || p.source === v.source) && (!v.note || (v.note === 'yes') === !!p.note)).length;
  const store = async (next, word, undo) => { saved = (await api('people-saved', { saved: next })).saved; drawSaved(); say(word, false, undo); };
  const bar = h('div', { class: 'segs', role: 'group', 'aria-label': 'Saved segments' });
  function drawSaved() {
    const cur = now(), plain = same(cur, {});
    bar.textContent = '';
    bar.append(...[h('span', { class: 'muted' }, icon('filter', 14), 'Segments'),
      h('button', { type: 'button', class: 'chip pick', 'aria-pressed': String(plain), onclick: () => use({}) }, 'Everyone ', h('small', null, num(d.people.length))),
      ...saved.map((v) => h('span', { class: 'seg-chip' }, h('button', { type: 'button', class: 'chip pick', 'aria-pressed': String(same(cur, v)), onclick: () => use(v) }, v.name + ' ', h('small', null, num(count(v)))),
        h('button', { type: 'button', class: 'seg-x', 'aria-label': `Forget the segment ${v.name}`, title: 'Forget this segment', onclick: () => { const was = saved; store(saved.filter((x) => x.id !== v.id), 'Segment forgotten.', { label: 'Undo', run: () => store(was, 'Segment put back.') }).catch((e) => say(e.message, true)); } }, icon('close', 11)))),
      !plain && !saved.some((v) => same(cur, v)) && button('Save this filter', 'quiet sm', async () => {
        const name = await ask2();
        if (name) await store([...saved, { ...cur, name }], 'Segment saved.');
      }, 'plus')].filter(Boolean));
  }
  const ask2 = () => ask({ title: 'Save this filter as a segment', label: 'Name', placeholder: 'For example: Blog readers', go: 'Save', text: ['The filters as they are set now are kept under this name. What is typed in the search box is not kept.'], check: (v) => (v.length < 2 ? 'Give it a name.' : v.length > 40 ? 'Keep the name under 40 characters.' : '') });
  drawSaved();
  if (item) { const hit = d.people.find((p) => p.email === item); if (hit) person(d, hit, again); }
  return [bar, table, h('p', { class: 'muted' }, 'Press a row to open the person. Tick rows to change many at once.' + (isOwner() ? '' : ' Only the owner can export the list.'))];
} };
