// What can be done to one user, from the list and from their page. Every step that cannot be undone names the
// person and says what goes away. The API refuses the owner and yourself; those actions are not offered here.
import { sure, ask, say, undo, copy } from '../../ui.js';
import { api } from '../../api.js';
import { nameOf, invited } from './bits.js';

export const unsubscribe = async (p, again) => {
  if (!(await sure({ title: `Unsubscribe ${nameOf(p)}`, go: 'Unsubscribe', kind: 'stop', text: [`${p.email} gets no more newsletters or journeys from us.`, p.note && 'Their guestbook note comes down and does not come back.'].filter(Boolean) }))) return;
  await api('person', { email: p.email, status: 'unsubscribed' });
  undo('Unsubscribed.', async () => { await api('person', { email: p.email, status: 'active' }); again(); }); again();
};
export const setPlan = async (p, again) => {
  const to = p.plan === 'premium' ? 'free' : 'premium';
  await api('person', { email: p.email, plan: to });
  undo(to === 'premium' ? `${nameOf(p)} is on Premium now.` : `${nameOf(p)} is on Free now.`, async () => { await api('person', { email: p.email, plan: p.plan }); again(); }); again();
};
export const disable = async (p, again) => {
  if (!(await sure({ title: `Disable the account of ${nameOf(p)}`, go: 'Disable', kind: 'stop', text: [`${p.email} cannot sign in to the app until you enable the account again.`, 'Nothing they saved is deleted.'] }))) return;
  await api('account-disable', { id: p.accountId }); say('Disabled. They cannot sign in until you enable the account.'); again();
};
export const enable = async (p, again) => { await api('account-enable', { id: p.accountId }); say('Enabled. They can sign in again.'); again(); };
export const removeAccount = async (p, again) => {
  const typed = await ask({ title: `Remove the account of ${nameOf(p)}`, label: 'Type the address to be sure', placeholder: p.email, go: 'Remove for good', kind: 'stop',
    text: ['They cannot sign in again and the account cannot be brought back.', 'What they saved in the app is not deleted from here.'], check: (v) => (v.toLowerCase() === p.email.toLowerCase() ? '' : 'That is not the address of this account.') });
  if (!typed) return;
  await api('account-remove', { id: p.accountId, confirm: typed }); say('Account removed.'); again();
};
export const remove = async (p, gone) => {
  if (!(await sure({ title: `Delete ${nameOf(p)}`, go: 'Delete for good', kind: 'stop', type: 'delete', text: [`${p.email} is taken out for good: the row, the tags, the note, the guestbook note, the score, and their visits.`, 'Their cases stay, as your record of what was said.', p.status === 'active' && 'If they only want no more email, unsubscribe them instead. Then we still know not to write to them.'].filter(Boolean) }))) return;
  const r = await api('person-remove', { email: p.email });
  if (r.accountStays && p.accountId && await sure({ title: 'Remove the sign-in too?', go: 'Remove the sign-in', kind: 'stop', text: [`${nameOf(p)} is deleted here, but ${p.email} can still sign in to the app.`, 'Remove the sign-in as well, or keep it.'] })) await api('account-remove', { id: p.accountId, confirm: p.email });
  say(`${nameOf(p)} is deleted.`); gone();
};
/** The menu for a person. go(tab) opens their page on a tab; again() reads the page again; gone() is after a delete. */
export const actionsFor = (p, { go, again, gone }) => [
  go && { label: 'Open', icon: 'person', run: () => go() }, { label: 'Write an email', icon: 'mail', run: () => go('emails') }, { label: 'Copy the address', icon: 'copy', run: () => copy(p.email, 'Address') }, '-',
  !p.account && { label: 'Invite to the app', icon: 'send', run: async () => { if (await invited(p.email)) again(); } },
  p.account === 'invited' && { label: 'Send the invitation again', icon: 'send', run: () => invited(p.email, true) },
  { label: p.plan === 'premium' ? 'Move to Free' : 'Move to Premium', icon: 'premium', run: () => setPlan(p, again) },
  p.status === 'active' && { label: 'Unsubscribe', icon: 'signout', run: () => unsubscribe(p, again) },
  p.accountId && !p.you && !p.locked && '-',
  p.accountId && !p.you && !p.locked && (p.account === 'disabled' ? { label: 'Enable the account', icon: 'power', run: () => enable(p, again) } : { label: 'Disable the account', icon: 'power', run: () => disable(p, again) }),
  !p.you && !p.locked && { label: 'Delete', icon: 'trash', danger: true, run: () => remove(p, gone) },
].filter(Boolean);
