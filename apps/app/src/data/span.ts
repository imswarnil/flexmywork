// An entry read from a resume has no day of its own, only the time of the job it stood under. These are
// the few places that know it: such an entry says its months ("Aug 2019 to now"), and is left out of
// anything that counts days (the streak, this week, the squares, the calendar, the timeline).
import { monthLabel } from './live';
import { dayLabel, type Entry } from './sample';

export type Span = { from: string; /** "" is now. */ to: string };

export const spanLabel = (s: Span) => (s.from === s.to ? monthLabel(s.from) : `${monthLabel(s.from)} to ${s.to ? monthLabel(s.to) : 'now'}`);
/** The entries that belong to a day. */
export const dated = <E extends Entry>(entries: E[]) => entries.filter((e) => !e.span);
/** "Yesterday", "12 May", or the months of a point read from a resume. */
export const whenOf = (e: Entry) => (e.span ? spanLabel(e.span) : dayLabel(e.daysAgo));

/** Entries without a day, together by the time they cover, the latest first. */
export function bySpan<E extends Entry>(entries: E[]) {
  const groups = new Map<string, { span: Span; companyId?: string; entries: E[] }>();
  for (const e of entries) {
    if (!e.span) continue;
    const key = `${e.span.to || '9999'}|${e.span.from}|${e.companyId ?? ''}`;
    const g = groups.get(key) ?? { span: e.span, companyId: e.companyId, entries: [] };
    g.entries.push(e);
    groups.set(key, g);
  }
  return [...groups].sort(([a], [b]) => (a < b ? 1 : -1)).map(([key, g]) => ({ key, ...g }));
}
