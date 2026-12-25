// SAMPLE DATA. A made-up person's log, so the screens can be seen as they will look. Nothing here
// is saved; adding an entry keeps it only until the page is reloaded.
export type Kind = 'shipped' | 'learned' | 'helped';
export type Entry = { id: string; daysAgo: number; time: string; text: string; kind: Kind; tags: string[]; link?: string };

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

export const RESUMES = [
  { id: 'r1', job: 'Senior Backend Engineer', company: 'Sample Payments Co', match: 82, made: 1, used: 9, state: 'Sent' },
  { id: 'r2', job: 'Platform Engineer', company: 'Sample Cloud Co', match: 74, made: 4, used: 7, state: 'Draft' },
  { id: 'r3', job: 'Staff Engineer, Reliability', company: 'Sample Retail Co', match: 61, made: 9, used: 5, state: 'Draft' },
];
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
  Saved: [{ title: 'Backend Engineer, Data', company: 'Sample Health Co', match: 69, note: 'closes in 9 days' }, { title: 'Staff Engineer, Reliability', company: 'Sample Retail Co', match: 61, note: 'résumé drafted' }],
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

export const DOCS = [
  { name: 'Offer letter', kind: 'Offer', added: '12 Dec', size: '184 KB' },
  { name: 'December payslip', kind: 'Payslip', added: '31 Dec', size: '92 KB' },
  { name: 'November payslip', kind: 'Payslip', added: '30 Nov', size: '91 KB' },
  { name: 'Cloud practitioner certificate', kind: 'Certificate', added: '3 Nov', size: '410 KB' },
  { name: 'Degree certificate', kind: 'Certificate', added: '14 Oct', size: '1.2 MB' },
  { name: 'Passport', kind: 'Identity', added: '14 Oct', size: '2.1 MB' },
];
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
