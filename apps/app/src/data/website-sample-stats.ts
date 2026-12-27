// Made-up visits for the made-up person's page. The same numbers each time on one day, and every part adds up to its whole.
import type { Counts, StatDay, Totals } from './website-chat';

/** A number from 0 to 1 that looks random and is always the same for one day. */
const wobble = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
/** The last `n` days, oldest first. */
export function sampleDays(n: number): StatDay[] {
  const today = Math.floor(Date.now() / 86400000);
  return Array.from({ length: n }, (_, i) => {
    const day = today - (n - 1 - i), weekday = (day + 4) % 7, quiet = weekday === 0 || weekday === 6;
    const visits = Math.round((quiet ? 2 : 6) + wobble(day) * (quiet ? 3 : 8)), asks = Math.round(visits * 0.3 * wobble(day + 7));
    return { day: new Date(day * 86400000).toISOString().slice(0, 10), visits, visitors: Math.max(1, visits - Math.round(visits * 0.25 * wobble(day + 3))), asks, talks: wobble(day + 11) > 0.86 ? 1 : 0 };
  });
}
/** `total` split by weight in whole numbers that add up to it. */
function split(total: number, weights: Counts): Counts {
  const names = Object.keys(weights), all = names.reduce((n, k) => n + weights[k], 0), out: Counts = {};
  let left = total;
  names.forEach((k, i) => { const n = i === names.length - 1 ? left : Math.min(left, Math.round((total * weights[k]) / all)); if (n > 0) out[k] = n; left -= n; });
  return out;
}
/** Each on its own, not parts of a whole. */
const some = (total: number, shares: Counts): Counts => Object.fromEntries(Object.entries(shares).map(([k, v]) => [k, Math.round(total * v)]).filter(([, n]) => n));
export function sampleTotals(days: StatDay[]): Totals {
  const add = (key: 'visits' | 'visitors' | 'asks' | 'talks') => days.reduce((n, d) => n + d[key], 0);
  const visits = add('visits'), asks = add('asks'), talks = add('talks'), opened = Math.max(talks, Math.round(visits * 0.46)), projects = split(Math.round(opened * 1.4), { 'p-postgres-16-migration': 9, 'p-tracking-api': 6, 'p-dispatch-console': 4, 'p-pagewatch': 3, 'p-booking-service': 2 });
  return {
    visits, visitors: add('visitors'), asks, talks, unanswered: Math.round(asks * 0.12), steps: { opened, chatted: Math.min(opened, Math.max(talks, Math.round(visits * 0.14))), wrote: talks },
    from: split(visits, { linkedin: 42, direct: 21, google: 13, hiring: 10, email: 7, github: 5, other: 2 }), device: split(visits, { computer: 63, phone: 34, tablet: 3 }),
    saw: some(visits, { about: 0.82, experience: 0.64, projects: 0.71, log: 0.33, skills: 0.41, education: 0.22, contact: 0.3 }),
    open: { ...some(visits, { project: 0.38, job: 0.12, link: 0.15, ask: 0.18, write: 0.07 }) }, projects,
    topics: split(asks, { projects: 30, skills: 24, pay: 12, notice: 10, remote: 9, experience: 9, other: 6 }), askedProjects: some(asks, { 'p-postgres-16-migration': 0.18, 'p-tracking-api': 0.1 }), askedSkills: some(asks, { PostgreSQL: 0.16, TypeScript: 0.1, Kafka: 0.05 }),
    askers: some(asks, { recruiter: 0.36, manager: 0.2, other: 0.04 }), writers: split(talks, { recruiter: 3, manager: 2, other: 1 }),
  };
}
