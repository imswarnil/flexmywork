// Every section of the admin panel, in one place. The menu and each page are drawn from this list.
// ALL NUMBERS AND ROWS ARE SAMPLES. `source` says where the real data will come from; when a
// section is wired up, replace its sample with a call to the admin API and set `live: true`.
export type Section = {
  slug: string; label: string; group: 'Run' | 'People' | 'Product' | 'Money and code';
  title: string; about: string; source: string; live?: boolean;
  stats: { label: string; value: string; note?: string }[];
  table?: { title: string; columns: string[]; rows: string[][] };
  next: string[];
};

export const SECTIONS: Section[] = [
  {
    slug: '', label: 'Overview', group: 'Run',
    title: 'Overview', about: 'The few numbers that say whether Flexmywork is alive and growing.',
    source: 'Admin API: counts from the users table and the newsletter table',
    stats: [
      { label: 'People on the list', value: '3', note: 'newsletter table' },
      { label: 'Accounts', value: '0', note: 'sign-in not built' },
      { label: 'Active this week', value: '0', note: 'wrote at least one entry' },
      { label: 'Paying', value: '0' },
    ],
    table: { title: 'This week', columns: ['Day', 'New on list', 'New accounts', 'Entries written'], rows: [['Mon', '1', '0', '0'], ['Tue', '0', '0', '0'], ['Wed', '2', '0', '0']] },
    next: ['Decide what "active" means (suggested: one entry in the last 7 days)', 'Weekly growth chart'],
  },
  {
    slug: 'users', label: 'Users', group: 'People',
    title: 'Users', about: 'Everyone with an account: when they joined, when they last wrote, what plan they are on.',
    source: 'Admin API: users table (Cognito for sign-in)',
    stats: [{ label: 'Accounts', value: '0' }, { label: 'Active 7 days', value: '0' }, { label: 'Active 30 days', value: '0' }, { label: 'Went quiet', value: '0', note: 'no entry for 14 days' }],
    table: { title: 'Latest accounts', columns: ['Person', 'Joined', 'Last entry', 'Entries', 'Plan'], rows: [['sample-person', '2027-01-01', '2027-01-03', '4', 'free']] },
    next: ['Search and open one person', 'Export, and delete on request (privacy)'],
  },
  {
    slug: 'newsletter', label: 'Newsletter', group: 'People',
    title: 'Newsletter', about: 'The list, by topic and by segment. Sending still happens from the terminal.',
    source: 'Newsletter table (live today through scripts/newsletter.mjs count)',
    stats: [{ label: 'Active', value: '3' }, { label: 'Unsubscribed', value: '0' }, { label: 'Topic: product', value: '3' }, { label: 'Segment: wall', value: '1' }],
    table: { title: 'Last sends', columns: ['Email', 'Sent to', 'Date'], rows: [['welcome', '3', '2026-12-24']] },
    next: ['Show the real counts here', 'Send to a topic or segment from this page, with a preview and a confirm step'],
  },
  {
    slug: 'journeys', label: 'Email journeys', group: 'People',
    title: 'Email journeys', about: 'Emails that go out by themselves when something happens: signed up, went quiet, first résumé.',
    source: 'Not built. A journey is a trigger, a wait and an email template.',
    stats: [{ label: 'Journeys', value: '1', note: 'welcome' }, { label: 'Sent this month', value: '3' }, { label: 'Unsubscribed after', value: '0' }],
    table: { title: 'Journeys', columns: ['Name', 'Starts when', 'Steps', 'State'], rows: [['Welcome', 'joins the list', '1 email', 'live'], ['First week', 'creates an account', '3 emails over 7 days', 'idea'], ['Come back', 'no entry for 14 days', '1 email', 'idea']] },
    next: ['Write the "first week" emails', 'A scheduler that runs journeys once a day'],
  },
  {
    slug: 'cases', label: 'Cases', group: 'People',
    title: 'Cases', about: 'Every question, bug report or request from a person, from first message to closed.',
    source: 'Not built. A case is a row with a person, a status and a thread of messages.',
    stats: [{ label: 'Open', value: '0' }, { label: 'Waiting on us', value: '0' }, { label: 'Closed this month', value: '0' }, { label: 'Median first reply', value: '-' }],
    table: { title: 'Open cases', columns: ['Case', 'Person', 'Subject', 'Status', 'Opened'], rows: [['#1', 'sample-person', 'Cannot download my résumé', 'waiting on us', '2027-01-04']] },
    next: ['A "Contact us" form in the app that opens a case', 'Reply from here by email'],
  },
  {
    slug: 'roadmap', label: 'Roadmap and votes', group: 'Product',
    title: 'Roadmap and votes', about: 'What people ask for, how many want it, and what we decided.',
    source: 'Not built. A suggestion is a row; a vote is one per person per suggestion.',
    stats: [{ label: 'Suggestions', value: '0' }, { label: 'Votes', value: '0' }, { label: 'Planned', value: '6', note: 'from the welcome email' }, { label: 'Shipped', value: '0' }],
    table: { title: 'Top requests', columns: ['Idea', 'Votes', 'State'], rows: [['Log from GitHub', '0', 'planned'], ['A résumé for each job', '0', 'planned'], ['What to learn next', '0', 'planned']] },
    next: ['A public page where people vote', 'Tell voters by email when their idea ships'],
  },
  {
    slug: 'wall', label: 'Wall', group: 'Product',
    title: 'Wall', about: 'The notes people pinned on the website. Take one down if it should not be there.',
    source: 'Newsletter table, wall index (live today through scripts/wall.mjs)',
    stats: [{ label: 'Notes', value: '1' }, { label: 'Wall', value: 'open' }],
    next: ['List notes and remove one from here', 'Open or close the wall with a switch'],
  },
  {
    slug: 'money', label: 'Money', group: 'Money and code',
    title: 'Money', about: 'What comes in and what goes out.',
    source: 'Payments provider (not chosen) and the AWS budget',
    stats: [{ label: 'Paying', value: '0' }, { label: 'Monthly revenue', value: '$0' }, { label: 'AWS this month', value: '$0', note: 'budget $40, alert at $30' }],
    next: ['Choose a payments provider', 'Show the AWS spend here'],
  },
  {
    slug: 'releases', label: 'Releases', group: 'Money and code',
    title: 'Releases', about: 'Which version is live on the web, in the App Store and on Google Play.',
    source: 'Expo (EAS) and GitHub',
    stats: [{ label: 'Web app', value: '0.1.0', note: 'not deployed' }, { label: 'iOS', value: '-', note: 'no store account yet' }, { label: 'Android', value: '-', note: 'no store account yet' }, { label: 'API', value: 'live' }],
    table: { title: 'How a change ships', columns: ['Change', 'How', 'Time to users'], rows: [['Screens, text, logic', 'over-the-air update', 'minutes'], ['New native feature', 'store build and review', '1 to 3 days'], ['Website and web app', 'merge to main', 'minutes']] },
    next: ['Create the Apple and Google developer accounts', 'First TestFlight build'],
  },
  {
    slug: 'settings', label: 'Team and settings', group: 'Money and code',
    title: 'Team and settings', about: 'Who can open this panel, and switches that change how the product behaves.',
    source: 'Cognito group "admin"; feature switches in the app table',
    stats: [{ label: 'Owner', value: '1', note: 'admin@flexmywork.com' }, { label: 'Admins', value: '0' }, { label: 'Moderators', value: '0' }, { label: 'Feature switches', value: '0' }],
    table: { title: 'Roles', columns: ['Role', 'Can do', 'Who gives it'], rows: [
      ['Owner', 'everything, including adding and removing admins', 'fixed: admin@flexmywork.com'],
      ['Admin', 'everything except changing the owner or other admins', 'owner'],
      ['Moderator', 'wall, cases, roadmap suggestions; cannot see money or export people', 'owner or admin'],
      ['Support', 'read users and reply to cases', 'owner or admin'],
      ['Viewer', 'read-only numbers', 'owner or admin'],
    ] },
    next: ['Sign-in: email, password and a code sent by email every time (nothing here is deployed until that exists)', 'Invite a teammate by email and give them a role', 'Feature switches: turn a feature on for some people first'],
  },
];
export const GROUPS = ['Run', 'People', 'Product', 'Money and code'] as const;
