// Insights: what Google Search, Google Analytics and PostHog know about us, beside our own counts, on one page. Each tool stands alone: one
// without a key says how to switch it on, one that failed says why (services/admin/src/insights.mjs).
import { h, icon, num, fill, panel, card, stat, stats, delta, lines, bars, world, section, later, rangePick, range, tabs, button, dataTable, empty, ago, fail, facts } from '../ui.js';
import { api, forget } from '../api.js';
import { open, actions } from '../shell.js';
import { funnel } from './analytics.js';
import { row } from './people/bits.js';

const HOW = {
  search: ['Google Search', 'What people type when Google shows us, and which pages they press.', 'search', 'In Google Cloud, switch on the Search Console API and make a service account. In Search Console, add its address as a user who can only read.'],
  analytics: ['Google Analytics', 'Visitors who pressed Allow: how they came, where they landed, and who is here now.', 'analytics', 'With the same service account: switch on the Analytics Data API, and add its address to the Analytics property as a viewer.'],
  events: ['PostHog', 'What is done on the site and in the app, by the names of our own events.', 'target', 'In PostHog, make a personal API key with one right: query, read.'],
};
const RUN = { search: 'scripts/set-insights-keys.sh google <file> <property>', analytics: 'scripts/set-insights-keys.sh google <file> <property>', events: 'scripts/set-insights-keys.sh posthog <project>' };
const path = (url) => { try { return new URL(url).pathname; } catch { return url; } };
/** Search Console names countries with three letters. */
const LAND = { ind: 'IN', usa: 'US', gbr: 'GB', can: 'CA', aus: 'AU', deu: 'DE', fra: 'FR', nld: 'NL', sgp: 'SG', are: 'AE', pak: 'PK', bgd: 'BD', lka: 'LK', npl: 'NP', idn: 'ID', phl: 'PH', bra: 'BR', esp: 'ES', ita: 'IT', pol: 'PL', irl: 'IE', nga: 'NG', zaf: 'ZA', ken: 'KE', jpn: 'JP', kor: 'KR', mex: 'MX', tur: 'TR', vnm: 'VN', mys: 'MY', swe: 'SE', che: 'CH', prt: 'PT', isr: 'IL', sau: 'SA', egy: 'EG' };

// a tool that is not there: what it would show and how to switch it on, or what went wrong
function missing(id, s, d) {
  const [name, what, ic, how] = HOW[id];
  if (s.state === 'failed') return panel({ title: name, text: 'This one did not answer. The others are not affected.', icon: 'warn' }, h('p', null, s.why), d.reader && id !== 'events' && facts([['The reader to add', d.reader]]));
  return panel({ title: name, text: what, icon: ic }, h('p', { class: 'muted' }, how), h('p', null, 'Then run ', h('code', null, RUN[id]), '. The steps are in ', h('code', null, 'docs/insights.md'), '.'));
}

function searchPart(s) {
  const t = s.total, b = s.before, near = s.chances.filter((c) => c.kind === 'near'), quiet = s.chances.filter((c) => c.kind === 'quiet');
  const table = (rows, label, show) => dataTable({ id: 'ins-' + label, noun: label === 'Page' ? 'pages' : 'searches', rows, limit: 10, search: (x) => x.id, searchLabel: label === 'Page' ? 'Search pages' : 'Search words', none: ['Nothing yet.', 'Google needs a few days of visits before it tells.'],
    columns: [{ label, fixed: true, cell: (x) => h('span', { class: 'cut', title: x.id }, show(x.id)), sort: (x) => x.id }, { label: 'Pressed', cls: 'num', cell: (x) => num(x.clicks), sort: (x) => x.clicks }, { label: 'Seen', cls: 'num', cell: (x) => num(x.impressions), sort: (x) => x.impressions },
      { label: 'Of 100', cls: 'num', cell: (x) => String(x.ctr), sort: (x) => x.ctr }, { label: 'Place', cls: 'num', cell: (x) => String(x.position), sort: (x) => x.position }] });
  return [
    section('Google Search', 'Google tells these numbers two or three days late, so the last days grow.'),
    stats([stat({ value: num(t.clicks), label: 'Came from a search', icon: 'visit', move: delta(t.clicks, b.clicks), line: s.days.map((x) => x.clicks) }), stat({ value: num(t.impressions), label: 'Seen in a search', icon: 'eye', move: delta(t.impressions, b.impressions), line: s.days.map((x) => x.impressions) }),
      stat({ value: t.ctr + '%', label: 'Pressed when seen', icon: 'target', move: delta(t.ctr, b.ctr) }), stat({ value: t.position ? String(t.position) : 'none', label: 'Usual place', icon: 'ruler', move: delta(t.position, b.position || null, 'down'), hint: '1 is the first' })]),
    row(panel({ title: 'Came from a search, day by day', icon: 'search' }, lines(s.days, [['clicks', 'Pressed']], { tall: true })), panel({ title: 'Worth a little work', text: 'Fixed rules over the numbers, not a guess', icon: 'sparkle' }, s.chances.length ? h('ul', { class: 'ins-todo' },
      near.map((c) => h('li', null, icon('up', 15), h('span', null, h('b', null, c.id), ` stands at place ${c.position}, seen ${num(c.impressions)} times. A page that answers it would move it up.`))),
      quiet.map((c) => h('li', null, icon('eye', 15), h('span', null, h('b', null, path(c.id)), ` is seen ${num(c.impressions)} times and hardly pressed (${c.ctr} of 100). Its title and description could say more.`)))) : h('p', { class: 'muted' }, 'Nothing stands out yet. This fills as Google shows us more often.'))),
    card('What they search for, and what they find', tabs([['Searches', () => table(s.queries, 'Search', (x) => x)], ['Pages', () => table(s.pages, 'Page', path)], ['Countries', () => world(s.countries.map((c) => [LAND[c.id] || c.id.toUpperCase(), c.clicks || c.impressions]), { limit: 10 })], ['Devices', () => bars(s.devices.map((x) => [x.id.toLowerCase(), x.clicks]))]], 'Google Search')),
  ];
}
function analyticsPart(a) {
  const t = a.total, b = a.before, list = (x, name) => bars(x.map((r) => [name(r.id), r.n]));
  return [
    section('Google Analytics', 'Only visitors who pressed Allow, so it is less than our own count of every visit.'),
    stats([a.now !== null && stat({ value: num(a.now), label: 'Here in the last 30 minutes', icon: 'visit' }), stat({ value: num(t.people), label: 'People', icon: 'users', move: delta(t.people, b.people), line: a.days.map((x) => x.people) }), stat({ value: num(t.visits), label: 'Visits', icon: 'route', move: delta(t.visits, b.visits), line: a.days.map((x) => x.visits) }),
      stat({ value: t.engaged + '%', label: 'Stayed or went on', icon: 'heart', move: delta(t.engaged, b.engaged || null) })]),
    h('div', { class: 'pp-three' }, card('How they came', list(a.channels, (x) => x)), card('Where from', list(a.sources, (x) => (x === '(direct)' ? 'typed or not known' : x))), card('First page', list(a.landings, (x) => x || '/'))),
  ];
}
function eventsPart(e) {
  return [
    section('PostHog', 'Names of events and how often. Never what somebody wrote.'),
    row(panel({ title: 'People who did something, day by day', icon: 'person' }, lines(e.days, [['people', 'People']], { tall: true })), panel({ title: 'What was done most', icon: 'target' }, bars(e.events.slice(0, 12).map((x) => [x.id.replace(/^\$/, '').replace(/_/g, ' '), x.n, { note: `${num(x.people)} ${x.people === 1 ? 'person' : 'people'}` }])))),
  ];
}
// from the first look in Google to the app being opened: three sources in one line
function way(d, f) {
  const s = d.search.state === 'on' ? [{ name: 'Seen in a Google search', n: d.search.total.impressions, note: 'as Google tells it' }, { name: 'Pressed there', n: d.search.total.clicks, share: d.search.total.impressions ? d.search.total.clicks / d.search.total.impressions : null }] : [];
  return funnel({ steps: [...s, ...f.steps.map((x, i) => (i || !s.length ? x : { ...x, name: 'Visited the site', note: 'from anywhere' }))] });
}

async function draw() {
  const n = range.get(), d = await api('insights?days=' + n), box = h('div', { class: 'stack-y' });
  const show = (d) => fill(box,
    panel({ title: 'The whole way', text: `The last ${n} days, from Google to the app`, icon: 'filter' }, later(() => api('signals-funnel?days=' + n), (f) => way(d, f), 'Counting the steps')),
    ...[['search', searchPart], ['analytics', analyticsPart], ['events', eventsPart]].flatMap(([id, part]) => (d[id].state === 'on' ? part(d[id]) : [missing(id, d[id], d)])));
  const asked = h('span', { class: 'muted' }, 'Asked ' + ago(d.at));
  actions(asked, button('Ask again', 'quiet', async () => { try { forget(); const next = await api(`insights?days=${n}&fresh=1`); show(next); fill(asked, 'Asked ' + ago(next.at)); } catch (e) { fail(e); } }, 'refresh'), rangePick(() => open('insights')));
  show(d);
  return [box];
}
export default { id: 'insights', title: 'Insights', lede: 'How people find us, what they do, and what the tools we use know about it.', load: draw };
