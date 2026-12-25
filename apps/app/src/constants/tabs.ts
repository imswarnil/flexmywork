// The app's sections, in one place: the sidebar (web), the tab bar (phones) and each screen read
// from here. EVERY ROW AND NUMBER IS A SAMPLE until the feature behind it is built.
export type Tab = {
  name: string; href: '/' | '/resume' | '/learn' | '/documents' | '/you'; label: string; icon: string;
  title: string; lede: string; action: string;
  stats: { label: string; value: string; note?: string }[];
  table: { title: string; columns: string[]; rows: string[][] };
};

export const TABS: Tab[] = [
  {
    name: 'index', href: '/', label: 'Work log', icon: '✎',
    title: 'Work log', lede: 'What you did, a minute a day.', action: 'New entry',
    stats: [{ label: 'Entries this week', value: '4' }, { label: 'Days in a row', value: '3' }, { label: 'Entries in all', value: '27' }, { label: 'Most used tag', value: 'api' }],
    table: { title: 'Latest entries', columns: ['Date', 'What you did', 'Tags'], rows: [
      ['Wed 6 Jan', 'Cut the report export from 40 s to 6 s by moving it to a queue', 'api, performance'],
      ['Tue 5 Jan', 'Reviewed the billing migration; found a rounding bug before release', 'review, billing'],
      ['Mon 4 Jan', 'Wrote the onboarding guide for two new teammates', 'docs, team'],
    ] },
  },
  {
    name: 'resume', href: '/resume', label: 'Résumés', icon: '▤',
    title: 'Résumés', lede: 'One résumé per job, written only from your log.', action: 'Match a job',
    stats: [{ label: 'Résumés', value: '2' }, { label: 'Jobs matched', value: '2' }, { label: 'Entries used', value: '14' }],
    table: { title: 'Your résumés', columns: ['Job', 'Company', 'Match', 'Made'], rows: [['Senior Backend Engineer', 'sample company', '82%', '5 Jan'], ['Platform Engineer', 'sample company', '74%', '2 Jan']] },
  },
  {
    name: 'learn', href: '/learn', label: 'Learn', icon: '◔',
    title: 'What to learn next', lede: 'The gap between your log and the job you want.', action: 'Add a goal',
    stats: [{ label: 'Skills to close', value: '3' }, { label: 'Steps done', value: '2 of 9' }],
    table: { title: 'Your plan', columns: ['Skill', 'Why', 'State'], rows: [['Kubernetes', 'asked for in 2 matched jobs', 'in progress'], ['System design interviews', 'your goal: senior role', 'not started'], ['Go', 'asked for in 1 matched job', 'not started']] },
  },
  {
    name: 'documents', href: '/documents', label: 'Documents', icon: '▢',
    title: 'Documents', lede: 'Offer letters, payslips and certificates in one place.', action: 'Upload',
    stats: [{ label: 'Documents', value: '5' }, { label: 'Certificates', value: '2' }],
    table: { title: 'Latest', columns: ['Name', 'Kind', 'Added'], rows: [['Offer letter', 'offer', '12 Dec'], ['December payslip', 'payslip', '31 Dec'], ['Cloud certificate', 'certificate', '3 Nov']] },
  },
  {
    name: 'you', href: '/you', label: 'You', icon: '◉',
    title: 'You', lede: 'Your account, what we email you, and what gets built next.', action: 'Edit profile',
    stats: [{ label: 'Plan', value: 'Free' }, { label: 'Emails', value: '3 topics' }, { label: 'Your votes', value: '0' }],
    table: { title: 'Vote on what gets built', columns: ['Idea', 'Votes', 'State'], rows: [['Log from GitHub', '0', 'planned'], ['Weekly summary email', '0', 'idea'], ['Share a public page of your work', '0', 'planned']] },
  },
];
