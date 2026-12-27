// The days up to an interview. Nothing is read here, so the app makes the same days for a guest.
const MOST = 21;
const LAST = ["link", "notes"];   // for the day itself
/**
 * What is left, spread over the days up to the interview: the themes the log does not cover first, while there is time, then
 * the rest, and the last look on the day itself. Made afresh each time, so a missed day moves by itself. [] with no date ahead.
 */
export function daysOf(date, themes, checklist, now) {
  if (!date || date < now) return [];
  const span = Math.round((Date.parse(date) - Date.parse(now)) / 86400000), before = Math.min(span, MOST);
  const left = [...themes.filter((t) => !t.ready).sort((a, b) => Number(a.evidence.length > 0) - Number(b.evidence.length > 0)).map((t) => t.id),
    ...checklist.filter((c) => !c.done && !LAST.includes(c.id) && c.id !== "gaps" && c.id !== "stories").map((c) => c.id)];
  const last = checklist.filter((c) => !c.done && LAST.includes(c.id)).map((c) => c.id), out = [];
  const day = (n) => new Date(Date.parse(now) + n * 86400000).toISOString().slice(0, 10);
  if (!before) return [{ date, items: [...left, ...last] }];
  const each = Math.max(1, Math.ceil(left.length / before));
  for (let n = 0; n < before && left.length; n++) out.push({ date: day(n), items: left.splice(0, each) });
  return [...out, { date, items: last }];
}
