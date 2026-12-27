// The small rules of the chat page: which heading a chat stands under, when it says that it goes, and when the
// number of questions is worth saying. No React, so a test can read it.
type Listed = { updatedAt: string; goesAt: string; over: boolean };
const DAY = 86400000;
const midnight = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** Chats under Today, Previous 7 days and Older, in the order they came. A heading with nothing under it is left out. */
export function grouped<C extends Listed>(chats: C[], now = Date.now()): { title: string; chats: C[] }[] {
  const start = midnight(now), week = midnight(start - 7 * DAY + DAY / 2);   // half a day more, so a change of the clocks moves nothing
  const groups = [{ title: 'Today', chats: [] as C[] }, { title: 'Previous 7 days', chats: [] as C[] }, { title: 'Older', chats: [] as C[] }];
  for (const c of chats) { const at = Date.parse(c.updatedAt); groups[at >= start ? 0 : at >= week ? 1 : 2].chats.push(c); }
  return groups.filter((g) => g.chats.length > 0);
}

/** "Goes on 3 March": for a chat that is one too many, and for any that goes within a week. */
export function goesLine(c: Listed, now = Date.now()): string {
  const at = Date.parse(c.goesAt);
  if (!Number.isFinite(at) || (!c.over && at - now > 7 * DAY)) return '';
  return `Goes on ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
}

/** "12 of 20 questions", once a chat is more than half full. Before that, nothing. */
export const countLine = (count: number, max: number) => (max > 0 && count >= max * 0.6 ? `${count} of ${max} questions` : '');
