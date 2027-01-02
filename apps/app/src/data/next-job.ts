// What to do now about the next job, from what is saved: fixed rules, the nearest thing first. Each says why, and leads to where it is done.
import type { Job } from './live';

const DAY = 86400000;
export type Todo = { id: string; icon: 'mic' | 'award' | 'message-circle' | 'scissors' | 'send' | 'flag' | 'compass' | 'bell' | 'map'; title: string; note: string; href: { pathname: '/jobs' | '/tailor' | '/you' | '/discover' | '/dream'; params?: Record<string, string> } };
type Facts = { jobs: Job[]; /** The jobs that have a resume of their own. */ tailored: string[]; role: string; alerts: number; watches: number; /** The plan that runs, and its next step. */ plan?: { id: string; title: string; step: string }; now?: number };
const at = (j: Job) => (j.company ? `${j.title} at ${j.company}` : j.title);

export function doNext({ jobs, tailored, role, alerts, watches, plan, now = Date.now() }: Facts, most = 4): Todo[] {
  const out: Todo[] = [], of = (s: Job['status']) => jobs.filter((j) => j.status === s), open = (j: Job) => ({ pathname: '/jobs' as const, params: { job: j.id } });
  for (const j of of('offer').slice(0, 1)) out.push({ id: `offer ${j.id}`, icon: 'award', title: `Answer ${j.company || 'the offer'}`, note: `You have an offer as ${j.title}. Write down what you want to ask before you say yes.`, href: open(j) });
  for (const j of of('interview').slice(0, 2)) out.push({ id: `interview ${j.id}`, icon: 'mic', title: `Get ready for ${at(j)}`, note: 'Read the posting again next to your own entries.', href: open(j) });
  const quiet = of('applied').map((j) => ({ j, days: Math.floor((now - Date.parse(j.appliedAt || j.updatedAt)) / DAY) })).filter((x) => x.days >= 7).sort((a, b) => b.days - a.days);
  for (const { j, days } of quiet.slice(0, 1)) out.push({ id: `quiet ${j.id}`, icon: 'message-circle', title: `Ask about ${at(j)}`, note: `You applied ${days} days ago. One short message is enough.`, href: open(j) });
  const saved = of('saved'), bare = saved.filter((j) => !tailored.includes(j.id)), ready = saved.filter((j) => tailored.includes(j.id));
  for (const j of ready.slice(0, 1)) out.push({ id: `apply ${j.id}`, icon: 'send', title: `Apply for ${at(j)}`, note: 'Its resume is made.', href: open(j) });
  for (const j of bare.slice(0, 2)) out.push({ id: `tailor ${j.id}`, icon: 'scissors', title: `Tailor a resume for ${at(j)}`, note: 'See what they ask for that your log already shows.', href: { pathname: '/tailor', params: { job: j.id } } });
  if (!role) out.push({ id: 'role', icon: 'flag', title: 'Say the role you want', note: 'Openings are matched to it.', href: { pathname: '/you', params: { view: 'account', field: 'targetRole' } } });
  if (!jobs.length) out.push({ id: 'find', icon: 'compass', title: 'Find a job you would take', note: 'We look through the job lists and keep what fits you.', href: { pathname: '/discover' } });
  if (plan?.step) out.push({ id: `plan ${plan.id}`, icon: 'map', title: plan.step, note: `Next in your plan: ${plan.title}`, href: { pathname: '/dream', params: { plan: plan.id } } });
  if (!alerts) out.push({ id: 'alert', icon: 'bell', title: 'Set a job alert', note: 'Name a role, and we tell you when a job for it appears.', href: { pathname: '/discover', params: { view: 'alerts' } } });
  if (!watches) out.push({ id: 'dream', icon: 'map', title: 'Name a dream company', note: 'We read its openings and help you plan for it.', href: { pathname: '/dream', params: { add: '1' } } });
  return out.slice(0, most);
}
