// What the app says about a project: its kind, how long it took, and what a link is.
import type { IconName } from '@/components/icon';

import { monthLabel, type Project, type ProjectKind } from './live';

export const KIND_NAME: Record<ProjectKind, string> = { work: 'Work', side: 'Side project', 'open-source': 'Open source', study: 'Study', freelance: 'Freelance' };
export const KIND_ICON: Record<ProjectKind, IconName> = { work: 'briefcase', side: 'coffee', 'open-source': 'git-branch', study: 'book-open', freelance: 'users' };
/** One saved before there were kinds is work when it has a company, and a side project when it has none. */
export const kindOf = (p: Pick<Project, 'kind' | 'companyId'>): ProjectKind => p.kind || (p.companyId ? 'work' : 'side');

type Dated = Pick<Project, 'start' | 'end' | 'status'>;
const months = (ym: string) => { const m = /^(\d{4})-(\d{2})$/.exec(ym); return m ? +m[1] * 12 + +m[2] - 1 : null; };
const n = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;
/** Done, but nobody said when: then it is not "to now". */
const open = (p: Dated) => p.status === 'shipped' || p.status === 'paused';
/** "8 months", "1 year 2 months". The first and the last month both count. '' when a month is not known. */
export function lasted(p: Dated, today = new Date()): string {
  const from = months(p.start), to = p.end ? months(p.end) : open(p) ? null : today.getFullYear() * 12 + today.getMonth();
  if (from === null || to === null || to < from) return '';
  const all = to - from + 1, y = Math.floor(all / 12), m = all % 12;
  return [y ? n(y, 'year') : '', m ? n(m, 'month') : ''].filter(Boolean).join(' ');
}
/** "Mar 2024 to now", "Mar 2024", or ''. */
export const when = (p: Dated) => (!p.start ? (p.end ? `Until ${monthLabel(p.end)}` : '') : p.end === p.start || (!p.end && open(p)) ? monthLabel(p.start) : `${monthLabel(p.start)} to ${p.end ? monthLabel(p.end) : 'now'}`);

export const host = (url: string) => url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
/** What a link is, from its address and its label: the words and the picture it is shown with. */
export function linkKind(l: { label: string; url: string }): { icon: IconName; name: string } {
  const at = host(l.url).toLowerCase(), site = at.split('/')[0], said = l.label.toLowerCase();
  if (site === 'github.com' || site === 'gist.github.com') return { icon: 'github', name: 'GitHub' };
  if (site === 'gitlab.com') return { icon: 'gitlab', name: 'GitLab' };
  if (/(^|\.)figma\.com$/.test(site)) return { icon: 'figma', name: 'Figma' };
  if (/(^|\.)(youtube\.com|youtu\.be|vimeo\.com|loom\.com)$/.test(site)) return { icon: 'play-circle', name: 'Video' };
  if (/\bdocs?\b|documentation|handbook|runbook/.test(said) || /^docs\./.test(site)) return { icon: 'book', name: 'Docs' };
  if (/demo|live|try it|website/.test(said) || /\.(vercel\.app|netlify\.app|pages\.dev|github\.io|web\.app|onrender\.com|fly\.dev)$/.test(site) || /^(demo|app|play)\./.test(site)) return { icon: 'play', name: 'Live demo' };
  return { icon: 'link', name: 'Link' };
}
