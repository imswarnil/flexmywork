// The made-up person's skills and strengths, and what their made-up log says about them. The rules are the
// ones of `GET skill-evidence`, short: an entry shows a skill when it is named on it or has one of its tags.
import { helpedIn } from '../../../../services/app/src/propose.mjs';
import type { Skill } from './live';
import { LOG_SKILLS, PROFILE, type Entry } from './sample';
import type { Evidence, Line, Seen, Strength } from './skills';

const dayOf = (ago: number) => new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10);
const LEVEL: Record<string, Skill['level']> = { 'Backend APIs': 'expert', TypeScript: 'advanced', PostgreSQL: 'expert', React: 'intermediate', Performance: 'intermediate', Migrations: 'expert', AWS: 'intermediate', Testing: 'intermediate', 'On-call and incidents': 'intermediate', 'Code review': 'intermediate', Mentoring: 'intermediate' };
const NOTE: Record<string, string> = { PostgreSQL: 'Moved a live shipments database to a new cluster with dual writes. Row counts matched, no downtime.', Mentoring: 'I pair with new joiners in their first weeks.' };
export const sampleSkills = (): Skill[] => [
  ...PROFILE.skills.map((name, i): Skill => ({ id: `s${i}`, name, level: LEVEL[name], wantToLearn: name === 'Go', note: NOTE[name] ?? '' })),
  { id: 'x1', name: 'Kubernetes', wantToLearn: true }, { id: 'x2', name: 'Docker', wantToLearn: false },
  { id: 'x3', name: 'Stakeholder management', level: 'beginner' as const, wantToLearn: false }, { id: 'x4', name: 'Logistics', level: 'intermediate' as const, wantToLearn: false },
  { id: 'x5', name: 'English', level: 'expert' as const, wantToLearn: false }, { id: 'x6', name: 'Portuguese', level: 'beginner' as const, wantToLearn: false },
].sort((a, b) => a.name.localeCompare(b.name));

const LINES = 5;
export function sampleEvidence(entries: Entry[], skills: Skill[], ignored: string[]): Evidence {
  const line = (e: Entry): Line => ({ from: 'entry', id: e.id, date: dayOf(e.daysAgo), text: e.text.split(/(?<=[.!?])\s+/)[0], project: e.project ?? '' });
  const seen = (name: string): Seen => {
    const tags = LOG_SKILLS[name] ?? [], low = name.toLowerCase();
    const mine = entries.filter((e) => e.skills?.some((s) => s.toLowerCase() === low) || e.tags.some((t) => tags.includes(t) || t === low)).sort((a, b) => a.daysAgo - b.daysAgo);
    const projects = [...new Set(mine.map((e) => e.project).filter((p): p is string => !!p && p !== 'Learning'))];
    return { count: mine.length, last: mine.length ? dayOf(mine[0].daysAgo) : '', first: mine.length ? dayOf(mine[mine.length - 1].daysAgo) : '', projects: projects.map((p) => ({ id: `p-${p.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, name: p })), lines: mine.slice(0, LINES).map(line) };
  };
  const have = new Set([...skills.map((s) => s.name), ...ignored].map((x) => x.toLowerCase())), helped = entries.filter(helpedIn);
  return {
    skills: skills.map((s) => ({ id: s.id, ...seen(s.name) })), ignored, helped: { count: helped.length, lines: helped.slice(0, LINES).map(line) },
    found: Object.keys(LOG_SKILLS).filter((name) => !have.has(name.toLowerCase())).map((name) => ({ name, ...seen(name) })).filter((f) => f.count > 0).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}

const at = (ago: number) => ({ createdAt: new Date(Date.now() - ago * 86400000).toISOString(), updatedAt: new Date(Date.now() - ago * 86400000).toISOString() });
export const sampleStrengths = (): Strength[] => [
  { id: 'str-a', kind: 'strength', title: 'Finding why something is slow', text: 'The shipment list took almost two seconds. I measured first, found one query behind it, and fixed it with a join and an index.', doing: '', skills: ['Performance', 'PostgreSQL'], ...at(5),
    proof: [{ entryId: '', date: dayOf(1), text: 'One join and one index took the p95 from 1.8 s to 240 ms.' }] },
  { id: 'str-b', kind: 'work', title: 'I take on too much myself before I ask', text: 'It shows most when a deadline is near.', doing: 'I write down who could take each part on the first day, and check it with my lead once a week.', skills: [], proof: [], ...at(9) },
];
