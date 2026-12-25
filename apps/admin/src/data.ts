// SAMPLE DATA for the admin panel. Nothing here is real. It is shaped like the real thing so the
// screens can be designed; each section will later read from the admin API instead.
const days = Array.from({ length: 30 }, (_, i) => `${i + 6 <= 31 ? i + 6 : i - 25} ${i + 6 <= 31 ? 'Dec' : 'Jan'}`);
const wave = (base: number, grow: number, seed: number) => days.map((_, i) => Math.max(0, Math.round(base + grow * i + Math.sin(i * 1.3 + seed) * base * 0.28 + ((i * 7 + seed * 3) % 5) - 2)));

export const DAYS = days;
export const visitors = wave(110, 4.2, 1);
export const joined = wave(14, 0.7, 2);
export const accounts = wave(6, 0.45, 4);
export const active = wave(38, 3.1, 3);
export const entries = wave(90, 7.5, 5);
export const mrr = days.map((_, i) => Math.round(40 + i * 6.4 + (i % 4) * 3));
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const fmt = (n: number) => n.toLocaleString('en-US');

export const funnel = [
  { stage: 'Visited the site', n: sum(visitors) },
  { stage: 'Joined the list', n: sum(joined) },
  { stage: 'Created an account', n: sum(accounts) },
  { stage: 'Wrote a first entry', n: Math.round(sum(accounts) * 0.76) },
  { stage: 'Still writing in week 2', n: Math.round(sum(accounts) * 0.44) },
  { stage: 'Paying', n: 22 },
];

export const sources = [['Direct', 1840], ['Search', 1320], ['LinkedIn', 980], ['GitHub', 610], ['X', 420], ['Referrals', 260]] as [string, number][];

export const cohorts = [
  { week: '30 Nov', size: 41, kept: [100, 61, 49, 44, 41] },
  { week: '7 Dec', size: 58, kept: [100, 66, 52, 47] },
  { week: '14 Dec', size: 72, kept: [100, 64, 55] },
  { week: '21 Dec', size: 85, kept: [100, 69] },
  { week: '28 Dec', size: 96, kept: [100] },
];

export const pages = [['/', '3,410', '2m 10s', '14.3%'], ['/blog/work-with-ai-keep-what-you-learned', '1,120', '3m 42s', '6.1%'], ['/contact', '310', '0m 51s', '2.0%'], ['/privacy', '180', '1m 05s', '0%'], ['/terms', '96', '0m 48s', '0%']];

export const feed = [
  ['2 min ago', 'New account', 'sample-person-318 wrote a first entry'],
  ['14 min ago', 'Contact form', 'Question about exporting a resume'],
  ['1 h ago', 'Payment', 'sample-person-204 moved to the paid plan'],
  ['3 h ago', 'Board', '"Log from GitHub" got 4 new votes'],
  ['5 h ago', 'Wall', 'A new note was pinned'],
  ['Yesterday', 'Newsletter', '"Flexmywork is open" sent to 612 people'],
];


export const topics = [['Product updates', 598], ['Launch and early access', 571], ['Tips and stories', 540]] as [string, number][];
export const segments = [['waitlist', 612, 'joined before launch'], ['user', 318, 'has an account'], ['wall', 47, 'pinned a note'], ['player', 126, 'saved a typing score'], ['github', 58, 'connected GitHub'], ['paid', 22, 'pays for the hosted version'], ['contributor', 4, 'sent a pull request']] as [string, number, string][];

export const journeys = [
  { name: 'Welcome', when: 'joins the list', state: 'Live', steps: ['Welcome email, at once'], sent: 612, opened: '71%', done: '100%' },
  { name: 'First week', when: 'creates an account', state: 'Draft', steps: ['Day 0: how to write your first entry', 'Day 2: tags and links', 'Day 6: your first week, summed up'], sent: 0, opened: '-', done: '-' },
  { name: 'Come back', when: 'no entry for 14 days', state: 'Draft', steps: ['Day 14: one question to restart the habit'], sent: 0, opened: '-', done: '-' },
  { name: 'First resume', when: 'makes a first resume', state: 'Idea', steps: ['At once: how to tailor it for the next job'], sent: 0, opened: '-', done: '-' },
];

export const cases = [
  ['#1042', 'Maya (sample)', 'Cannot download my resume as PDF', 'Bug', 'Waiting on us', 'High', '14 min'],
  ['#1041', 'Omar (sample)', 'Can I import my old notes?', 'Question', 'Waiting on us', 'Normal', '2 h'],
  ['#1040', 'Elena (sample)', 'Please delete my account', 'Privacy', 'Waiting on us', 'High', '5 h'],
  ['#1039', 'Ravi (sample)', 'Idea: weekly summary email', 'Idea', 'Waiting on them', 'Low', '1 day'],
  ['#1038', 'Lin (sample)', 'Charged twice this month', 'Billing', 'Closed', 'High', '2 days'],
];
export const thread = [['Maya (sample)', '14 min ago', 'When I press Download on my resume nothing happens. Safari on a Mac.'], ['Flexmywork', 'draft', 'Thanks, Maya. I can reproduce it in Safari and a fix is on its way. In the meantime the download works in Chrome.']];


export const wall = [['All the best. Ship it on the 1st.', 'today', true], ['Wish I had this five years ago.', 'yesterday', false], ['Finally a resume tool that does not make things up.', '2 days ago', true], ['Hahahahahhaha', '3 days ago', false]] as [string, string, boolean][];

export const payments = [['3 Jan', 'Lin (sample)', 'Paid plan, monthly', '$8.00', 'Paid'], ['2 Jan', 'Aarav (sample)', 'Paid plan, yearly', '$80.00', 'Paid'], ['2 Jan', 'Kabir (sample)', 'Paid plan, monthly', '$8.00', 'Failed'], ['1 Jan', 'Sofia (sample)', 'Paid plan, monthly', '$8.00', 'Refunded']];
export const aws = [['CloudFront', 0.42], ['Lambda', 0.18], ['DynamoDB', 0.31], ['Email (SES)', 0.07], ['S3', 0.05], ['Cognito', 0]] as [string, number][];

export const releases = [['Web app', '0.1.0', 'not deployed', '-'], ['iOS', '-', 'no store account yet', '-'], ['Android', '-', 'no store account yet', '-'], ['Website', 'live', 'flexmywork.com', '25 Dec'], ['API', 'live', 'Node.js 24', '25 Dec']];
export const flags = [['github-import', 'Off', 'nobody'], ['resume-ai', 'Some', '12 people'], ['roadmap-votes', 'On', 'everyone']];

export const team = [['admin@flexmywork.com', 'Owner', 'email code, every time', 'today']];
export const roles = [
  ['Owner', 'Everything, including adding and removing admins', 'Fixed: admin@flexmywork.com'],
  ['Admin', 'Everything except changing the owner or other admins', 'Owner'],
  ['Moderator', 'Wall, cases and roadmap. No money, no exports', 'Owner or admin'],
  ['Support', 'Read users, reply to cases', 'Owner or admin'],
  ['Viewer', 'Numbers only, read-only', 'Owner or admin'],
];

// ---- Analytics, signals, content, search, journeys and templates (all sample) ----
export const views = wave(260, 9, 6);
export const regions = [['India', 1620, 248, 96], ['United States', 1210, 171, 88], ['United Kingdom', 540, 77, 41], ['Germany', 410, 52, 30], ['Canada', 330, 49, 27], ['Singapore', 250, 38, 22], ['Australia', 210, 29, 15], ['Other', 583, 68, 55]] as [string, number, number, number][];
export const devices = [['Desktop', 58], ['Phone', 37], ['Tablet', 5]] as [string, number][];
export const referrers = [['linkedin.com', 980], ['google.com', 910], ['github.com', 610], ['chatgpt.com', 240], ['x.com', 420], ['claude.ai', 130], ['perplexity.ai', 110]] as [string, number][];
export const features = [['Wrote an entry', 204], ['Asked the log', 118], ['Made a resume', 87], ['Matched a job', 64], ['Uploaded a document', 51], ['Opened the learning plan', 43]] as [string, number][];

export const signals = [
  { id: 'heavy-free', name: 'Heavy users, not paying', n: 14, about: 'Use it most days but are on the free plan. The best people to offer the paid plan.', rule: [['entries in 30 days', '≥ 20'], ['plan', '= Free'], ['account age', '≥ 14 days']], action: 'Start journey: Offer the paid plan' },
  { id: 'ready', name: 'Hit the free limit', n: 9, about: 'Tried a paid feature in the last 7 days and were stopped.', rule: [['paid feature tried', '≥ 1 in 7 days'], ['plan', '= Free']], action: 'Send: What the paid plan adds' },
  { id: 'slipping', name: 'Slipping away', n: 23, about: 'Wrote often, then stopped.', rule: [['entries, days 30 to 15 ago', '≥ 6'], ['entries, last 14 days', '= 0']], action: 'Start journey: Come back' },
  { id: 'stuck', name: 'New and stuck', n: 31, about: 'Made an account, never wrote a first entry.', rule: [['account age', '≥ 2 days'], ['entries', '= 0']], action: 'Send: Your first entry in one minute' },
  { id: 'champions', name: 'Champions', n: 6, about: 'Pay, write most days and brought someone else.', rule: [['plan', '= Paid'], ['referrals', '≥ 1']], action: 'Ask for a story for the blog' },
];
export const heavy = [
  ['Maya (sample)', 96, '31', '4', 'India', ['power-user', 'beta'], '2 days ago'],
  ['Noah (sample)', 91, '28', '6', 'United States', ['power-user'], 'today'],
  ['Zara (sample)', 84, '26', '2', 'United Kingdom', ['power-user', 'asked-for-teams'], 'today'],
  ['Kabir (sample)', 80, '24', '3', 'India', ['student'], 'yesterday'],
  ['Elena (sample)', 77, '22', '5', 'Germany', ['power-user'], 'today'],
  ['Ravi (sample)', 71, '21', '1', 'Singapore', [], '3 days ago'],
] as [string, number, string, string, string, string[], string][];
export const userTags = [['power-user', 41], ['beta', 28], ['student', 19], ['asked-for-teams', 7], ['press', 2]] as [string, number][];


export const queries = [['work log app', '1,840', '212', '11.5%', '4.2'], ['how to keep a work log', '1,310', '164', '12.5%', '6.1'], ['resume from work history ai', '960', '71', '7.4%', '9.8'], ['brag document template', '2,400', '58', '2.4%', '14.3'], ['flexmywork', '310', '241', '77.7%', '1.0']];
export const bots = [['GPTBot', 412], ['ClaudeBot', 388], ['PerplexityBot', 204], ['Google-Extended', 190], ['Bingbot', 176], ['OAI-SearchBot', 141], ['Applebot-Extended', 62]] as [string, number][];
export const aiAnswers = [['ChatGPT', '240', '"best way to track work achievements"'], ['Claude', '130', '"apps that build a resume from a work log"'], ['Perplexity', '110', '"work log tools for engineers"'], ['Google AI overview', '86', '"how to keep a work log"']];
// These rows are true today; the admin will check them on each deploy.
export const readiness = [
  ['robots.txt welcomes search and AI crawlers by name', 'Done'], ['llms.txt and llms-full.txt, kept in step with the page', 'Done'], ['Sitemap, with every public page', 'Done'],
  ['Structured data: Organization, WebSite, SoftwareApplication, FAQPage, BlogPosting', 'Done'], ['RSS feed for the blog', 'Done'], ['Questions answered in plain sentences (FAQ on the homepage)', 'Done'],
  ['Google Search Console verified and sitemap submitted', 'Missing'], ['Bing Webmaster Tools verified', 'Missing'],
];

export const flow = { name: 'First week', trigger: 'Creates an account', people: 0 };
export const templates = [
  { id: 'welcome', name: 'Welcome', subject: 'You are on the list', used: 'Welcome journey', h: 'You are in.', p: 'Flexmywork opens on 1 January 2027. Here is what you will be able to do on day one.', cta: 'See what is coming' },
  { id: 'first-entry', name: 'Your first entry', subject: 'One minute, one entry', used: 'First week, day 0', h: 'Write one line about today.', p: 'What did you finish, fix or learn? One or two lines is enough. That is the whole habit.', cta: 'Write my first entry' },
  { id: 'week', name: 'Your week', subject: 'Your first week, summed up', used: 'First week, day 6', h: 'You wrote {{entries}} entries this week.', p: 'Here is what they add up to, and the one skill your log shows most.', cta: 'Open my log' },
  { id: 'comeback', name: 'Come back', subject: 'What did you do this fortnight?', used: 'Come back', h: 'Two weeks is easy to forget.', p: 'Answer one question and your log is up to date again.', cta: 'Answer in one line' },
  { id: 'paid', name: 'Offer the paid plan', subject: 'You use this a lot', used: 'Heavy users, not paying', h: 'You have written {{entries}} entries.', p: 'The paid plan turns them into a resume for any job, in a minute.', cta: 'See the paid plan' },
  { id: 'update', name: 'Product update', subject: 'What changed this month', used: 'Newsletter', h: 'New this month', p: 'Three things shipped, and one thing you voted for is being built.', cta: 'Read the update' },
];

// ---- Health and limits (sample) ----
export const blocked = wave(18, 0.9, 7);
export const automations = [
  ['Keep the newest 5 chats per person', 'deletes older chats and their messages', 'on every new chat', '2 min ago', 'Healthy'],
  ['Remove accounts that never confirmed their email', 'after 7 days', 'daily, 2 am', '5 h ago', 'Healthy'],
  ['Clear unfinished uploads', 'files that were started and never saved, after 1 day', 'storage rule', 'always on', 'Healthy'],
  ['Expire counters and one-time codes', 'rows delete themselves', 'database rule', 'always on', 'Healthy'],
  ['Refresh the search index of changed entries', 'only the entries that changed', 'on every edit', '1 min ago', 'Healthy'],
  ['Stop sending to addresses that bounce or complain', 'protects the sending reputation', 'on every bounce', 'yesterday', 'Healthy'],
  ['Empty deleted accounts for good', '30 days after the person asked', 'daily, 3 am', '4 h ago', 'Healthy'],
  ['Stop the paid services at the monthly budget', 'email and database writes stop at $40', 'budget rule', 'never triggered', 'Healthy'],
  ['Check that last night\'s backup can be restored', 'restores one table to a scratch copy', 'weekly', '3 days ago', 'Healthy'],
];
export const limits = [
  ['Entries a day', '100', '500', 'stops scripted flooding of the log'],
  ['Length of one entry', '2,000 characters', '5,000 characters', 'an entry is a note, not a file'],
  ['Questions to the log a day', '30', '300', 'the main AI cost'],
  ['Resumes tailored a month', '10', '100', 'the largest AI calls'],
  ['Chats kept', '5', '50', 'storage'],
  ['Documents', '200 MB', '5 GB', 'storage'],
  ['Requests a minute, per person', '60', '120', 'stops scraping and runaway scripts'],
  ['Sign-up attempts an hour, per network address', '5', '5', 'stops fake accounts'],
];
export const flagged = [
  ['sample-person-611', '412 questions in one hour', 'Slowed', 'limited to 1 request a second for a day', '20 min ago'],
  ['network address ending .44', '38 sign-ups in ten minutes', 'Blocked', 'blocked for 24 hours', '2 h ago'],
  ['sample-person-290', 'uploads look like a file dump, not documents', 'Watching', 'nothing yet', 'yesterday'],
];

// ---- Board: one table for everything people send and everything we plan (sample) ----
// `log` is the changelog entry that closed the row; `into` is the row it was merged into.
export type BoardRow = { id: string; title: string; type: string; votes: number; state: string; priority: string; release: string; source: string; log?: string; into?: string };
export const BOARD_TYPES = ['idea', 'feedback', 'suggestion', 'bug', 'issue', 'fix', 'plan'];
export const BOARD_STATES = ['New', 'Planned', 'In progress', 'Shipped', 'Declined', 'Merged'];
export const BOARD_RELEASES = ['December 2026', 'January 2027', 'February 2027', 'Later', 'No release yet'];
const row = (n: number, title: string, type: string, votes: number, state: string, priority: string, release: string, source: string, log?: string): BoardRow => ({ id: `B-${n}`, title, type, votes, state, priority, release, source, log });
export const board: BoardRow[] = [
  row(101, 'Daily work log', 'plan', 140, 'In progress', 'P0', 'January 2027', 'team'),
  row(102, 'Log from GitHub', 'idea', 124, 'Planned', 'P1', 'February 2027', 'wall'),
  row(103, 'A resume for each job', 'plan', 97, 'Planned', 'P1', 'January 2027', 'team'),
  row(104, 'What to learn next', 'idea', 66, 'Planned', 'P2', 'February 2027', 'app'),
  row(105, 'Sign in with a code', 'plan', 52, 'In progress', 'P0', 'January 2027', 'team'),
  row(106, 'Weekly summary email', 'suggestion', 31, 'New', 'P2', 'No release yet', 'contact form'),
  row(107, 'Send me a summary every Friday', 'suggestion', 9, 'New', 'P3', 'No release yet', 'wall'),
  row(108, 'Email preferences', 'plan', 23, 'Shipped', 'P1', 'December 2026', 'team', 'v0-3'),
  row(109, 'Wall of notes', 'idea', 19, 'Shipped', 'P2', 'December 2026', 'team', 'v0-2'),
  row(110, 'Dark mode on the web app', 'suggestion', 18, 'New', 'P3', 'Later', 'app'),
  row(111, 'Export everything as Markdown', 'idea', 12, 'Planned', 'P2', 'Later', 'contact form'),
  row(112, 'Resume download does nothing in Safari', 'bug', 7, 'In progress', 'P0', 'January 2027', 'contact form'),
  row(113, 'Charged twice in one month', 'issue', 2, 'In progress', 'P0', 'January 2027', 'contact form'),
  row(114, 'Welcome email arrived twice', 'bug', 4, 'Shipped', 'P1', 'December 2026', 'contact form', 'v0-3'),
  row(115, 'Typing game score did not save on phones', 'fix', 3, 'Shipped', 'P2', 'December 2026', 'team', 'v0-2'),
  row(116, 'The form on the contact page looks cramped', 'feedback', 5, 'Shipped', 'P3', 'December 2026', 'wall', 'v0-3'),
  row(117, 'Goals: a skill, a certificate or a target company', 'idea', 44, 'Planned', 'P2', 'February 2027', 'app'),
  row(118, 'A public profile page with my own handle', 'idea', 58, 'Planned', 'P1', 'February 2027', 'wall'),
  row(119, 'Jobs that match my log', 'idea', 39, 'New', 'P2', 'Later', 'app'),
  row(120, 'Folders for documents', 'suggestion', 16, 'New', 'P3', 'Later', 'app'),
  row(121, 'It is hard to tell what the product does from the first screen', 'feedback', 11, 'Shipped', 'P1', 'December 2026', 'wall', 'v0-3'),
  row(122, 'Let the AI write entries for me', 'idea', 8, 'Declined', 'P3', 'No release yet', 'wall'),
  row(123, 'Leaderboard of projects', 'plan', 27, 'Planned', 'P2', 'February 2027', 'team'),
  row(124, 'GitHub import, please', 'idea', 14, 'New', 'P3', 'No release yet', 'contact form'),
];

// ---- Changelog: what went out, in the words the public site shows (sample) ----
// Each line is [text, the Board row it closed].
export type LogEntry = { id: string; version: string; date: string; title: string; summary: string; emailed: boolean; groups: { New: [string, string?][]; Better: [string, string?][]; Fixed: [string, string?][] } };
export const changelog: LogEntry[] = [
  { id: 'v0-3', version: '0.3', date: '25 Dec 2026', title: 'Choose which emails you get', summary: 'You can now pick the topics you want to hear about, and the first screen says what Flexmywork is in one line.', emailed: true, groups: {
    New: [['Email preferences: choose product updates, launch news or tips', 'B-108']],
    Better: [['The first screen explains the product in six short steps', 'B-121'], ['More room in the contact form', 'B-116']],
    Fixed: [['The welcome email could arrive twice', 'B-114']] } },
  { id: 'v0-2', version: '0.2', date: '24 Dec 2026', title: 'A wall of notes', summary: 'Leave a short note, with a GIF if you like, for everyone who visits.', emailed: false, groups: {
    New: [['Wall of notes, open to everyone on the list', 'B-109']],
    Better: [],
    Fixed: [['Typing game scores now save on phones', 'B-115']] } },
  { id: 'v0-1', version: '0.1', date: '20 Dec 2026', title: 'The list opens', summary: 'Sign up and get one email on the day Flexmywork launches, 1 January 2027.', emailed: false, groups: {
    New: [['The website and the launch list']], Better: [], Fixed: [] } },
];

// ---- Blog, comments and reactions (sample) ----
export const blogPosts = [
  { title: 'How to remember the work you do with AI', status: 'Published', tag: 'The idea', views: '1,120', comments: 3, likes: 86, dislikes: 4, date: '25 Dec', slug: 'why-a-work-log', summary: 'Most of what you do at work is gone from memory within a year. A minute a day of writing it down fixes that.' },
  { title: 'How the AI reads your log (and why it cannot invent)', status: 'Draft', tag: 'How it works', views: '-', comments: 0, likes: 0, dislikes: 0, date: '24 Dec', slug: 'how-the-ai-reads-your-log', summary: '' },
  { title: 'What shipped in the first week', status: 'Scheduled', tag: 'Changelog', views: '-', comments: 0, likes: 0, dislikes: 0, date: '8 Jan', slug: 'what-shipped-in-the-first-week', summary: 'Seven days after opening: what went out, what broke and what is next.' },
  { title: 'A resume is a summary of a log you never kept', status: 'Draft', tag: 'The idea', views: '-', comments: 0, likes: 0, dislikes: 0, date: '20 Dec', slug: 'a-resume-is-a-summary', summary: '' },
];
export const blogTags = ['The idea', 'How it works', 'Changelog', 'Stories'];
export const blogBody = `Try to list what you did at work in March. Not the project names: the **actual things**.

## The file you upload is not your career

AI can already rewrite a resume for a job in seconds. But it only knows the file you give it.

> A resume is a summary of a log most people never kept.

## A minute a day

Flexmywork starts with the smallest habit that works:

- one short entry about what you did
- a tag or a link if you have one
- nothing else

Later you can [ask your log](/blog/how-the-ai-reads-your-log) anything.`;
export const comments = [
  { who: 'sample-person-104', post: 'How to remember the work you do with AI', text: 'This is exactly my appraisal problem every year. When can I try it?', state: 'Waiting', when: '1 h ago', likes: 12, dislikes: 0 },
  { who: 'sample-person-221', post: 'How to remember the work you do with AI', text: 'Does it work if most of my work is meetings, not code?', state: 'Waiting', when: '3 h ago', likes: 7, dislikes: 1 },
  { who: 'sample-person-087', post: 'How to remember the work you do with AI', text: 'I kept a text file for this for years. Glad someone is building it properly.', state: 'Approved', when: 'yesterday', likes: 23, dislikes: 0 },
  { who: 'unknown', post: 'How to remember the work you do with AI', text: 'Great post! Visit my site for cheap followers', state: 'Spam', when: 'yesterday', likes: 0, dislikes: 9 },
];

// ---- Newsletter sends (sample). Counts are people. ----
export const sends = [
  { subject: 'Three ways to log faster', to: 'Tips and stories', when: '22 Dec', sent: 540, delivered: 537, opened: 265, clicked: 65, unsubscribed: 3, state: 'Sent' },
  { subject: 'Choose which emails you get', to: 'Product updates', when: '25 Dec', sent: 598, delivered: 596, opened: 347, clicked: 126, unsubscribed: 2, state: 'Sent' },
  { subject: 'Welcome', to: 'everyone new', when: 'on signup', sent: 612, delivered: 610, opened: 435, clicked: 208, unsubscribed: 1, state: 'Live' },
  { subject: 'Flexmywork is open', to: 'Launch and early access', when: '1 Jan, 9:00', sent: 571, delivered: 0, opened: 0, clicked: 0, unsubscribed: 0, state: 'Scheduled' },
];
export const LIST_SIZE = 612;

// ---- Users (sample). Names are placeholders, addresses end in example.com. ----
const last = ['today', 'today', 'yesterday', '2 days ago', '3 days ago', '6 days ago', '9 days ago', '15 days ago', '21 days ago', 'never'];
const tagSets = [['power-user', 'beta'], ['power-user'], ['student'], ['beta'], [], ['asked-for-teams'], [], ['student'], [], []];
export const users = [104, 118, 131, 149, 162, 177, 190, 204, 233, 251].map((n, i) => {
  const count = [42, 31, 27, 19, 14, 9, 6, 3, 1, 0][i], plan = i % 4 === 0 ? 'Paid' : 'Free';
  return {
    name: `sample-person-${n}`, email: `sample-person-${n}@example.com`, joined: `${28 - i * 2} Dec`, last: last[i], entries: count, plan,
    role: i === 0 ? 'Contributor' : 'Member', state: i < 5 ? 'Active' : i < 8 ? 'Quiet' : 'Gone', tags: tagSets[i], country: ['India', 'United States', 'India', 'United Kingdom', 'Germany', 'India', 'Canada', 'Singapore', 'United States', 'Australia'][i],
    // usage today or this month, against the limits on the Health page: [what, used, free limit, paid limit, unit]
    usage: [['Entries today', Math.min(count, [6, 4, 3, 2, 2, 0, 0, 0, 0, 0][i]), 100, 500, ''], ['Questions to the log today', [22, 28, 9, 4, 3, 0, 0, 0, 0, 0][i], 30, 300, ''], ['Resumes tailored this month', [14, 9, 6, 2, 3, 1, 0, 0, 0, 0][i], 10, 100, ''], ['Documents', [1240, 180, 96, 40, 610, 12, 4, 0, 0, 0][i], 200, 5000, ' MB']] as [string, number, number, number, string][],
  };
});
export const PLANS = ['Free', 'Paid'];
export const USER_ROLES = ['Member', 'Contributor', 'Tester'];

// ---- Analytics detail (sample) ----
export const places = [
  ['India', 'Maharashtra', 520], ['India', 'Karnataka', 430], ['India', 'Delhi', 290], ['India', 'Telangana', 210],
  ['United States', 'California', 410], ['United States', 'New York', 260], ['United States', 'Texas', 190],
  ['United Kingdom', 'England', 470], ['Germany', 'Berlin', 180], ['Canada', 'Ontario', 200], ['Singapore', 'Singapore', 250], ['Australia', 'New South Wales', 120],
] as [string, string, number][];
// [page, views, visitors, seconds on page, pages per visit from here, share who left]
export const topPages = [
  ['/', 3410, 2680, 130, 2.4, 38], ['/blog/work-with-ai-keep-what-you-learned', 1120, 960, 222, 1.9, 44], ['/blog', 640, 510, 48, 2.8, 22], ['/leaderboard', 420, 330, 95, 2.1, 41],
  ['/contact', 310, 280, 51, 1.3, 63], ['/privacy', 180, 170, 65, 1.2, 71], ['/terms', 96, 90, 48, 1.1, 78],
] as [string, number, number, number, number, number][];
export const stay = [['Under 10 seconds', 1420], ['10 to 30 seconds', 1180], ['30 seconds to 1 minute', 960], ['1 to 3 minutes', 1010], ['3 to 10 minutes', 470], ['Over 10 minutes', 113]] as [string, number][];
export const sourceKinds = [['Direct', 1840, 132, 2.2], ['Search', 1320, 141, 2.6], ['Social', 1400, 88, 1.7], ['AI assistants', 480, 176, 2.9], ['Other sites', 113, 74, 1.5]] as [string, number, number, number][];
export const clock = (s: number) => `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s`;
