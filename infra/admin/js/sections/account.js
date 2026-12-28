// Usage, App usage, Money, Tools and the Activity log: what the product uses, how the app is used, what it costs,
// what is connected, and what was done in this console.
import { h, num, money, when, ago, size, panel, stats, stat, pill, bars, days, meter, link, section, rangePick, range, empty, dataTable, icon } from '../ui.js';
import { api } from '../api.js';
import { paint, actions, open } from '../shell.js';

// a page whose numbers follow the chosen days: read again when another choice is pressed
const byDays = (path, draw) => async () => {
  const show = async (n) => { try { paint(draw(await api(`${path}?days=${n}`), n)); } catch (e) { if (e.message !== 'signed out') paint([h('p', { class: 'alert', role: 'alert' }, e.message)]); } };
  actions(rangePick(show));
  const n = range.get();
  return draw(await api(`${path}?days=${n}`), n);
};
const sumOf = (list) => (list || []).reduce((a, x) => a + (x.n || 0), 0);
const NAMES = { 'flexmywork-subscribe': "The site's API", 'flexmywork-admin-api': "This console's API", 'flexmywork-app-api': "The app's API", 'flexmywork-app-connector': 'The Claude connector', 'flexmywork-billing': 'Payments' };

const missing = (what = 'Not available just now.') => h('p', { class: 'muted' }, what);
export const usage = { lede: 'How much of each service was used.', load: byDays('usage', (d, n) => {
  const calls = d.functions?.reduce((a, f) => a + f.calls, 0), bad = d.functions?.reduce((a, f) => a + (f.errors || 0), 0);
  return [
    stats([stat({ value: d.site ? num(d.site.requests) : '-', label: 'Requests to the site', icon: 'globe', line: (d.site?.perDay || []).map((x) => x.n) }), stat({ value: d.site ? size(d.site.bytes) : '-', label: 'Sent to visitors', icon: 'cloud' }), stat({ value: d.functions ? num(calls) : '-', label: 'API calls', icon: 'usage', hint: d.functions ? (bad ? `${num(bad)} failed` : 'none failed') : '' }),
      stat({ value: d.email ? num(d.email.sent) : '-', label: 'Emails, last 24 hours', icon: 'send' }), stat({ value: d.accounts == null ? '-' : num(d.accounts), label: 'Accounts', icon: 'users', go: () => open('users') }), stat({ value: d.gifs == null ? '-' : num(d.gifs), label: 'GIF searches today', icon: 'picture' })]),
    panel({ title: 'Requests to the site', text: `Each day, last ${n} days`, icon: 'globe' }, d.site ? days(d.site.perDay, 'n', 'requests') : missing()),
    section('The parts behind the pages', 'Calls to each one per day, each with its own scale.'),
    h('div', { class: 'two' }, (d.functions || []).map((f) => panel({ title: NAMES[f.name] || f.name, text: `${num(f.calls)} calls`, icon: 'server', actions: f.errors ? pill('off', `${num(f.errors)} failed`) : pill('on', 'None failed') }, days(f.perDay, 'n', 'calls', true)))),
    section('Kept and allowed'),
    h('div', { class: 'two' }, panel({ title: 'Rows kept', text: 'In each table. Read about every six hours.', icon: 'database' }, d.tables ? bars(d.tables.map((t) => [`${t.name.replace('flexmywork-', '')}, ${size(t.bytes)}`, t.rows])) : missing()),
      panel({ title: 'Email allowance', text: 'The last 24 hours', icon: 'mail' }, d.email ? [meter(d.email.sent / Math.max(1, d.email.max) * 100), h('p', { class: 'muted' }, `${num(d.email.sent)} of ${num(d.email.max)} emails used.`)] : missing()))];
}) };

// App usage: sign-ins, people active and which parts of the app are used. Numbers per day, never a person.
// A route the app API counts gets plain words here; one that is not listed shows under its own name.
const FEATURES = { entries: 'Reading the work log', entry: 'Writing a log entry', 'entry-remove': 'Deleting a log entry', search: 'Searching the log', ask: 'Asking the log a question', link: 'Fetching a page from a link', gifs: 'Searching for a GIF',
  resume: 'Reading a resume file', companies: 'Companies', projects: 'Projects', skills: 'Skills', mcp: 'Claude connector', profile: 'Profile', account: 'Account settings', speak: 'Speaking an entry', voice: 'Speaking an entry', export: 'Exporting the log', upload: 'Uploading a file', documents: 'Documents', goals: 'Goals', tags: 'Tags' };
const feature = (route) => { const key = String(route).toLowerCase().replace(/^(get|post|put|delete)[ :/]+/, '').replace(/^\/+|\/+$/g, ''); return FEATURES[key] || FEATURES[key.replace(/s$/, '')] || route; };

const STEP = { entry: 'Wrote a first entry', again: 'Came back and wrote on another day', 'resume-in': 'Brought in a resume', resume: 'Made a resume', job: 'Saved a job', website: 'Published their page' };
export const appUsage = { lede: 'How much the app is used, day by day. Numbers only: nothing here is about any one person.', load: byDays('app-usage', (d, n) => {
  const top = (list) => Math.max(0, ...(list || []).map((x) => x.n || 0));
  const what = panel({ title: 'What is counted', icon: 'shield' }, h('p', { class: 'muted' }, 'How many sign-ins to the app succeeded each day, how many people were active each day, and how many times each part of the app was called. Not who they were, and not what they wrote: the app keeps no such record for us to read. The sign-in numbers come from the sign-in service and can be a few hours behind.'));
  const any = sumOf(d.signins) + sumOf(d.active) + (d.features || []).reduce((a, f) => a + sumOf(f.perDay), 0);
  if (!any) return [empty('No data yet.', d.signins || d.active ? `Nobody has signed in to the app or used it in the last ${n} days. The numbers show here as soon as someone does.` : 'The numbers could not be read. They show here once the app has been used and this console is allowed to read them.'), what];
  const off = () => missing();
  const used = (d.features || []).map((f) => [feature(f.route), sumOf(f.perDay)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const calls = used.reduce((a, x) => a + x[1], 0);
  return [
    stats([stat({ value: d.active ? num(top(d.active)) : '-', label: 'Most people active in one day', icon: 'users', line: (d.active || []).map((x) => x.n) }), stat({ value: d.signins ? num(sumOf(d.signins)) : '-', label: `Sign-ins, ${n} days`, icon: 'lock', line: (d.signins || []).map((x) => x.n) }), stat({ value: d.features ? num(calls) : '-', label: 'Calls to the app', icon: 'usage' }), stat({ value: d.features ? num(used.length) : '-', label: 'Parts of the app used', icon: 'app' })]),
    h('div', { class: 'two' }, panel({ title: 'People active', text: 'Each day. One person counts once a day.', icon: 'users' }, d.active ? days(d.active, 'n', 'people active', false, num, false) : off()), panel({ title: 'Sign-ins', text: 'Each day', icon: 'lock' }, d.signins ? days(d.signins, 'n', 'sign-ins', true) : off())),
    panel({ title: 'First steps', text: `How many people did each of these for the first time, ${n} days. Each counts once in a person's life`, icon: 'flag' }, d.steps ? (d.steps.some((x) => x.n) ? [bars(d.steps.map((x) => [STEP[x.step] || x.step, x.n]), (v) => num(v)), h('p', { class: 'muted small' }, 'The step to watch is the second one. If many write once and few come back, the first day needs work, not the marketing.')] : missing('Nobody has taken a first step in these days yet. Counting began on 28 December 2026.')) : off()),
    panel({ title: 'What people use', text: 'Calls to each part of the app, and its share of all calls', icon: 'app' }, d.features ? (used.length ? bars(used, (v) => `${num(v)} · ${calls ? Math.round(v / calls * 100) : 0}%`) : missing('Nothing was used in these days.')) : off()), what];
}) };

// Money: this month beside last month, service by service, against the budget.
export const costs = { lede: 'What it costs to run: this month beside last month, against the budget.', load: async () => {
  const d = await api('costs');
  const cur = d.budget?.currency || 'USD', limit = d.budget?.limit || 0, share = limit && d.used != null ? d.used / limit * 100 : 0, expect = limit && d.forecast != null ? d.forecast / limit * 100 : null;
  const last = d.last, was = Object.fromEntries((last?.byService || []).map((s) => [s.service, s.cost])), now = Object.fromEntries((d.byService || []).map((s) => [s.service, s.cost]));
  const names = [...new Set([...(d.byService || []).map((s) => s.service), ...(last?.byService || []).map((s) => s.service)])].sort((a, b) => (now[b] || 0) - (now[a] || 0) || (was[b] || 0) - (was[a] || 0));
  const top = Math.max(0.01, ...names.map((s) => Math.max(now[s] || 0, was[s] || 0)));
  const bar = (v, cls) => { const i = h('i', { class: cls }); i.style.width = (v || 0) / top * 100 + '%'; return i; };
  // the budget as a line: what is used, what is expected by the end of the month, and where the limit is
  const gauge = () => { const scale = Math.max(limit, d.forecast || 0, d.used || 0) * 1.05 || 1, at = (v) => Math.min(100, v / scale * 100) + '%';
    const used = h('i', { class: 'used' + (share > 80 ? ' high' : '') }), exp = h('i', { class: 'exp' }), mark = h('b', { class: 'limit' }, h('span', null, `Budget ${money(limit, cur)}`));
    used.style.width = at(d.used || 0); exp.style.width = at(d.forecast || d.used || 0); mark.style.left = at(limit);
    return h('div', { class: 'gauge', role: 'img', 'aria-label': `${money(d.used, cur)} used of a budget of ${money(limit, cur)}` + (d.forecast != null ? `, ${money(d.forecast, cur)} expected by the end of the month` : '') }, exp, used, mark); };
  const monthOf = (m, other) => (/^\d{4}-\d{2}$/.test(m || '') ? new Date(m + '-15').toLocaleDateString('en-GB', { month: 'long' }) : m || other);
  const no = (v) => (v ? money(v, cur) : h('span', { class: 'muted' }, 'none'));
  return [
    stats([stat({ value: money(d.used, cur), label: 'Used this month', icon: 'money', hint: d.dayOfMonth ? `day ${d.dayOfMonth} of ${d.daysInMonth}` : '' }), stat({ value: money(d.toPay, cur), label: 'To pay', icon: 'card', hint: d.credits ? `${money(d.credits, cur)} covered by credits` : '' }), stat({ value: money(d.forecast, cur), label: 'Expected by month end', icon: 'analytics' }), stat({ value: last ? money(last.used, cur) : 'Not known', label: 'All of last month', icon: 'history' })]),
    panel({ title: 'Against the budget', text: limit ? `${money(Math.max(0, limit - (d.used || 0)), cur)} of ${money(limit, cur)} is left this month` : 'No budget found', icon: 'money' }, limit ? [gauge(), h('p', { class: 'key' }, h('span', null, h('i', { class: 'k-used' }), `Used so far ${money(d.used, cur)} (${share.toFixed(1)}%)`), d.forecast != null && h('span', null, h('i', { class: 'k-exp' }), `Expected by month end ${money(d.forecast, cur)}` + (expect != null ? ` (${expect.toFixed(0)}%)` : '')))] : null,
      h('p', { class: 'muted small' }, `Read ${when(d.asOf)} and kept for 12 hours, because each look at the bill costs a cent. The bill itself is about a day behind.`)),
    panel({ title: 'By service', text: 'Before credits. This month is not over, so it is smaller than a whole month.', icon: 'server' }, names.length ? h('div', { class: 'tbl-in' }, h('table', { class: 'plain cost' }, h('thead', null, h('tr', null, h('th', null, 'Service'), h('th', { class: 'num' }, monthOf(d.month, 'This month')), h('th', { class: 'num' }, monthOf(last?.month, 'Last month')), h('th', { 'aria-hidden': 'true' }, ''))),
      h('tbody', null, names.map((s) => h('tr', null, h('td', null, s), h('td', { class: 'num' }, no(now[s])), h('td', { class: 'num' }, last ? no(was[s]) : ''), h('td', { class: 'pair', 'aria-hidden': 'true' }, bar(now[s], 'now'), bar(was[s], 'was')))), h('tr', { class: 'sum' }, h('td', null, 'All services'), h('td', { class: 'num' }, money(d.used, cur)), h('td', { class: 'num' }, last ? money(last.used, cur) : ''), h('td'))))) : missing(),
      h('p', { class: 'key' }, h('span', null, h('i', { class: 'k-used' }), 'This month so far'), h('span', null, h('i', { class: 'k-was' }), 'All of last month'))),
    panel({ title: 'Money coming in', icon: 'card' }, h('p', { class: 'muted' }, 'Nothing is sold yet. When payments open, income shows here beside the spending.'))];
} };

// The activity log: what was done in this console, newest first. Read only.
const KIND = { email: ['Email settings', 'email'], message: ['Messages', 'mail'], case: ['Cases', 'cases'], guestbook: ['Guestbook', 'guestbook'], user: ['Users', 'users'], newsletter: ['Newsletter', 'newsletter'], template: ['Templates', 'templates'], component: ['Saved blocks', 'component'], journey: ['Journeys', 'journeys'], roadmap: ['Roadmap and changelog', 'roadmap'], picture: ['Library', 'library'], post: ['Blog', 'blog'], site: ['Site', 'globe'], support: ['Chat', 'chat'], account: ['Accounts', 'users'], lead: ['Outreach', 'outreach'], project: ['Projects', 'trophy'] };
export const activityLog = { lede: 'What was done in this console, and when. It cannot be changed from here.', load: async () => {
  const d = await api('activity'), items = d.items || [];
  if (!items.length) return [empty('Nothing has been done yet.', 'Each change made in the console gets one line here: what kind of thing it was, and when.'), about(d)];
  const kinds = [...new Set(items.map((x) => x.kind))];
  return [
    dataTable({ rows: items, noun: 'lines', limit: 100, search: (x) => x.action + ' ' + (KIND[x.kind] || [x.kind])[0], searchLabel: 'Search what was done',
      filters: [{ kind: 'pick', label: 'Where', options: [['', 'Everywhere'], ...kinds.map((k) => [k, (KIND[k] || [k])[0]])], test: (x, v) => x.kind === v },
        { kind: 'seg', label: 'When', options: [['', 'All'], ['1', 'Today'], ['7', '7 days'], ['30', '30 days']], test: (x, v) => Date.now() - new Date(x.at).getTime() < Number(v) * 86400000 }],
      columns: [
        { label: 'When', cls: 'nw', sort: (x) => x.at, cell: (x) => h('span', { title: when(x.at) }, ago(x.at)) },
        { label: 'What was done', sort: (x) => x.action, cell: (x) => h('span', { class: 'act' }, icon((KIND[x.kind] || ['', 'activity'])[1], 15), x.action) },
        { label: 'How many', cls: 'num', sort: (x) => x.n || 0, cell: (x) => (x.n == null ? '' : num(x.n)) },
        { label: 'Where', sort: (x) => x.kind, cell: (x) => (KIND[x.kind] || [x.kind])[0] },
        { label: 'By', cell: () => h('span', { class: 'muted' }, 'You') },
      ] }),
    d.more && h('p', { class: 'muted' }, 'Only the newest lines are shown.'),
    about(d)];
} };
const about = (d) => panel({ title: 'What is written down', icon: 'shield' }, h('p', { class: 'muted' }, `One line for each change that worked: what was done, which part of the console it was in, when, and sometimes how many. Never an address, a name, a subject or any words that were written. A draft that saves itself as you type gets one line every ten minutes, not one for each save. Lines are kept for ${d.keptDays || 180} days.`));

const CONNECTED = [
  ['PostHog', 'usage', 'on', 'Counts visits and presses on the live site, without cookies until the visitor allows them.', 'https://us.posthog.com/project/645720'],
  ['Google Analytics', 'analytics', 'on', 'Loads only after a visitor presses Allow. Linked to Search Console.', 'https://analytics.google.com/'],
  ['Google Search Console', 'search', 'on', 'How the site shows in searches. The whole domain is verified and the sitemap is in.', 'https://search.google.com/search-console?resource_id=sc-domain%3Aflexmywork.com'],
  ['Sign-in', 'lock', 'on', 'A password and a code by email. Sign-up is closed.', 'https://ap-south-1.console.aws.amazon.com/cognito/v2/idp/user-pools?region=ap-south-1'],
  ['Payments', 'card', 'off', 'Dodo Payments. The product details are a draft, waiting for you to review and submit.', 'https://app.dodopayments.com'],
];
const PLACES = [['Live site', 'flexmywork.com', 'https://flexmywork.com', 'globe'], ['The app', 'app.flexmywork.com', 'https://app.flexmywork.com', 'app'], ['Staging site', 'The next version', 'https://staging.flexmywork.com', 'flask'], ['Roadmap', 'Cards and votes', 'https://flexmywork.com/roadmap', 'roadmap'],
  ['AWS', 'Hosting, sign-in, email', 'https://ap-south-1.console.aws.amazon.com/console/home?region=ap-south-1', 'cloud'], ['AWS bill', 'The full bill and credits', 'https://us-east-1.console.aws.amazon.com/costmanagement/home', 'money'], ['GitHub', 'The code', 'https://github.com/imswarnil/flexmywork', 'github']];

export const tools = { lede: 'What is connected, and where each one opens.', load: async () => [
  section('Connected'), h('div', { class: 'tool-list' }, CONNECTED.map(([name, ic, state, text, href]) => h('article', { class: 'card tool' }, h('header', null, h('span', { class: 'panel-ic' }, icon(ic, 17)), h('b', null, name), pill(state === 'on' ? 'on' : 'plain', state === 'on' ? 'Connected' : 'Not yet')), h('p', null, text), h('div', null, link('Open', href))))),
  section('Places', 'Where the rest of the product lives.'), h('div', { class: 'tool-list' }, PLACES.map(([name, text, href, ic]) => h('a', { class: 'card place', href, rel: 'noopener', target: '_blank' }, h('span', { class: 'panel-ic' }, icon(ic, 17)), h('span', null, h('b', null, name), h('small', null, text)), icon('external', 15)))),
] };
