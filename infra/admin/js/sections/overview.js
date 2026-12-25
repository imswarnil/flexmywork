import { h, num, when, card, tile, pill, bars, days, ranged, last, section } from '../ui.js';
import { api } from '../api.js';
import { open, badge } from '../shell.js';

const STATUS = { new: 'New', done: 'Done', answered: 'Answered' };
// a card title with a link to the section it comes from
const more = (title, id) => [h('span', null, title), h('button', { class: 'link', type: 'button', onclick: () => open(id) }, 'Open')];

export default { id: 'overview', title: 'Overview', icon: 'overview', lede: 'The site and the list, right now.', load: async () => {
  const d = await api('overview');
  badge('messages', d.newMessages);
  badge('support', d.supportUnread);
  const trend = ranged((n) => {
    const t = last(d.trend, n), sum = (k) => t.reduce((a, x) => a + (x[k] || 0), 0), rate = sum('visits') ? (sum('signups') / sum('visits') * 100).toFixed(1) : '0';
    const big = card('Visits and sign-ups, day by day',
      h('p', { class: 'key' }, h('span', null, h('i'), `Visits ${num(sum('visits'))}`), h('span', null, h('i', { class: 'b' }), `Sign-ups ${num(sum('signups'))}`), h('span', null, `${rate}% of visits signed up in these ${t.length} days`)),
      days(t, 'visits', 'visits'), h('div', { class: 'gap' }), days(t, 'signups', 'sign-ups', true));
    big.classList.add('wide');
    return h('div', { class: 'bento' }, big,
      card(more(`The list, last ${n} days`, 'users'), d.list ? [days(last(d.list.days, n), 'joined', 'joined'), h('p', { class: 'muted mt' }, `${num(last(d.list.days, n).reduce((a, x) => a + (x.joined || 0), 0))} joined, ${num(last(d.list.days, n).reduce((a, x) => a + (x.left || 0), 0))} left.`)] : h('p', { class: 'muted' }, 'Could not read the list.')));
  });
  return [
    d.emailStopped && h('p', { class: 'alert' }, 'All email is stopped. Start it again under Email settings.'),
    h('div', { class: 'grid' }, tile(num(d.visits), 'Visits', 'eye'), tile(num(d.live), 'Pages open now', 'globe'), tile(num(d.signups), 'Sign-ups counted', 'check'), tile(d.list ? num(d.list.active) : '-', 'On the list', 'users'), tile(d.newMessages == null ? '-' : num(d.newMessages), 'New messages', 'messages'), tile(d.supportOpen == null ? '-' : num(d.supportOpen), 'Support waiting', 'support')),
    section('Day by day', 'Choose how far back the charts look.', trend.toggle),
    trend.box,
    section('Latest', 'What came in, and where it came from.'),
    h('div', { class: 'bento' },
      card(more('Latest messages', 'messages'), d.latestMessages?.length ? h('div', { class: 'mini' }, d.latestMessages.map((m) => h('div', null, h('div', { class: 'top' }, h('b', null, m.name), pill(m.status, STATUS[m.status] || m.status)), h('small', null, `${m.topic || 'other'} · ${when(m.createdAt)}`), m.message))) : h('p', { class: 'muted' }, 'No messages yet.')),
      card(more('Support', 'support'), d.supportOpen == null ? h('p', { class: 'muted' }, 'The support inbox could not be read. It appears once the app has its support table.') : [h('p', null, pill(d.supportOpen ? 'new' : 'done', d.supportOpen ? `${num(d.supportOpen)} waiting for us` : 'Nothing waiting')), h('p', { class: 'muted mt' }, d.supportUnread ? `${num(d.supportUnread)} not opened yet. ` : '', 'People write from inside the app and see your answer there.')]),
      card(more('Guestbook', 'guestbook'), d.notes?.length ? h('div', { class: 'mini' }, d.notes.map((n) => h('div', null, n.message, h('small', null, when(n.createdAt))))) : h('p', { class: 'muted' }, 'No notes yet.')),
      card('Where visits came from, this month', bars((d.sources || []).slice(0, 8).map((x) => [x.name, x.visits]))),
      card(more('Votes on the roadmap', 'roadmap'), bars(d.votes.filter((v) => v.votes > 0).map((v) => [v.id.replace(/-/g, ' '), v.votes]))),
      card(more('Email', 'email'), h('p', null, pill(d.emailStopped ? 'off' : 'on', d.emailStopped ? 'Stopped' : 'Sending')), h('p', { class: 'muted mt' }, 'Welcome email, contact notice and newsletters. The words of each email are under Templates.')),
      card(more('Blog and pictures', 'blog'), h('p', { class: 'muted' }, 'Write and publish posts under Blog. Pictures for posts and emails are kept under Pictures.'))),
  ];
} };
