// Overview: the control room. One choice of days for everything on it, each number beside the same days
// before, what needs the owner, whether each function is answering, and what happened in the last 24 hours.
import { h, num, when, card, stat, delta, pill, bars, days, section, rangePick, range, later, icon, flexa } from '../ui.js';
import { api } from '../api.js';
import { open, badge, actions, paint } from '../shell.js';

const STATUS = { new: 'New', done: 'Done', answered: 'Answered' };
// a card title with a link to the section it comes from
const more = (title, id) => [h('span', null, title), h('button', { class: 'link', type: 'button', onclick: () => open(id) }, 'Open')];
const sum = (list, k) => (list || []).reduce((a, x) => a + (x[k] || 0), 0);
const one = (n, single, many) => (n === 1 ? single : many.replace('#', num(n)));

// what waits for you: [count key, tone, words for one, words for many, section, the button]
const NEEDS = [
  ['stoppedSends', 'warn', 'One newsletter stopped part way. Some people have not got it yet.', '# newsletters stopped part way. Some people have not got them yet.', 'newsletter', 'Go on sending'],
  ['messages', 'warn', 'One message has no answer yet.', '# messages have no answer yet.', 'messages', 'Answer'],
  ['support', 'warn', 'One person in the app waits for an answer.', '# people in the app wait for an answer.', 'support', 'Answer'],
  ['fileWins', 'warn', 'One post still has its file in the repository, so the site shows the file.', '# posts still have their files in the repository, so the site shows the files.', 'blog', 'See which'],
  ['failedSends', 'note', 'One newsletter in the last 30 days had addresses the email service refused.', '# newsletters in the last 30 days had addresses the email service refused.', 'newsletter', 'Look'],
  ['newsletterDrafts', 'note', 'One newsletter is a draft.', '# newsletters are drafts.', 'newsletter', 'Open'],
  ['postDrafts', 'note', 'One post is a draft.', '# posts are drafts.', 'blog', 'Open'],
  ['changelogDrafts', 'note', 'One changelog entry is a draft.', '# changelog entries are drafts.', 'changelog', 'Open'],
];
function needsCard(d) {
  const n = d.needs || {}, rows = NEEDS.filter(([k]) => n[k] > 0), unknown = NEEDS.filter(([k]) => n[k] == null).length;
  const list = rows.map(([k, tone, single, many, id, go]) => h('li', { class: tone }, icon(tone === 'warn' ? 'warn' : 'clock', 16), h('span', null, one(n[k], single, many)), h('button', { class: 'btn sm', type: 'button', onclick: () => open(id) }, go)));
  const c = card([h('span', null, 'Needs you'), rows.length ? h('span', { class: 'pill plain' }, rows.length) : null],
    rows.length ? h('ul', { class: 'needs' }, list) : h('div', { class: 'calm' }, flexa('happy', 56), h('div', null, h('b', null, 'Nothing needs you.'), h('span', null, 'Every message has an answer and nothing is half sent.'))),
    unknown ? h('p', { class: 'muted mt' }, unknown === NEEDS.length ? 'This could not be read just now.' : 'Some parts could not be read just now, so this list may be short.') : null);
  c.classList.add('half');
  return c;
}

// each function: is it answering, and how fast
const HEALTH = { ok: ['on', 'Fine'], quiet: ['plain', 'No calls'], watch: ['draft', 'A few failed'], bad: ['off', 'Failing'] };
const ms = (v) => (v == null ? 'not known' : v >= 1000 ? (v / 1000).toFixed(1) + ' s' : num(v) + ' ms');
function healthCard(n) {
  const body = later(() => api('health?days=' + n), (d) => {
    if (!d.functions) return h('p', { class: 'muted' }, 'AWS did not give the numbers just now.');
    const rows = d.functions.map((f) => h('tr', null,
      h('td', null, h('b', null, f.label), h('small', null, f.name)),
      h('td', null, pill(HEALTH[f.state][0], HEALTH[f.state][1])),
      h('td', { class: 'num' }, num(f.calls)), h('td', { class: 'num' + (f.errors ? ' poor' : '') }, num(f.errors)), h('td', { class: 'num' }, f.calls ? ms(f.ms) : ''), h('td', { class: 'num' }, f.calls ? ms(f.slowMs) : '')));
    return [h('div', { class: 'tbl-in' }, h('table', { class: 'plain' }, h('thead', null, h('tr', null, h('th', null, 'Function'), h('th', null, 'State'), h('th', { class: 'num' }, 'Calls'), h('th', { class: 'num' }, 'Failed'), h('th', { class: 'num' }, 'Usual time'), h('th', { class: 'num', title: 'On its slowest day, 19 calls in 20 were faster than this.' }, 'Slow day'))), h('tbody', null, rows))),
      h('p', { class: 'muted mt' }, d.site ? `The site answered ${num(d.site.requests)} requests. ${d.site.failed5.toFixed(2)}% failed on our side, ${d.site.failed4.toFixed(1)}% asked for something that is not there. ` : 'The site numbers could not be read. ',
        `Read from AWS ${when(d.checkedAt)}. "Slow day" is the time 19 calls in 20 beat on the slowest day. When each function was last published is not shown: reading it would let this console read the other functions' secret settings.`)];
  }, 'Asking AWS how the functions are doing');
  const c = card(more(`System health, last ${n} days`, 'usage'), body);
  c.classList.add('full');
  return c;
}

const FEED_ICON = { message: 'messages', guestbook: 'guestbook', support: 'support', user: 'users', newsletter: 'newsletter', email: 'email', template: 'templates', roadmap: 'roadmap', picture: 'pictures', post: 'blog', site: 'globe', account: 'accounts' };
function feedCard(d) {
  const rows = (d.feed || []).map((x) => h('li', { class: x.own ? 'own' : '' }, h('i', { 'aria-hidden': 'true' }, icon(FEED_ICON[x.kind] || 'activity', 14)),
    h('span', null, x.text + (x.n != null ? ` (${num(x.n)})` : ''), x.own && h('small', null, 'You, in the console')), h('time', null, when(x.at)),
    x.section ? h('button', { class: 'link', type: 'button', onclick: () => open(x.section, x.id || '') }, 'Open') : h('span')));
  const t = d.today || {};
  const c = card(more('The last 24 hours', 'activity'),
    h('p', { class: 'muted' }, `Today so far: ${one(t.visits || 0, 'one visit', '# visits')} and ${one(t.signups || 0, 'one sign-up', '# sign-ups')}.`),
    rows.length ? h('ul', { class: 'feed' }, rows) : h('p', { class: 'muted mt' }, 'Nothing came in and nothing was changed.'));
  c.classList.add('half');
  return c;
}

async function draw(n) {
  const d = await api('overview?days=' + n);
  badge('messages', d.newMessages);
  badge('support', d.supportUnread);
  const visits = sum(d.trend, 'visits'), signups = sum(d.trend, 'signups'), joined = d.list ? sum(d.list.days, 'joined') : null, left = d.list ? sum(d.list.days, 'left') : null, b = d.before || {};
  const rate = (s, v) => (v ? s / v * 100 : 0);
  const big = card(`Visits per day, last ${n} days`, days(d.trend, 'visits', 'visits'));
  const half = (c) => { c.classList.add('half'); return c; };
  return [
    d.emailStopped && h('p', { class: 'alert' }, 'All email is stopped. Start it again under Email settings.'),
    h('div', { class: 'grid stats' },
      stat({ value: num(visits), label: `Visits, ${n} days`, icon: 'eye', move: delta(visits, b.visits), go: () => open('usage') }),
      stat({ value: num(signups), label: `Sign-ups, ${n} days`, icon: 'check', move: delta(signups, b.signups), go: () => open('users'), hint: `${rate(signups, visits).toFixed(1)}% of visits` }),
      stat({ value: joined == null ? '-' : num(joined), label: `Joined the list, ${n} days`, icon: 'plus', move: delta(joined, b.joined), go: () => open('newsletter') }),
      stat({ value: left == null ? '-' : num(left), label: `Left the list, ${n} days`, icon: 'signout', move: delta(left, b.left, 'down'), go: () => open('users') }),
      stat({ value: d.list ? num(d.list.active) : '-', label: 'On the list now', icon: 'users', go: () => open('users'), hint: d.list ? `${num(d.list.unsubscribed)} unsubscribed` : '' }),
      stat({ value: num(d.live), label: 'Pages open now', icon: 'globe', hint: `${num(d.visits)} visits ever counted` })),
    h('p', { class: 'muted compare' }, `Each arrow compares these ${n} days with the ${n} days before them.`),
    h('div', { class: 'bento' }, needsCard(d), feedCard(d), healthCard(n)),
    section('Day by day', 'One chart for each number, each with its own scale.'),
    h('div', { class: 'bento' }, half(big),
      half(card(`Sign-ups per day, last ${n} days`, days(d.trend, 'signups', 'sign-ups', true))),
      half(card(more(`Joined the list per day, last ${n} days`, 'users'), d.list ? days(d.list.days, 'joined', 'joined', true) : h('p', { class: 'muted' }, 'Could not read the list.'))),
      half(card(more(`Left the list per day, last ${n} days`, 'users'), d.list ? days(d.list.days, 'left', 'left', true) : h('p', { class: 'muted' }, 'Could not read the list.')))),
    section('Latest', 'What came in, and where it came from.'),
    h('div', { class: 'bento' },
      card(more('Latest messages', 'messages'), d.latestMessages?.length ? h('div', { class: 'mini' }, d.latestMessages.map((m) => h('div', null, h('div', { class: 'top' }, h('b', null, m.name), pill(m.status, STATUS[m.status] || m.status)), h('small', null, `${m.topic || 'other'} · ${when(m.createdAt)}`), m.message))) : h('p', { class: 'muted' }, 'No messages yet.')),
      card(more('Guestbook', 'guestbook'), d.notes?.length ? h('div', { class: 'mini' }, d.notes.map((x) => h('div', null, x.message, h('small', null, when(x.createdAt))))) : h('p', { class: 'muted' }, 'No notes yet.')),
      card('Where visits came from, this month', bars((d.sources || []).slice(0, 8).map((x) => [x.name, x.visits]))),
      card(more('Votes on the roadmap', 'roadmap'), bars(d.votes.filter((v) => v.votes > 0).map((v) => [v.id.replace(/-/g, ' '), v.votes]))),
      card(more('Email', 'email'), h('p', null, pill(d.emailStopped ? 'off' : 'on', d.emailStopped ? 'Stopped' : 'Sending')), h('p', { class: 'muted mt' }, 'Welcome email, contact notice and newsletters. The words of each email are under Templates.'))),
  ];
}

export default { id: 'overview', title: 'Overview', icon: 'overview', key: 'o', lede: 'The site, the list and what needs you, right now.', load: async () => {
  const show = async (n) => { try { paint(await draw(n)); } catch (e) { if (e.message !== 'signed out') paint([h('p', { class: 'alert', role: 'alert' }, e.message)]); } };
  actions(rangePick(show));
  return draw(range.get());
} };
