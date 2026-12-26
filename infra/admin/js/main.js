// The admin console. This file only decides who may come in and which sections there are;
// each section is its own file in sections/, built from the pieces in ui.js.
import { CLIENT, NEEDS, claims, door, signIn, signOut, finishSignIn } from './api.js';
import { start } from './shell.js';
import { flexa } from './ui.js';
import overview from './sections/overview.js';
import users from './sections/users.js';
import accounts from './sections/accounts.js';
import guestbook from './sections/guestbook.js';
import messages from './sections/messages.js';
import support from './sections/support.js';
import newsletter from './sections/newsletter.js';
import templates from './sections/templates.js';
import email from './sections/email.js';
import blog from './sections/blog.js';
import pictures from './sections/pictures.js';
import { roadmapSection, changelogSection } from './sections/content.js';
import { usage, appUsage, costs, tools, activityLog } from './sections/account.js';

// the sidebar, group by group
const GROUPS = [
  ['', [overview]],
  ['Audience', [users, accounts, guestbook, messages, support]],
  ['Email', [newsletter, templates, email]],
  ['Site', [blog, pictures, roadmapSection, changelogSection]],
  ['Account', [usage, appUsage, costs, activityLog, tools]],
];

function show() {
  const c = claims(sessionStorage.getItem('id') || '');
  const ok = c && c.exp * 1000 > Date.now() && c.aud === CLIENT;
  if (!ok) return door();
  const groups = c['cognito:groups'] || [];
  if (!NEEDS.some((g) => groups.includes(g))) return door('This account may not open this page.');
  document.getElementById('door').hidden = true; document.getElementById('shell').hidden = false;
  start(GROUPS, c.email);
}

document.getElementById('door-flexa').append(flexa('happy', 96));
document.getElementById('signin').addEventListener('click', signIn);
document.getElementById('signout').addEventListener('click', signOut);
await finishSignIn();
show();
