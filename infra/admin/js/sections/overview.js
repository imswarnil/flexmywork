// Overview: the first page of the day. What today looks like, what waits for the owner, who is new, where people come
// from, whether everything answers, and what happened. Each part is read on its own, so one that fails leaves the rest.
import { h, fill, icon, num, when, ago, plural, pill, panel, stat, stats, delta, bars, lines, days, rangePick, range, later, flexa, button } from '../ui.js';
import { api } from '../api.js';
import { open, badge, actions } from '../shell.js';
import { who, stagePill, sourceName } from './people/bits.js';

const soft = (p) => p.catch((e) => { if (e.message === 'signed out') throw e; return null; });
const sum = (list, k) => (list || []).reduce((a, x) => a + (x[k] || 0), 0);
const go = (id, item) => button('Open', 'quiet sm', () => open(id, item));

// ---- needs you: the strongest first. [icon, tone, title, text, words of the button, where] ----
function needs(d, cases, journeys, health) {
  const n = d.needs || {}, list = [], add = (on, ...x) => { if (on) list.push(x); }, open1 = (cases?.cases || []).filter((c) => c.status === 'new');
  const words = (c) => `${c.ref} ${c.name || c.email}: ${String(c.message).replace(/\s+/g, ' ').slice(0, 90)}`;
  if (cases) {
    const high = open1.filter((c) => c.priority === 'high'), rest = open1.length - high.length, oldest = open1.reduce((a, c) => Math.max(a, c.ageHours), 0);
    add(high.length, 'cases', 'hot', plural(high.length, 'case') + ' with high priority', high[0] && words(high[0]), 'Answer', ['cases', high[0]?.id]);
    add(rest, 'cases', '', plural(rest, high.length ? 'other open case' : 'open case'), oldest >= 24 ? `The oldest waits ${plural(Math.round(oldest / 24), 'day')}` : 'All from the last 24 hours', 'Look', ['cases']);
  } else add(n.messages, 'cases', 'hot', plural(n.messages, 'open case'), '', 'Answer', ['cases']);
  add(n.support, 'chat', 'hot', `${plural(n.support, 'person', 'people')} in the app ${n.support === 1 ? 'waits' : 'wait'} for you`, 'They wrote last in the chat', 'Answer', ['support']);
  // what AWS says: people turned away, no room left, functions failing, emails coming back
  const r = health?.room, m = health?.mail, failing = (health?.functions || []).filter((f) => f.state === 'bad');
  add(r?.away, 'warn', 'hot', `${plural(r?.away, 'call')} turned away`, 'AWS had no room left, so people saw an error. Ask AWS for a higher limit', '', null);
  add(!r?.away && r?.limit && r.peak >= r.limit * 0.6, 'warn', 'hot', 'Little room for more visitors', `All visitors together share ${num(r?.limit)} calls at the same instant, and the busiest instant used ${num(r?.peak)}. Nobody was turned away. For a busy day ask AWS for more, it is free: Service Quotas, AWS Lambda, Concurrent executions, 1000`, '', null);
  add(failing.length, 'warn', 'hot', `${failing.map((f) => f.label).join(', ')} ${failing.length === 1 ? 'is' : 'are'} failing`, failing.map((f) => `${num(f.errors)} of ${num(f.calls)} calls`).join(', '), 'Look', ['usage']);
  add(m?.sent && ((m.bounced >= 3 && m.bounced / m.sent > 0.04) || (m.spam && m.spam / m.sent > 0.0008)), 'mail', 'hot', 'Too many emails come back', `${num(m?.bounced)} came back and ${num(m?.spam)} were marked as spam, of ${num(m?.sent)}. AWS stops our email when this goes on`, 'Look', ['email']);
  add(n.projects, 'trophy', 'hot', `${plural(n.projects, 'project')} ${n.projects === 1 ? 'waits' : 'wait'} for the board`, 'Nothing shows before you say yes', 'Look', ['projects']);
  add(n.stoppedSends, 'newsletter', 'hot', `${plural(n.stoppedSends, 'newsletter')} stopped part way`, 'Some people have not got it yet', 'Go on', ['newsletter']);
  const on = (journeys?.journeys || []).filter((j) => j.on), last = journeys?.timer?.lastAt;
  add(on.length && (!last || Date.now() - new Date(last).getTime() > 3600000), 'journeys', 'hot', 'Email journeys are not running', last ? `They last ran ${ago(last)}, and should every 15 minutes` : 'The timer has never run', 'Look', ['journeys']);
  add(on.length && journeys?.timer?.note && last && Date.now() - new Date(last).getTime() <= 3600000, 'journeys', '', 'A word from the email journeys', journeys?.timer?.note, 'Look', ['journeys']);
  add(n.failedSends, 'mail', '', `${plural(n.failedSends, 'newsletter')} had addresses that were refused`, 'In the last 30 days', 'Look', ['newsletter']);
  add(n.fileWins, 'blog', '', `${plural(n.fileWins, 'post')} ${n.fileWins === 1 ? 'shows' : 'show'} an older copy on the site`, 'Publish from here to show what you wrote', 'See', ['blog']);
  add(n.changelogDrafts, 'changelog', '', `${plural(n.changelogDrafts, 'planned release')} ${n.changelogDrafts === 1 ? 'is' : 'are'} past ${n.changelogDrafts === 1 ? 'its' : 'their'} date`, 'Let it out, or choose a new date', 'Look', ['changelog']);
  const drafts = [[n.newsletterDrafts, 'newsletter', 'newsletter'], [n.postDrafts, 'post', 'blog']].filter((x) => x[0]);
  add(drafts.length, 'edit', '', 'Drafts to finish', h('span', null, drafts.map(([k, w, to], i) => [i ? ', ' : '', h('button', { type: 'button', class: 'link', onclick: () => open(to) }, plural(k, w))]).flat()), '', null);
  const unknown = Object.values(n).filter((v) => v == null).length;
  return panel({ title: 'Needs you', icon: 'inbox', text: list.length ? 'The most important first' : '' }, list.length ? h('ul', { class: 'ov-needs' }, list.map(([ic, tone, title, text, word, to]) => h('li', { class: tone }, h('span', { class: 'rl-ic' }, icon(ic, 17)), h('div', null, h('b', null, title), text && h('small', null, text)), to && button(word, tone ? '' : 'quiet', () => open(...to)))))
    : h('div', { class: 'ov-calm' }, flexa('happy', 60), h('div', null, h('b', null, 'Nothing needs you.'), h('p', { class: 'muted' }, 'Every case has an answer and nothing is half sent.'))), unknown > 0 && h('p', { class: 'muted' }, 'Some parts could not be read just now, so this list may be short.'));
}

const HEALTH = { ok: ['on', 'Fine'], quiet: ['plain', 'No calls'], watch: ['draft', 'A few failed'], bad: ['off', 'Failing'] };
const ms = (v) => (v == null ? '' : v >= 1000 ? (v / 1000).toFixed(1) + ' s' : num(v) + ' ms');
const health = (n, asked) => panel({ title: 'Health', icon: 'health', text: `The last ${n} days`, actions: go('usage') }, later(() => asked, (d) => (!d.functions ? h('p', { class: 'muted' }, 'AWS did not give the numbers just now.') : [h('ul', { class: 'ov-health' }, d.functions.map((f) => h('li', null, h('div', null, h('b', null, f.label), h('small', null, f.calls ? `${num(f.calls)} calls, usually ${ms(f.ms)}` : 'Nobody called it')), h('span', { class: 'muted' }, f.errors ? `${num(f.errors)} failed` : ''), pill(...HEALTH[f.state])))),
  h('p', { class: 'muted pp-note' }, d.site ? `The site answered ${num(d.site.requests)} requests. ${d.site.failed5.toFixed(2)}% failed on our side.` : 'The numbers of the site could not be read.', d.room?.limit ? ` At most ${num(d.room.peak)} calls ran at one moment; AWS allows ${num(d.room.limit)}.` : '')]), 'Asking how everything is'));

const FEED = { message: 'cases', guestbook: 'guestbook', support: 'chat', user: 'users', newsletter: 'newsletter', email: 'email', template: 'templates', roadmap: 'roadmap', picture: 'library', post: 'blog', site: 'globe', account: 'accounts', lead: 'outreach', journey: 'journeys', case: 'cases', project: 'trophy' };
const feed = (d) => panel({ title: 'Last 24 hours', icon: 'activity', actions: go('activity') }, (d.feed || []).length ? h('ul', { class: 'ov-feed' }, d.feed.slice(0, 9).map((x) => h('li', null, icon(FEED[x.kind] || 'activity', 15), h('span', null, x.section ? h('button', { type: 'button', class: 'link', onclick: () => open(x.section, x.id || '') }, x.text) : x.text, x.n != null && ` (${num(x.n)})`, x.own && h('small', null, ' by you')), h('time', { title: when(x.at) }, ago(x.at))))) : h('p', { class: 'muted' }, 'Nothing came in and nothing was changed.'));

async function draw(n) {
  const [d, cases, people, journeys, sig] = await Promise.all([api('overview?days=' + n), soft(api('cases')), soft(api('people')), soft(api('journeys')), soft(api('signals?days=' + n))]);
  badge('cases', cases ? cases.counts.status.new : d.newMessages); badge('support', d.supportUnread);
  const t = d.today || {}, b = d.before || {}, visits = sum(d.trend, 'visits'), signups = sum(d.trend, 'signups'), yesterday = d.trend?.at(-2) || {}, joined = d.list ? sum(d.list.days, 'joined') : null;
  const list = people?.people || [], fresh = list.slice(0, 6), activeNow = list.filter((p) => p.stage === 'active').length, src = sig?.ready && sig.sources.length ? sig.sources.map((x) => [sourceName(x.id), x.n]) : (d.sources || []).map((x) => [sourceName(x.name), x.visits]);
  const big = sig?.ready ? lines(sig.perDay, [['visits', 'These days'], ['before', 'The days before']], { tall: true }) : days(d.trend, 'visits', 'visits');
  const today = (value, word, was) => h('div', null, h('b', null, num(value)), h('span', null, word), was != null && h('small', null, was));
  // the health numbers come from AWS and are slower: the list shows at once and is drawn again with them
  const asked = api('health?days=' + n), todo = h('div', { class: 'ov-slot' }, needs(d, cases, journeys)); asked.then((x) => fill(todo, needs(d, cases, journeys, x)), () => {});
  return [
    d.emailStopped && h('p', { class: 'alert' }, icon('warn', 17), h('span', { class: 'grow' }, 'All email is stopped. Nothing goes out until you start it again.'), button('Email settings', 'sm', () => open('email'))),
    h('section', { class: 'card ov-today' }, h('div', null, h('h2', null, 'Today'), h('p', { class: 'muted' }, new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }))),
      today(t.visits || 0, 'visits', `${num(yesterday.visits || 0)} yesterday`), today(t.signups || 0, 'sign-ups', `${num(yesterday.signups || 0)} yesterday`), today(d.live, d.live === 1 ? 'page open now' : 'pages open now'), today(cases ? cases.counts.age.today : 0, 'cases today', cases?.avgHours != null ? `answered in ${Math.round(cases.avgHours)} h` : null)),
    h('div', { class: 'ov-two' }, todo, feed(d)),
    stats([stat({ value: num(visits), label: `Visits, ${n} days`, icon: 'visit', move: delta(visits, b.visits), line: (d.trend || []).map((x) => x.visits), go: () => open('analytics') }), stat({ value: num(signups), label: `Sign-ups, ${n} days`, icon: 'plus', move: delta(signups, b.signups), line: (d.trend || []).map((x) => x.signups), go: () => open('analytics'), hint: visits ? `${(signups / visits * 100).toFixed(1)}% of visits` : '' }),
      stat({ value: d.list ? num(d.list.active) : 'not known', label: 'On the list', icon: 'mail', move: joined != null && joined ? h('small', { class: 'delta good' }, icon('up', 11), num(joined)) : null, hint: 'joined in these days', go: () => open('users') }), stat({ value: people ? num(activeNow) : 'not known', label: 'Active in the app', icon: 'app', hint: 'in the last 7 days', go: () => open('users') })]),
    h('div', { class: 'ov-two' }, panel({ title: 'Visits', icon: 'analytics', text: `Beside the ${n} days before`, actions: go('analytics') }, big), panel({ title: 'Where they come from', icon: 'source', actions: go('analytics') }, bars(src.slice(0, 7)))),
    h('div', { class: 'ov-two' }, panel({ title: 'New people', icon: 'users', actions: go('users') }, fresh.length ? h('ul', { class: 'ov-new' }, fresh.map((p) => h('li', null, who(p, `${p.name ? '' : 'No name yet, '}from ${sourceName(p.source)}`, { size: 34 }), stagePill(p.stage), h('time', { title: when(p.joined) }, ago(p.joined))))) : h('p', { class: 'muted' }, people ? 'Nobody yet.' : 'The list could not be read just now.')), health(n, asked)),
  ];
}

export default { id: 'overview', title: 'Overview', lede: 'The site, the people and what needs you, right now.', load: async () => {
  actions(rangePick(() => open('overview')));
  return draw(range.get());
} };
