// The names behind the counts of a public page, and the numbers put in order for the Visitors tab. The counts themselves
// are made by the API (services/app/src/sitestats.mjs); a test checks that both know the same names.
import type { Bar, Named } from '@/components/bars';
import type { Counts, SiteStats, Span, StatDay, Totals } from '@/data/website-chat';

export const FROM_NAME: Names = { direct: 'Straight to your address', linkedin: 'LinkedIn', google: 'Google', search: 'Another search engine', email: 'Email in a browser', github: 'GitHub or GitLab', x: 'X', chat: 'Slack, Teams or another chat', social: 'Another social site', assistant: 'An assistant, like ChatGPT', hiring: 'A hiring site', other: 'Another website' };
export const DEVICE_NAME: Names = { computer: 'Computer', phone: 'Phone', tablet: 'Tablet' };
export const OPEN_NAME: Names = { project: 'A project', job: 'A job', certificate: 'A certificate', resume: 'Your resume, downloaded', link: 'One of your links', ask: 'The questions', write: 'The form to write to you' };
export const TOPIC_NAME: Names = { pay: 'Pay', notice: 'Notice and start date', visa: 'Visa', remote: 'Remote work and place', contract: 'Contract work', experience: 'Your jobs', projects: 'Your projects', recent: 'Recent work', skills: 'Skills', education: 'Education', about: 'You', looking: 'What you look for', links: 'Links and resume', other: 'Something else' };
type Names = Record<string, string>;

/** Largest first, with their names. A name we do not know is left out. */
export const named = (counts: Counts, names: Names): Named[] => Object.entries(counts).flatMap(([id, value]) => (names[id] && value ? [{ id, name: names[id], value }] : [])).sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
/** The same for the person's own projects. Those no longer there are counted together. */
export function namedProjects(counts: Counts, projects: { id: string; name: string }[]): Named[] {
  const rows = Object.entries(counts).map(([id, value]) => ({ id, value, name: projects.find((p) => p.id === id)?.name ?? '' })), gone = rows.filter((r) => !r.name).reduce((n, r) => n + r.value, 0);
  return [...rows.filter((r) => r.name && r.value).sort((a, b) => b.value - a.value), ...(gone ? [{ id: 'gone', name: 'Projects you have since removed', value: gone }] : [])];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const later = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const shortDay = (day: string) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
const longDay = (day: string) => `${WEEK[new Date(`${day}T00:00:00Z`).getUTCDay()]} ${shortDay(day)}`;
/** A bar for every day of the period, those with nothing too; or one for every seven days, when there is no room for each. */
export function barsOf(s: Pick<SiteStats, 'start' | 'today' | 'days'>, weekly: boolean): Bar[] {
  const by = new Map(s.days.map((d) => [d.day, d])), all: StatDay[] = [];
  for (let day = s.start; day <= s.today && all.length < 100; day = later(day, 1)) all.push(by.get(day) ?? { day, visits: 0, visitors: 0, asks: 0, talks: 0 });
  const groups: StatDay[][] = [];
  if (weekly) for (let end = all.length; end > 0; end -= 7) groups.unshift(all.slice(Math.max(0, end - 7), end)); else all.forEach((d) => groups.push([d]));
  const sum = (g: StatDay[], k: 'visits' | 'visitors' | 'asks' | 'talks') => g.reduce((n, d) => n + d[k], 0);
  return groups.map((g) => ({ id: g[0].day, short: shortDay(g[0].day), long: g.length > 1 ? `${shortDay(g[0].day)} to ${shortDay(g[g.length - 1].day)}` : longDay(g[0].day), value: sum(g, 'visits'),
    also: [{ name: 'Visitors', value: sum(g, 'visitors') }, { name: 'Questions', value: sum(g, 'asks') }, { name: 'Messages', value: sum(g, 'talks') }] }));
}

export const SPAN_NAME: Record<Span, string> = { 1: 'Today', 7: '7 days', 30: '30 days', 90: '90 days' };
const beforeName = (span: Span) => (span === 1 ? 'yesterday' : `the ${span} days before`);
/** How a number stands beside the period before, in words. Says so when there is nothing to stand beside. */
export function beside(s: SiteStats, pick: (t: Totals) => number): string {
  if (!s.since || s.since >= s.start) return 'Nothing before this to compare with';
  const now = pick(s.now), was = pick(s.before), than = beforeName(s.span);
  return now === was ? `The same as ${than}` : now > was ? `${(now - was).toLocaleString('en-GB')} more than ${than}` : `${(was - now).toLocaleString('en-GB')} fewer than ${than}`;
}
/** How far visits went: each step is a part of the one before it. */
export const stepsOf = (t: Totals): Named[] => [
  { id: 'visits', name: 'Visited', value: t.visits }, { id: 'opened', name: 'Opened something', value: t.steps.opened }, { id: 'chatted', name: 'Asked or wrote', value: t.steps.chatted }, { id: 'wrote', name: 'Left a way to reach them', value: t.steps.wrote },
].map((r) => ({ ...r, note: r.id === 'visits' || !t.visits ? undefined : `${Math.round((r.value / t.visits) * 100)} in 100 visits` }));
