// Accounts are part of Users now: one list of everyone, with who can sign in as a column and a filter.
// This file only sends an old address on.
import { open } from '../shell.js';

export default { id: 'accounts', title: 'Accounts', lede: 'Now under Users.', load: async () => { open('users'); return []; } };
