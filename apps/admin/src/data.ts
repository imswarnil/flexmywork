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
