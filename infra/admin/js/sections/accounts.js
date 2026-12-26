// Accounts: the people who can sign in, read from the sign-in service. Not the newsletter list (that is Users).
// Sign-up is closed, so an invitation from here is how a person gets in.
import { h, num, when, pill, chip, tile, button, ask, sure, say, dataTable, drawer, facts, later, card, icon } from '../ui.js';
import { api } from '../api.js';
import { open, actions } from '../shell.js';

const STATE = { confirmed: ['Confirmed', 'Has signed in and set a password.'], waiting: ['Waiting', 'Invited. Has not signed in yet.'], disabled: ['Disabled', 'Cannot sign in until enabled again.'] };
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// what each group may do, said once and shown wherever a group is
const GROUPS = { owner: ['Owner', 'Everything, here and in the app. Cannot be disabled or removed from here.'], admin: ['Admin', 'Can open this console and the app.'] };
const groupChips = (a) => (a.groups.length ? h('div', { class: 'chips' }, a.groups.map((g) => { const c = h('span', { class: 'chip grp ' + (GROUPS[g] ? g : '') }, (GROUPS[g] || [g])[0]); c.title = (GROUPS[g] || ['', 'A group made in AWS. It gives nothing in this console.'])[1]; return c; })) : h('span', { class: 'muted' }, 'App only'));

// one account, in a drawer: what the sign-in service knows, what is not collected, and what can be done
function account(a, acts) {
  const m = drawer('An account');
  const thread = later(() => api('support'), (d) => { const t = (d.threads || []).find((x) => x.email && x.email.toLowerCase() === (a.email || '').toLowerCase());
    return t ? h('p', null, `Has written from the app: ${num(t.count)} ${t.count === 1 ? 'message' : 'messages'}, last ${when(t.lastAt)}. `, h('button', { class: 'link', type: 'button', onclick: () => { m.close(null); open('support', t.id); } }, 'Open the thread')) : h('p', { class: 'muted' }, 'Has not written to support from the app.'); }, 'Looking for a support thread');
  m.show(m.head,
    h('div', { class: 'who-head' }, h('b', { class: 'clip', title: a.email }, a.email || 'No address'), pill(a.status, (STATE[a.status] || [a.status])[0]), a.you && chip('You')),
    facts([['State', (STATE[a.status] || ['', ''])[1]], ['Groups', groupChips(a)], ['What they can open', a.groups.includes('owner') ? GROUPS.owner[1] : a.groups.includes('admin') ? GROUPS.admin[1] : 'The app. Not this console.'],
      ['Created', when(a.created)], ['Last changed', a.changed ? `${when(a.changed)}. A new password, or being disabled or enabled.` : '']]),
    h('h3', null, 'Support'), thread,
    h('h3', null, 'Use of the app'),
    h('p', { class: 'muted' }, 'Not collected per person. The app counts how often each part is used and how many people were active each day, as plain numbers with no person attached. Those are under App usage.'),
    h('p', { class: 'muted' }, 'The sign-in service does not tell us when a person last signed in, and this console cannot read anyone\'s work log.'),
    h('footer', null, h('span', { class: 'grow' }), ...[acts(a, () => m.close(true))].flat().filter(Boolean)));
}

const invite = async () => {
  const email = await ask({ title: 'Invite a person', label: 'Their email address', type: 'email', placeholder: 'name@example.com', go: 'Send the invitation',
    hint: 'The invitation goes to this address at once.',
    text: ['Sign-up is closed, so this is how a person gets in.', h('ol', { class: 'steps-list' }, h('li', null, 'The sign-in service emails them a temporary password.'), h('li', null, 'They sign in at app.flexmywork.com and choose their own password.'), h('li', null, 'Until they do, the account shows as Waiting, and you can send the invitation again.')),
      'An invited person can use the app. They cannot open this console: that needs the admin group, which is given in AWS.'],
    check: (v) => (EMAIL.test(v) ? '' : 'That does not look like an email address.') });
  if (!email) return;
  await api('account-invite', { email });
  say('Invited. The temporary password is on its way to them. They show as Waiting until they sign in.'); open('accounts');
};

export default { id: 'accounts', title: 'Accounts', icon: 'accounts', key: 'a', commands: [['Invite a person', 'Invite a person']],
  lede: 'The people who can sign in to the app or this console. This is not the newsletter list: that is under Users.', load: async ({ item } = {}) => {
  const d = await api('accounts'), all = d.accounts || [];
  actions(button('Invite a person', 'pri', invite, 'plus'));
  const count = (s) => all.filter((a) => a.status === s).length;
  const change = (route, a, word) => async () => { await api(route, { id: a.id }); say(word); open('accounts'); };
  const remove = async (a) => {
    const typed = await ask({ title: 'Remove this account', label: 'Type the address to be sure', placeholder: a.email, go: 'Remove for good', kind: 'stop',
      text: [`${a.email} will not be able to sign in again, and the account cannot be brought back.`, 'What they saved in the app is not deleted from here. If they are on the newsletter list, they stay on it.'],
      check: (v) => (v.toLowerCase() === a.email.toLowerCase() ? '' : 'That is not the address of this account.') });
    if (!typed) return;
    await api('account-remove', { id: a.id, confirm: typed });
    say('Account removed.'); open('accounts');
  };
  const acts = (a, close = () => {}) => {
    if (a.you) return h('span', { class: 'muted' }, 'This is you. Your own account cannot be changed from here.');
    if (a.locked) return h('span', { class: 'muted' }, 'An owner account is kept safe: it cannot be disabled or removed from here.');
    const disable = async () => {
      if (!(await sure({ title: 'Disable this account', go: 'Disable', kind: 'stop', text: [`${a.email} cannot sign in to the app or this console until you enable the account again.`, 'Nothing they saved is deleted, and they stay on the newsletter list if they are on it.'] }))) return;
      close(); await change('account-disable', a, 'Disabled. They cannot sign in until you enable the account.')();
    };
    return [a.status === 'waiting' && button('Invite again', '', async () => { await api('account-invite', { email: a.email, again: true }); say('Sent again. The new temporary password is on its way.'); }, 'send'),
      a.status === 'disabled' ? button('Enable', '', async () => { close(); await change('account-enable', a, 'Enabled. They can sign in again.')(); }) : button('Disable', '', disable),
      button('Remove', 'stop', async () => { close(); await remove(a); }, 'trash')];
  };
  const rowActs = (a) => h('button', { class: 'btn quiet sm', type: 'button', 'aria-label': 'Open this account', onclick: () => account(a, acts) }, 'Open', icon('right', 13));
  return [
    d.more && h('p', { class: 'alert' }, 'There are more accounts than fit on this page. The newest are shown.'),
    h('div', { class: 'grid' }, tile(num(all.length), 'Accounts', 'accounts'), tile(num(count('confirmed')), 'Confirmed', 'check'), tile(num(count('waiting')), 'Waiting to sign in', 'send'), tile(num(count('disabled')), 'Disabled')),
    dataTable({ rows: all, noun: 'accounts', search: (a) => a.email + ' ' + a.groups.join(' '), searchLabel: 'Search an address or group', none: ['No accounts yet.', 'Invite the first person with the button at the top.'], mark: item && ((a) => a.id === item), onRow: (a) => account(a, acts),
      filters: [{ kind: 'seg', label: 'Status', options: [['', 'All'], ['confirmed', 'Confirmed'], ['waiting', 'Waiting'], ['disabled', 'Disabled']], test: (a, v) => a.status === v },
        { kind: 'pick', label: 'Group', options: [['', 'Any group'], ['owner', 'Owners'], ['admin', 'Admins'], ['none', 'App only']], test: (a, v) => (v === 'none' ? !a.groups.length : a.groups.includes(v)) }],
      columns: [
        { label: 'Address', sort: (a) => a.email, cell: (a) => h('div', { class: 'chips nowrap' }, h('span', { class: 'clip', title: a.email }, a.email || 'No address'), a.you && chip('You')) },
        { label: 'Status', sort: (a) => a.status, cell: (a) => { const p = pill(a.status, (STATE[a.status] || [a.status])[0]); p.title = (STATE[a.status] || [])[1] || ''; return p; } },
        { label: 'Can open', sort: (a) => a.groups.join(), cell: groupChips },
        { label: 'Created', cls: 'nw', sort: (a) => a.created || '', cell: (a) => when(a.created) },
        { label: 'Last changed', cls: 'nw', sort: (a) => a.changed || '', cell: (a) => when(a.changed) },
        { label: '', cls: 'acts', cell: rowActs },
      ] }),
    card('Who can open what', h('div', { class: 'rows' }, h('div', { class: 'row' }, h('div', null, h('h3', null, h('span', { class: 'chip grp owner' }, 'Owner')), h('p', null, GROUPS.owner[1]))), h('div', { class: 'row' }, h('div', null, h('h3', null, h('span', { class: 'chip grp admin' }, 'Admin')), h('p', null, GROUPS.admin[1] + ' Cannot export the newsletter list.'))),
      h('div', { class: 'row' }, h('div', null, h('h3', null, h('span', { class: 'muted' }, 'App only')), h('p', null, 'Everyone else. They can use the app and nothing here.')))), h('p', { class: 'muted after' }, 'Groups are given in AWS, not from this page, so one wrong press here cannot hand someone the console.')),
    h('p', { class: 'muted' }, 'Press a row to open the account. The sign-in service does not tell us when a person last signed in, so that is not shown. Last changed is when the account itself changed: a new password, or being disabled. How many sign-ins there were each day is under App usage.'),
  ];
} };
