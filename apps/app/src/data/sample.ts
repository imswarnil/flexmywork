// Every person, employer and place in this file is made up. The app's web build is public, so nothing real goes here.
// SAMPLE DATA. One person's working life, so every screen tells the same story: a senior software
// engineer who builds backend services and the web apps on top of them. Work content only, no contact
// details. Nothing here is saved; what you add or change is kept only until the page is reloaded.
export type Kind = 'shipped' | 'learned' | 'helped';
/** `gif` is the address of a small moving picture chosen for the entry; `skills` are the person's own skills it shows; `projectId` names one of their saved projects. */
export type Entry = { id: string; daysAgo: number; time: string; text: string; kind: Kind; tags: string[]; link?: string; project?: string; sensitive?: boolean; skills?: string[]; gif?: string; projectId?: string };

export const PERSON = { name: 'Asha R.', role: 'Senior Software Engineer', company: 'Quillmate Logistics', goal: 'Staff engineer, platform', initials: 'AR' };
export const SUMMARY = 'Senior software engineer with 8+ years building backend services and the web apps on top of them, in logistics, health and billing. Strong in TypeScript, Node.js, PostgreSQL and React. Leads migrations and performance work from the first measurement to the release, takes part in on-call, reviews code every day and mentors newer engineers. Now learning Go and system design at larger scale.';

export const ENTRIES: Entry[] = [
  { id: 'e14', daysAgo: 0, time: '11:40', kind: 'shipped', text: 'Cut the shipments table over to the new Postgres 16 cluster with dual writes. No downtime, and the row counts match.', tags: ['migration', 'postgres'], link: 'cutover runbook', project: 'Postgres 16 migration' },
  { id: 'e13', daysAgo: 0, time: '09:15', kind: 'helped', text: 'Reviewed four pull requests for the Tracking API and paired with a new joiner on her first one.', tags: ['code-review', 'mentoring'], project: 'Tracking API' },
  { id: 'e12', daysAgo: 1, time: '17:05', kind: 'shipped', text: 'Found an N+1 query behind the slow shipment list. One join and one index took the p95 from 1.8 s to 240 ms.', tags: ['performance', 'postgres', 'api'], link: 'shipment list fix', project: 'Tracking API' },
  { id: 'e11', daysAgo: 1, time: '10:30', kind: 'learned', text: 'Read about consistent hashing, then wrote a small Go version to see how keys move when a node leaves.', tags: ['go', 'system-design'], project: 'Learning' },
  { id: 'e10', daysAgo: 2, time: '16:20', kind: 'helped', text: 'Wrote the on-call handbook: what each alert means, who to call, and the first three things to check.', tags: ['docs', 'on-call'], link: 'on-call handbook', project: 'On-call and reliability' },
  { id: 'e9', daysAgo: 3, time: '15:10', kind: 'shipped', text: 'Released webhooks for the Tracking API, signed and retried with backoff, so customers can stop polling.', tags: ['api', 'typescript', 'node'], link: 'webhook docs', project: 'Tracking API' },
  { id: 'e8', daysAgo: 4, time: '12:00', kind: 'learned', text: 'Set up tracing with OpenTelemetry on one service and followed a slow request across three hops.', tags: ['observability', 'aws'], project: 'Learning' },
  { id: 'e7', daysAgo: 6, time: '18:30', kind: 'shipped', text: 'Backfilled 40 million rows into the new cluster in batches and checked every table with checksums.', tags: ['migration', 'postgres', 'sql'], project: 'Postgres 16 migration' },
  { id: 'e6', daysAgo: 7, time: '14:45', kind: 'shipped', text: 'Rebuilt the map in the dispatch console in React, so it draws 2,000 vehicles without dropping frames.', tags: ['react', 'typescript', 'performance'], project: 'Dispatch console' },
  { id: 'e5', daysAgo: 8, time: '11:00', kind: 'helped', text: 'Led the review of the weekend outage with the support lead and agreed three fixes.', tags: ['on-call', 'incident'], project: 'On-call and reliability', sensitive: true },
  { id: 'e4', daysAgo: 10, time: '16:00', kind: 'shipped', text: 'Added rate limits and idempotency keys to the Tracking API, so a retry can never create a second shipment.', tags: ['api', 'node', 'testing'], project: 'Tracking API' },
  { id: 'e3', daysAgo: 13, time: '10:10', kind: 'shipped', text: 'Published version 0.4 of Pagewatch, with a status page you can host as plain files.', tags: ['go', 'open-source'], link: 'pagewatch.example', project: 'Pagewatch' },
  // Filled in from the plain-text resume (You, Your resume), so the years before the log are not empty.
  { id: 'r7', daysAgo: 330, time: 'from your resume', kind: 'shipped', text: 'Made the booking page load 38% faster by caching clinic schedules and trimming the bundle. A hack week project that went to production.', tags: ['performance', 'react', 'caching'], project: 'Faster booking page' },
  { id: 'r6', daysAgo: 520, time: 'from your resume', kind: 'shipped', text: 'Built the booking service: slots, holds and reminders behind one API, used by the web and phone apps.', tags: ['api', 'node', 'postgres'], project: 'Booking service' },
  { id: 'r5', daysAgo: 760, time: 'from your resume', kind: 'shipped', text: 'Started the shared design system: 30 React components with tests, used by four teams.', tags: ['react', 'typescript', 'testing'], project: 'Design system' },
  { id: 'r4', daysAgo: 980, time: 'from your resume', kind: 'shipped', text: 'Moved the booking service from one server to containers on AWS, with deploys that drop no requests.', tags: ['aws', 'migration'], project: 'Booking service' },
  { id: 'r3', daysAgo: 1750, time: 'from your resume', kind: 'shipped', text: 'Rewrote the nightly billing job as a queue of small tasks. It went from four hours to 25 minutes.', tags: ['performance', 'sql', 'queues'], project: 'Billing rewrite' },
  { id: 'r2', daysAgo: 2300, time: 'from your resume', kind: 'shipped', text: 'Built the order portal for a retail client: catalogue, basket and order tracking.', tags: ['react', 'api'], project: 'Retail order portal' },
  { id: 'r1', daysAgo: 2900, time: 'from your resume', kind: 'helped', text: 'Built the bill payment screens of a telecom self-care app and guided two interns.', tags: ['react', 'mentoring'], project: 'Telecom self-care app' },
];

// Where the person has worked, each with its industry and its projects. A confidential company is
// never named outside the log: resumes and AI answers use `alias` instead.
export const WORK = [
  { name: 'Quillmate Logistics', industry: 'Logistics', role: 'Senior Software Engineer', years: '05/2026 to now', place: 'Lisbon', confidential: false, alias: 'a logistics software company', projects: ['Postgres 16 migration', 'Tracking API', 'Dispatch console', 'On-call and reliability'] },
  { name: 'Fernhollow Health', industry: 'Health', role: 'Software Engineer', years: '07/2022 to 04/2026', place: 'Pune', confidential: false, alias: 'a health software company', projects: ['Booking service', 'Faster booking page', 'Design system'] },
  { name: 'Mossgate Systems', industry: 'IT Services', role: 'Software Engineer', years: '08/2021 to 06/2022', place: 'Pune', confidential: false, alias: 'an IT services firm', projects: ['Billing rewrite'] },
  { name: 'Bluekettle Studio', industry: 'IT Services', role: 'Junior Software Engineer', years: '03/2018 to 08/2021', place: 'Pune', confidential: false, alias: 'a small software studio', projects: ['Retail order portal', 'Telecom self-care app'] },
  { name: 'Personal', industry: 'Learning and side projects', role: '', years: '', place: '', confidential: false, alias: '', projects: ['Pagewatch', 'Queue Notes', 'Learning'] },
];
export const INDUSTRIES = ['Logistics', 'Health', 'IT Services', 'Software', 'Telecom', 'Banking', 'Retail', 'Other'];
export const PROJECTS = WORK.flatMap((w) => w.projects);
export const companyOf = (project?: string) => WORK.find((w) => w.projects.includes(project ?? ''))?.name ?? 'Personal';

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

/** Entries per day for the last 12 weeks, oldest first. On sample data the older weeks are filled with a
 *  made-up pattern; with `real` every square is counted from the entries. */
export function heat(entries: Entry[], real = false) {
  const days = 84;
  return Array.from({ length: days }, (_, i) => {
    const ago = days - 1 - i;
    const n = entries.filter((e) => e.daysAgo === ago).length;
    return ago > 13 && !real ? [0, 1, 0, 2, 1, 0, 0, 1, 3, 0, 1][(ago * 7) % 11] : n;
  });
}

export const JOBS: Record<string, { title: string; company: string; match: number; note: string }[]> = {
  Saved: [{ title: 'Backend Engineer, Payments', company: 'Sample Payments Co', match: 64, note: 'closes in 9 days' }, { title: 'Developer Tools Engineer', company: 'Sample Tools Co', match: 48, note: 'resume drafted' }],
  Applied: [{ title: 'Senior Backend Engineer', company: 'Sample Cloud Co', match: 86, note: 'applied 4 days ago' }],
  Interview: [{ title: 'Staff Engineer, Platform', company: 'Sample SaaS Co', match: 78, note: 'call on Thursday, 3 pm' }],
  Offer: [],
};
export const PREP = ['Tell me about a migration you led and how you kept it safe', 'A time production was slow and you found the cause', 'How you help the engineers around you get better'];

export const SKILLS = [
  { name: 'System design at larger scale', why: 'your goal: a staff engineer role on a platform team', done: 2, of: 5, steps: ['Write a design doc for one service', 'Review two design docs from other teams', 'Run a load test and write up the limits', 'Present one design to the wider team', 'Write it up in your log'] },
  { name: 'Kubernetes', why: 'asked for in 2 of your matched jobs', done: 1, of: 4, steps: ['Read how deployments and services fit together', 'Run one service on a local cluster', 'Move one staging service onto it', 'Write it up in your log'] },
  { name: 'Go in production', why: 'asked for in 1 matched job', done: 0, of: 4, steps: ['Finish the concurrency chapters', 'Write tests and benchmarks for Pagewatch', 'Build one small service at work in Go', 'Have a Go developer review it'] },
];
export const STRONG = [['Backend APIs', 5], ['React', 5], ['PostgreSQL', 4], ['Performance', 4], ['Migrations', 3]] as [string, number][];

export const PACK = [['Offer letter', true], ['Last three payslips', false], ['Degree certificate', true], ['Identity document', true]] as [string, boolean][];

export const ASK = {
  question: 'What did I do this quarter that made the Tracking API safer to depend on?',
  answer: 'Three things in your log point at that:',
  points: [
    { text: 'You added rate limits and idempotency keys, so a retry can never create a second shipment.', from: 'e4' },
    { text: 'You fixed an N+1 query behind the shipment list, which took the p95 from 1.8 s to 240 ms.', from: 'e12' },
    { text: 'You wrote the on-call handbook, with what each alert means and the first things to check.', from: 'e10' },
  ],
  none: 'I found nothing in your log that says how many customers were affected, so I left that out.',
  ideas: ['What should I bring to my appraisal?', 'Which entries fit a "leadership" question?', 'What have I learned about Go?', 'Summarise last week in three lines'],
};

export const IDEAS = [['Log from GitHub', 124, true], ['Weekly summary email', 31, false], ['Share a public page of your work', 58, false]] as [string, number, boolean][];

// ---- Documents in folders ----
export const FOLDERS = ['Offers and contracts', 'Payslips', 'Certificates', 'Identity', 'Resumes'];
export const FILES = [
  { name: 'Offer letter, Quillmate Logistics', folder: 'Offers and contracts', type: 'PDF', daysAgo: 230, kb: 184 },
  { name: 'Employment contract, Quillmate Logistics', folder: 'Offers and contracts', type: 'PDF', daysAgo: 228, kb: 420 },
  { name: 'Relieving letter, Fernhollow Health', folder: 'Offers and contracts', type: 'PDF', daysAgo: 240, kb: 96 },
  { name: 'December payslip', folder: 'Payslips', type: 'PDF', daysAgo: 1, kb: 92 },
  { name: 'November payslip', folder: 'Payslips', type: 'PDF', daysAgo: 25, kb: 91 },
  { name: 'October payslip', folder: 'Payslips', type: 'PDF', daysAgo: 56, kb: 90 },
  { name: 'Distributed systems course, certificate', folder: 'Certificates', type: 'PDF', daysAgo: 52, kb: 410 },
  { name: 'Degree certificate, Bachelor of Engineering', folder: 'Certificates', type: 'Image', daysAgo: 72, kb: 1240 },
  { name: 'Passport', folder: 'Identity', type: 'Image', daysAgo: 72, kb: 2100 },
  { name: 'Staff Engineer, Platform, v3', folder: 'Resumes', type: 'PDF', daysAgo: 1, kb: 68 },
  { name: 'My old resume', folder: 'Resumes', type: 'Word', daysAgo: 80, kb: 54 },
];
export const size = (kb: number) => (kb >= 1000 ? `${(kb / 1000).toFixed(1)} MB` : `${kb} KB`);

// ---- Resume builder ----
export const VERSIONS = [
  { id: 'v3', name: 'Staff Engineer, Platform', forJob: 'Sample SaaS Co', when: 1, match: 78, note: 'tailored to the job description' },
  { id: 'v2', name: 'Senior Backend Engineer', forJob: 'Sample Cloud Co', when: 4, match: 86, note: 'tailored to the job role' },
  { id: 'v1', name: 'General resume', forJob: 'no job', when: 12, match: 0, note: 'from your own text, plus the log' },
];
export const ACCENTS = ['#14161a', '#ff5a1f', '#1fa59c', '#2456c9', '#7a3fb0', '#b5461c'];

export const SECTION_TYPES = ['Summary', 'Experience', 'Projects', 'Skills', 'Education', 'Certifications', 'Achievements', 'Custom text'] as const;
export type SectionType = (typeof SECTION_TYPES)[number];
/** One line on the resume. `from` is the log entry it was written from, when there is one. */
export type RLine = { id: string; text: string; from?: string };
/** A job, a project or a degree. Dates are "MM/YYYY" or "YYYY"; `end` can also be "Present". */
export type RItem = { id: string; title: string; org: string; place: string; start: string; end: string; lines: RLine[] };
/** A section holds text, items or lines, depending on its type. The other two stay empty. */
export type RSection = { id: string; type: SectionType; title: string; hidden?: boolean; text: string; items: RItem[]; lines: RLine[] };
export type ResumeDoc = { name: string; title: string; contact: RLine[]; sections: RSection[] };

const ln = (id: string, text: string, from?: string): RLine => ({ id, text, from });
const tags = (prefix: string, all: string[]) => all.map((text, i) => ln(`${prefix}${i}`, text));
export const RESUME_SKILLS = ['TypeScript', 'Node.js', 'Go', 'PostgreSQL', 'SQL', 'React', 'REST APIs', 'Webhooks', 'AWS', 'Docker', 'Queues', 'Caching', 'Performance tuning', 'Database migrations', 'Testing', 'CI/CD', 'Observability', 'OpenTelemetry', 'On-call', 'Incident reviews', 'Code review', 'Mentoring', 'System design', 'Technical writing'];
export const RESUME: ResumeDoc = {
  name: PERSON.name,
  title: PERSON.role,
  contact: [ln('c1', 'Lisbon'), ln('c2', 'app.flexmywork.com/p/asha'), ln('c3', 'pagewatch.example')],
  sections: [
    { id: 's-summary', type: 'Summary', title: 'Summary', text: SUMMARY, items: [], lines: [] },
    { id: 's-exp', type: 'Experience', title: 'Experience', text: '', lines: [], items: [
      { id: 'j1', title: 'Senior Software Engineer', org: 'Quillmate Logistics', place: 'Lisbon', start: '05/2026', end: 'Present', lines: [
        ln('j1a', 'Led the move to a new Postgres 16 cluster: 40 million rows backfilled in batches, every table checked with checksums.', 'e7'),
        ln('j1b', 'Cut the shipments table over with dual writes and no downtime.', 'e14'),
        ln('j1c', 'Released signed webhooks with retries for the Tracking API, so customers no longer poll.', 'e9'),
        ln('j1d', 'Fixed an N+1 query behind the shipment list, taking the p95 from 1.8 s to 240 ms.', 'e12'),
        ln('j1e', 'Added rate limits and idempotency keys, so a retried request never creates a second shipment.', 'e4'),
        ln('j1f', 'Rebuilt the dispatch console map in React to draw 2,000 vehicles smoothly.', 'e6'),
      ] },
      { id: 'j2', title: 'Software Engineer', org: 'Fernhollow Health', place: 'Pune', start: '07/2022', end: '04/2026', lines: [
        ln('j2a', 'Owned the booking service used by the web and phone apps.'),
        ln('j2b', 'Built slots, holds and reminders behind one API.', 'r6'),
        ln('j2c', 'Made the booking page load 38% faster by caching schedules and trimming the bundle.', 'r7'),
        ln('j2d', 'Started the shared design system: 30 tested React components used by four teams.', 'r5'),
        ln('j2e', 'Moved the booking service to containers on AWS, with deploys that drop no requests.', 'r4'),
      ] },
      { id: 'j3', title: 'Software Engineer', org: 'Mossgate Systems', place: 'Pune', start: '08/2021', end: '06/2022', lines: [
        ln('j3a', 'Rewrote the nightly billing job as a queue of small tasks, cutting it from four hours to 25 minutes.', 'r3'),
        ln('j3b', 'Turned client requirements into designs and handled fixes independently.'),
      ] },
      { id: 'j4', title: 'Junior Software Engineer', org: 'Bluekettle Studio', place: 'Pune', start: '03/2018', end: '08/2021', lines: [
        ln('j4a', 'Delivered web apps for retail and telecom clients.'),
        ln('j4b', 'Built an order portal with catalogue, basket and order tracking.', 'r2'),
        ln('j4c', 'Built bill payment screens for a telecom self-care app and guided two interns.', 'r1'),
      ] },
    ] },
    { id: 's-skills', type: 'Skills', title: 'Skills', text: '', items: [], lines: tags('k', RESUME_SKILLS) },
    { id: 's-projects', type: 'Projects', title: 'Side projects', text: '', lines: [], items: [
      { id: 'p1', title: 'Pagewatch', org: 'pagewatch.example', place: '', start: '', end: '', lines: [ln('p1a', 'An open-source uptime checker in Go, with a status page you can host as plain files.', 'e3')] },
      { id: 'p2', title: 'Queue Notes', org: 'queue-notes.example', place: '', start: '', end: '', lines: [ln('p2a', 'Short written notes on queues, retries and backoff, with small runnable examples.')] },
    ] },
    { id: 's-ach', type: 'Achievements', title: 'Key achievement', text: '', items: [], lines: [ln('a1', 'Hack week winner: Faster booking page.', 'r7')] },
    { id: 's-edu', type: 'Education', title: 'Education', text: '', lines: [], items: [
      { id: 'd1', title: 'Bachelor of Engineering, Computer Science', org: 'Westfield Institute of Technology', place: 'Jaipur', start: '2012', end: '2016', lines: [] },
    ] },
    { id: 's-cert', type: 'Certifications', title: 'Training', text: '', items: [], lines: [ln('t1', 'Distributed systems, eight-week evening course'), ln('t2', 'Database internals, online course'), ln('t3', 'Cloud architecture, instructor-led')] },
  ],
};

// ---- Jobs: read from a link, and companies to aim for ----
export const FOUND = { url: 'https://careers.example.com/jobs/staff-engineer-platform', title: 'Staff Engineer, Platform', company: 'Sample SaaS Co', place: 'Remote, Europe', match: 78, asks: [['Backend APIs', true], ['PostgreSQL at scale', true], ['Performance work', true], ['On-call and incident reviews', true], ['Kubernetes', false], ['Kafka', false]] as [string, boolean][] };
export const COMPANIES = [
  { name: 'Sample SaaS Co', why: 'A platform team that owns the services every other team builds on', open: 3, ready: 78, gap: ['Kubernetes', 'Kafka'], next: 'Interview on Thursday' },
  { name: 'Sample Cloud Co', why: 'A large backend group, hybrid in Lisbon', open: 5, ready: 86, gap: ['Kubernetes'], next: 'Applied 4 days ago' },
  { name: 'Sample Tools Co', why: 'The one you most want: tools that other developers use every day', open: 1, ready: 48, gap: ['Go in production', 'Kubernetes', 'Public speaking'], next: 'Watching for a platform role' },
];

// ---- Profile and the resume you already have ----
export const PROFILE = {
  headline: 'Senior software engineer, 8+ years. I build backend services and the web apps on top of them.',
  place: 'Lisbon', links: ['pagewatch.example', 'queue-notes.example'],
  work: WORK.filter((w) => w.role).map((w) => [`${w.role}, ${w.name}`, `${w.industry} · ${w.place}`, w.years]),
  skills: ['Backend APIs', 'TypeScript', 'PostgreSQL', 'React', 'Performance', 'Migrations', 'AWS', 'Testing', 'On-call and incidents', 'Code review', 'Mentoring', 'Go'],
};
export const BASE_RESUME = `ASHA R.
Senior Software Engineer

SUMMARY
${SUMMARY}

EXPERIENCE
Senior Software Engineer, Quillmate Logistics, Lisbon (05/2026 to present)
- Led the move to a new Postgres 16 cluster with no downtime
- Signed webhooks with retries for the Tracking API
- Fixed an N+1 query: shipment list p95 from 1.8 s to 240 ms
- Rate limits and idempotency keys on the Tracking API
- Rebuilt the dispatch console map in React
- On-call rota, incident reviews, on-call handbook

Software Engineer, Fernhollow Health, Pune (07/2022 to 04/2026)
- Owner of the booking service used by the web and phone apps
- Slots, holds and reminders behind one API
- Booking page 38% faster (hack week project, went to production)
- Started the shared design system: 30 tested React components
- Moved the booking service to containers on AWS

Software Engineer, Mossgate Systems, Pune (08/2021 to 06/2022)
- Rewrote the nightly billing job as a queue: four hours down to 25 minutes
- Turned client requirements into designs

Junior Software Engineer, Bluekettle Studio, Pune (03/2018 to 08/2021)
- Web apps for retail and telecom clients
- Order portal with catalogue, basket and order tracking
- Bill payment screens for a telecom self-care app; guided two interns

EDUCATION
Bachelor of Engineering, Computer Science, Westfield Institute of Technology, Jaipur, 2012 to 2016

TRAINING AND ACHIEVEMENTS
Hack week winner: Faster booking page
Distributed systems (evening course), Database internals (online), Cloud architecture (instructor-led)

SKILLS
${RESUME_SKILLS.join(', ')}`;

// ---- Ask your log: saved chats. Only the newest CHATS_KEPT are kept; older ones are deleted. ----
export const CHATS_KEPT = 5;
export type Chat = { id: string; title: string; daysAgo: number; turns: number };
export const CHATS: Chat[] = [
  { id: 'c5', title: 'What made the Tracking API safer to depend on?', daysAgo: 0, turns: 2 },
  { id: 'c4', title: 'What should I bring to my appraisal?', daysAgo: 2, turns: 6 },
  { id: 'c3', title: 'Entries that fit a leadership question', daysAgo: 5, turns: 4 },
  { id: 'c2', title: 'Summarise last week in three lines', daysAgo: 8, turns: 2 },
  { id: 'c1', title: 'What have I learned about Go?', daysAgo: 13, turns: 4 },
];
export const USAGE = [['Questions to your log today', 6, 30, ''], ['Chats kept', 5, 5, 'the oldest is deleted when you start a new one'], ['Resumes tailored this month', 3, 10, ''], ['Storage for documents', 4.9, 200, 'MB']] as [string, number, number, string][];

// ---- Career roadmap: from what the log shows to the role the person wants ----
export type Stage = { when: string; title: string; why: string; proof?: string; skills: string[]; project?: { name: string; what: string; tech: string[] }; steps: string[]; done: number };
export const ROADMAPS: Record<string, { from: string; ready: number; months: number; stages: Stage[] }> = {
  'Staff engineer, platform': { from: 'Senior Software Engineer', ready: 72, months: 6, stages: [
    { when: 'Today', title: 'What your log already proves', why: 'Start from strength. A migration with no downtime, API work and performance fixes are the core of a platform role.', proof: 'entries on the Postgres 16 migration, the Tracking API, a p95 fix and the on-call handbook', skills: ['Backend APIs', 'PostgreSQL', 'Performance', 'Migrations'], steps: ['Keep logging a line a day', 'Tag entries with the project'], done: 2 },
    { when: 'Months 1 to 2', title: 'Design in the open', why: 'Staff roles ask for designs that other teams can read and challenge. Your log shows the building, not the design docs.', skills: ['Design docs', 'Trade-offs', 'Reviews across teams'], project: { name: 'Design doc for webhooks at ten times the load', what: 'Write down the limits of today, two ways to go further, and the one you would pick, then take it through review.', tech: ['Queues', 'PostgreSQL', 'Load tests'] }, steps: ['Run a load test', 'Write the design doc', 'Have two teams review it', 'Write it up in your log'], done: 1 },
    { when: 'Months 3 to 4', title: 'Run it like a platform', why: 'Two of your matched jobs ask for Kubernetes. Your log shows containers on AWS, not a cluster.', skills: ['Kubernetes', 'Deploy pipelines', 'Observability'], project: { name: 'Move one staging service to a cluster', what: 'Take the Tracking API in staging onto Kubernetes, with tracing and a rollback you have tried.', tech: ['Kubernetes', 'OpenTelemetry', 'AWS'] }, steps: ['Read how deployments and services fit together', 'Set up a staging cluster', 'Move the service'], done: 0 },
    { when: 'Months 5 to 6', title: 'Make the move', why: 'Apply with a log that shows the last year of platform work, dated.', skills: ['Interviewing', 'Telling the story'], steps: ['Tailor a resume for each role', 'Practise the three likely questions', 'Apply to three roles'], done: 1 },
  ] },
  'Engineering manager': { from: 'Senior Software Engineer', ready: 58, months: 9, stages: [
    { when: 'Today', title: 'What your log already proves', why: 'You already review code every day, pair with new joiners and lead incident reviews.', proof: 'entries on pairing with a new joiner, an on-call handbook and an outage review', skills: ['Code review', 'Mentoring', 'Incident reviews'], steps: ['Log every time you unblock someone'], done: 1 },
    { when: 'Months 1 to 4', title: 'Lead work without the title', why: 'Show you can get a result through other people.', skills: ['Planning', 'Splitting work', 'Giving feedback'], project: { name: 'Lead the next Tracking API release', what: 'Scope it, split the work across three engineers, run the reviews and write the release note.', tech: ['Roadmaps', 'Reviews'] }, steps: ['Ask for a release to lead', 'Run the reviews', 'Collect feedback at the end'], done: 0 },
    { when: 'Months 5 to 9', title: 'Grow the people', why: 'A manager is measured by how the team does, not by their own pull requests.', skills: ['One-to-ones', 'Hiring', 'Career conversations'], project: { name: 'Mentor one engineer for a quarter', what: 'Agree a goal with them, meet every week, and write down what changed at the end.', tech: ['One-to-ones'] }, steps: ['Agree the goal', 'Sit in on two interviews', 'Write up the quarter'], done: 0 },
  ] },
  'Developer tools engineer': { from: 'Senior Software Engineer', ready: 41, months: 12, stages: [
    { when: 'Today', title: 'What your log already proves', why: 'You know what slows engineers down, because you fix it for your own team.', proof: '2 entries: Pagewatch 0.4 in Go, tracing with OpenTelemetry', skills: ['Go', 'Observability', 'Open source'], steps: ['Tag tooling work in your log'], done: 1 },
    { when: 'Months 1 to 4', title: 'Build tools for your own team first', why: 'Nothing in your log shows a tool that other engineers use every week yet.', skills: ['Command line tools', 'CI/CD', 'Go'], project: { name: 'A migration checker', what: 'A command line tool that compares two databases table by table and prints what differs.', tech: ['Go', 'PostgreSQL'] }, steps: ['Build the tool', 'Have three engineers use it', 'Write up what it caught'], done: 1 },
    { when: 'Months 5 to 8', title: 'Work in public', why: 'Matched jobs ask for open-source work and writing. Your log has one project and no talks.', skills: ['Open source', 'Technical writing', 'Public speaking'], project: { name: 'Pagewatch 1.0', what: 'Finish the plugin interface, write the docs, and give one short talk about it.', tech: ['Go', 'Docs'] }, steps: ['Finish the plugin interface', 'Write the docs', 'Give one talk'], done: 0 },
    { when: 'Months 9 to 12', title: 'Make the move', why: 'An internal platform team is the easiest first step.', skills: ['Interviewing'], steps: ['Join one tooling project at work', 'Apply with a log that shows a year of it'], done: 0 },
  ] },
};

// ---- Projects in depth. Names match WORK, so entries in the log count towards them. ----
export const PROJECT_TYPES = ['Company project', 'Side project'] as const;
export type Project = { name: string; company: string; type: (typeof PROJECT_TYPES)[number]; what: string; features: string[]; tech: string[]; skills: string[]; links: string[]; dates: string };
export const PROJECT_INFO: Project[] = [
  { name: 'Postgres 16 migration', company: 'Quillmate Logistics', type: 'Company project', what: 'Moving every service from an old database server to a new Postgres 16 cluster, with no downtime and every table checked.', features: ['Dual writes during the move', 'Backfill in batches', 'Checksums for every table', 'A cutover runbook'], tech: ['PostgreSQL', 'SQL', 'Node.js'], skills: ['Migrations', 'PostgreSQL', 'Planning'], links: ['cutover runbook'], dates: 'Aug 2026 to now' },
  { name: 'Tracking API', company: 'Quillmate Logistics', type: 'Company project', what: 'The API customers use to create shipments and follow them. Webhooks, rate limits and a fast shipment list.', features: ['Signed webhooks with retries', 'Rate limits', 'Idempotency keys', 'Shipment list p95 under 250 ms'], tech: ['TypeScript', 'Node.js', 'PostgreSQL'], skills: ['Backend APIs', 'Performance', 'Code review'], links: ['webhook docs', 'shipment list fix'], dates: 'May 2026 to now' },
  { name: 'Dispatch console', company: 'Quillmate Logistics', type: 'Company project', what: 'The web app dispatchers keep open all day: a live map of vehicles and the jobs assigned to each.', features: ['Live map of 2,000 vehicles', 'Job list beside the map'], tech: ['React', 'TypeScript'], skills: ['React', 'Performance'], links: [], dates: 'Sep 2026 to now' },
  { name: 'On-call and reliability', company: 'Quillmate Logistics', type: 'Company project', what: 'Taking part in the on-call rota and making it calmer: a handbook, clearer alerts and reviews after each incident.', features: ['On-call handbook', 'Incident reviews', 'Alerts with a first step'], tech: ['OpenTelemetry', 'AWS'], skills: ['On-call and incidents', 'Technical writing'], links: ['on-call handbook'], dates: 'Jun 2026 to now' },
  { name: 'Faster booking page', company: 'Fernhollow Health', type: 'Company project', what: 'A hack week project that made the booking page load 38% faster, and then went to production.', features: ['Clinic schedules cached', 'Smaller bundle', 'Before and after measurements'], tech: ['React', 'Caching', 'Node.js'], skills: ['Performance', 'React'], links: [], dates: '2025' },
  { name: 'Booking service', company: 'Fernhollow Health', type: 'Company project', what: 'One service for slots, holds and reminders, used by the web and phone apps, later moved to containers on AWS.', features: ['Slots and holds', 'Reminders', 'Deploys that drop no requests'], tech: ['Node.js', 'PostgreSQL', 'AWS', 'Docker'], skills: ['Backend APIs', 'Migrations'], links: [], dates: '2022 to 2025' },
  { name: 'Design system', company: 'Fernhollow Health', type: 'Company project', what: 'A shared set of 30 React components with tests, so four teams build screens that look and behave the same.', features: ['30 components', 'Tests for each', 'Usage notes'], tech: ['React', 'TypeScript'], skills: ['React', 'Testing'], links: [], dates: '2023 to 2024' },
  { name: 'Billing rewrite', company: 'Mossgate Systems', type: 'Company project', what: 'A nightly billing job rewritten as a queue of small tasks, so one bad record no longer stops the rest.', features: ['Queue of small tasks', 'Retries per task', 'Four hours down to 25 minutes'], tech: ['SQL', 'Queues', 'Node.js'], skills: ['Performance', 'Backend APIs'], links: [], dates: '2021 to 2022' },
  { name: 'Retail order portal', company: 'Bluekettle Studio', type: 'Company project', what: 'An order portal for a retail client: catalogue, basket and order tracking.', features: ['Catalogue', 'Basket', 'Order tracking'], tech: ['React', 'REST APIs'], skills: ['React', 'Backend APIs'], links: [], dates: '2019 to 2021' },
  { name: 'Telecom self-care app', company: 'Bluekettle Studio', type: 'Company project', what: 'The bill payment screens of a self-care app for a telecom client.', features: ['Bill payment screens', 'Payment history'], tech: ['React'], skills: ['React', 'Mentoring'], links: [], dates: '2018 to 2019' },
  { name: 'Pagewatch', company: 'Personal', type: 'Side project', what: 'An open-source uptime checker in Go, with a status page you can host as plain files.', features: ['Checks on a schedule', 'Static status page', 'Alerts by webhook'], tech: ['Go'], skills: ['Go', 'Open source'], links: ['pagewatch.example'], dates: 'Ongoing' },
  { name: 'Queue Notes', company: 'Personal', type: 'Side project', what: 'Short written notes on queues, retries and backoff, each with a small example you can run.', features: ['Notes', 'Runnable examples'], tech: ['TypeScript', 'Go'], skills: ['Technical writing', 'Teaching'], links: ['queue-notes.example'], dates: 'Ongoing' },
  { name: 'Learning', company: 'Personal', type: 'Side project', what: 'Courses, reading and experiments. What you are learning outside the day job.', features: ['Consistent hashing in Go', 'Tracing across three hops'], tech: ['Go', 'OpenTelemetry'], skills: ['System design', 'Observability'], links: [], dates: 'Oct 2026 to now' },
];

// ---- Jobs matched to the profile. A skill counts when log entries carry one of its tags. ----
export const LOG_SKILLS: Record<string, string[]> = {
  'Backend APIs': ['api', 'node'], TypeScript: ['typescript'], PostgreSQL: ['postgres', 'sql'], React: ['react'],
  Performance: ['performance'], Migrations: ['migration'], 'On-call and incidents': ['on-call', 'incident'], 'Code review': ['code-review'], Mentoring: ['mentoring'],
  AWS: ['aws'], Testing: ['testing'], Observability: ['observability'], Go: ['go'], 'Technical writing': ['docs'], 'System design': ['system-design'],
};
export const OPENINGS = [
  { title: 'Staff Engineer, Platform', company: 'Sample SaaS Co', place: 'Remote, Europe', posted: 2, asks: ['Backend APIs', 'PostgreSQL', 'Performance', 'Migrations', 'On-call and incidents', 'Kubernetes'] },
  { title: 'Senior Backend Engineer', company: 'Sample Cloud Co', place: 'Hybrid, Lisbon', posted: 1, asks: ['Backend APIs', 'TypeScript', 'PostgreSQL', 'Testing', 'Code review'] },
  { title: 'Backend Engineer, Payments', company: 'Sample Payments Co', place: 'Remote', posted: 4, asks: ['Backend APIs', 'PostgreSQL', 'AWS', 'Observability', 'Kafka'] },
  { title: 'Senior Frontend Engineer', company: 'Sample Retail Co', place: 'On site', posted: 6, asks: ['React', 'TypeScript', 'Performance', 'Testing', 'Accessibility'] },
  { title: 'Developer Tools Engineer', company: 'Sample Tools Co', place: 'Remote', posted: 3, asks: ['Go', 'Observability', 'Technical writing', 'Kubernetes', 'Public speaking'] },
];
/** How much of a job the log shows. Two or more entries on a skill count in full, one counts half. Private entries are not counted. */
export function matchJob(asks: string[], entries: Entry[]) {
  const rows = asks.map((skill) => ({ skill, n: entries.filter((e) => !e.sensitive && e.tags.some((t) => (LOG_SKILLS[skill] ?? []).includes(t))).length }));
  return { rows, percent: Math.round((rows.reduce((sum, r) => sum + Math.min(r.n, 2), 0) / (asks.length * 2)) * 100) };
}

// ---- Goals: four kinds, each with its own fields ----
export const GOAL_KINDS = ['Job switch', 'Target company', 'Certification', 'Learn a new skill'] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];
/** `due` is "Mon YYYY". `proof` lists log entries that support the goal; `missing` is what the log does not show yet. */
export type Goal = { id: string; kind: GoalKind; title: string; due: string; why: string; fields: Record<string, string>; steps: { text: string; done: boolean }[]; proof: string[]; missing: string[] };
const steps = (all: string[], done: number) => all.map((text, i) => ({ text, done: i < done }));
export const GOALS: Goal[] = [
  { id: 'g1', kind: 'Job switch', title: 'Staff engineer, platform', due: 'Jun 2027', why: 'Your migration, API and performance work is what a platform team hires for.',
    fields: { 'Role you want': 'Staff Engineer, Platform', 'Where': 'Remote in Europe, or Lisbon', 'Kind of company': 'A software company with its own platform team', 'Notice period': '2 months' },
    steps: steps(['Bring the general resume up to date from the log', 'Tailor a resume for a platform role', 'Save five jobs that match', 'Apply to three of them', 'Practise the three likely interview questions', 'First interview'], 3), proof: ['e14', 'e7', 'e12', 'e9', 'e4'], missing: ['Kubernetes', 'Design docs reviewed by other teams', 'Kafka'] },
  { id: 'g2', kind: 'Target company', title: 'Sample Tools Co', due: 'Sep 2027', why: 'The one you most want: tools that other developers use every day. Your log makes you 48% ready today.',
    fields: { 'Company': 'Sample Tools Co', 'Role there': 'Developer Tools Engineer', 'Why this company': 'They build what I reach for every day, and I want to build it too', 'Someone you know there': 'Nobody yet' },
    steps: steps(['Add it to target companies', 'Follow their open roles', 'Build one tool that three engineers use', 'Release Pagewatch 1.0', 'Tailor a resume when a platform role opens', 'Apply'], 2), proof: ['e3', 'e11', 'e8'], missing: ['Go in production', 'Kubernetes', 'Public speaking'] },
  { id: 'g3', kind: 'Certification', title: 'Cloud architecture, professional level', due: 'Mar 2027', why: 'Puts a name on the cloud work in your log. Your training so far is courses, not a certification.',
    fields: { 'Certification': 'Cloud architecture, professional level', 'Given by': 'The cloud provider you use at work', 'Study material': 'The official guide, and your notes from the instructor-led course', 'Exam booked': 'Not yet' },
    steps: steps(['Read the exam guide', 'Finish the practice labs', 'Design one system end to end on paper', 'Two practice exams', 'Book and sit the exam', 'Add the certificate to Documents'], 2), proof: ['r4', 'e8', 'e14'], missing: ['Networking in depth', 'Cost planning'] },
  { id: 'g4', kind: 'Learn a new skill', title: 'System design at larger scale', due: 'Feb 2027', why: 'Asked for in your matched jobs, and the step between senior and staff.',
    fields: { 'Skill': 'System design at larger scale', 'Level to reach': 'A design doc that two other teams have reviewed', 'Hours a week': '3', 'How you will prove it': 'One design taken from doc to production' },
    steps: steps(SKILLS[0].steps, 2), proof: ['e11', 'e8'], missing: ['A design doc reviewed by other teams', 'A load test written up'] },
];

// ---- Public profile at app.flexmywork.com/p/<handle>: a one-page site, and the recruiter chat on it ----
export const HANDLE = 'asha';
export const TAKEN = ['admin', 'engineer', 'developer', 'backend', 'flexmywork'];
export const SITE = {
  oneLine: 'I build backend services and the web apps on top of them.',
  about: 'Senior software engineer with 8+ years in logistics, health and billing software. I take a piece of work from the first measurement to the release, whether it is a migration, a slow endpoint or a new API, and I like leaving a team calmer than I found it.',
  stats: [['8+', 'years'], [`${WORK.filter((w) => w.role).length}`, 'companies'], [`${PROJECT_INFO.filter((p) => p.type === 'Company project').length}`, 'projects'], ['2', 'side projects']] as [string, string][],
  certifications: ['Distributed systems, eight-week evening course', 'Database internals, online course', 'Cloud architecture, instructor-led', 'Hack week winner: Faster booking page'],
  side: [{ name: 'Pagewatch', link: 'pagewatch.example', what: 'An open-source uptime checker in Go, with a status page you can host as plain files.' }, { name: 'Queue Notes', link: 'queue-notes.example', what: 'Short written notes on queues, retries and backoff, with small runnable examples.' }],
};
export const RECRUITER_LIMIT = 3;
export const RECRUITER_CHAT = [
  { q: 'We need someone to own a busy API and its database. Is this person a fit?', a: 'The public log and resume show this as the main thread of the work: the Tracking API at Quillmate Logistics, with webhooks, rate limits and a p95 fix, and a move to a new Postgres 16 cluster with no downtime.', from: ['e9', 'e12', 'e14'] },
  { q: 'Have they worked on the frontend as well?', a: 'Yes. The log shows a dispatch console map rebuilt in React to draw 2,000 vehicles, and earlier a shared design system of 30 React components. Nothing public shows phone app work.', from: ['e6', 'r5'] },
  { q: 'Do they have Kubernetes or Kafka experience?', a: 'The public log shows neither. It shows containers on AWS, tracing with OpenTelemetry and queue work on a billing job. I cannot say more than the log shows.', from: ['r4', 'e8', 'r3'] },
];

// ---- Website: the entries the sample person chose to show on their public page ----
export const WEBSITE_LOG = ['e14', 'e12', 'e9', 'e7', 'e6', 'e3'];
