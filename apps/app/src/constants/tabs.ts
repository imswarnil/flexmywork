// The app's sections, in one place: the tab bar (native and web) and each screen read from here.
// Everything is a placeholder until the feature behind it is built.
export const TABS = [
  {
    name: 'index', href: '/', label: 'Log',
    title: 'Your work log',
    lede: 'A minute a day: what you did, with a tag and a link if you have one.',
    soon: ['Write today’s entry', 'See the week at a glance', 'Bring entries in from GitHub'],
  },
  {
    name: 'resume', href: '/resume', label: 'Résumé',
    title: 'Résumé from real work',
    lede: 'Paste a job description. The résumé is written from your log, and only from your log.',
    soon: ['Match a job description to your entries', 'Edit and download the résumé', 'Keep one version per job'],
  },
  {
    name: 'learn', href: '/learn', label: 'Learn',
    title: 'What to learn next',
    lede: 'The gap between where you are and the job you want, as a short plan.',
    soon: ['Skills the job asks for that your log does not show', 'A plan you can tick off', 'Courses and certificates in one place'],
  },
  {
    name: 'you', href: '/you', label: 'You',
    title: 'You',
    lede: 'Your account, your documents and what Flexmywork sends you.',
    soon: ['Sign in', 'Documents: offer letters, payslips, certificates', 'Email preferences', 'Vote on what gets built next'],
  },
] as const;
export type Tab = (typeof TABS)[number];
