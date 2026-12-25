// Every person, employer and place in this file is made up. The app's web build is public, so nothing real goes here.
// SAMPLE DATA. One person's working life, so every screen tells the same story: a Salesforce and
// CRM Analytics engineer. Work content only, no contact details. Nothing here is saved; what you
// add or change is kept only until the page is reloaded.
export type Kind = 'shipped' | 'learned' | 'helped';
export type Entry = { id: string; daysAgo: number; time: string; text: string; kind: Kind; tags: string[]; link?: string; project?: string; sensitive?: boolean };

export const PERSON = { name: 'Asha R.', role: 'Salesforce Engineer', company: 'Brightpath Learning', goal: 'GTM Salesforce engineer', initials: 'AR' };
export const SUMMARY = 'Salesforce and CRM Analytics engineer with 7+ years building analytics for sales operations, opportunity management, quote-to-cash, marketing and customer service. Strong in the Salesforce platform, data preparation, automation, SAQL, data modelling and reporting. Delivers analytics projects end to end, from KPI definition to production dashboards. Now expanding into AI tools.';

export const ENTRIES: Entry[] = [
  { id: 'e14', daysAgo: 0, time: '11:40', kind: 'shipped', text: 'Added the help-desk tab to Dashboard Hub, so people can raise a dashboard request without leaving Salesforce.', tags: ['lwc', 'apex', 'crm-analytics'], link: 'Dashboard Hub', project: 'Dashboard Hub' },
  { id: 'e13', daysAgo: 0, time: '09:15', kind: 'helped', text: 'Walked the Marketing team through the new SEO dashboard and wrote down the KPI definitions they asked about.', tags: ['stakeholders', 'marketing'], project: 'Marketing and SEO dashboards' },
  { id: 'e12', daysAgo: 1, time: '17:05', kind: 'shipped', text: 'Rebuilt the opportunity recipe after finding duplicate rows from a join. Sales Performance now agrees with the source reports.', tags: ['data-prep', 'recipes', 'data-quality'], link: 'opportunity recipe', project: 'Sales dashboards' },
  { id: 'e11', daysAgo: 1, time: '10:30', kind: 'learned', text: 'Read how Claude Code works through a repository, then tried it on the Apex controller behind Dashboard Hub.', tags: ['ai', 'claude-code'], project: 'Learning' },
  { id: 'e10', daysAgo: 2, time: '16:20', kind: 'helped', text: 'Wrote the KPI glossary: one definition for each number that Sales, Marketing and Service all use.', tags: ['docs', 'kpi', 'stakeholders'], link: 'KPI glossary', project: 'Qlik Sense to CRM Analytics' },
  { id: 'e9', daysAgo: 3, time: '15:10', kind: 'shipped', text: 'Released the Upsell dashboard with an exploration table, so managers can go from a total to the accounts behind it.', tags: ['dashboards', 'saql', 'sales'], link: 'Upsell dashboard', project: 'Sales dashboards' },
  { id: 'e8', daysAgo: 4, time: '12:00', kind: 'learned', text: 'Built a first n8n flow that posts a note when a dataset refresh fails.', tags: ['n8n', 'automation', 'ai'], project: 'Learning' },
  { id: 'e7', daysAgo: 6, time: '18:30', kind: 'shipped', text: 'Moved the last Qlik Sense sales app to CRM Analytics and checked every KPI against the old numbers.', tags: ['migration', 'crm-analytics', 'kpi'], project: 'Qlik Sense to CRM Analytics' },
  { id: 'e6', daysAgo: 7, time: '14:45', kind: 'shipped', text: 'Linked top-of-funnel SEO data to sales activity in one dashboard, so Marketing can see which pages lead to pipeline.', tags: ['dashboards', 'marketing', 'data-modelling'], project: 'Marketing and SEO dashboards' },
  { id: 'e5', daysAgo: 8, time: '11:00', kind: 'helped', text: 'Went through the regional targets with the Sales Operations lead before the quarterly review.', tags: ['sales', 'stakeholders'], project: 'Sales dashboards', sensitive: true },
  { id: 'e4', daysAgo: 10, time: '16:00', kind: 'shipped', text: 'Standardised how win rate and pipeline coverage are calculated across the Sales Performance and Sales Efficiency dashboards.', tags: ['kpi', 'saql', 'dashboards'], project: 'Sales dashboards' },
  { id: 'e3', daysAgo: 13, time: '10:10', kind: 'shipped', text: 'Published a new lesson on bindings, with a working example dashboard, on Dashboard School.', tags: ['teaching', 'bindings', 'crm-analytics'], link: 'analytics-academy.example', project: 'Dashboard School' },
  // Filled in from the plain-text resume (You, Your resume), so the years before the log are not empty.
  { id: 'r7', daysAgo: 330, time: 'from your resume', kind: 'shipped', text: 'Launched Unified CPQ Insights, which shows configuration and pricing in one view. The whole team adopted it.', tags: ['cpq', 'dashboards', 'sales'], project: 'Unified CPQ Insights' },
  { id: 'r6', daysAgo: 520, time: 'from your resume', kind: 'shipped', text: 'Built AE productivity dashboards: Account Insight Cards, Performance Trackers and Cross-Sell Views.', tags: ['dashboards', 'sales', 'crm-analytics'], project: 'AE productivity dashboards' },
  { id: 'r5', daysAgo: 760, time: 'from your resume', kind: 'shipped', text: 'Integrated Snowflake as the single source of truth for the Sales Operations dashboards.', tags: ['snowflake', 'data-modelling'], project: 'Snowflake as one source' },
  { id: 'r4', daysAgo: 980, time: 'from your resume', kind: 'shipped', text: 'Kept dashboards accurate through org restructures with cleanup and field-deprecation projects.', tags: ['data-quality', 'cleanup'], project: 'Snowflake as one source' },
  { id: 'r3', daysAgo: 1750, time: 'from your resume', kind: 'shipped', text: 'Redesigned and optimised CRM Analytics dashboards using SAQL, bindings, dataflows and recipes.', tags: ['dashboards', 'saql', 'data-prep'], project: 'Dashboard redesign' },
  { id: 'r2', daysAgo: 2300, time: 'from your resume', kind: 'shipped', text: 'Built dashboards for Trade Promotion Management packaged apps: datasets, dataflows, SAQL, bindings and dashboard JSON.', tags: ['dashboards', 'saql', 'data-prep'], project: 'Trade Promotion Management analytics' },
  { id: 'r1', daysAgo: 2900, time: 'from your resume', kind: 'helped', text: 'Built Sales Cloud dashboards for a telecom client and guided junior team members.', tags: ['dashboards', 'sales', 'team'], project: 'Telecom Sales Cloud dashboards' },
];

// Where the person has worked, each with its industry and its projects. A confidential company is
// never named outside the log: resumes and AI answers use `alias` instead.
export const WORK = [
  { name: 'Brightpath Learning', industry: 'Education', role: 'Salesforce Engineer', years: '05/2026 to now', place: 'Lisbon', confidential: false, alias: 'an international education company', projects: ['Qlik Sense to CRM Analytics', 'Dashboard Hub', 'Sales dashboards', 'Marketing and SEO dashboards'] },
  { name: 'Relaywave', industry: 'Software', role: 'Salesforce GTM Analytics Engineer', years: '07/2022 to 04/2026', place: 'Pune', confidential: false, alias: 'a cloud communications company', projects: ['AE productivity dashboards', 'Unified CPQ Insights', 'Snowflake as one source'] },
  { name: 'Northgate Systems', industry: 'IT Services', role: 'Salesforce CRM Analytics Consultant', years: '08/2021 to 06/2022', place: 'Pune', confidential: false, alias: 'a global IT services firm', projects: ['Dashboard redesign'] },
  { name: 'Halden Consulting', industry: 'IT Services', role: 'Salesforce Engineer', years: '03/2018 to 08/2021', place: 'Pune', confidential: false, alias: 'a global consulting firm', projects: ['Trade Promotion Management analytics', 'Telecom Sales Cloud dashboards'] },
  { name: 'Personal', industry: 'Learning and side projects', role: '', years: '', place: '', confidential: false, alias: '', projects: ['Dashboard School', 'Flexmywork', 'Learning'] },
];
export const INDUSTRIES = ['Education', 'Software', 'IT Services', 'Consumer goods', 'Telecom', 'Banking', 'Retail', 'Other'];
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
  Saved: [{ title: 'Revenue Operations Analyst', company: 'Sample Payments Co', match: 64, note: 'closes in 9 days' }, { title: 'AI Automation Engineer, GTM', company: 'Sample Tools Co', match: 48, note: 'resume drafted' }],
  Applied: [{ title: 'Senior CRM Analytics Developer', company: 'Sample Cloud Co', match: 86, note: 'applied 4 days ago' }],
  Interview: [{ title: 'GTM Salesforce Engineer', company: 'Sample SaaS Co', match: 78, note: 'call on Thursday, 3 pm' }],
  Offer: [],
};
export const PREP = ['Tell me about a dashboard that changed how a sales team works', 'A time the numbers were wrong and you fixed the data behind them', 'How you get several teams to agree on one KPI definition'];

export const SKILLS = [
  { name: 'AI tools for Salesforce work', why: 'your goal: a GTM Salesforce engineer role', done: 2, of: 5, steps: ['Use Claude Code on one Apex class', 'Build one n8n flow', 'Try Agentforce in a sandbox', 'Automate one weekly dataset check', 'Write it up in your log'] },
  { name: 'Revenue Cloud', why: 'asked for in 2 of your matched jobs', done: 1, of: 4, steps: ['Read how it differs from CPQ', 'Set up products and pricing in a sandbox', 'Rebuild one CPQ insight on its data', 'Write it up in your log'] },
  { name: 'Apex beyond controllers', why: 'asked for in 1 matched job', done: 0, of: 4, steps: ['Triggers and bulk patterns', 'Write tests for the Dashboard Hub controller', 'Build one integration with a callout', 'Review one production class with a developer'] },
];
export const STRONG = [['CRM Analytics dashboards', 7], ['KPI design', 3], ['Work with stakeholders', 3], ['Data preparation', 3], ['SAQL', 4]] as [string, number][];

export const PACK = [['Offer letter', true], ['Last three payslips', false], ['Degree certificate', true], ['Identity document', true]] as [string, boolean][];

export const ASK = {
  question: 'What did I do this quarter that helped Sales and Marketing trust the same numbers?',
  answer: 'Three things in your log point at that:',
  points: [
    { text: 'You wrote a KPI glossary with one definition for each number that Sales, Marketing and Service use.', from: 'e10' },
    { text: 'You standardised how win rate and pipeline coverage are calculated across two sales dashboards.', from: 'e4' },
    { text: 'You rebuilt the opportunity recipe after finding duplicate rows, so Sales Performance agrees with the source reports.', from: 'e12' },
  ],
  none: 'I found nothing in your log that puts a number on the result, so I left that out.',
  ideas: ['What should I bring to my appraisal?', 'Which entries fit a "stakeholder" question?', 'What have I learned about AI tools?', 'Summarise last week in three lines'],
};

export const IDEAS = [['Log from GitHub', 124, true], ['Weekly summary email', 31, false], ['Share a public page of your work', 58, false]] as [string, number, boolean][];

// ---- Documents in folders ----
export const FOLDERS = ['Offers and contracts', 'Payslips', 'Certificates', 'Identity', 'Resumes'];
export const FILES = [
  { name: 'Offer letter, Brightpath Learning', folder: 'Offers and contracts', type: 'PDF', daysAgo: 230, kb: 184 },
  { name: 'Employment contract, Brightpath Learning', folder: 'Offers and contracts', type: 'PDF', daysAgo: 228, kb: 420 },
  { name: 'Relieving letter, Relaywave', folder: 'Offers and contracts', type: 'PDF', daysAgo: 240, kb: 96 },
  { name: 'December payslip', folder: 'Payslips', type: 'PDF', daysAgo: 1, kb: 92 },
  { name: 'November payslip', folder: 'Payslips', type: 'PDF', daysAgo: 25, kb: 91 },
  { name: 'October payslip', folder: 'Payslips', type: 'PDF', daysAgo: 56, kb: 90 },
  { name: 'Einstein Analytics ANC301, training certificate', folder: 'Certificates', type: 'PDF', daysAgo: 52, kb: 410 },
  { name: 'Degree certificate, Bachelor of Engineering', folder: 'Certificates', type: 'Image', daysAgo: 72, kb: 1240 },
  { name: 'Passport', folder: 'Identity', type: 'Image', daysAgo: 72, kb: 2100 },
  { name: 'GTM Salesforce Engineer, v3', folder: 'Resumes', type: 'PDF', daysAgo: 1, kb: 68 },
  { name: 'My old resume', folder: 'Resumes', type: 'Word', daysAgo: 80, kb: 54 },
];
export const size = (kb: number) => (kb >= 1000 ? `${(kb / 1000).toFixed(1)} MB` : `${kb} KB`);

// ---- Resume builder ----
export const VERSIONS = [
  { id: 'v3', name: 'GTM Salesforce Engineer', forJob: 'Sample SaaS Co', when: 1, match: 78, note: 'tailored to the job description' },
  { id: 'v2', name: 'Senior CRM Analytics Developer', forJob: 'Sample Cloud Co', when: 4, match: 86, note: 'tailored to the job role' },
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
export const RESUME_SKILLS = ['Salesforce', 'CRM Analytics', 'SAQL', 'Bindings', 'SQL', 'JSON', 'Claude Code', 'Sales Cloud', 'Service Cloud', 'CPQ', 'Data Modelling', 'n8n', 'Data Preparation', 'Salesforce Admin', 'Automation', 'UI/UX', 'Sales Operations', 'Apex', 'LWC', 'Business Intelligence', 'Pipeline Management', 'Business Analysis', 'Communication', 'Documentation', 'Requirement Gathering', 'User Stories'];
export const RESUME: ResumeDoc = {
  name: PERSON.name,
  title: PERSON.role,
  contact: [ln('c1', 'Lisbon'), ln('c2', 'flexmywork.com/asha'), ln('c3', 'analytics-academy.example')],
  sections: [
    { id: 's-summary', type: 'Summary', title: 'Summary', text: SUMMARY, items: [], lines: [] },
    { id: 's-exp', type: 'Experience', title: 'Experience', text: '', lines: [], items: [
      { id: 'j1', title: 'Salesforce Engineer', org: 'Brightpath Learning', place: 'Lisbon', start: '05/2026', end: 'Present', lines: [
        ln('j1a', 'Led the move from Qlik Sense to Salesforce CRM Analytics, checking every KPI against the old numbers.', 'e7'),
        ln('j1b', 'Built Dashboard Hub, an LWC and Apex hub that embeds CRM Analytics dashboards in one view with standard KPIs, help-desk tabs and in-app requests.', 'e14'),
        ln('j1c', 'Delivered dashboards for Sales Performance, Sales Efficiency and Upsell, with exploration tables for detailed analysis.', 'e9'),
        ln('j1d', 'Built marketing and SEO dashboards that link top-of-funnel activity to sales activity.', 'e6'),
        ln('j1e', 'Standardised KPI calculations, fixed data-quality issues and rebuilt recipes and datasets with Sales, Marketing and Service stakeholders.', 'e4'),
      ] },
      { id: 'j2', title: 'Salesforce GTM Analytics Engineer', org: 'Relaywave', place: 'Pune', start: '07/2022', end: '04/2026', lines: [
        ln('j2a', 'Owned CRM Analytics for Sales Operations.'),
        ln('j2b', 'Built AE productivity dashboards: Account Insight Cards, Performance Trackers and Cross-Sell Views.', 'r6'),
        ln('j2c', 'Delivered Sales Performance, Customer Service, lead funnel, funnel-velocity, forecast, pipeline and opportunity dashboards, with advanced SAQL drill-downs.'),
        ln('j2d', 'Launched Unified CPQ Insights, showing configuration and pricing in one view. Adopted team-wide.', 'r7'),
        ln('j2e', 'Integrated Snowflake as the single source of truth and kept dashboards accurate through org restructures with cleanup and field-deprecation projects.', 'r5'),
      ] },
      { id: 'j3', title: 'Salesforce CRM Analytics Consultant', org: 'Northgate Systems', place: 'Pune', start: '08/2021', end: '06/2022', lines: [
        ln('j3a', 'Redesigned and optimised CRM Analytics dashboards using SAQL, bindings, dataflows and recipes.', 'r3'),
        ln('j3b', 'Turned requirements into dashboard designs and handled enhancements and fixes independently.'),
      ] },
      { id: 'j4', title: 'Salesforce Engineer', org: 'Halden Consulting', place: 'Pune', start: '03/2018', end: '08/2021', lines: [
        ln('j4a', 'Delivered CRM Analytics for Consumer Goods (Trade Promotion Management) and Telecom clients.'),
        ln('j4b', 'Built dashboards for TPM packaged apps and Sales Cloud: datasets, dataflows, SAQL, bindings and dashboard JSON.', 'r2'),
        ln('j4c', 'Handled data preparation, modelling and validation, and guided junior team members.', 'r1'),
      ] },
    ] },
    { id: 's-skills', type: 'Skills', title: 'Skills', text: '', items: [], lines: tags('k', RESUME_SKILLS) },
    { id: 's-projects', type: 'Projects', title: 'Side projects', text: '', lines: [], items: [
      { id: 'p1', title: 'Dashboard School', org: 'analytics-academy.example', place: '', start: '', end: '', lines: [ln('p1a', 'A CRM Analytics learning site with dashboards, lessons and examples.', 'e3')] },
      { id: 'p2', title: 'Flexmywork', org: 'flexmywork.com', place: '', start: '', end: '', lines: [ln('p2a', 'A work log you can use to tailor your resume from what you worked on.')] },
    ] },
    { id: 's-ach', type: 'Achievements', title: 'Key achievement', text: '', items: [], lines: [ln('a1', 'Tweek Week project: Unified CPQ Insights.', 'r7')] },
    { id: 's-edu', type: 'Education', title: 'Education', text: '', lines: [], items: [
      { id: 'd1', title: 'Bachelor of Engineering, Computer Science', org: 'Westfield Institute of Technology', place: 'Jaipur', start: '2012', end: '2016', lines: [] },
    ] },
    { id: 's-cert', type: 'Certifications', title: 'Training', text: '', items: [], lines: [ln('t1', 'Einstein Analytics ANC101, instructor-led'), ln('t2', 'Einstein Analytics ANC201, instructor-led'), ln('t3', 'Einstein Analytics ANC301, instructor-led')] },
  ],
};

// ---- Jobs: read from a link, and companies to aim for ----
export const FOUND = { url: 'https://careers.example.com/jobs/gtm-salesforce-engineer', title: 'GTM Salesforce Engineer', company: 'Sample SaaS Co', place: 'Remote, Europe', match: 78, asks: [['CRM Analytics', true], ['Sales Operations dashboards', true], ['CPQ', true], ['Apex and LWC', true], ['Revenue Cloud', false], ['Agentforce', false]] as [string, boolean][] };
export const COMPANIES = [
  { name: 'Sample SaaS Co', why: 'A go-to-market systems team that owns Salesforce end to end', open: 3, ready: 78, gap: ['Revenue Cloud', 'Agentforce'], next: 'Interview on Thursday' },
  { name: 'Sample Cloud Co', why: 'A large CRM Analytics practice, hybrid in Lisbon', open: 5, ready: 86, gap: ['Einstein Discovery'], next: 'Applied 4 days ago' },
  { name: 'Sample Tools Co', why: 'The one you most want: AI automation for sales teams', open: 1, ready: 48, gap: ['Agentforce', 'Python', 'Prompt design'], next: 'Watching for a GTM role' },
];

// ---- Profile and the resume you already have ----
export const PROFILE = {
  headline: 'Salesforce and CRM Analytics engineer, 7+ years. I turn sales data into dashboards people use.',
  place: 'Lisbon', links: ['analytics-academy.example', 'flexmywork.com'],
  work: WORK.filter((w) => w.role).map((w) => [`${w.role}, ${w.name}`, `${w.industry} · ${w.place}`, w.years]),
  skills: ['CRM Analytics', 'SAQL', 'Data Preparation', 'Sales Operations', 'CPQ', 'Apex', 'LWC', 'Data Modelling', 'Sales Cloud', 'Service Cloud', 'n8n', 'Claude Code'],
};
export const BASE_RESUME = `ASHA R.
Salesforce Engineer

SUMMARY
${SUMMARY}

EXPERIENCE
Salesforce Engineer, Brightpath Learning, Lisbon (05/2026 to present)
- Led the move from Qlik Sense to Salesforce CRM Analytics
- Built Dashboard Hub, an LWC and Apex hub embedding CRM Analytics dashboards in one view
- Dashboards for Sales Performance, Sales Efficiency and Upsell
- Marketing and SEO dashboards linking top-of-funnel to sales activity
- Standardised KPI calculations, fixed data-quality issues, rebuilt recipes and datasets

Salesforce GTM Analytics Engineer, Relaywave, Pune (07/2022 to 04/2026)
- CRM Analytics owner for Sales Operations
- AE productivity dashboards: Account Insight Cards, Performance Trackers, Cross-Sell Views
- Lead funnel, funnel-velocity, forecast, pipeline and opportunity dashboards
- Launched Unified CPQ Insights, adopted team-wide
- Integrated Snowflake as single source of truth

Salesforce CRM Analytics Consultant, Northgate Systems, Pune (08/2021 to 06/2022)
- Redesigned and optimised CRM Analytics dashboards (SAQL, bindings, dataflows, recipes)
- Turned requirements into dashboard designs

Salesforce Engineer, Halden Consulting, Pune (03/2018 to 08/2021)
- CRM Analytics for Consumer Goods (Trade Promotion Management) and Telecom
- Dashboards for TPM packaged apps and Sales Cloud
- Data preparation, modelling, validation; guided junior team members

EDUCATION
Bachelor of Engineering, Computer Science, Westfield Institute of Technology, Jaipur, 2012 to 2016

TRAINING AND ACHIEVEMENTS
Tweek Week project: Unified CPQ Insights
Einstein Analytics ANC101, ANC201, ANC301 (instructor-led)

SKILLS
${RESUME_SKILLS.join(', ')}`;

// ---- Ask your log: saved chats. Only the newest CHATS_KEPT are kept; older ones are deleted. ----
export const CHATS_KEPT = 5;
export type Chat = { id: string; title: string; daysAgo: number; turns: number };
export const CHATS: Chat[] = [
  { id: 'c5', title: 'What helped Sales and Marketing trust the same numbers?', daysAgo: 0, turns: 2 },
  { id: 'c4', title: 'What should I bring to my appraisal?', daysAgo: 2, turns: 6 },
  { id: 'c3', title: 'Entries that fit a stakeholder question', daysAgo: 5, turns: 4 },
  { id: 'c2', title: 'Summarise last week in three lines', daysAgo: 8, turns: 2 },
  { id: 'c1', title: 'What have I learned about AI tools?', daysAgo: 13, turns: 4 },
];
export const USAGE = [['Questions to your log today', 6, 30, ''], ['Chats kept', 5, 5, 'the oldest is deleted when you start a new one'], ['Resumes tailored this month', 3, 10, ''], ['Storage for documents', 4.9, 200, 'MB']] as [string, number, number, string][];

// ---- Career roadmap: from what the log shows to the role the person wants ----
export type Stage = { when: string; title: string; why: string; proof?: string; skills: string[]; project?: { name: string; what: string; tech: string[] }; steps: string[]; done: number };
export const ROADMAPS: Record<string, { from: string; ready: number; months: number; stages: Stage[] }> = {
  'GTM Salesforce engineer': { from: 'Salesforce Engineer', ready: 72, months: 6, stages: [
    { when: 'Today', title: 'What your log already proves', why: 'Start from strength. Sales Operations dashboards, CPQ insights and KPI work are the core of a go-to-market role.', proof: 'entries on sales dashboards, KPI definitions, CPQ and work with Sales, Marketing and Service', skills: ['CRM Analytics', 'Sales Operations', 'CPQ', 'KPI design'], steps: ['Keep logging a line a day', 'Tag entries with the project'], done: 2 },
    { when: 'Months 1 to 2', title: 'Own more of the platform', why: 'GTM roles ask for Apex, LWC and automation, not only analytics. Your log shows one LWC and Apex project.', skills: ['Apex', 'LWC', 'Flows'], project: { name: 'Extend Dashboard Hub', what: 'Add a request queue with an Apex trigger and tests, so requests are routed without anyone doing it by hand.', tech: ['Apex', 'LWC', 'Flows'] }, steps: ['Write tests for the controller', 'Build the request queue', 'Have a developer review it', 'Write it up in your log'], done: 1 },
    { when: 'Months 3 to 4', title: 'Quote-to-cash beyond dashboards', why: 'Two of your matched jobs ask for Revenue Cloud. Your log shows CPQ insight work, not setup.', skills: ['Revenue Cloud', 'CPQ setup', 'Pricing rules'], project: { name: 'Rebuild one CPQ insight on Revenue Cloud', what: 'Set up products and pricing in a sandbox, then rebuild one view from Unified CPQ Insights on its data.', tech: ['Revenue Cloud', 'CRM Analytics'] }, steps: ['Read how Revenue Cloud differs from CPQ', 'Set up a sandbox', 'Rebuild the view'], done: 0 },
    { when: 'Months 5 to 6', title: 'Make the move', why: 'Apply with a log that shows the last year of go-to-market work, dated.', skills: ['Interviewing', 'Telling the story'], steps: ['Tailor a resume for each role', 'Practise the three likely questions', 'Apply to three roles'], done: 1 },
  ] },
  'CRM Analytics lead': { from: 'Salesforce Engineer', ready: 64, months: 9, stages: [
    { when: 'Today', title: 'What your log already proves', why: 'You already deliver analytics projects end to end and have guided junior team members.', proof: 'entries on a KPI glossary, a team walkthrough and standard KPI calculations', skills: ['Delivery', 'KPI design', 'Documentation'], steps: ['Log every time you unblock someone'], done: 1 },
    { when: 'Months 1 to 4', title: 'Lead work without the title', why: 'Show you can get a result through other people.', skills: ['Planning', 'Reviewing', 'Giving feedback'], project: { name: 'Lead the next dashboard release', what: 'Scope it with stakeholders, split the work, review the recipes and SAQL, write the release note.', tech: ['Roadmaps', 'Reviews'] }, steps: ['Ask for a release to lead', 'Run the reviews', 'Collect feedback at the end'], done: 0 },
    { when: 'Months 5 to 9', title: 'Set the standards', why: 'A lead decides how the team builds, not only what.', skills: ['Dataset design standards', 'Governance', 'Mentoring'], project: { name: 'Write the team guide', what: 'How datasets are named, how KPIs are defined and how a dashboard is reviewed before release.', tech: ['Documentation'] }, steps: ['Draft the guide', 'Mentor one teammate for a quarter', 'Present it to the team'], done: 0 },
  ] },
  'AI automation engineer': { from: 'Salesforce Engineer', ready: 34, months: 12, stages: [
    { when: 'Today', title: 'What your log already proves', why: 'You know the data and the people who use it. That is the hard half.', proof: '2 entries: Claude Code on an Apex controller, a first n8n flow', skills: ['Claude Code', 'n8n', 'Salesforce data'], steps: ['Tag AI work in your log'], done: 1 },
    { when: 'Months 1 to 4', title: 'Automate your own work first', why: 'Nothing in your log shows an automation that runs every week yet.', skills: ['n8n', 'APIs', 'Prompt design'], project: { name: 'A weekly dataset check', what: 'A flow that checks each dataset refresh, compares key totals with last week and writes a short note.', tech: ['n8n', 'Salesforce API', 'Claude'] }, steps: ['Build the flow', 'Run it for a month', 'Write up what it caught'], done: 1 },
    { when: 'Months 5 to 8', title: 'Agents inside Salesforce', why: 'Matched jobs ask for Agentforce. Your log has nothing on it.', skills: ['Agentforce', 'Actions', 'Testing agents'], project: { name: 'An agent that answers dashboard questions', what: 'In a sandbox, an agent that answers "where do I find this number" from the KPI glossary.', tech: ['Agentforce', 'Apex'] }, steps: ['Try Agentforce in a sandbox', 'Build the agent', 'Show it to two stakeholders'], done: 0 },
    { when: 'Months 9 to 12', title: 'Make the move', why: 'An internal project is the easiest first step.', skills: ['Python basics', 'Evaluation'], steps: ['Join one AI project at work', 'Apply with a log that shows a year of it'], done: 0 },
  ] },
};

// ---- Projects in depth. Names match WORK, so entries in the log count towards them. ----
export const PROJECT_TYPES = ['Company project', 'Side project'] as const;
export type Project = { name: string; company: string; type: (typeof PROJECT_TYPES)[number]; what: string; features: string[]; tech: string[]; skills: string[]; links: string[]; dates: string };
export const PROJECT_INFO: Project[] = [
  { name: 'Dashboard Hub', company: 'Brightpath Learning', type: 'Company project', what: 'One place in Salesforce for every CRM Analytics dashboard: standard KPIs, help-desk tabs and requests, without leaving the app.', features: ['Dashboards embedded in one view', 'Standard KPIs on top', 'Help-desk tabs', 'In-app requests'], tech: ['LWC', 'Apex', 'CRM Analytics'], skills: ['Apex and LWC', 'UI/UX', 'CRM Analytics'], links: ['Dashboard Hub'], dates: 'Aug 2026 to now' },
  { name: 'Qlik Sense to CRM Analytics', company: 'Brightpath Learning', type: 'Company project', what: 'Moving reporting from Qlik Sense to Salesforce CRM Analytics, with every KPI checked against the old numbers.', features: ['Recipes and datasets rebuilt', 'KPI glossary shared by three teams', 'Old and new numbers compared'], tech: ['CRM Analytics', 'Recipes', 'Qlik Sense'], skills: ['Data preparation', 'KPI design', 'Migration'], links: ['KPI glossary'], dates: 'May 2026 to now' },
  { name: 'Sales dashboards', company: 'Brightpath Learning', type: 'Company project', what: 'Sales Performance, Sales Efficiency and Upsell dashboards, each with an exploration table for the detail behind a total.', features: ['Sales Performance', 'Sales Efficiency', 'Upsell', 'Exploration tables'], tech: ['CRM Analytics', 'SAQL', 'Bindings'], skills: ['SAQL', 'KPI design', 'Sales Operations'], links: ['Upsell dashboard', 'opportunity recipe'], dates: 'Jun 2026 to now' },
  { name: 'Marketing and SEO dashboards', company: 'Brightpath Learning', type: 'Company project', what: 'Dashboards that link top-of-funnel marketing and SEO activity to what Sales does next.', features: ['SEO pages linked to pipeline', 'Funnel from visit to sales activity'], tech: ['CRM Analytics', 'Recipes'], skills: ['Marketing analytics', 'Data modelling'], links: [], dates: 'Sep 2026 to now' },
  { name: 'Unified CPQ Insights', company: 'Relaywave', type: 'Company project', what: 'Configuration and pricing in one view for the sales team. A Tweek Week project that the whole team adopted.', features: ['Config and pricing in one view', 'Drill-down by quote'], tech: ['CRM Analytics', 'CPQ', 'SAQL'], skills: ['CPQ', 'SAQL', 'Sales Operations'], links: [], dates: '2025' },
  { name: 'AE productivity dashboards', company: 'Relaywave', type: 'Company project', what: 'What an account executive needs each morning: Account Insight Cards, Performance Trackers and Cross-Sell Views.', features: ['Account Insight Cards', 'Performance Trackers', 'Cross-Sell Views'], tech: ['CRM Analytics', 'SAQL', 'Bindings'], skills: ['Sales Operations', 'UI/UX'], links: [], dates: '2023 to 2025' },
  { name: 'Snowflake as one source', company: 'Relaywave', type: 'Company project', what: 'Snowflake became the single source of truth for Sales Operations dashboards, kept accurate through org restructures.', features: ['Snowflake integration', 'Cleanup projects', 'Field deprecation'], tech: ['Snowflake', 'CRM Analytics', 'SQL'], skills: ['Data modelling', 'Data quality'], links: [], dates: '2022 to 2024' },
  { name: 'Dashboard redesign', company: 'Northgate Systems', type: 'Company project', what: 'Existing CRM Analytics dashboards redesigned and made faster, from requirement to release.', features: ['Dashboard designs from requirements', 'Enhancements and fixes'], tech: ['SAQL', 'Bindings', 'Dataflows', 'Recipes'], skills: ['SAQL', 'Requirement gathering'], links: [], dates: '2021 to 2022' },
  { name: 'Trade Promotion Management analytics', company: 'Halden Consulting', type: 'Company project', what: 'CRM Analytics for consumer goods clients, built on the Trade Promotion Management packaged apps.', features: ['Datasets and dataflows', 'Dashboards in dashboard JSON'], tech: ['Einstein Analytics', 'SAQL', 'JSON'], skills: ['Data preparation', 'Data modelling'], links: [], dates: '2018 to 2021' },
  { name: 'Telecom Sales Cloud dashboards', company: 'Halden Consulting', type: 'Company project', what: 'Sales Cloud dashboards for a telecom client, with validation of the data behind them.', features: ['Sales Cloud dashboards', 'Data validation'], tech: ['Sales Cloud', 'Einstein Analytics'], skills: ['Sales Cloud', 'Mentoring'], links: [], dates: '2018 to 2021' },
  { name: 'Dashboard School', company: 'Personal', type: 'Side project', what: 'A CRM Analytics learning site with dashboards, lessons and examples.', features: ['Lessons', 'Example dashboards', 'SAQL and bindings walkthroughs'], tech: ['CRM Analytics', 'SAQL', 'Bindings'], skills: ['Teaching', 'Writing docs'], links: ['analytics-academy.example'], dates: 'Ongoing' },
  { name: 'Flexmywork', company: 'Personal', type: 'Side project', what: 'A work log you can use to tailor your resume from what you worked on.', features: ['A line a day', 'Resume tailored from the log', 'Public page of your work'], tech: ['Claude Code', 'AWS', 'Astro', 'Expo'], skills: ['Product', 'AI tools'], links: ['flexmywork.com'], dates: 'Ongoing' },
  { name: 'Learning', company: 'Personal', type: 'Side project', what: 'Courses, reading and experiments. What you are learning outside the day job.', features: ['Claude Code on an Apex class', 'A first n8n flow'], tech: ['Claude Code', 'n8n'], skills: ['AI tools', 'Automation'], links: [], dates: 'Oct 2026 to now' },
];

// ---- Jobs matched to the profile. A skill counts when log entries carry one of its tags. ----
export const LOG_SKILLS: Record<string, string[]> = {
  'CRM Analytics': ['crm-analytics', 'dashboards'], SAQL: ['saql'], 'Data preparation': ['data-prep', 'recipes'], 'Data modelling': ['data-modelling'],
  'Sales Operations': ['sales'], 'KPI design': ['kpi'], 'Work with stakeholders': ['stakeholders'], 'Apex and LWC': ['apex', 'lwc'], CPQ: ['cpq'],
  Snowflake: ['snowflake'], 'Marketing analytics': ['marketing'], Automation: ['automation', 'n8n'], 'AI tools': ['ai', 'claude-code'], 'Data quality': ['data-quality'], Documentation: ['docs'],
};
export const OPENINGS = [
  { title: 'GTM Salesforce Engineer', company: 'Sample SaaS Co', place: 'Remote, Europe', posted: 2, asks: ['CRM Analytics', 'Sales Operations', 'CPQ', 'Apex and LWC', 'Data modelling', 'Revenue Cloud'] },
  { title: 'Senior CRM Analytics Developer', company: 'Sample Cloud Co', place: 'Hybrid, Lisbon', posted: 1, asks: ['CRM Analytics', 'SAQL', 'Data preparation', 'KPI design', 'Work with stakeholders'] },
  { title: 'Revenue Operations Analyst', company: 'Sample Payments Co', place: 'Remote', posted: 4, asks: ['Sales Operations', 'KPI design', 'Snowflake', 'Marketing analytics', 'dbt'] },
  { title: 'Salesforce Developer', company: 'Sample Retail Co', place: 'On site', posted: 6, asks: ['Apex and LWC', 'Automation', 'Data quality', 'Flows', 'Integrations'] },
  { title: 'AI Automation Engineer, GTM', company: 'Sample Tools Co', place: 'Remote', posted: 3, asks: ['AI tools', 'Automation', 'CRM Analytics', 'Agentforce', 'Python'] },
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
  { id: 'g1', kind: 'Job switch', title: 'GTM Salesforce engineer', due: 'Jun 2027', why: 'Your sales operations, CPQ and KPI work is what a go-to-market team hires for.',
    fields: { 'Role you want': 'GTM Salesforce Engineer', 'Where': 'Remote in Europe, or Lisbon', 'Kind of company': 'A software company with its own sales operations team', 'Notice period': '2 months' },
    steps: steps(['Bring the general resume up to date from the log', 'Tailor a resume for a GTM role', 'Save five jobs that match', 'Apply to three of them', 'Practise the three likely interview questions', 'First interview'], 3), proof: ['r7', 'r6', 'e4', 'e9', 'e14'], missing: ['Revenue Cloud setup', 'Agentforce', 'Apex beyond controllers'] },
  { id: 'g2', kind: 'Target company', title: 'Sample Tools Co', due: 'Sep 2027', why: 'The one you most want: AI automation for sales teams. Your log makes you 48% ready today.',
    fields: { 'Company': 'Sample Tools Co', 'Role there': 'AI Automation Engineer, GTM', 'Why this company': 'They build what I want to learn next, for the people I already work with', 'Someone you know there': 'Nobody yet' },
    steps: steps(['Add it to target companies', 'Follow their open roles', 'Build one automation that runs every week', 'Try Agentforce in a sandbox', 'Tailor a resume when a GTM role opens', 'Apply'], 2), proof: ['e8', 'e11', 'e6'], missing: ['Agentforce', 'Python', 'Prompt design'] },
  { id: 'g3', kind: 'Certification', title: 'CRM Analytics and Einstein Discovery Consultant', due: 'Mar 2027', why: 'Puts a name on seven years of CRM Analytics work. Your training so far is instructor-led courses, not a certification.',
    fields: { 'Certification': 'CRM Analytics and Einstein Discovery Consultant', 'Given by': 'Salesforce', 'Study material': 'Trailhead, and the notes from ANC301', 'Exam booked': 'Not yet' },
    steps: steps(['Read the exam guide', 'Finish the Trailhead trail', 'Build one Einstein Discovery story', 'Two practice exams', 'Book and sit the exam', 'Add the certificate to Documents'], 2), proof: ['e12', 'e9', 'r3', 'e3'], missing: ['Einstein Discovery stories', 'Security and sharing in depth'] },
  { id: 'g4', kind: 'Learn a new skill', title: 'AI tooling: Claude Code and n8n', due: 'Feb 2027', why: 'Asked for in your matched jobs, and the fastest way to take routine checks off your week.',
    fields: { 'Skill': 'AI tooling: Claude Code and n8n', 'Level to reach': 'Used every week at work', 'Hours a week': '3', 'How you will prove it': 'One automated dataset check running for a month' },
    steps: steps(SKILLS[0].steps, 2), proof: ['e11', 'e8'], missing: ['An automation that runs every week', 'Agentforce'] },
];

// ---- Public profile at flexmywork.com/<handle>: a one-page site, and the recruiter chat on it ----
export const HANDLE = 'asha';
export const TAKEN = ['admin', 'salesforce', 'analytics', 'engineer', 'flexmywork'];
export const SITE = {
  oneLine: 'I turn sales data into dashboards people use.',
  about: 'Salesforce and CRM Analytics engineer with 7+ years in sales operations, quote-to-cash, marketing and customer service analytics. I take a project from the KPI definition to the dashboard in production, and I am now adding AI tools to that work.',
  stats: [['7+', 'years'], [`${WORK.filter((w) => w.role).length}`, 'companies'], [`${PROJECT_INFO.filter((p) => p.type === 'Company project').length}`, 'projects'], ['2', 'side projects']] as [string, string][],
  certifications: ['Einstein Analytics ANC101, instructor-led', 'Einstein Analytics ANC201, instructor-led', 'Einstein Analytics ANC301, instructor-led', 'Tweek Week project: Unified CPQ Insights'],
  side: [{ name: 'Dashboard School', link: 'analytics-academy.example', what: 'A CRM Analytics learning site with dashboards, lessons and examples.' }, { name: 'Flexmywork', link: 'flexmywork.com', what: 'A work log you can use to tailor your resume from what you worked on.' }],
};
export const RECRUITER_LIMIT = 3;
export const RECRUITER_CHAT = [
  { q: 'We need someone to own CRM Analytics for our sales team. Is this person a fit?', a: 'The public log and resume show this as the main thread of the work: CRM Analytics owner for Sales Operations at Relaywave, and at Brightpath Learning the Sales Performance, Sales Efficiency and Upsell dashboards.', from: ['r6', 'e9', 'e4'] },
  { q: 'Have they built anything beyond dashboards, in Apex or LWC?', a: 'Yes, one project: Dashboard Hub, an LWC and Apex hub that embeds dashboards in one view with help-desk tabs and in-app requests. Nothing public shows triggers or integrations.', from: ['e14'] },
  { q: 'Do they have Revenue Cloud or Agentforce experience?', a: 'The public log shows neither. It shows CPQ insight work (Unified CPQ Insights) and early AI tooling with Claude Code and n8n. I cannot say more than the log shows.', from: ['r7', 'e11', 'e8'] },
];
