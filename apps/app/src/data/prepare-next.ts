// Prepare: which interview is next, what to do about it now, and the story in a project. Plain functions of what the
// person has; every number is a count of their own things.
import { resultLine, type ProjectResult } from '../../../../services/app/src/results.mjs';
import type { Prepare, PrepJob } from './more';

const DAY = 86400000;
export const daysTo = (date: string, today: string) => Math.round((Date.parse(date) - Date.parse(today)) / DAY);
/** "today", "tomorrow", "in 6 days", "yesterday", "4 days ago". */
export const inDays = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 0 ? `in ${n} days` : `${-n} days ago`);

/** The interview that comes next: the soonest day ahead, else a job at the interview stage, else the one in front. */
export function nextJob(jobs: PrepJob[], dates: Record<string, string>, today: string): PrepJob | undefined {
  const ahead = jobs.filter((j) => (dates[j.id] ?? '') >= today).sort((a, b) => dates[a.id].localeCompare(dates[b.id]));
  return ahead[0] ?? jobs.find((j) => j.status === 'interview') ?? jobs.find((j) => j.status === 'applied') ?? jobs[0];
}

export const PARTS = ['Questions', 'Your stories', 'The role', 'Day by day', 'Ask them', 'After'] as const;
export type Part = (typeof PARTS)[number];
export type Next = { what: string; why: string; act: string } & ({ go: 'practice' } | { go: 'part'; part: Part; id?: string });
type Got = Pick<Prepare, 'date' | 'themes' | 'gaps' | 'common' | 'ask' | 'after' | 'written'>;

export const linesOf = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);
/**
 * Every question that is likely to come. The ones written for this job come first, and then the rule-made ones of the posting stay only
 * where the person has done something with them (or `also` names one). Without written ones: the posting's own, the ones the log does not
 * answer first. The common ones are last.
 */
export function questionsOf(p: Got, also = '') {
  const written = (p.written ?? []).map((q) => ({ id: q.id, question: q.question, title: q.question, from: 'written' as const, gap: false, note: q.note, ready: q.ready, evidence: q.evidence, skill: '', why: q.why, tip: q.tip }));
  const posting = p.themes.map((t) => ({ id: t.id, question: t.question, title: t.kind === 'skill' ? t.title : t.question, from: 'posting' as const, gap: p.gaps.includes(t.id), note: t.note, ready: t.ready, evidence: t.evidence, skill: t.kind === 'skill' ? t.title : '', why: '', tip: '' })).filter((q) => !written.length || q.note || q.ready || q.id === also);
  return [...written, ...posting.sort((a, b) => Number(b.gap) - Number(a.gap)), ...p.common.map((c) => ({ id: c.id, question: c.question, title: c.question, from: 'common' as const, gap: false, note: c.note, ready: c.ready, evidence: [], skill: '', why: '', tip: '' }))];
}
export type Likely = ReturnType<typeof questionsOf>[number];

/** The one thing to do now. */
export function nextThing(p: Got, practised: number, today: string): Next {
  if (p.date && p.date < today && !p.after) return { what: 'Write down how it went.', why: 'What they asked, and what you would say next time.', act: 'Write it down', go: 'part', part: 'After' };
  if (p.date === today) return { what: 'It is today. Say your first answers aloud once.', why: 'Then close this and go.', act: 'Practise once more', go: 'practice' };
  if (!practised) return { what: 'Do one practice interview.', why: 'It shows which answers you have and which you still need.', act: 'Start a practice', go: 'practice' };
  const open = questionsOf(p).filter((q) => !q.ready), gap = open.find((q) => q.gap);
  if (gap) return { what: `Decide what to say about ${gap.skill || 'a line of the posting'}.`, why: 'They ask for it, and nothing in your log shows it.', act: 'Write an answer', go: 'part', part: 'Questions', id: gap.id };
  if (open.length) return { what: 'Get the next answer ready.', why: open[0].question, act: 'Open the question', go: 'part', part: 'Questions', id: open[0].id };
  if (!linesOf(p.ask).length) return { what: 'Write a question to ask them.', why: 'They nearly always ask if you have one.', act: 'Write one', go: 'part', part: 'Ask them' };
  return { what: 'You have an answer to every question here.', why: 'Say them aloud once more.', act: 'Practise again', go: 'practice' };
}

type Told = { id: string; name: string; problem: string; highlights: string[]; outcome: string; results?: ProjectResult[] };
export type Story = { id: string; name: string; problem: string; did: string[]; outcome: string; /** What it changed in figures, as lines. */ results: string[]; /** Entries of the log filed under it. */ entries: number; fits: number };
/** One story for each project: what was wrong, what they did and what came of it. The ones the posting asks about come first. */
export function storiesOf(projects: Told[], entries: { text: string; projectId?: string; project?: string }[], themes: Pick<Prepare['themes'][number], 'evidence'>[], built: { id: string; skills: string[] }[] = []): Story[] {
  const under = (p: Told, e: { projectId?: string; project?: string }) => (e.projectId ? e.projectId === p.id : !!e.project && e.project === p.name);
  return projects.map((p) => {
    const mine = entries.filter((e) => under(p, e));
    return { id: p.id, name: p.name, problem: p.problem, did: (p.highlights.length ? p.highlights : mine.map((e) => e.text)).slice(0, 3), outcome: p.outcome, results: (p.results ?? []).map(resultLine), entries: mine.length, fits: themes.filter((t) => t.evidence.some((x) => under(p, x.entry))).length + (built.find((b) => b.id === p.id)?.skills.length ?? 0) };
  }).filter((s) => s.problem || s.did.length || s.outcome || s.results.length).sort((a, b) => b.fits - a.fits || Number(whole(b)) - Number(whole(a)) || a.name.localeCompare(b.name));
}
/** All three parts are written. */
export const whole = (s: Story) => !!s.problem && s.did.length > 0 && (!!s.outcome || s.results.length > 0);
