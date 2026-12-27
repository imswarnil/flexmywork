// The small rules of the Upskill page: what comes next, how far an exam is, why something is suggested, and a
// pasted exam guide as a checklist. No imports at run time, so a test can run it.
import type { Idea, Reason, Tick, UpskillItem } from './upskill';

/** Ways to prepare that hold for any exam. What one covers, costs or asks for is only ever in its own guide. */
export const PREPARE = ['Read the official exam guide', 'Paste its topics into the list of topics', 'Tick what you already know', 'Study what is left', 'Practise under exam conditions', 'Go over what you got wrong', 'Book the exam', 'Revise in the last week'];

const pad = (n: number) => String(n).padStart(2, '0');
export const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Whole days from today to a day, or null without a full date. */
export function daysTo(date: string, today = dayOf(new Date())): number | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? Math.round((Date.parse(date) - Date.parse(today)) / 86400000) : null;
}
export const inDays = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 1 ? `in ${n} days` : n === -1 ? 'yesterday' : `${-n} days ago`);

/** The first line not done yet: a step, then a topic. */
export const nextOf = (i: UpskillItem): Tick | undefined => i.steps.find((s) => !s.done) ?? i.topics.find((s) => !s.done);
export function progressOf(i: UpskillItem) {
  const all = [...i.steps, ...i.topics], done = all.filter((s) => s.done).length;
  return { done, all: all.length, share: all.length ? done / all.length : 0 };
}
/** Hours written in the practice log. */
export const practised = (i: UpskillItem) => Math.round(i.practice.reduce((sum, p) => sum + (p.hours ?? 0), 0) * 10) / 10;

/** The lines of a pasted exam guide, without bullets, numbers, or what is there already. Nothing is added to them. */
export function linesOf(text: string, have: string[] = [], most = 80, longest = 200): string[] {
  const seen = new Set(have.map((h) => h.toLowerCase())), out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^[\s•●○▪◦‣*–—·-]+/, '').replace(/^\(?\d+(\.\d+)*[.):]\s+/, '').replace(/^\d+(\.\d+)+\s+/, '').replace(/\s+/g, ' ').trim().slice(0, longest);
    if (line.length < 2 || seen.has(line.toLowerCase())) continue;
    seen.add(line.toLowerCase()); out.push(line);
    if (have.length + out.length >= most) break;
  }
  return out;
}

const few = (n: number, many: string) => `${n} of your ${many}`;
/** "Asked for in 3 of your saved jobs and 1 of your goals, and not in your log yet." */
export function whyOf(idea: Pick<Idea, 'reasons' | 'learning'>): string {
  const count = (kind: Reason['kind']) => idea.reasons.filter((r) => r.kind === kind).length;
  const jobs = count('job'), watches = count('watch'), goals = count('goal');
  const parts = [jobs && few(jobs, 'saved jobs'), watches && few(watches, 'followed companies'), goals && few(goals, 'goals')].filter((x): x is string => !!x);
  if (!parts.length) return 'You marked it as learning, and it is not in your log yet.';
  return `Asked for in ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]}, and not in your log yet.${idea.learning ? ' You marked it as learning.' : ''}`;
}
/** Every date ahead, or just missed, of what is not done: the nearest first. */
export function datesOf(items: UpskillItem[], today = dayOf(new Date())) {
  return items.filter((i) => i.status !== 'done').flatMap((i) => [{ item: i, what: 'Exam', date: i.examDate }, { item: i, what: 'Target', date: i.target }])
    .filter((d) => daysTo(d.date, today) !== null).sort((a, b) => a.date.localeCompare(b.date));
}
/** A line for the work log when something is finished, from the person's own list. They read and change it before it is saved. */
export const entryFor = (i: UpskillItem) => (i.kind === 'certificate'
  ? `Passed the exam for ${i.name}${i.provider ? ` (${i.provider})` : ''}.`
  : `Finished learning ${i.name}.${i.steps.some((s) => s.done) ? ` ${i.steps.filter((s) => s.done).slice(-3).map((s) => s.text.replace(/[.\s]+$/, '')).join('. ')}.` : ''}`);
