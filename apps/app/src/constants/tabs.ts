// The app's pages, in one place: the sidebar, the bar along the bottom of a phone, the line at the top that
// says where you are, and the search all read from here.
// `phone` marks the five that get a tab on a phone. `menu: false` keeps a page out of the sidebar: it is
// reached from the account menu, a button or the search. `also` is other words a person may search for.
// `icon` is a name from the app's icon set (components/icon.tsx), never a letter or a symbol.
import type { IconName } from '@/components/icon';

export const GROUPS = ['Every day', 'Your work', 'Next job', 'Yours', 'Account'] as const;
export type Group = (typeof GROUPS)[number];
type Item = { name: string; href: string; label: string; icon: IconName; group: Group; phone?: boolean; menu?: false; also?: string };

export const PAGES = [
  { name: 'index', href: '/', label: 'Home', icon: 'home', group: 'Every day', phone: true, also: 'overview start' },
  { name: 'log', href: '/log', label: 'Work log', icon: 'edit-3', group: 'Every day', phone: true, also: 'entries diary timeline calendar' },
  { name: 'ask', href: '/ask', label: 'Ask your log', icon: 'message-circle', group: 'Every day', phone: true, also: 'question answer' },
  { name: 'companies', href: '/companies', label: 'Companies', icon: 'briefcase', group: 'Your work', also: 'employer job history confidential' },
  { name: 'projects', href: '/projects', label: 'Projects', icon: 'layers', group: 'Your work', also: 'portfolio' },
  { name: 'skills', href: '/skills', label: 'Skills', icon: 'award', group: 'Your work', also: 'technology tools' },
  { name: 'resume', href: '/resume', label: 'Resumes', icon: 'file-text', group: 'Next job', phone: true, also: 'cv pdf word builder' },
  { name: 'jobs', href: '/jobs', label: 'Jobs', icon: 'target', group: 'Next job', also: 'applications board tracker link' },
  { name: 'dream', href: '/dream', label: 'Dream roles', icon: 'star', group: 'Next job', also: 'target companies careers page' },
  { name: 'prepare', href: '/prepare', label: 'Prepare', icon: 'mic', group: 'Next job', also: 'interview questions' },
  { name: 'learn', href: '/learn', label: 'Learn', icon: 'trending-up', group: 'Next job', also: 'gaps course skills to close' },
  { name: 'goals', href: '/goals', label: 'Goals', icon: 'flag', group: 'Next job', also: 'steps date' },
  { name: 'roadmap', href: '/roadmap', label: 'Your plan', icon: 'map', group: 'Next job', also: 'career roadmap path' },
  { name: 'documents', href: '/documents', label: 'Documents', icon: 'folder', group: 'Yours', also: 'files payslip offer letter certificate' },
  { name: 'website', href: '/website', label: 'Website', icon: 'globe', group: 'Yours', also: 'public page link chat' },
  { name: 'inbox', href: '/inbox', label: 'Inbox', icon: 'inbox', group: 'Yours', also: 'messages recruiter talks' },
  { name: 'you', href: '/you', label: 'You', icon: 'user', group: 'Account', phone: true, menu: false, also: 'profile account settings data export privacy password' },
  { name: 'plan-billing', href: '/plan-billing', label: 'Plan and billing', icon: 'credit-card', group: 'Account', menu: false, also: 'pro price pay limits upgrade' },
  { name: 'import', href: '/import', label: 'Import a resume', icon: 'upload', group: 'Account', menu: false, also: 'pdf word cv fill' },
  { name: 'connect', href: '/connect', label: 'Connect Claude', icon: 'link', group: 'Account', menu: false, also: 'connector mcp hide names' },
  { name: 'integrations', href: '/integrations', label: 'Connections', icon: 'share-2', group: 'Account', menu: false, also: 'api key oauth client secret developer integration tools webhook' },
  { name: 'authorize', href: '/authorize', label: 'Allow a tool', icon: 'shield', group: 'Account', menu: false },
  { name: 'search', href: '/search', label: 'Search', icon: 'search', group: 'Account', menu: false, also: 'find' },
] as const satisfies readonly Item[];

export type Page = Item & { href: (typeof PAGES)[number]['href'] };
export const MENU = (PAGES as readonly Page[]).filter((p) => p.menu !== false);
export const TABS = (PAGES as readonly Page[]).filter((p) => p.phone);
export const pageAt = (path: string) => (PAGES as readonly Page[]).find((p) => p.href === path);
