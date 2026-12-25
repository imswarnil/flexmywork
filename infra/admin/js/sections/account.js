// Usage, App usage, Money and Tools: what the product uses, how the app is used, what it costs, and what is connected.
import { h, num, money, when, size, card, tile, pill, bars, days, meter, link, section, ranged, last, empty } from '../ui.js';
import { api } from '../api.js';

export const usage = { id: 'usage', title: 'Usage', icon: 'usage', lede: 'How much of each service was used in the last 30 days.', load: async () => {
  const d = await api('usage');
  const sum = (list, n) => last(list, n).reduce((a, x) => a + (x.n || 0), 0);
  const charts = ranged((n) => h('div', { class: 'two' },
    card(`Requests to the site, last ${n} days`, d.site ? [days(last(d.site.perDay, n), 'n', 'requests'), h('p', { class: 'muted mt' }, `${num(sum(d.site.perDay, n))} requests.`)] : h('p', { class: 'muted' }, 'Not available.')),
    ...(d.functions || []).map((f) => card(`${f.name}: calls per day`, days(last(f.perDay, n), 'n', 'calls'), h('p', { class: 'muted mt' }, `${num(sum(f.perDay, n))} calls in these ${n} days. ${num(f.errors)} failed in 30 days.`)))));
  return [
    h('div', { class: 'grid' }, tile(d.site ? num(d.site.requests) : '-', 'Requests to the site', 'globe'), tile(d.site ? size(d.site.bytes) : '-', 'Sent to visitors'),
      tile(d.functions ? num(d.functions.reduce((a, f) => a + f.calls, 0)) : '-', 'API calls'), tile(d.email ? num(d.email.sent) : '-', 'Emails, last 24 hours', 'send'), tile(d.accounts == null ? '-' : num(d.accounts), 'Accounts', 'users'), tile(d.gifs == null ? '-' : num(d.gifs), 'GIF searches today')),
    section('Day by day', 'Choose how far back the charts look.', charts.toggle), charts.box,
    section('Stored and allowed', 'What is kept, and how much email we may send.'),
    h('div', { class: 'two' },
      card('Stored data', d.tables ? bars(d.tables.map((t) => [t.name, t.rows])) : h('p', { class: 'muted' }, 'Not available.'), d.tables && h('p', { class: 'muted mt' }, 'Rows per table. ' + d.tables.map((t) => `${t.name}: ${size(t.bytes)}`).join(', ') + '. AWS refreshes these about every six hours.')),
      card('Email allowance', d.email ? [meter(d.email.sent / Math.max(1, d.email.max) * 100), h('p', { class: 'muted' }, `${num(d.email.sent)} of ${num(d.email.max)} emails in the last 24 hours.`)] : h('p', { class: 'muted' }, 'Not available.'))),
  ];
} };

// App usage: sign-ins, people active and which parts of the app are used. Numbers per day, never a person.
// A route the app API counts gets plain words here; one that is not listed shows under its own name.
const FEATURES = { entries: 'Reading the work log', entry: 'Writing a log entry', 'entry-remove': 'Deleting a log entry', search: 'Searching the log', ask: 'Asking the log a question', link: 'Fetching a page from a link', gifs: 'Searching for a GIF',
  resume: 'Reading a resume file', companies: 'Companies', projects: 'Projects', skills: 'Skills', mcp: 'Claude connector', profile: 'Profile', account: 'Account settings', speak: 'Speaking an entry', voice: 'Speaking an entry', export: 'Exporting the log', upload: 'Uploading a file', documents: 'Documents', goals: 'Goals', tags: 'Tags' };
const feature = (route) => { const key = String(route).toLowerCase().replace(/^(get|post|put|delete)[ :/]+/, '').replace(/^\/+|\/+$/g, ''); return FEATURES[key] || FEATURES[key.replace(/s$/, '')] || route; };

export const appUsage = { id: 'app-usage', title: 'App usage', icon: 'app', lede: 'How much the app is used, day by day. Numbers only: nothing here is about any one person.', load: async () => {
  const d = await api('app-usage');
  const sum = (list, n) => last(list, n).reduce((a, x) => a + (x.n || 0), 0), top = (list, n) => Math.max(0, ...last(list, n).map((x) => x.n || 0));
  const what = card('What is counted', h('p', { class: 'muted' }, 'How many sign-ins to the app succeeded each day, how many people were active each day, and how many times each part of the app was called. Not who they were, and not what they wrote: the app keeps no such record for us to read. The sign-in numbers come from the sign-in service and can be a few hours behind.'));
  const any = sum(d.signins, 30) + sum(d.active, 30) + (d.features || []).reduce((a, f) => a + sum(f.perDay, 30), 0);
  if (!any) return [empty('No data yet.', d.signins || d.active ? 'Nobody has signed in to the app or used it in the last 30 days. The numbers show here as soon as someone does.' : 'The numbers could not be read. They show here once the app has been used and this console is allowed to read them.'), what];
  const off = h('p', { class: 'muted' }, 'Not available.');
  const charts = ranged((n) => {
    const used = (d.features || []).map((f) => [feature(f.route), sum(f.perDay, n)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
    const calls = used.reduce((a, x) => a + x[1], 0);
    return [
      h('div', { class: 'grid' }, tile(d.active ? num(top(d.active, n)) : '-', 'Most people active in one day', 'users'), tile(d.signins ? num(sum(d.signins, n)) : '-', 'Sign-ins', 'accounts'), tile(d.features ? num(calls) : '-', 'Calls to the app', 'usage'), tile(d.features ? num(used.length) : '-', 'Parts of the app used', 'app')),
      h('div', { class: 'two' },
        card(`People active per day, last ${n} days`, d.active ? [days(last(d.active, n), 'n', 'people active'), h('p', { class: 'muted mt' }, 'One person counts once a day, however much they do.')] : off.cloneNode(true)),
        card(`Sign-ins per day, last ${n} days`, d.signins ? [days(last(d.signins, n), 'n', 'sign-ins', true), h('p', { class: 'muted mt' }, `${num(sum(d.signins, n))} sign-ins to the app in these ${n} days.`)] : off.cloneNode(true))),
      card(`What people use, most used first, last ${n} days`, d.features ? (used.length ? [bars(used, (v) => `${num(v)} · ${calls ? Math.round(v / calls * 100) : 0}%`), h('p', { class: 'muted mt' }, 'Calls to each part of the app, and its share of all calls.')] : h('p', { class: 'muted' }, 'Nothing was used in these days.')) : off.cloneNode(true)),
    ];
  });
  return [section('Day by day', 'Choose how far back to look.', charts.toggle), charts.box, what];
} };

export const costs = { id: 'money', title: 'Money', icon: 'money', lede: 'This month on AWS: what was used, what the budget is, and which service costs most.', load: async () => {
  const d = await api('costs');
  const cur = d.budget?.currency || 'USD', limit = d.budget?.limit || 0, share = limit && d.used != null ? d.used / limit * 100 : 0;
  return [
    h('div', { class: 'grid' }, tile(money(d.used, cur), 'Used this month'), tile(money(d.credits, cur), 'Covered by credits'), tile(money(d.toPay, cur), 'To pay'), tile(money(d.forecast, cur), 'Expected by month end'), tile(d.budget ? money(limit, cur) : 'not set', 'Monthly budget')),
    h('div', { class: 'two' },
      card('Budget used', meter(share, share > 80),
        h('p', { class: 'muted' }, limit ? `${share.toFixed(1)}% of ${money(limit, cur)}. ${money(Math.max(0, limit - (d.used || 0)), cur)} left.` : 'No budget found.'),
        h('p', { class: 'muted mt' }, `Read from AWS ${when(d.asOf)}. Kept for 12 hours, because each look at the bill costs a cent. AWS itself is about a day behind.`)),
      card('By service, biggest first', d.byService ? bars(d.byService.map((s) => [s.service, s.cost]), (v) => money(v, cur)) : h('p', { class: 'muted' }, 'Not available.')),
      card('Money coming in', h('p', { class: 'muted' }, 'Nothing is sold yet. When payments open (Dodo Payments), income appears here beside the spending.'))),
  ];
} };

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
