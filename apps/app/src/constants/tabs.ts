// The app's sections, in one place: the sidebar (web) and the tab bar (phones) read from here.
// `phone` marks the five that get a tab on a phone. `sub` is the drop-down under a section in the
// sidebar: each row opens a page, or one view of a page (?view=).
// A row marked `sample` is a view that only the sample data has: it is left out for a signed-in person.
// `live` is what the row is called for a signed-in person, when that differs.
export type Sub = { label: string; path: string; view?: string; cta?: boolean; sample?: boolean; live?: string };
export type Tab = { name: string; href: '/' | '/log' | '/ask' | '/resume' | '/jobs' | '/learn' | '/documents' | '/you'; label: string; icon: string; group: 'Every day' | 'Next job' | 'Yours'; phone?: boolean; sub?: Sub[] };

export const TABS: Tab[] = [
  { name: 'index', href: '/', label: 'Home', icon: '⌂', group: 'Every day', phone: true },
  { name: 'log', href: '/log', label: 'Work log', icon: '✎', group: 'Every day', phone: true, sub: [{ label: 'Entries', path: '/log' }, { label: 'Companies', path: '/companies' }, { label: 'Projects', path: '/projects' }, { label: 'Skills', path: '/skills' }] },
  { name: 'ask', href: '/ask', label: 'Ask your log', icon: '✦', group: 'Every day', phone: true, sub: [{ label: 'Chat', path: '/ask' }, { label: 'History', path: '/ask', view: 'history' }] },
  { name: 'resume', href: '/resume', label: 'Resumes', icon: '▤', group: 'Next job', phone: true, sub: [{ label: 'Resume builder', path: '/resume' }, { label: 'All resumes', path: '/resume', view: 'all-resumes' }, { label: 'Tailor for a job', path: '/resume', view: 'tailor-for-a-job', cta: true }] },
  { name: 'jobs', href: '/jobs', label: 'Jobs', icon: '➤', group: 'Next job', sub: [{ label: 'Board', live: 'Your jobs', path: '/jobs' }, { label: 'For you', path: '/jobs', view: 'for-you', sample: true }, { label: 'Find by link', path: '/jobs', view: 'find-by-link' }, { label: 'Target companies', path: '/jobs', view: 'target-companies', sample: true }] },
  { name: 'learn', href: '/learn', label: 'Learn', icon: '◔', group: 'Next job', sub: [{ label: 'Skills to close', path: '/learn' }, { label: 'Goals', path: '/goals' }, { label: 'Career roadmap', path: '/roadmap' }] },
  { name: 'documents', href: '/documents', label: 'Documents', icon: '▢', group: 'Yours' },
  { name: 'you', href: '/you', label: 'You', icon: '◉', group: 'Yours', phone: true, sub: [{ label: 'Profile', path: '/you', sample: true }, { label: 'Account', path: '/you', view: 'account' }, { label: 'Your resume', path: '/you', view: 'your-resume', sample: true }, { label: 'Import a resume', path: '/import' }, { label: 'Connect Claude', path: '/connect' }, { label: 'Public profile', path: '/profile' }] },
];
/** Pages reached from a drop-down, not from a section of their own. */
export const EXTRA = [{ name: 'companies', href: '/companies' }, { name: 'projects', href: '/projects' }, { name: 'skills', href: '/skills' }, { name: 'roadmap', href: '/roadmap' }, { name: 'goals', href: '/goals' }, { name: 'profile', href: '/profile' }, { name: 'import', href: '/import' }, { name: 'connect', href: '/connect' }, { name: 'search', href: '/search' }] as const;
