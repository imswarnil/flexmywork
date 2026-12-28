// Figures for a tile or a line of key results. We never work one out: each is a number the person wrote themselves, on this
// resume or in an entry of their log that may be shown, together with the words it stood in. No React in here.
import { plain, type Bullet, type Doc, type SrcEntry } from './resume-doc';

export type Figure = { number: string; /** The words around it, when they are short enough to stand beside it. Else "". */ counts: string; line: string; from?: Bullet['from'] };
const UNIT = '(?:%|percent\\b|(?:ms|sec|seconds?|s|x|k|m|bn|min|minutes?|hours?|days?|weeks?|months?|years?|million|billion|thousand|lakh|crore|teams?|people|users|customers|clients|countries|stores|rows|orders)\\b)';
const ONE = `(?:[$€£₹]\\s?)?\\d+(?:[.,]\\d+)*\\+?(?:\\s?${UNIT})?`;
// "40 min to 6 min", "from 12 to 4 hours" is one figure: the change is what counts.
const FIGURE = new RegExp(`(?<![\\p{L}\\p{N}.,-])(?:${ONE}\\s+to\\s+${ONE}|${ONE})(?![\\p{L}\\p{N}-])`, 'giu');
const YEAR = /^(?:19|20)\d\d(?:\s+to\s+(?:19|20)\d\d)?$/;

/** Every figure in one text. A year, a single digit and a date are none. */
export function figuresIn(text: string, from?: Bullet['from']): Figure[] {
  const line = plain(text).replace(/\s+/g, ' ').trim(), out: Figure[] = [];
  for (const m of line.matchAll(FIGURE)) {
    const number = m[0].trim(), at = m.index ?? 0;
    if (YEAR.test(number) || /^\d$/.test(number) || /[/:]\d*$/.test(line.slice(0, at)) || /^[/:]\d/.test(line.slice(at + m[0].length))) continue;
    // What follows it, up to the next stop: "users in the first month". Words before it seldom read well after the number.
    const after = line.slice(at + m[0].length).split(/[.,;:()]|\s[-–]\s|\s(?:and|but|while|which|so|after|before|now|then|by)\s/)[0].trim(), n = after.split(' ').filter(Boolean).length;
    out.push({ number, counts: n > 0 && n <= 6 ? after : '', line, ...(from && { from }) });
  }
  return out;
}

const WORK = ['experience', 'projects', 'side', 'opensource', 'volunteering', 'custom', 'timeline'];
/** The figures this resume and the log hold, those of the resume first, without the ones that are among the key results already. */
export function figuresFor(doc: Doc, entries: SrcEntry[], most = 30): Figure[] {
  const seen = new Set(doc.sections.filter((s) => s.kind === 'achievements').flatMap((s) => s.bullets).map((b) => plain(b.text).trim().toLowerCase())), out: Figure[] = [];
  const take = (all: Figure[]) => { for (const f of all) { const key = f.number.toLowerCase(), both = `${key}|${f.line}`; if (seen.has(key) || seen.has(both) || seen.has(f.line.toLowerCase())) continue; seen.add(both); out.push(f); } };
  for (const s of doc.sections) if (!s.hidden && WORK.includes(s.kind)) for (const b of [...s.items.filter((i) => !i.hidden).flatMap((i) => i.bullets), ...s.bullets]) if (!b.hidden) take(figuresIn(b.text, b.from));
  for (const e of entries) take(figuresIn(e.text, { id: e.id, date: e.date }));
  return out.slice(0, most);
}
