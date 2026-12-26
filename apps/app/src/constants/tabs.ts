// The app's sections, in one place: the sidebar (web) and the tab bar (phones) read from here.
// `phone` marks the five that get a tab on a phone. `sub` is the drop-down under a section in the
// sidebar: each row opens a page, or one view of a page (?view=).
// A row marked `sample` is a view that only the sample data has: it is left out for a signed-in person.
// `live` is what the row is called for a signed-in person, when that differs.
// `icon` is a name from the app's icon set (components/icon.tsx), never a letter or a symbol.
import type { IconName } from '@/components/icon';

export type Sub = { label: string; path: string; view?: string; cta?: boolean; sample?: boolean; live?: string };
export type Tab = { name: string; href: '/' | '/log' | '/ask' | '/resume' | '/jobs' | '/learn' | '/documents' | '/website' | '/you'; label: string; icon: IconName; group: 'Every day' | 'Next job' | 'Yours'; phone?: boolean; sub?: Sub[] };

export const TABS: Tab[] = [
  { name: 'index', href: '/', label: 'Home', icon: 'home', group: 'Every day', phone: true },
  { name: 'log', href: '/log', label: 'Work log', icon: 'edit-3', group: 'Every day', phone: true, sub: [{ label: 'Entries', path: '/log' }, { label: 'Companies', path: '/companies' }, { label: 'Projects', path: '/projects' }, { label: 'Skills', path: '/skills' }] },
  { name: 'ask', href: '/ask', label: 'Ask your log', icon: 'message-circle', group: 'Every day', phone: true },
  { name: 'resume', href: '/resume', label: 'Resumes', icon: 'file-text', group: 'Next job', phone: true },
  { name: 'jobs', href: '/jobs', label: 'Jobs', icon: 'briefcase', group: 'Next job', sub: [{ label: 'Board', live: 'Your jobs', path: '/jobs' }, { label: 'For you', path: '/jobs', view: 'for-you', sample: true }, { label: 'Find by link', path: '/jobs', view: 'find-by-link' }, { label: 'Target companies', path: '/jobs', view: 'target-companies', sample: true }, { label: 'Dream roles', path: '/dream' }, { label: 'Prepare', path: '/prepare' }] },
  { name: 'learn', href: '/learn', label: 'Learn', icon: 'trending-up', group: 'Next job', sub: [{ label: 'Skills to close', path: '/learn' }, { label: 'Goals', path: '/goals' }, { label: 'Career roadmap', live: 'Your plan', path: '/roadmap' }] },
  { name: 'documents', href: '/documents', label: 'Documents', icon: 'folder', group: 'Yours' },
  { name: 'website', href: '/website', label: 'Website', icon: 'globe', group: 'Yours', sub: [{ label: 'Your page', path: '/website' }, { label: 'Inbox', path: '/inbox' }] },
  { name: 'you', href: '/you', label: 'You', icon: 'user', group: 'Yours', phone: true, sub: [{ label: 'Profile', path: '/you', sample: true }, { label: 'Account', path: '/you', view: 'account' }, { label: 'Your resume', path: '/you', view: 'your-resume', sample: true }, { label: 'Plan and billing', path: '/plan-billing' }, { label: 'Import a resume', path: '/import' }, { label: 'Connect Claude', path: '/connect' }] },
];
/** Pages reached from a drop-down, not from a section of their own. */
export const EXTRA = [{ name: 'companies', href: '/companies' }, { name: 'projects', href: '/projects' }, { name: 'skills', href: '/skills' }, { name: 'roadmap', href: '/roadmap' }, { name: 'goals', href: '/goals' }, { name: 'import', href: '/import' }, { name: 'connect', href: '/connect' }, { name: 'plan-billing', href: '/plan-billing' }, { name: 'search', href: '/search' }, { name: 'dream', href: '/dream' }, { name: 'prepare', href: '/prepare' }, { name: 'inbox', href: '/inbox' }] as const;
