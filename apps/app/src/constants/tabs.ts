// The app's pages, in one place: the sidebar, the bar along the bottom of a phone, the line at the top that
// says where you are, and the search all read from here.
// `phone` marks the five that get a tab on a phone. `menu: false` keeps a page out of the sidebar: it is
// reached from the account menu, a button or the search. `also` is other words a person may search for.
// `icon` is a name from the app's icon set (components/icon.tsx), never a letter or a symbol.
import type { IconName } from '@/components/icon';
import { config } from '@/lib/config';

export const GROUPS = ['Every day', 'Your work', 'Next job', 'Yours', 'Account'] as const;
export type Group = (typeof GROUPS)[number];
type Item = { name: string; href: string; label: string; icon: IconName; group: Group; phone?: boolean; menu?: false; also?: string; /** The page of the sidebar that stays marked while this one is open. */ under?: string };

export const PAGES = [
  { name: 'index', href: '/', label: 'Home', icon: 'home', group: 'Every day', phone: true, also: 'overview start' },
  { name: 'log', href: '/log', label: 'Work log', icon: 'edit-3', group: 'Every day', phone: true, also: 'entries diary timeline calendar' },
  { name: 'ask', href: '/ask', label: 'Ask your log', icon: 'message-circle', group: 'Every day', phone: true, also: 'question answer' },
  { name: 'companies', href: '/companies', label: 'Companies', icon: 'briefcase', group: 'Your work', also: 'employer job history confidential' },
  { name: 'projects', href: '/projects', label: 'Projects', icon: 'layers', group: 'Your work', also: 'portfolio' },
  { name: 'skills', href: '/skills', label: 'Skills', icon: 'award', group: 'Your work', also: 'technology tools' },
  { name: 'roadmap', href: '/roadmap', label: 'Plan', icon: 'map', group: 'Next job', also: 'career roadmap path first job switch laid off goal steps' },
  { name: 'jobs', href: '/jobs', label: 'Jobs', icon: 'target', group: 'Next job', also: 'openings applications board tracker link companies dream roles' },
  { name: 'resume', href: '/resume', label: 'Resumes', icon: 'file-text', group: 'Next job', phone: true, also: 'cv pdf word builder' },
  { name: 'dream', href: '/dream', label: 'Openings', icon: 'star', group: 'Next job', menu: false, also: 'dream roles target companies careers page' },
  { name: 'prepare', href: '/prepare', label: 'Prepare', icon: 'mic', group: 'Next job', also: 'interview questions' },
  { name: 'interview', href: '/interview', label: 'Practice interview', icon: 'mic', group: 'Next job', menu: false, under: '/prepare', also: 'mock dummy interview rehearse speak aloud' },
  { name: 'pay', href: '/pay', label: 'Pay', icon: 'credit-card', group: 'Next job', also: 'salary compensation package offer raise ctc wage negotiate' },
  { name: 'learn', href: '/learn', label: 'Upskill', icon: 'trending-up', group: 'Next job', also: 'learn learning gaps course skills to close certificate certification exam' },
  { name: 'goals', href: '/goals', label: 'Your own goals', icon: 'flag', group: 'Next job', menu: false, also: 'goals steps date' },
  { name: 'documents', href: '/documents', label: 'Documents', icon: 'folder', group: 'Yours', also: 'files payslip offer letter certificate' },
  { name: 'website', href: '/website', label: 'Website', icon: 'globe', group: 'Yours', also: 'public page link chat' },
  { name: 'inbox', href: '/inbox', label: 'Inbox', icon: 'inbox', group: 'Yours', also: 'messages recruiter talks' },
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
export const SHOWN = (PAGES as readonly Page[]).filter((p) => !config.self || !HOSTED.includes(p.name));
export const MENU = SHOWN.filter((p) => p.menu !== false);
export const TABS = (PAGES as readonly Page[]).filter((p) => p.phone);
export const menuAt = (path: string) => pageAt(path)?.under ?? path;
export const pageAt = (path: string) => (PAGES as readonly Page[]).find((p) => p.href === path);
