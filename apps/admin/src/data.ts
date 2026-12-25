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

export const pages = [['/', '3,410', '2m 10s', '14.3%'], ['/blog/why-a-work-log', '1,120', '3m 42s', '6.1%'], ['/contact', '310', '0m 51s', '2.0%'], ['/privacy', '180', '1m 05s', '0%'], ['/terms', '96', '0m 48s', '0%']];

export const feed = [
  ['2 min ago', 'New account', 'sample-person-318 wrote a first entry'],
  ['14 min ago', 'Contact form', 'Question about exporting a résumé'],
  ['1 h ago', 'Payment', 'sample-person-204 moved to the paid plan'],
  ['3 h ago', 'Roadmap', '"Log from GitHub" got 4 new votes'],
  ['5 h ago', 'Wall', 'A new note was pinned'],
  ['Yesterday', 'Newsletter', '"Flexmywork is open" sent to 612 people'],
];

const names = ['Aarav', 'Maya', 'Noah', 'Zara', 'Kabir', 'Elena', 'Ravi', 'Sofia', 'Omar', 'Lin'];
export const users = names.map((n, i) => ({
  name: `${n} (sample)`, joined: `${28 - i * 2} Dec`, last: ['today', 'today', 'yesterday', '2 days ago', '3 days ago', '6 days ago', '9 days ago', '15 days ago', '21 days ago', 'never'][i],
  entries: [42, 31, 27, 19, 14, 9, 6, 3, 1, 0][i], plan: i % 4 === 0 ? 'Paid' : 'Free',
  state: i < 5 ? 'Active' : i < 8 ? 'Quiet' : 'Gone',
}));

export const sends = [['Flexmywork is open', 'product', '612', '58%', '21%', '2', '1 Jan'], ['Welcome', 'everyone new', '612', '71%', '34%', '1', 'on signup'], ['Three ways to log faster', 'tips', '540', '49%', '12%', '3', '8 Jan']];
export const topics = [['Product updates', 598], ['Launch and early access', 571], ['Tips and stories', 540]] as [string, number][];
export const segments = [['waitlist', 612, 'joined before launch'], ['user', 318, 'has an account'], ['wall', 47, 'pinned a note'], ['player', 126, 'saved a typing score'], ['github', 58, 'connected GitHub'], ['paid', 22, 'pays for the hosted version'], ['contributor', 4, 'sent a pull request']] as [string, number, string][];

export const journeys = [
  { name: 'Welcome', when: 'joins the list', state: 'Live', steps: ['Welcome email, at once'], sent: 612, opened: '71%', done: '100%' },
  { name: 'First week', when: 'creates an account', state: 'Draft', steps: ['Day 0: how to write your first entry', 'Day 2: tags and links', 'Day 6: your first week, summed up'], sent: 0, opened: '-', done: '-' },
  { name: 'Come back', when: 'no entry for 14 days', state: 'Draft', steps: ['Day 14: one question to restart the habit'], sent: 0, opened: '-', done: '-' },
  { name: 'First résumé', when: 'makes a first résumé', state: 'Idea', steps: ['At once: how to tailor it for the next job'], sent: 0, opened: '-', done: '-' },
];

export const cases = [
  ['#1042', 'Maya (sample)', 'Cannot download my résumé as PDF', 'Bug', 'Waiting on us', 'High', '14 min'],
  ['#1041', 'Omar (sample)', 'Can I import my old notes?', 'Question', 'Waiting on us', 'Normal', '2 h'],
  ['#1040', 'Elena (sample)', 'Please delete my account', 'Privacy', 'Waiting on us', 'High', '5 h'],
  ['#1039', 'Ravi (sample)', 'Idea: weekly summary email', 'Idea', 'Waiting on them', 'Low', '1 day'],
  ['#1038', 'Lin (sample)', 'Charged twice this month', 'Billing', 'Closed', 'High', '2 days'],
];
export const thread = [['Maya (sample)', '14 min ago', 'When I press Download on my résumé nothing happens. Safari on a Mac.'], ['Flexmywork', 'draft', 'Thanks, Maya. I can reproduce it in Safari and a fix is on its way. In the meantime the download works in Chrome.']];

export const roadmap: Record<string, [string, number][]> = {
  'New': [['Weekly summary email', 31], ['Dark mode on the web app', 18], ['Export everything as Markdown', 12]],
  'Planned': [['Log from GitHub', 124], ['A résumé for each job', 97], ['What to learn next', 66]],
  'Building': [['Daily work log', 140], ['Sign in with a code', 52]],
  'Shipped': [['Email preferences', 23], ['Wall of notes', 19]],
};

export const wall = [['All the best. Ship it on the 1st.', 'today', true], ['Wish I had this five years ago.', 'yesterday', false], ['Finally a résumé tool that does not make things up.', '2 days ago', true], ['Hahahahahhaha', '3 days ago', false]] as [string, string, boolean][];

export const payments = [['3 Jan', 'Lin (sample)', 'Paid plan, monthly', '$8.00', 'Paid'], ['2 Jan', 'Aarav (sample)', 'Paid plan, yearly', '$80.00', 'Paid'], ['2 Jan', 'Kabir (sample)', 'Paid plan, monthly', '$8.00', 'Failed'], ['1 Jan', 'Sofia (sample)', 'Paid plan, monthly', '$8.00', 'Refunded']];
export const aws = [['CloudFront', 0.42], ['Lambda', 0.18], ['DynamoDB', 0.31], ['Email (SES)', 0.07], ['S3', 0.05], ['Cognito', 0]] as [string, number][];

export const releases = [['Web app', '0.1.0', 'not deployed', '-'], ['iOS', '-', 'no store account yet', '-'], ['Android', '-', 'no store account yet', '-'], ['Website', 'live', 'www.flexmywork.com', '25 Dec'], ['API', 'live', 'Node.js 24', '25 Dec']];
export const history = [['25 Dec', 'Website', 'New logo, six-step story, email preferences'], ['25 Dec', 'API', 'Newsletter table with topics and segments'], ['24 Dec', 'Website', 'Flexa, full-screen game'], ['23 Dec', 'API', 'Wall with GIFs, welcome email']];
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

export const blogPosts = [
  ['Why a work log', 'Published', 'The idea', '1,120', '3', '25 Dec'],
  ['How the AI reads your log (and why it cannot invent)', 'Draft', 'How it works', '-', '-', '24 Dec'],
  ['What shipped in the first week', 'Scheduled', 'Changelog', '-', '-', '8 Jan'],
  ['A resume is a summary of a log you never kept', 'Draft', 'The idea', '-', '-', '20 Dec'],
];
export const comments = [
  ['Asha (sample)', 'Why a work log', 'This is exactly my appraisal problem every year. When can I try it?', 'Waiting', '1 h ago'],
  ['Tom (sample)', 'Why a work log', 'Does it work if most of my work is meetings, not code?', 'Waiting', '3 h ago'],
  ['Lin (sample)', 'Why a work log', 'I kept a text file for this for years. Glad someone is building it properly.', 'Approved', 'yesterday'],
  ['unknown', 'Why a work log', 'Great post! Visit my site for cheap followers', 'Spam', 'yesterday'],
];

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
