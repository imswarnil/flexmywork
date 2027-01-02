// The admin console. This file only decides who may come in and which sections there are;
// each section is its own file in sections/, built from the pieces in ui.js, and is read when it is first needed.
import { CLIENT, NEEDS, claims, door, signIn, signOut, finishSignIn } from './api.js';
import { start } from './shell.js';

// one section: [id, title, icon, key after g, file, name of its export, the shape shown while it loads]
const S = (id, title, icon, key, file, from = 'default', shape = 'cards') => ({ id, title, icon, key, shape, read: async () => (await import(`./sections/${file}.js`))[from] });
// the sidebar, group by group
const GROUPS = [
  ['', [S('overview', 'Overview', 'overview', 'o', 'overview'), S('insights', 'Insights', 'sparkle', 'f', 'insights', 'default', 'chart'), S('analytics', 'Analytics', 'analytics', 'y', 'analytics', 'default', 'chart'), S('planning', 'Planning', 'layers', 'k', 'planning', 'default', 'gallery')]],
  ['People', [S('users', 'Users', 'users', 'u', 'users', 'default', 'table'), S('cases', 'Cases', 'cases', 'c', 'cases', 'default', 'table'), S('support', 'Chat', 'chat', 's', 'support', 'default', 'detail'), S('guestbook', 'Guestbook', 'guestbook', 'g', 'guestbook', 'default', 'table'), S('outreach', 'Outreach', 'outreach', 'h', 'outreach', 'default', 'table')]],
  ['Email', [S('newsletter', 'Newsletter', 'newsletter', 'n', 'newsletter', 'default', 'table'), S('journeys', 'Journeys', 'journeys', 'j', 'journeys', 'default', 'gallery'), S('templates', 'Templates', 'templates', 't', 'templates', 'default', 'gallery'), S('email', 'Email settings', 'email', 'e', 'email')]],
  ['Site', [S('projects', 'Projects', 'trophy', 'p', 'projects', 'default', 'gallery'), S('blog', 'Blog', 'blog', 'b', 'blog', 'default', 'table'), S('library', 'Library', 'library', 'l', 'library', 'default', 'gallery'), S('roadmap', 'Roadmap', 'roadmap', 'r', 'content', 'roadmapSection', 'gallery'), S('changelog', 'Changelog', 'changelog', 'v', 'content', 'changelogSection', 'rows')]],
  ['Account', [S('usage', 'Usage', 'usage', 'w', 'account', 'usage'), S('appusage', 'App usage', 'app', 'a', 'account', 'appUsage', 'chart'), S('money', 'Money', 'money', 'm', 'account', 'costs'), S('activity', 'Activity', 'activity', 'i', 'account', 'activityLog', 'rows'), S('tools', 'Tools', 'tools', 'x', 'account', 'tools', 'gallery')]],
];
// addresses and results that use an older name
const OLD_NAMES = { messages: 'cases', accounts: 'users', pictures: 'library', chat: 'support', media: 'library' };

function show() {
  const c = claims(sessionStorage.getItem('id') || '');
  const ok = c && c.exp * 1000 > Date.now() && c.aud === CLIENT;
  if (!ok) return door();
  const groups = c['cognito:groups'] || [];
  if (!NEEDS.some((g) => groups.includes(g))) return door('This account may not open this page.');
  document.getElementById('door').hidden = true; document.getElementById('shell').hidden = false;
  start(GROUPS, c.email, OLD_NAMES);
}

document.getElementById('signin').addEventListener('click', signIn);
await finishSignIn();
show();
const boot = document.getElementById('boot');
boot.classList.add('gone'); setTimeout(() => boot.remove(), 220);
