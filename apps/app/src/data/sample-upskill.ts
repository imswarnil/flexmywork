// What the made-up person is learning, and what we would suggest next. All invented, like `sample.ts`. No
// exam below is a real one, and nothing says what a real one holds.
import { ENTRIES, GOALS, LOG_SKILLS, OPENINGS, SKILLS } from './sample';
import type { Idea, Reason, UpskillItem } from './upskill';

const day = (ahead: number) => new Date(Date.now() + ahead * 86400000).toISOString().slice(0, 10);
const lines = (id: string, all: string[], done: number) => all.map((text, i) => ({ id: `${id}${i}`, text, done: i < done, doneAt: i < done ? day(-20 + i * 3) : '' }));
const jobsAsking = (skill: string): Reason[] => OPENINGS.map((o, i) => ({ o, i })).filter(({ o }) => o.asks.includes(skill)).map(({ o, i }) => ({ kind: 'job', id: `o${i}`, label: `${o.title} at ${o.company}` }));
const blank = { topics: [], links: [], provider: '', examDate: '', result: '' as const, hours: null, practice: [], notes: '', target: '', startedAt: '', doneAt: '', steps: [], reasons: [] };
const at = (ago: number) => ({ createdAt: new Date(Date.now() - ago * 86400000).toISOString(), updatedAt: new Date(Date.now() - 86400000).toISOString() });

export const sampleUpskill = (): UpskillItem[] => [
  { ...blank, id: 'u1', kind: 'skill', name: 'System design', status: 'doing', target: day(48), startedAt: day(-32), ...at(34), hours: 3,
    reasons: [{ kind: 'goal', id: GOALS[0].id, label: GOALS[0].title }, { kind: 'self', label: 'It is the step between senior and staff' }],
    steps: lines('u1s', SKILLS[0].steps, 2), notes: 'The design doc for the retry queue is the best one to show.' },
  { ...blank, id: 'u2', kind: 'certificate', name: 'Cloud architecture, professional level', status: 'doing', provider: 'Sample Cloud Co', examDate: day(37), startedAt: day(-25), ...at(26), hours: 4,
    reasons: [{ kind: 'goal', id: 'g3', label: 'Cloud architecture, professional level' }, ...jobsAsking('AWS')],
    steps: lines('u2s', ['Read the official exam guide', 'Turn its topics into the list below', 'Study what is new to you', 'Do a full practice exam', 'Go over what you got wrong', 'Book the exam', 'Revise in the last week'], 3),
    topics: lines('u2t', ['Networks and subnets', 'Storage and backups', 'Moving a service with no downtime', 'Keeping costs known', 'Access and roles'], 2),
    practice: [{ date: day(-3), text: 'Practice exam, first half. Networking was the weak part.', hours: 1.5 }, { date: day(-9), text: 'Lab: moved a small service between two regions.', hours: 2 }] },
  { ...blank, id: 'u3', kind: 'skill', name: 'Kubernetes', icon: 'kubernetes', status: 'planned', target: day(90), ...at(12), reasons: jobsAsking('Kubernetes'), steps: lines('u3s', SKILLS[1].steps, 0) },
  { ...blank, id: 'u4', kind: 'skill', name: 'Observability', status: 'done', startedAt: day(-60), doneAt: day(-4), ...at(61), reasons: jobsAsking('Observability'), steps: lines('u4s', ['Read about traces and metrics', 'Trace one service from end to end'], 2) },
];

/** Asked for by the sample jobs and not in the sample log, worked out the way the API does it. */
export function sampleIdeas(): { ideas: Idea[]; basis: { entries: number; jobs: number; watches: number; goals: number } } {
  const shown = (skill: string) => ENTRIES.some((e) => e.tags.some((t) => (LOG_SKILLS[skill] ?? []).includes(t)));
  const names = [...new Set(OPENINGS.flatMap((o) => o.asks))].filter((n) => !shown(n));
  const ideas = names.map((name): Idea => ({ name, learning: false, reasons: jobsAsking(name) }));
  return { ideas: ideas.sort((a, b) => b.reasons.length - a.reasons.length || a.name.localeCompare(b.name)), basis: { entries: ENTRIES.length, jobs: OPENINGS.length, watches: 3, goals: GOALS.length } };
}
