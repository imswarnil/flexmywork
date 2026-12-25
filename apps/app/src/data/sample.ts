// SAMPLE DATA. A made-up person's log, so the screens can be seen as they will look. Nothing here
// is saved; adding an entry keeps it only until the page is reloaded.
export type Kind = 'shipped' | 'learned' | 'helped';
export type Entry = { id: string; daysAgo: number; time: string; text: string; kind: Kind; tags: string[]; link?: string; project?: string };

export const PERSON = { name: 'Sample Person', role: 'Backend engineer', company: 'a sample company', goal: 'Senior backend engineer', initials: 'SP' };

export const ENTRIES: Entry[] = [
  { id: 'e14', daysAgo: 0, time: '11:40', kind: 'shipped', text: 'Cut the report export from 40 s to 6 s by moving it to a queue. Support tickets about timeouts should stop.', tags: ['api', 'performance'], link: 'pull request 482' },
  { id: 'e13', daysAgo: 0, time: '09:15', kind: 'helped', text: 'Paired with the new teammate on their first on-call shift; wrote down the three alerts that confuse everyone.', tags: ['team', 'on-call'] },
  { id: 'e12', daysAgo: 1, time: '17:05', kind: 'shipped', text: 'Reviewed the billing migration and found a rounding bug before release. It would have overcharged yearly plans.', tags: ['review', 'billing'], link: 'pull request 476' },
  { id: 'e11', daysAgo: 1, time: '10:30', kind: 'learned', text: 'Read how the queue retries failed jobs. Our dead-letter queue was never being read.', tags: ['queues'] },
  { id: 'e10', daysAgo: 2, time: '16:20', kind: 'helped', text: 'Wrote the onboarding guide for two new teammates: local setup now takes 20 minutes, not a day.', tags: ['docs', 'team'], link: 'onboarding guide' },
  { id: 'e9', daysAgo: 3, time: '15:10', kind: 'shipped', text: 'Added rate limits to the public API. Two noisy clients no longer slow everyone down.', tags: ['api', 'reliability'], link: 'pull request 470' },
  { id: 'e8', daysAgo: 4, time: '12:00', kind: 'learned', text: 'Finished the first two chapters of the Kubernetes course: pods, deployments, services.', tags: ['kubernetes', 'course'] },
  { id: 'e7', daysAgo: 6, time: '18:30', kind: 'shipped', text: 'Led the incident review for the checkout outage. Root cause: a config change with no rollback.', tags: ['incident', 'reliability'] },
  { id: 'e6', daysAgo: 7, time: '14:45', kind: 'shipped', text: 'Moved nightly reports to incremental builds. The job went from 50 minutes to 9.', tags: ['performance', 'data'] },
  { id: 'e5', daysAgo: 8, time: '11:00', kind: 'helped', text: 'Ran a session for the team on reading query plans. Six people came.', tags: ['team', 'database'] },
  { id: 'e4', daysAgo: 10, time: '16:00', kind: 'shipped', text: 'Replaced the hand-written retry code in three services with one shared library.', tags: ['api', 'cleanup'], link: 'pull request 455' },
  { id: 'e3', daysAgo: 13, time: '10:10', kind: 'learned', text: 'Sat in on a system design interview as a shadow. Noted how the senior engineers frame trade-offs.', tags: ['interviews'] },
];

export const PROJECTS = ['Faster reports', 'Billing migration', 'Public API', 'Team and onboarding', 'Learning'];
const IN: Record<string, number> = { e14: 0, e6: 0, e12: 1, e9: 2, e4: 2, e7: 2, e13: 3, e10: 3, e5: 3, e11: 4, e8: 4, e3: 4 };
ENTRIES.forEach((e) => { e.project = PROJECTS[IN[e.id]]; });

export const KIND: Record<Kind, { label: string; color: string }> = {
  shipped: { label: 'Shipped', color: '#ff5a1f' },
  learned: { label: 'Learned', color: '#1fa59c' },
  helped: { label: 'Helped', color: '#f2b705' },
};

/** "Today", "Yesterday", or a date like "Mon 21 Dec". */
export function dayLabel(daysAgo: number) {
  if (daysAgo === 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  return new Date(Date.now() - daysAgo * 86400000).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
export const shortDay = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Entries per day for the last 12 weeks, oldest first. Older weeks are filled with a made-up pattern. */
export function heat(entries: Entry[]) {
  const days = 84;
  return Array.from({ length: days }, (_, i) => {
    const ago = days - 1 - i;
    const real = entries.filter((e) => e.daysAgo === ago).length;
    return ago > 13 ? [0, 1, 0, 2, 1, 0, 0, 1, 3, 0, 1][(ago * 7) % 11] : real;
  });
}

export const RESUME_BODY = {
  summary: 'Backend engineer who makes slow things fast and fragile things dependable, and brings the team along.',
  sections: [
    { title: 'What I did', lines: [
      { text: 'Cut report export time from 40 s to 6 s by moving the work to a queue.', from: 'e14' },
      { text: 'Caught a rounding bug in a billing migration before release, preventing overcharges on yearly plans.', from: 'e12' },
      { text: 'Added rate limits to the public API so two heavy clients no longer slowed everyone else.', from: 'e9' },
      { text: 'Rebuilt nightly reports as incremental builds: 50 minutes down to 9.', from: 'e6' },
    ] },
    { title: 'How I work with people', lines: [
      { text: 'Wrote the onboarding guide that took local setup from a day to 20 minutes.', from: 'e10' },
      { text: 'Led the incident review for a checkout outage and ran a team session on reading query plans.', from: 'e7' },
    ] },
  ],
  skills: ['APIs', 'Queues', 'Performance', 'Reliability', 'Code review', 'Mentoring'],
  asked: [['Queues and background jobs', true], ['API design', true], ['Incident response', true], ['Kubernetes', false], ['Go', false]] as [string, boolean][],
};

export const JOBS: Record<string, { title: string; company: string; match: number; note: string }[]> = {
  Saved: [{ title: 'Backend Engineer, Data', company: 'Sample Health Co', match: 69, note: 'closes in 9 days' }, { title: 'Staff Engineer, Reliability', company: 'Sample Retail Co', match: 61, note: 'resume drafted' }],
  Applied: [{ title: 'Platform Engineer', company: 'Sample Cloud Co', match: 74, note: 'applied 4 days ago' }],
  Interview: [{ title: 'Senior Backend Engineer', company: 'Sample Payments Co', match: 82, note: 'call on Thursday, 3 pm' }],
  Offer: [],
};
export const PREP = ['Tell me about a time you made something much faster', 'A bug you caught before it reached customers', 'How you handled an outage'];

export const SKILLS = [
  { name: 'Kubernetes', why: 'asked for in 2 of your matched jobs', done: 2, of: 6, steps: ['Pods, deployments, services', 'Config and secrets', 'Deploy one of your services to a test cluster', 'Autoscaling', 'Debugging a failing pod', 'Write it up in your log'] },
  { name: 'System design interviews', why: 'your goal: a senior role', done: 1, of: 4, steps: ['Shadow one interview', 'Practise: design a rate limiter', 'Practise: design a job queue', 'Mock interview with a teammate'] },
  { name: 'Go', why: 'asked for in 1 matched job', done: 0, of: 5, steps: ['Tour of the language', 'Rewrite one small script', 'Concurrency basics', 'Build a small service', 'Read one production codebase'] },
];
export const STRONG = [['APIs', 5], ['Performance', 4], ['Reliability', 3], ['Team and mentoring', 3], ['Queues', 2]] as [string, number][];

export const PACK = [['Offer letter', true], ['Last three payslips', false], ['Degree certificate', true], ['Identity document', true]] as [string, boolean][];

export const ASK = {
  question: 'What did I do this quarter that made something faster?',
  answer: 'Three things in your log made something measurably faster:',
  points: [
    { text: 'Report export went from 40 s to 6 s after you moved it to a queue.', from: 'e14' },
    { text: 'Nightly reports went from 50 minutes to 9 with incremental builds.', from: 'e6' },
    { text: 'Local setup for new teammates went from a day to 20 minutes with your onboarding guide.', from: 'e10' },
  ],
  none: 'I found nothing in your log about cost savings, so I left that out.',
  ideas: ['What should I bring to my appraisal?', 'Which entries fit a "leadership" question?', 'What have I learned since October?', 'Summarise last week in three lines'],
};

export const IDEAS = [['Log from GitHub', 124, true], ['Weekly summary email', 31, false], ['Share a public page of your work', 58, false]] as [string, number, boolean][];

// ---- Documents in folders ----
export const FOLDERS = ['Offers and contracts', 'Payslips', 'Certificates', 'Identity', 'Resumes'];
export const FILES = [
  { name: 'Offer letter', folder: 'Offers and contracts', type: 'PDF', daysAgo: 13, kb: 184 },
  { name: 'Employment contract', folder: 'Offers and contracts', type: 'PDF', daysAgo: 13, kb: 420 },
  { name: 'December payslip', folder: 'Payslips', type: 'PDF', daysAgo: 1, kb: 92 },
  { name: 'November payslip', folder: 'Payslips', type: 'PDF', daysAgo: 25, kb: 91 },
  { name: 'October payslip', folder: 'Payslips', type: 'PDF', daysAgo: 56, kb: 90 },
  { name: 'Cloud practitioner certificate', folder: 'Certificates', type: 'PDF', daysAgo: 52, kb: 410 },
  { name: 'Degree certificate', folder: 'Certificates', type: 'Image', daysAgo: 72, kb: 1240 },
  { name: 'Passport', folder: 'Identity', type: 'Image', daysAgo: 72, kb: 2100 },
  { name: 'Senior Backend Engineer, v3', folder: 'Resumes', type: 'PDF', daysAgo: 1, kb: 68 },
  { name: 'My old resume', folder: 'Resumes', type: 'Word', daysAgo: 80, kb: 54 },
];
export const size = (kb: number) => (kb >= 1000 ? `${(kb / 1000).toFixed(1)} MB` : `${kb} KB`);

// ---- Resume builder ----
export const VERSIONS = [
  { id: 'v3', name: 'Senior Backend Engineer', forJob: 'Sample Payments Co', when: 1, match: 82, note: 'tailored to the job description' },
  { id: 'v2', name: 'Platform Engineer', forJob: 'Sample Cloud Co', when: 4, match: 74, note: 'tailored to the job role' },
  { id: 'v1', name: 'General resume', forJob: 'no job', when: 12, match: 0, note: 'from your own text, plus the log' },
];
export const THEMES = ['Classic', 'Modern', 'Bold', 'Compact'] as const;
export const ACCENTS = ['#14161a', '#ff5a1f', '#1fa59c', '#2456c9', '#7a3fb0'];
export const PAIRS = ['Clean', 'Editorial', 'Typewriter'] as const;
export const SECTIONS = ['Summary', 'What I did', 'How I work with people', 'Skills', 'Education'];
export const EDUCATION = 'B.Tech, Computer Science · a sample university · 2019';

// ---- Jobs: read from a link, and companies to aim for ----
export const FOUND = { url: 'https://careers.example.com/jobs/senior-backend-engineer', title: 'Senior Backend Engineer', company: 'Sample Payments Co', place: 'Remote, India', match: 82, asks: [['Queues and background jobs', true], ['API design', true], ['Incident response', true], ['Kubernetes', false], ['Go', false]] as [string, boolean][] };
export const COMPANIES = [
  { name: 'Sample Payments Co', why: 'Payments at scale; strong engineering blog', open: 3, ready: 82, gap: ['Kubernetes', 'Go'], next: 'Interview on Thursday' },
  { name: 'Sample Cloud Co', why: 'Platform team, remote first', open: 5, ready: 74, gap: ['Kubernetes'], next: 'Applied 4 days ago' },
  { name: 'Sample Maps Co', why: 'The one you most want to work at', open: 1, ready: 58, gap: ['System design', 'Go', 'Large-scale data'], next: 'Watching for a backend role' },
];

// ---- Profile and the resume you already have ----
export const PROFILE = {
  headline: 'Backend engineer, 5 years. I make slow things fast.',
  place: 'city, country', links: ['github', 'linkedin', 'personal site'],
  work: [['Backend engineer', 'a sample company', '2023 to now'], ['Software engineer', 'another sample company', '2020 to 2023']],
  skills: ['APIs', 'Queues', 'PostgreSQL', 'Python', 'Performance', 'Code review', 'Mentoring'],
};
export const BASE_RESUME = `SAMPLE PERSON
Backend engineer · city, country · email · link

SUMMARY
Backend engineer with five years of experience building APIs and data pipelines.

EXPERIENCE
Backend engineer, a sample company (2023 to now)
- Own the reporting and billing services
- On-call for the public API

Software engineer, another sample company (2020 to 2023)
- Built internal tools for the support team

EDUCATION
B.Tech, Computer Science, a sample university, 2019

SKILLS
Python, PostgreSQL, queues, APIs`;
