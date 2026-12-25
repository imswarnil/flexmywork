// Accounts: the people who can sign in, read from the sign-in service. Not the newsletter list (that is Users).
// Sign-up is closed, so an invitation from here is how a person gets in.
import { h, num, when, pill, chip, chips, tile, button, confirm, ask, say, dataTable } from '../ui.js';
import { api } from '../api.js';
import { open, actions } from '../shell.js';

const STATE = { confirmed: ['Confirmed', 'Has signed in and set a password.'], waiting: ['Waiting', 'Invited. Has not signed in yet.'], disabled: ['Disabled', 'Cannot sign in until enabled again.'] };
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const invite = async () => {
  const email = await ask({ title: 'Invite a person', label: 'Their email address', type: 'email', placeholder: 'name@example.com', go: 'Send the invitation',
    text: ['Sign-up is closed, so this is how a person gets in. The sign-in service emails them a temporary password, and they choose their own the first time they sign in.', 'An invited person can use the app. They cannot open this console: that needs the admin group, which is given in AWS.'],
    check: (v) => (EMAIL.test(v) ? '' : 'That does not look like an email address.') });
  if (!email) return;
  await api('account-invite', { email });
  say('Invited. The temporary password is on its way to them.'); open('accounts');
};

export default { id: 'accounts', title: 'Accounts', icon: 'accounts', commands: [['Invite a person', 'Invite a person']],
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
  const acts = (a) => {
    if (a.you) return h('span', { class: 'muted' }, 'This is you');
    if (a.locked) return h('span', { class: 'muted', title: 'An owner account cannot be disabled or removed from here.' }, 'Owner, kept safe');
    return [a.status === 'waiting' && button('Invite again', 'quiet', async () => { await api('account-invite', { email: a.email, again: true }); say('Sent again. The new temporary password is on its way.'); }, 'send'),
      a.status === 'disabled' ? button('Enable', '', change('account-enable', a, 'Enabled. They can sign in again.')) : confirm('Disable', 'Really disable?', change('account-disable', a, 'Disabled. They cannot sign in until you enable the account.'), ''),
      button('Remove', 'stop', () => remove(a), 'trash')];
  };
  return [
    d.more && h('p', { class: 'alert' }, 'There are more accounts than fit on this page. The newest are shown.'),
    h('div', { class: 'grid' }, tile(num(all.length), 'Accounts', 'accounts'), tile(num(count('confirmed')), 'Confirmed', 'check'), tile(num(count('waiting')), 'Waiting to sign in', 'send'), tile(num(count('disabled')), 'Disabled')),
    dataTable({ rows: all, noun: 'accounts', search: (a) => a.email + ' ' + a.groups.join(' '), searchLabel: 'Search an address or group', none: ['No accounts yet.', 'Invite the first person with the button at the top.'], mark: item && ((a) => a.id === item),
      filters: [{ kind: 'seg', label: 'Status', options: [['', 'All'], ['confirmed', 'Confirmed'], ['waiting', 'Waiting'], ['disabled', 'Disabled']], test: (a, v) => a.status === v }],
      columns: [
        { label: 'Address', sort: (a) => a.email, cell: (a) => h('div', { class: 'chips nowrap' }, h('span', { class: 'clip', title: a.email }, a.email || 'No address'), a.you && chip('You')) },
        { label: 'Status', sort: (a) => a.status, cell: (a) => { const p = pill(a.status, (STATE[a.status] || [a.status])[0]); p.title = (STATE[a.status] || [])[1] || ''; return p; } },
        { label: 'Groups', sort: (a) => a.groups.join(), cell: (a) => (a.groups.length ? chips(a.groups) : h('span', { class: 'muted' }, 'none: the app only')) },
        { label: 'Created', cls: 'nw', sort: (a) => a.created || '', cell: (a) => when(a.created) },
        { label: 'Last changed', cls: 'nw', sort: (a) => a.changed || '', cell: (a) => when(a.changed) },
        { label: '', cls: 'acts', cell: acts },
      ] }),
    h('p', { class: 'muted' }, 'The sign-in service does not tell us when a person last signed in, so that is not shown. Last changed is when the account itself changed: a new password, or being disabled. How many sign-ins there were each day is under App usage.'),
  ];
} };
