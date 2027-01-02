// The app's pages, in one place: the sidebar, the bar along the bottom of a phone, the line at the top that
// says where you are, and the search all read from here.
// `phone` marks the five that get a tab on a phone. `menu: false` keeps a page out of the sidebar: it is
// reached from the account menu, a button or the search. `also` is other words a person may search for.
// `icon` is a name from the app's icon set (components/icon.tsx), never a letter or a symbol.
// `state` is the one switch for what is released. No state: open. `soon`: listed under "Coming soon", and its page says what it
// will be. `off`: not shown anywhere and its address leads home. The code of both stays, so a later release changes one word here.
import type { IconName } from '@/components/icon';
import { config } from '@/lib/config';

export const GROUPS = ['Every day', 'Your work', 'Prepare', 'Next job', 'Yours', 'Account'] as const;
export type Group = (typeof GROUPS)[number];
type Item = { name: string; href: string; label: string; icon: IconName; group: Group; phone?: boolean; /** Its name where its section is not seen, like on a phone's tab. */ alone?: string; menu?: false; also?: string; /** The page of the sidebar that stays marked while this one is open. */ under?: string; state?: 'soon' | 'off'; /** What a page that is coming will do, in a sentence. */ will?: string };

export const PAGES = [
  { name: 'index', href: '/', label: 'Home', icon: 'home', group: 'Every day', phone: true, also: 'overview start' },
  { name: 'log', href: '/log', label: 'Work log', icon: 'edit-3', group: 'Every day', phone: true, also: 'entries diary timeline calendar' },
  { name: 'ask', href: '/ask', label: 'Ask your log', icon: 'message-circle', group: 'Every day', phone: true, also: 'question answer', state: 'off' },
  { name: 'companies', href: '/companies', label: 'Companies', icon: 'briefcase', group: 'Your work', also: 'employer job history confidential' },
  { name: 'projects', href: '/projects', label: 'Projects', icon: 'layers', group: 'Your work', also: 'portfolio' },
  { name: 'skills', href: '/skills', label: 'Skills', icon: 'award', group: 'Your work', also: 'technology tools' },
  { name: 'roadmap', href: '/roadmap', label: 'Plan', icon: 'map', group: 'Next job', also: 'career roadmap path first job switch laid off goal steps', state: 'off' },
  { name: 'discover', href: '/discover', label: 'Discover', icon: 'compass', group: 'Prepare', phone: true, also: 'jobs openings find search alert alerts role' },
  { name: 'dream', href: '/dream', label: 'Dream companies', icon: 'star', group: 'Prepare', also: 'target company careers page openings plan roadmap watch follow' },
  { name: 'next', href: '/next', label: 'Overview', alone: 'Next job', icon: 'target', group: 'Next job', phone: true, also: 'next job switch what to do' },
  { name: 'jobs', href: '/jobs', label: 'Applications', icon: 'send', group: 'Next job', also: 'jobs applied board tracker link interview offer' },
  { name: 'resume', href: '/resume', label: 'Resumes', icon: 'file-text', group: 'Next job', also: 'cv pdf word builder' },
  { name: 'tailor', href: '/tailor', label: 'Tailor', icon: 'scissors', group: 'Next job', also: 'resume for one job match posting fit' },
  { name: 'prepare', href: '/prepare', label: 'Prepare', icon: 'mic', group: 'Next job', also: 'interview questions', state: 'off' },
  { name: 'interview', href: '/interview', label: 'Practice interview', icon: 'mic', group: 'Next job', menu: false, under: '/prepare', also: 'mock dummy interview rehearse speak aloud', state: 'off' },
  { name: 'pay', href: '/pay', label: 'Pay', icon: 'credit-card', group: 'Next job', also: 'salary compensation package offer raise ctc wage negotiate', state: 'off' },
  { name: 'learn', href: '/learn', label: 'Upskill', icon: 'trending-up', group: 'Next job', also: 'learn learning gaps course skills to close certificate certification exam', state: 'off' },
  { name: 'goals', href: '/goals', label: 'Your own goals', icon: 'flag', group: 'Next job', menu: false, also: 'goals steps date', state: 'off' },
  { name: 'documents', href: '/documents', label: 'Documents', icon: 'folder', group: 'Yours', also: 'files payslip offer letter certificate', state: 'soon', will: 'Offer letters, payslips and certificates in one place, found in seconds.' },
  { name: 'website', href: '/website', label: 'Website', icon: 'globe', group: 'Yours', also: 'public page link chat', state: 'soon', will: 'A page of your own at flexmywork.com, built from the work you choose to show.' },
  { name: 'inbox', href: '/inbox', label: 'Inbox', icon: 'inbox', group: 'Yours', also: 'messages recruiter talks', state: 'off' },
  { name: 'you', href: '/you', label: 'You', icon: 'user', group: 'Account', phone: true, menu: false, also: 'profile account settings data export privacy password' },
  { name: 'plan-billing', href: '/plan-billing', label: 'Plan and billing', icon: 'credit-card', group: 'Account', menu: false, also: 'pro price pay limits upgrade' },
  { name: 'boost', href: '/boost', label: 'Listing and boost', icon: 'trending-up', group: 'Account', menu: false, also: 'project board leaderboard promote public views clicks' },
  { name: 'import', href: '/import', label: 'Import a resume', icon: 'upload', group: 'Account', menu: false, also: 'pdf word cv fill' },
  { name: 'connect', href: '/connect', label: 'Connect Claude', icon: 'link', group: 'Account', menu: false, also: 'connector mcp hide names' },
  { name: 'integrations', href: '/integrations', label: 'Connections', icon: 'share-2', group: 'Account', menu: false, also: 'api key oauth client secret developer integration tools webhook' },
  { name: 'authorize', href: '/authorize', label: 'Allow a tool', icon: 'shield', group: 'Account', menu: false },
  { name: 'search', href: '/search', label: 'Search', icon: 'search', group: 'Account', menu: false, also: 'find' },
] as const satisfies readonly Item[];

export type Page = Item & { href: (typeof PAGES)[number]['href'] };
/** Pages that need the hosted version. A copy somebody runs themselves never links to them. */
const HOSTED = ['website', 'inbox', 'plan-billing', 'boost', 'connect', 'integrations', 'authorize'];
/** The pages a person can go to. `PAGES` is only for the router, which has to know them all. */
export const SHOWN = (PAGES as readonly Page[]).filter((p) => !p.state && (!config.self || !HOSTED.includes(p.name)));
/** Listed under "Coming soon". */
export const SOON = (PAGES as readonly Page[]).filter((p) => p.state === 'soon' && (!config.self || !HOSTED.includes(p.name)));
/** Is this page part of what is released? For links and cards that lead to it. */
export const isOpen = (href: string) => { const p = (PAGES as readonly Page[]).find((x) => x.href === href.split(/[?#]/)[0]); return !p || !p.state; };
export const MENU = SHOWN.filter((p) => p.menu !== false);
export const TABS = SHOWN.filter((p) => p.phone);
export const menuAt = (path: string) => pageAt(path)?.under ?? path;
export const pageAt = (path: string) => (PAGES as readonly Page[]).find((p) => p.href === path);
