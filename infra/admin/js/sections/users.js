// Users: everyone on the newsletter list. Not the people who can sign in (that is Accounts). The API still calls them people (routes people, person, person-remove).
import { h, num, pill, chips, button, confirm, dataTable } from '../ui.js';
import { api } from '../api.js';
import { open } from '../shell.js';

export default { id: 'users', title: 'Users', icon: 'users', lede: 'Everyone on the newsletter list: what they get, and whether they still get it. Who can sign in is under Accounts.', load: async ({ item } = {}) => {
  const d = await api('people');
  const save = async (p, change) => { await api('person', { email: p.email, ...change }); open('users'); };
  const acts = (p, row) => {
    const edit = button('Edit', 'quiet', () => {
      const boxes = (all, have, name) => all.map((x) => h('label', { class: 'c' }, h('input', { type: 'checkbox', name, value: x, ...(have.includes(x) ? { checked: '' } : {}) }), x));
      const checked = (name) => [...form.querySelectorAll(`[name=${name}]:checked`)].map((x) => x.value);
      const form = h('td', { colspan: 7 }, h('div', { class: 'ed' }, h('div', { class: 'set' }, h('b', null, 'Gets'), boxes(d.topics, p.topics, 'topics')), h('div', { class: 'set' }, h('b', null, 'Labels'), boxes(d.segments, p.segments, 'segments')),
        h('div', { class: 'bar' }, button('Save', 'pri sm', () => save(p, { topics: checked('topics'), segments: checked('segments') })), button('Cancel', 'quiet sm', () => { sub.remove(); row.classList.remove('open'); edit.hidden = false; }))));
      const sub = h('tr', { class: 'sub' }, form);
      row.after(sub); row.classList.add('open'); edit.hidden = true;
    }, 'edit');
    return [edit, button(p.status === 'active' ? 'Unsubscribe' : 'Subscribe again', '', () => save(p, { status: p.status === 'active' ? 'unsubscribed' : 'active' })),
      confirm('Delete', 'Delete for good?', async () => { await api('person-remove', { email: p.email }); open('users'); })];
  };
  return [dataTable({ rows: d.people, noun: 'users', search: (p) => p.email, searchLabel: 'Search an address', none: ['No users yet.', 'People who join from the site show here.'], mark: item && ((p) => p.email === item),
    filters: [{ kind: 'seg', label: 'Status', options: [['', 'All'], ['active', 'Active'], ['unsubscribed', 'Unsubscribed']], test: (p, v) => p.status === v },
      { kind: 'pick', label: 'Topic or label', options: [['', 'Any topic or label'], ...d.topics.map((t) => ['t:' + t, 'Gets: ' + t]), ...d.segments.map((g) => ['g:' + g, 'Label: ' + g])], test: (p, v) => v.startsWith('t:') ? p.topics.includes(v.slice(2)) : p.segments.includes(v.slice(2)) }],
    columns: [
      { label: 'Address', sort: (p) => p.email, cell: (p) => h('span', { class: 'clip', title: p.email }, p.email) },
      { label: 'Status', sort: (p) => p.status, cell: (p) => pill(p.status === 'active' ? 'active' : 'unsubscribed', p.status === 'active' ? 'Active' : 'Unsubscribed') },
      { label: 'Gets', cell: (p) => chips(p.topics) },
      { label: 'Labels', cell: (p) => chips(p.segments) },
      { label: 'Joined', cls: 'nw', sort: (p) => p.joined || '', cell: (p) => [(p.joined || '').slice(0, 10), h('small', null, p.source)] },
      { label: 'Emails sent', cls: 'num', sort: (p) => p.sent || 0, cell: (p) => [num(p.sent), h('small', null, p.lastEmail ? 'last: ' + p.lastEmail : 'none yet')] },
      { label: '', cls: 'acts', cell: acts },
    ] })];
} };
