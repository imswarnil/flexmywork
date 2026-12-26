// Usage, App usage, Money, Tools and the Activity log: what the product uses, how the app is used, what it costs,
// what is connected, and what was done in this console.
import { h, num, money, when, size, card, tile, pill, bars, days, meter, link, section, rangePick, range, empty, seg, dataTable, icon } from '../ui.js';
import { api } from '../api.js';
import { paint, actions } from '../shell.js';

// a page whose numbers follow the chosen days: read again when another choice is pressed
const byDays = (path, draw) => async () => {
  const show = async (n) => { try { paint(draw(await api(`${path}?days=${n}`), n)); } catch (e) { if (e.message !== 'signed out') paint([h('p', { class: 'alert', role: 'alert' }, e.message)]); } };
  actions(rangePick(show));
  const n = range.get();
  return draw(await api(`${path}?days=${n}`), n);
};
const sumOf = (list) => (list || []).reduce((a, x) => a + (x.n || 0), 0);
const NAMES = { 'flexmywork-subscribe': "The site's API", 'flexmywork-admin-api': "This console's API", 'flexmywork-app-api': "The app's API" };

export const usage = { id: 'usage', title: 'Usage', icon: 'usage', key: 'h', lede: 'How much of each service was used.', load: byDays('usage', (d, n) => [
  h('div', { class: 'grid' }, tile(d.site ? num(d.site.requests) : '-', `Requests to the site, ${n} days`, 'globe'), tile(d.site ? size(d.site.bytes) : '-', 'Sent to visitors'),
    tile(d.functions ? num(d.functions.reduce((a, f) => a + f.calls, 0)) : '-', 'API calls'), tile(d.email ? num(d.email.sent) : '-', 'Emails, last 24 hours', 'send'), tile(d.accounts == null ? '-' : num(d.accounts), 'Accounts', 'users'), tile(d.gifs == null ? '-' : num(d.gifs), 'GIF searches today')),
  section('Day by day', 'One chart for each number, each with its own scale.'),
  h('div', { class: 'two' },
    card(`Requests to the site per day, last ${n} days`, d.site ? days(d.site.perDay, 'n', 'requests') : h('p', { class: 'muted' }, 'Not available.')),
    ...(d.functions || []).map((f) => card([h('span', null, `${NAMES[f.name] || f.name}: calls per day`), f.errors ? pill('off', `${num(f.errors)} failed`) : pill('on', 'None failed')], days(f.perDay, 'n', 'calls', true), h('p', { class: 'muted mt' }, f.name)))),
  section('Stored and allowed', 'What is kept, and how much email we may send.'),
  h('div', { class: 'two' },
    card('Stored data', d.tables ? bars(d.tables.map((t) => [t.name, t.rows])) : h('p', { class: 'muted' }, 'Not available.'), d.tables && h('p', { class: 'muted mt' }, 'Rows per table. ' + d.tables.map((t) => `${t.name}: ${size(t.bytes)}`).join(', ') + '. AWS refreshes these about every six hours.')),
    card('Email allowance', d.email ? [meter(d.email.sent / Math.max(1, d.email.max) * 100), h('p', { class: 'muted' }, `${num(d.email.sent)} of ${num(d.email.max)} emails in the last 24 hours.`)] : h('p', { class: 'muted' }, 'Not available.'))),
  h('p', { class: 'muted' }, 'Whether each function is answering, and how fast, is on the Overview under System health.'),
]) };

// App usage: sign-ins, people active and which parts of the app are used. Numbers per day, never a person.
// A route the app API counts gets plain words here; one that is not listed shows under its own name.
const FEATURES = { entries: 'Reading the work log', entry: 'Writing a log entry', 'entry-remove': 'Deleting a log entry', search: 'Searching the log', ask: 'Asking the log a question', link: 'Fetching a page from a link', gifs: 'Searching for a GIF',
  resume: 'Reading a resume file', companies: 'Companies', projects: 'Projects', skills: 'Skills', mcp: 'Claude connector', profile: 'Profile', account: 'Account settings', speak: 'Speaking an entry', voice: 'Speaking an entry', export: 'Exporting the log', upload: 'Uploading a file', documents: 'Documents', goals: 'Goals', tags: 'Tags' };
const feature = (route) => { const key = String(route).toLowerCase().replace(/^(get|post|put|delete)[ :/]+/, '').replace(/^\/+|\/+$/g, ''); return FEATURES[key] || FEATURES[key.replace(/s$/, '')] || route; };

export const appUsage = { id: 'app-usage', title: 'App usage', icon: 'app', lede: 'How much the app is used, day by day. Numbers only: nothing here is about any one person.', load: byDays('app-usage', (d, n) => {
  const top = (list) => Math.max(0, ...(list || []).map((x) => x.n || 0));
  const what = card('What is counted', h('p', { class: 'muted' }, 'How many sign-ins to the app succeeded each day, how many people were active each day, and how many times each part of the app was called. Not who they were, and not what they wrote: the app keeps no such record for us to read. The sign-in numbers come from the sign-in service and can be a few hours behind.'));
  const any = sumOf(d.signins) + sumOf(d.active) + (d.features || []).reduce((a, f) => a + sumOf(f.perDay), 0);
  if (!any) return [empty('No data yet.', d.signins || d.active ? `Nobody has signed in to the app or used it in the last ${n} days. The numbers show here as soon as someone does.` : 'The numbers could not be read. They show here once the app has been used and this console is allowed to read them.'), what];
  const off = () => h('p', { class: 'muted' }, 'Not available.');
  const used = (d.features || []).map((f) => [feature(f.route), sumOf(f.perDay)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const calls = used.reduce((a, x) => a + x[1], 0);
  return [
    h('div', { class: 'grid' }, tile(d.active ? num(top(d.active)) : '-', 'Most people active in one day', 'users'), tile(d.signins ? num(sumOf(d.signins)) : '-', `Sign-ins, ${n} days`, 'accounts'), tile(d.features ? num(calls) : '-', 'Calls to the app', 'usage'), tile(d.features ? num(used.length) : '-', 'Parts of the app used', 'app')),
    h('div', { class: 'two' },
      card(`People active per day, last ${n} days`, d.active ? [days(d.active, 'n', 'people active'), h('p', { class: 'muted mt' }, 'One person counts once a day, however much they do. So the days cannot be added up into people.')] : off()),
      card(`Sign-ins per day, last ${n} days`, d.signins ? days(d.signins, 'n', 'sign-ins', true) : off())),
    card(`What people use, most used first, last ${n} days`, d.features ? (used.length ? [bars(used, (v) => `${num(v)} · ${calls ? Math.round(v / calls * 100) : 0}%`), h('p', { class: 'muted mt' }, 'Calls to each part of the app, and its share of all calls.')] : h('p', { class: 'muted' }, 'Nothing was used in these days.')) : off()),
    what];
}) };

// Money: this month beside last month, service by service, against the budget.
export const costs = { id: 'money', title: 'Money', icon: 'money', key: 'y', lede: 'What AWS costs: this month beside last month, by service, against the budget.', load: async () => {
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
  const big = card('This month against the budget',
    limit ? gauge() : h('p', { class: 'muted' }, 'No budget found.'),
    limit ? h('p', { class: 'key' }, h('span', null, h('i', { class: 'k-used' }), `Used so far ${money(d.used, cur)} (${share.toFixed(1)}%)`), d.forecast != null && h('span', null, h('i', { class: 'k-exp' }), `Expected by month end ${money(d.forecast, cur)}` + (expect != null ? ` (${expect.toFixed(0)}%)` : ''))) : null,
    h('p', { class: 'muted mt' }, (d.dayOfMonth ? `Day ${d.dayOfMonth} of ${d.daysInMonth}. ` : '') + (limit ? `${money(Math.max(0, limit - (d.used || 0)), cur)} of the budget is left. ` : '') + `Read from AWS ${when(d.asOf)} and kept for 12 hours, because each look at the bill costs a cent. AWS itself is about a day behind.`));
  big.classList.add('full');
  return [
    h('div', { class: 'grid' }, tile(money(d.used, cur), 'Used this month'), tile(money(d.credits, cur), 'Covered by credits'), tile(money(d.toPay, cur), 'To pay'), tile(money(d.forecast, cur), 'Expected by month end'), tile(last ? money(last.used, cur) : 'not known', 'All of last month'), tile(d.budget ? money(limit, cur) : 'not set', 'Monthly budget')),
    h('div', { class: 'bento' }, big,
      (() => { const c = card('By service: this month so far, beside all of last month',
        names.length ? h('div', { class: 'tbl-in' }, h('table', { class: 'plain cost' }, h('thead', null, h('tr', null, h('th', null, 'Service'), h('th', { class: 'num' }, d.month || 'This month'), h('th', { class: 'num' }, last?.month || 'Last month'), h('th', { 'aria-hidden': 'true' }, ''))),
          h('tbody', null, names.map((s) => h('tr', null, h('td', null, s), h('td', { class: 'num' }, now[s] ? money(now[s], cur) : h('span', { class: 'muted' }, 'none')), h('td', { class: 'num' }, last ? (was[s] ? money(was[s], cur) : h('span', { class: 'muted' }, 'none')) : ''), h('td', { class: 'pair', 'aria-hidden': 'true' }, bar(now[s], 'now'), bar(was[s], 'was')))),
            h('tr', { class: 'sum' }, h('td', null, 'All services'), h('td', { class: 'num' }, money(d.used, cur)), h('td', { class: 'num' }, last ? money(last.used, cur) : ''), h('td'))))) : h('p', { class: 'muted' }, 'Not available.'),
        h('p', { class: 'key mt' }, h('span', null, h('i', { class: 'k-used' }), 'This month so far'), h('span', null, h('i', { class: 'k-was' }), 'All of last month')),
        h('p', { class: 'muted' }, 'Before credits. This month is not over, so it is expected to be smaller than a whole month.' + (last ? '' : ' Last month could not be read just now.'))); c.classList.add('wide'); return c; })(),
      h('div', { class: 'stack-y' }, card('Credits', h('p', null, d.credits == null ? 'Not known.' : `${money(d.credits, cur)} of this month is covered by credits, so ${money(d.toPay, cur)} is left to pay.`), h('p', { class: 'muted mt' }, 'These are the figures AWS gives for the bill. How much of each free allowance is used is not read here, so it is not shown.')),
      card('Money coming in', h('p', { class: 'muted' }, 'Nothing is sold yet. When payments open (Dodo Payments), income appears here beside the spending.')))),
  ];
} };

// The activity log: what was done in this console, newest first. Read only.
const KIND = { email: ['Email', 'email'], message: ['Messages', 'messages'], guestbook: ['Guestbook', 'guestbook'], user: ['Users', 'users'], newsletter: ['Newsletter', 'newsletter'], template: ['Templates', 'templates'], roadmap: ['Roadmap and changelog', 'roadmap'], picture: ['Pictures', 'pictures'], post: ['Blog', 'blog'], site: ['Site', 'globe'], support: ['Support', 'support'], account: ['Accounts', 'accounts'] };
export const activityLog = { id: 'activity', title: 'Activity log', icon: 'activity', key: 'l', lede: 'What was done in this console, and when. It cannot be changed from here.', load: async () => {
  const d = await api('activity'), items = d.items || [];
  if (!items.length) return [empty('Nothing has been done yet.', 'Each change made in the console gets one line here: what kind of thing it was, and when.'), about(d)];
  const kinds = [...new Set(items.map((x) => x.kind))];
  return [
    dataTable({ rows: items, noun: 'lines', limit: 100, search: (x) => x.action + ' ' + (KIND[x.kind] || [x.kind])[0], searchLabel: 'Search what was done',
      filters: [{ kind: 'pick', label: 'Where', options: [['', 'Everywhere'], ...kinds.map((k) => [k, (KIND[k] || [k])[0]])], test: (x, v) => x.kind === v },
        { kind: 'seg', label: 'When', options: [['', 'All'], ['1', 'Today'], ['7', '7 days'], ['30', '30 days']], test: (x, v) => Date.now() - new Date(x.at).getTime() < Number(v) * 86400000 }],
      columns: [
        { label: 'When', cls: 'nw', sort: (x) => x.at, cell: (x) => when(x.at) },
        { label: 'What was done', sort: (x) => x.action, cell: (x) => h('span', { class: 'act' }, icon((KIND[x.kind] || ['', 'activity'])[1], 15), x.action) },
        { label: 'How many', cls: 'num', sort: (x) => x.n || 0, cell: (x) => (x.n == null ? '' : num(x.n)) },
        { label: 'Where', sort: (x) => x.kind, cell: (x) => (KIND[x.kind] || [x.kind])[0] },
        { label: 'By', cell: () => h('span', { class: 'muted' }, 'You') },
      ] }),
    d.more && h('p', { class: 'muted' }, 'Only the newest lines are shown.'),
    about(d)];
} };
const about = (d) => card('What is written down', h('p', { class: 'muted' }, `One line for each change that worked: what was done, which part of the console it was in, when, and sometimes how many. Never an address, a name, a subject or any words that were written. A draft that saves itself as you type gets one line every ten minutes, not one for each save. Lines are kept for ${d.keptDays || 180} days.`));

const CONNECTED = [
  ['PostHog', 'on', 'Runs on the live site for every visitor, without cookies until they press Allow. Events: waitlist_signup, wall_note, game_score, contact_sent, idea_sent, roadmap_vote, analytics_choice.', 'https://us.posthog.com/project/645720'],
  ['Google Analytics', 'on', 'Property G-F728YY46JH. Loads only after a visitor presses Allow. Linked to Search Console.', 'https://analytics.google.com/'],
  ['Google Search Console', 'on', 'The whole domain is verified and the sitemap is submitted.', 'https://search.google.com/search-console?resource_id=sc-domain%3Aflexmywork.com'],
  ['Sign-in', 'on', 'Password and a code by email. Sign-up is closed. Sign in with Google is not connected yet.', 'https://ap-south-1.console.aws.amazon.com/cognito/v2/idp/user-pools?region=ap-south-1'],
  ['Payments', 'off', 'Dodo Payments: the product details are a draft, waiting for you to review and submit.', 'https://app.dodopayments.com'],
];
const PLACES = [['AWS', 'Hosting, sign-in, email', 'https://ap-south-1.console.aws.amazon.com/console/home?region=ap-south-1'], ['AWS bill', 'The full bill and credits', 'https://us-east-1.console.aws.amazon.com/costmanagement/home'], ['GitHub', 'Code and deploys', 'https://github.com/imswarnil/flexmywork'],
  ['Live site', 'flexmywork.com', 'https://flexmywork.com'], ['Staging site', 'The next version', 'https://staging.flexmywork.com'], ['Roadmap', 'Cards and votes', 'https://flexmywork.com/roadmap']];

export const tools = { id: 'tools', title: 'Tools', icon: 'tools', lede: 'What is connected to the site, and where each one opens.', load: async () => [
  card('Connected services', h('div', { class: 'rows' }, CONNECTED.map(([name, state, text, href]) => h('div', { class: 'row' }, h('div', null, h('h3', null, name, pill(state, state === 'on' ? 'Connected' : 'Not yet')), h('p', null, text)), link('Open', href)))),
    h('p', { class: 'muted after' }, 'The scripts for the first two live in one file, apps/web/src/lib/analytics.ts, and run on the live site only, never on staging.')),
  section('Places', 'Where the rest of the product lives.'),
  h('div', { class: 'grid' }, PLACES.map(([name, text, href]) => h('a', { class: 'tool', href, rel: 'noopener', target: '_blank' }, h('b', null, name), h('small', null, text)))),
] };
