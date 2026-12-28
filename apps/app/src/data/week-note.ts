// The week as a note to send: the person's own entries, word for word, under the project they belong to. No model, no credits.
// Private entries are left out. Types only, for the tests.
import type { Entry } from './sample';

export function weekNote(entries: Entry[], days: number, nameOf: (e: Entry) => string) {
  const week = entries.filter((e) => !e.span && !e.sensitive && e.daysAgo < days), groups = new Map<string, Entry[]>();
  for (const e of [...week].sort((a, b) => b.daysAgo - a.daysAgo)) { const at = nameOf(e); groups.set(at, [...(groups.get(at) ?? []), e]); }
  const list = [...groups].sort(([a, x], [b, y]) => Number(!a) - Number(!b) || y.length - x.length);
  const line = (e: Entry) => `- ${e.text.replace(/\s+/g, ' ').trim()}`;
  return { count: week.length, hidden: entries.filter((e) => !e.span && e.sensitive && e.daysAgo < days).length,
    text: list.map(([name, all]) => [list.length > 1 ? `${name || 'Other work'}:` : name ? `${name}:` : '', ...all.map(line)].filter(Boolean).join('\n')).join('\n\n') };
}
