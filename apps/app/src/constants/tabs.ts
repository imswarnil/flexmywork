// The app's sections, in one place: the sidebar (web) and the tab bar (phones) read from here.
// `phone` marks the five that get a tab on a phone; the rest open from Home there.
export type Tab = { name: string; href: '/' | '/log' | '/ask' | '/resume' | '/jobs' | '/learn' | '/documents' | '/you'; label: string; icon: string; group: 'Every day' | 'Next job' | 'Yours'; phone?: boolean };

export const TABS: Tab[] = [
  { name: 'index', href: '/', label: 'Home', icon: '⌂', group: 'Every day', phone: true },
  { name: 'log', href: '/log', label: 'Work log', icon: '✎', group: 'Every day', phone: true },
  { name: 'ask', href: '/ask', label: 'Ask your log', icon: '✦', group: 'Every day', phone: true },
  { name: 'resume', href: '/resume', label: 'Résumés', icon: '▤', group: 'Next job', phone: true },
  { name: 'jobs', href: '/jobs', label: 'Jobs', icon: '➤', group: 'Next job' },
  { name: 'learn', href: '/learn', label: 'Learn', icon: '◔', group: 'Next job' },
  { name: 'documents', href: '/documents', label: 'Documents', icon: '▢', group: 'Yours' },
  { name: 'you', href: '/you', label: 'You', icon: '◉', group: 'Yours', phone: true },
];
