// SAMPLE DATA. A made-up person's log, so the screens can be seen as they will look. Nothing here
// is saved; adding an entry keeps it only until the page is reloaded.
export type Kind = 'shipped' | 'learned' | 'helped';
export type Entry = { id: string; daysAgo: number; time: string; text: string; kind: Kind; tags: string[]; link?: string; project?: string; sensitive?: boolean };

export const PERSON = { name: 'Sample Person', role: 'Backend engineer', company: 'Stripe', goal: 'Senior backend engineer', initials: 'SP' };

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

// Where the person has worked, each with its industry and its projects. A confidential company is
// never named outside the log: resumes and AI answers use `alias` instead.
export const WORK = [
  { name: 'Stripe', industry: 'Payments', role: 'Backend engineer', years: '2023 to now', confidential: false, alias: 'a payments company', projects: ['Faster reports', 'Billing migration', 'Public API', 'Team and onboarding'] },
  { name: 'Accenture', industry: 'IT Services', role: 'Software engineer', years: '2020 to 2023', confidential: true, alias: 'a global IT services firm', projects: ['Retail client migration', 'Support tooling'] },
  { name: 'Personal', industry: 'Learning and side projects', role: '', years: '', confidential: false, alias: '', projects: ['Learning'] },
];
export const INDUSTRIES = ['IT Services', 'Payments', 'Banking', 'Healthcare', 'Retail', 'Education', 'Government', 'Other'];
export const PROJECTS = WORK.flatMap((w) => w.projects);
export const companyOf = (project?: string) => WORK.find((w) => w.projects.includes(project ?? ''))?.name ?? 'Personal';
const IN: Record<string, string> = { e14: 'Faster reports', e6: 'Faster reports', e12: 'Billing migration', e9: 'Public API', e4: 'Public API', e7: 'Public API', e13: 'Team and onboarding', e10: 'Team and onboarding', e5: 'Team and onboarding', e11: 'Learning', e8: 'Learning', e3: 'Learning' };
ENTRIES.forEach((e) => { e.project = IN[e.id]; });
ENTRIES.find((e) => e.id === 'e7')!.sensitive = true;
// Filled in from the plain-text resume (You, Your resume), so the years before the log are not empty.
ENTRIES.push(
  { id: 'r2', daysAgo: 1280, time: 'from your resume', kind: 'shipped', text: 'Moved a retail client\'s order system to the cloud with no downtime during the switch.', tags: ['migration', 'cloud'], project: 'Retail client migration', sensitive: true },
  { id: 'r1', daysAgo: 1650, time: 'from your resume', kind: 'shipped', text: 'Built internal tools for the support team that cut ticket handling time.', tags: ['tools', 'support'], project: 'Support tooling' },
);
/** Words that suggest an entry holds something that should not leave the company. */
export const looksSensitive = (text: string) => /(pass(word|code)|secret|api[ _-]?key|token|sk_live|credential|confidential|\bnda\b|salary|\b\d{12,}\b|customer (name|list|data))/i.test(text);

export const KIND: Record<Kind, { label: string; color: string }> = {
  shipped: { label: 'Shipped', color: '#ff5a1f' },
  learned: { label: 'Learned', color: '#1fa59c' },
  helped: { label: 'Helped', color: '#f2b705' },
};

/** "Today", "Yesterday", or a date like "Mon 21 Dec". */
export function dayLabel(daysAgo: number) {
  if (daysAgo === 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  const date = new Date(Date.now() - daysAgo * 86400000);
  return daysAgo > 300 ? date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
export const shortDay = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toLocaleDateString('en-GB', daysAgo > 300 ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });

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
export const SECTIONS = ['Summary', 'Experience', 'Projects', 'Skills', 'Education', 'Certificates'] as const;
export type SectionName = (typeof SECTIONS)[number];
export type Bullet = { text: string; from: string };
/** One resume as the editor holds it. `work` is the company in WORK, so matching entries can be found. */
export type Draft = { summary: string; experience: { work: string; title: string; years: string; bullets: Bullet[] }[]; projects: { name: string; what: string }[]; skills: string; education: string; certificates: string };
export const DRAFT: Draft = {
  summary: RESUME_BODY.summary,
  experience: [
    { work: 'Stripe', title: 'Backend engineer, Stripe', years: '2023 to now', bullets: [
      { text: 'Cut report export time from 40 s to 6 s by moving the work to a queue.', from: 'e14' },
      { text: 'Caught a rounding bug in a billing migration before release, preventing overcharges on yearly plans.', from: 'e12' },
      { text: 'Added rate limits to the public API so two heavy clients no longer slowed everyone else.', from: 'e9' },
      { text: 'Wrote the onboarding guide that took local setup from a day to 20 minutes.', from: 'e10' },
    ] },
    { work: 'Accenture', title: 'Software engineer, a global IT services firm', years: '2020 to 2023', bullets: [
      { text: 'Built internal tools for a support team that cut ticket handling time.', from: 'r1' },
    ] },
  ],
  projects: [{ name: 'Faster reports', what: 'Moved slow report jobs to queues and incremental builds.' }],
  skills: RESUME_BODY.skills.join(', '),
  education: 'B.Tech, Computer Science · a sample university · 2019',
  certificates: 'Cloud practitioner certificate · 2026',
};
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
  work: WORK.filter((w) => w.role).map((w) => [w.role, `${w.name} · ${w.industry}`, w.years]),
  skills: ['APIs', 'Queues', 'PostgreSQL', 'Python', 'Performance', 'Code review', 'Mentoring'],
};
export const BASE_RESUME = `SAMPLE PERSON
Backend engineer · city, country · email · link

SUMMARY
Backend engineer with five years of experience building APIs and data pipelines.

EXPERIENCE
Backend engineer, Stripe (2023 to now)
- Own the reporting and billing services
- On-call for the public API

Software engineer, Accenture (2020 to 2023)
- Moved a retail client's order system to the cloud
- Built internal tools for the support team

EDUCATION
B.Tech, Computer Science, a sample university, 2019

SKILLS
Python, PostgreSQL, queues, APIs`;

// ---- Ask your log: saved chats. Only the newest CHATS_KEPT are kept; older ones are deleted. ----
export const CHATS_KEPT = 5;
export type Chat = { id: string; title: string; daysAgo: number; turns: number };
export const CHATS: Chat[] = [
  { id: 'c5', title: 'What made something faster this quarter?', daysAgo: 0, turns: 2 },
  { id: 'c4', title: 'What should I bring to my appraisal?', daysAgo: 2, turns: 6 },
  { id: 'c3', title: 'Entries that fit a leadership question', daysAgo: 5, turns: 4 },
  { id: 'c2', title: 'Summarise last week in three lines', daysAgo: 8, turns: 2 },
  { id: 'c1', title: 'What have I learned since October?', daysAgo: 13, turns: 4 },
];
export const USAGE = [['Questions to your log today', 6, 30, ''], ['Chats kept', 5, 5, 'the oldest is deleted when you start a new one'], ['Resumes tailored this month', 3, 10, ''], ['Storage for documents', 4.7, 200, 'MB']] as [string, number, number, string][];

// ---- Career roadmap: from what the log shows to the role the person wants ----
export type Stage = { when: string; title: string; why: string; proof?: string; skills: string[]; project?: { name: string; what: string; tech: string[] }; steps: string[]; done: number };
export const ROADMAPS: Record<string, { from: string; ready: number; months: number; stages: Stage[] }> = {
  'Senior backend engineer': { from: 'Backend engineer', ready: 62, months: 9, stages: [
    { when: 'Today', title: 'What your log already proves', why: 'Start from strength. These are the things you can already show with dates and numbers.', proof: '12 entries: 5 on APIs, 4 on performance, 3 on reliability', skills: ['APIs', 'Performance', 'Reliability', 'Code review'], steps: ['Keep logging a line a day', 'Tag entries with the project'], done: 2 },
    { when: 'Months 1 to 3', title: 'Run things in production yourself', why: 'Two of your three target jobs ask for Kubernetes, and your log has one entry on it.', skills: ['Kubernetes', 'Docker', 'Observability'], project: { name: 'Ship one of your services to a test cluster', what: 'Take the report export service, containerise it, deploy it, add dashboards and an alert.', tech: ['Docker', 'Kubernetes', 'Grafana'] }, steps: ['Finish the Kubernetes course', 'Deploy the service', 'Break it on purpose and fix it', 'Write it up in your log'], done: 1 },
    { when: 'Months 4 to 6', title: 'Design systems, not only features', why: 'Senior interviews are mostly system design. You have shadowed one.', skills: ['System design', 'Trade-offs', 'Writing design documents'], project: { name: 'Design and build a rate limiter', what: 'Write the design document first, get it reviewed, then build it as a small service in Go.', tech: ['Go', 'Redis', 'Load testing'] }, steps: ['Write one design document at work', 'Build the rate limiter', 'Two mock design interviews'], done: 0 },
    { when: 'Months 7 to 9', title: 'Lead beyond your own work', why: 'The step to senior is being trusted with other people\'s outcomes.', proof: 'You already have 3 entries on mentoring and onboarding', skills: ['Leading a project', 'Mentoring', 'Incident command'], project: { name: 'Own one project end to end', what: 'Ask to lead the next billing migration: plan it, split the work, report on it.', tech: ['Planning', 'Stakeholder updates'] }, steps: ['Lead one project', 'Mentor one teammate for a quarter', 'Run one incident review'], done: 1 },
  ] },
  'Engineering manager': { from: 'Backend engineer', ready: 38, months: 14, stages: [
    { when: 'Today', title: 'What your log already proves', why: 'Managers are chosen from people who already help the team work better.', proof: '3 entries: onboarding guide, a team session, pairing on on-call', skills: ['Mentoring', 'Onboarding', 'Teaching'], steps: ['Log every time you unblock someone'], done: 1 },
    { when: 'Months 1 to 4', title: 'Lead work without the title', why: 'Show you can get a result through other people.', skills: ['Planning', 'Delegating', 'Giving feedback'], project: { name: 'Lead a three-person project', what: 'Scope it, split it, run the weekly check-in and write the status notes.', tech: ['Roadmaps', 'Status updates'] }, steps: ['Ask your manager for a project to lead', 'Run the check-ins', 'Collect feedback at the end'], done: 0 },
    { when: 'Months 5 to 9', title: 'Learn the people side', why: 'Your log shows no hiring or one-to-one experience yet.', skills: ['Interviewing', 'One-to-ones', 'Hard conversations'], project: { name: 'Join the interview panel', what: 'Shadow five interviews, then run five. Mentor an intern for a term.', tech: ['Structured interviews'] }, steps: ['Get interview training', 'Mentor an intern', 'Read two books on managing, log what you try'], done: 0 },
    { when: 'Months 10 to 14', title: 'Take the team', why: 'Move when a lead role opens, with a log that shows a year of doing the job already.', skills: ['Hiring', 'Team goals', 'Budgets'], steps: ['Tell your manager the goal', 'Act as lead during a leave cover', 'Apply inside first'], done: 0 },
  ] },
  'Machine learning engineer': { from: 'Backend engineer', ready: 24, months: 16, stages: [
    { when: 'Today', title: 'What your log already proves', why: 'Data pipelines and fast services are half of this job.', proof: '4 entries on performance and data jobs', skills: ['Python', 'Data pipelines', 'APIs'], steps: ['Tag data work in your log'], done: 1 },
    { when: 'Months 1 to 5', title: 'The foundations', why: 'Nothing in your log shows statistics or model training yet.', skills: ['Statistics', 'Model training', 'Evaluation'], project: { name: 'Predict slow report exports', what: 'Use your own service logs to train a small model that predicts which exports will be slow.', tech: ['Python', 'scikit-learn', 'Notebooks'] }, steps: ['One course on machine learning basics', 'Build the model', 'Write up what did not work'], done: 0 },
    { when: 'Months 6 to 11', title: 'Models in production', why: 'This is where your backend experience makes you unusual.', skills: ['Serving models', 'Monitoring drift', 'Feature stores'], project: { name: 'Serve the model behind an API', what: 'Deploy it, watch it, retrain it on a schedule.', tech: ['FastAPI', 'Docker', 'Pipelines'] }, steps: ['Deploy the model', 'Add monitoring', 'Present it to your team'], done: 0 },
    { when: 'Months 12 to 16', title: 'Make the move', why: 'An internal move is the easiest first step.', skills: ['Language models', 'Retrieval', 'Experiment design'], steps: ['Join a project with the data team', 'Build one retrieval feature', 'Apply with a log that shows a year of it'], done: 0 },
  ] },
};

// ---- Projects in depth. Names match WORK, so entries in the log count towards them. ----
export const PROJECT_TYPES = ['Company project', 'Side project'] as const;
export type Project = { name: string; company: string; type: (typeof PROJECT_TYPES)[number]; what: string; features: string[]; tech: string[]; skills: string[]; links: string[]; dates: string };
export const PROJECT_INFO: Project[] = [
  { name: 'Faster reports', company: 'Stripe', type: 'Company project', what: 'Reports that took minutes now take seconds. Exports run in a queue and nightly jobs build only what changed.', features: ['Report export in a background queue', 'Incremental nightly builds', 'Progress shown while an export runs'], tech: ['Python', 'PostgreSQL', 'Queues'], skills: ['Performance', 'Queues', 'Data pipelines'], links: ['pull request 482'], dates: 'Oct 2026 to now' },
  { name: 'Billing migration', company: 'Stripe', type: 'Company project', what: 'Moving yearly and monthly plans to the new billing tables without changing what anyone pays.', features: ['Review of the migration scripts', 'Rounding checks for yearly plans'], tech: ['PostgreSQL', 'Python'], skills: ['Code review', 'Data migration'], links: ['pull request 476'], dates: 'Nov 2026 to now' },
  { name: 'Public API', company: 'Stripe', type: 'Company project', what: 'The API that customers build on. Work here is about keeping it fast and fair for everyone.', features: ['Rate limits per client', 'One shared retry library for three services', 'Incident review after the checkout outage'], tech: ['Python', 'Redis', 'OpenAPI'], skills: ['APIs', 'Reliability', 'Incident response'], links: ['pull request 470', 'pull request 455'], dates: 'Mar 2025 to now' },
  { name: 'Team and onboarding', company: 'Stripe', type: 'Company project', what: 'Everything that helps the team work better: guides, sessions and pairing.', features: ['Onboarding guide for local setup', 'Session on reading query plans', 'Notes on the three confusing alerts'], tech: ['Docs', 'PostgreSQL'], skills: ['Mentoring', 'Writing docs', 'Teaching'], links: ['onboarding guide'], dates: 'Jun 2024 to now' },
  { name: 'Retail client migration', company: 'Accenture', type: 'Company project', what: 'A retail client moved its order system to the cloud with no downtime during the switch.', features: ['Cut-over plan with a rollback', 'Data copied and checked in stages'], tech: ['Java', 'Cloud', 'SQL'], skills: ['Cloud migration', 'Planning'], links: [], dates: '2022 to 2023' },
  { name: 'Support tooling', company: 'Accenture', type: 'Company project', what: 'Internal tools that let a support team answer tickets faster.', features: ['Ticket search across systems', 'Saved replies'], tech: ['Java', 'SQL'], skills: ['Internal tools', 'Working with support'], links: [], dates: '2020 to 2022' },
  { name: 'Learning', company: 'Personal', type: 'Side project', what: 'Courses, reading and interviews sat in on. What you are learning outside the day job.', features: ['Kubernetes course', 'Notes on queue retries', 'Shadowed a system design interview'], tech: ['Kubernetes', 'Docker'], skills: ['Kubernetes', 'System design'], links: [], dates: 'Sep 2026 to now' },
  { name: 'Rate limiter in Go', company: 'Personal', type: 'Side project', what: 'A small rate limiter service, built to learn Go and to practise writing a design document first.', features: ['Design document', 'Token bucket per client'], tech: ['Go', 'Redis', 'Load testing'], skills: ['Go', 'System design'], links: ['github'], dates: 'Planned for Jan 2027' },
];

// ---- Jobs matched to the profile. A skill counts when log entries carry one of its tags. ----
export const LOG_SKILLS: Record<string, string[]> = {
  APIs: ['api'], Queues: ['queues'], Performance: ['performance'], Reliability: ['reliability', 'on-call'], 'Incident response': ['incident', 'on-call'],
  'Code review': ['review'], Mentoring: ['team'], Kubernetes: ['kubernetes'], 'Data pipelines': ['data'], 'Writing docs': ['docs'], 'Cloud migration': ['migration', 'cloud'],
};
export const OPENINGS = [
  { title: 'Senior Backend Engineer, Payments', company: 'Sample Payments Co', place: 'Remote, India', posted: 2, asks: ['APIs', 'Queues', 'Reliability', 'Incident response', 'Kubernetes', 'Go'] },
  { title: 'Backend Engineer, Developer Tools', company: 'Sample Tools Co', place: 'Hybrid', posted: 1, asks: ['APIs', 'Performance', 'Code review', 'Writing docs', 'Mentoring'] },
  { title: 'Platform Engineer', company: 'Sample Cloud Co', place: 'Remote', posted: 4, asks: ['Kubernetes', 'Reliability', 'Performance', 'Terraform'] },
  { title: 'Engineering Manager, Billing', company: 'Sample Retail Co', place: 'On site', posted: 6, asks: ['Mentoring', 'Hiring', 'Incident response', 'Planning'] },
  { title: 'Data Engineer', company: 'Sample Health Co', place: 'Remote', posted: 3, asks: ['Data pipelines', 'Performance', 'Python', 'Spark', 'Airflow'] },
];
/** How much of a job the log shows. Two or more entries on a skill count in full, one counts half. Private entries are not counted. */
export function matchJob(asks: string[], entries: Entry[]) {
  const rows = asks.map((skill) => ({ skill, n: entries.filter((e) => !e.sensitive && e.tags.some((t) => (LOG_SKILLS[skill] ?? []).includes(t))).length }));
  return { rows, percent: Math.round((rows.reduce((sum, r) => sum + Math.min(r.n, 2), 0) / (asks.length * 2)) * 100) };
}

// ---- Goals ----
export const GOAL_TYPES = ['Learn a skill', 'Earn a certificate', 'Target a company', 'Reach a role'] as const;
export type Goal = { id: string; type: (typeof GOAL_TYPES)[number]; title: string; due: string; why: string; steps: { text: string; done: boolean }[] };
const inDays = (n: number) => new Date(Date.now() + n * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const steps = (all: string[], done: number) => all.map((text, i) => ({ text, done: i < done }));
export const GOALS: Goal[] = [
  { id: 'g1', type: 'Learn a skill', title: 'Kubernetes', due: inDays(70), why: 'Asked for in 2 of your matched jobs. Your log has one entry on it.', steps: steps(SKILLS[0].steps, 2) },
  { id: 'g2', type: 'Earn a certificate', title: 'Cloud architect certificate, associate level', due: inDays(120), why: 'Backs up the cloud work from your earlier job, which your log can only describe.', steps: steps(['Book the exam date', 'Finish the official course', 'Two practice exams above 80%', 'Sit the exam', 'Add the certificate to Documents'], 1) },
  { id: 'g3', type: 'Target a company', title: 'Sample Maps Co', due: inDays(180), why: 'The one you most want to work at. Your log makes you 58% ready today.', steps: steps(['Add it to target companies', 'Close the system design gap', 'Build the rate limiter in Go', 'Tailor a resume for a backend role', 'Apply when a role opens'], 1) },
  { id: 'g4', type: 'Reach a role', title: 'Senior backend engineer', due: inDays(270), why: 'Your career roadmap puts you 62% of the way there.', steps: steps(['Tell your manager the goal', 'Lead one project end to end', 'Write one design document at work', 'Mentor one teammate for a quarter', 'Ask for the promotion review'], 1) },
];

// ---- Public profile at flexmywork.com/<handle>, and the recruiter chat on it ----
export const HANDLE = 'sample-person';
export const TAKEN = ['sample', 'admin', 'backend', 'engineer', 'stripe'];
export const PUBLIC_PARTS = [['Headline and summary', true], ['Work history', true], ['Projects', true], ['Skills', true], ['Highlights from your log', true], ['Goals', false], ['Resume to download', false], ['Recruiter chat', true]] as [string, boolean][];
export const RECRUITER_LIMIT = 3;
export const RECRUITER_CHAT = [
  { q: 'We need a senior backend engineer who cares about performance. Is this person a fit?', a: 'The public log shows two pieces of performance work, both with numbers: a report export cut from 40 s to 6 s, and nightly reports cut from 50 minutes to 9. That fits the performance part of the role.', from: ['e14', 'e6'] },
  { q: 'Have they helped other engineers or led anything?', a: 'Yes, three public entries show it: an onboarding guide for new teammates, a team session on reading query plans, and pairing with a new teammate on their first on-call shift. Nothing public shows a formal lead role.', from: ['e10', 'e5', 'e13'] },
  { q: 'Do they have Go or Kubernetes experience in production?', a: 'The public log shows no Go. Kubernetes appears once, as a course in progress, not as production work. I cannot say more than the log shows.', from: ['e8'] },
];
