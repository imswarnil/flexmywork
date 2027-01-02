// "Catch up": several days written or pasted at once, taken apart into entries with a day each. Fixed rules, nothing is guessed:
// a line under no day belongs to today, and the person sees and can change every one before it is saved. No imports, for the tests.
export type Line = { date: string; text: string };
export const MOST = 40;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const back = (now: Date, n: number) => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));

/** The day some words name, never one that is still to come: "yesterday", "Mon", "22 Dec", "Dec 22, 2026", "2026-12-22". Or ''. */
export function dayOf(words: string, now: Date): string {
  const w = words.toLowerCase().replace(/[,.]/g, ' ').replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/\s+/g, ' ').trim();
  if (w === 'today') return iso(now);
  if (w === 'yesterday') return back(now, 1);
  const whole = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w);
  const week = /^(last )?([a-z]{3,9})$/.exec(w), at = week ? DAYS.findIndex((d) => d.startsWith(week[2])) : -1;
  if (at >= 0) return back(now, (now.getDay() - at + 7) % 7 || (week![1] ? 7 : 0));
  const m = /^(?:[a-z]{3,9} )?(?:(\d{1,2}) ([a-z]{3,9})|([a-z]{3,9}) (\d{1,2}))(?: (\d{4}))?$/.exec(w);
  let y: number, mo: number, d: number, sure = true;
  if (whole) [y, mo, d] = [Number(whole[1]), Number(whole[2]) - 1, Number(whole[3])];
  else if (m) { mo = MONTHS.indexOf((m[2] || m[3]).slice(0, 3)); d = Number(m[1] || m[4]); y = Number(m[5]) || now.getFullYear(); sure = !!m[5]; }
  else return '';
  const real = (year: number) => { const x = new Date(year, mo, d); return mo >= 0 && x.getMonth() === mo && x.getDate() === d ? x : null; };
  let day = real(y);
  if (day && iso(day) > iso(now)) day = sure ? null : real(y - 1);
  return day ? iso(day) : '';
}

/** Every line is an entry. A line that is only a day, or begins with one and a colon or a dash, says which day the ones under it are. */
export function split(text: string, now: Date): Line[] {
  const out: Line[] = [];
  let date = iso(now);
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/^[\s#>*•–—-]+/, '').replace(/^\d{1,2}[.)]\s+/, '').replace(/^\[[ x]?\]\s*/i, '').replace(/\*\*/g, '').trim();
    if (!line) continue;
    const alone = dayOf(line.replace(/[:\s–—-]+$/, ''), now);
    if (alone) { date = alone; continue; }
    const first = /^([^:–—]{3,24}?)(?::|\s[–—-])\s+(.+)$/.exec(line), named = first && dayOf(first[1], now);
    if (named) { date = named; line = first![2].trim(); }
    if (line.length >= 3 && out.length < MOST) out.push({ date, text: line.slice(0, 2000) });
  }
  return out;
}

/** "Learned X" is learning and "Stuck on Y" a challenge. Anything else is work, and the person can change it. */
export const kindOf = (text: string) => (/^(struggled|stuck|blocked|could not|couldn.t|failed to|challenge|problem)\b/i.test(text) ? 'challenge' : /^(learned|learnt|studied|read about|found out)\b/i.test(text) ? 'learned' : 'worked');
/** The #tags of a line, taken out of it. A number ("#1204", a ticket) stays where it is. */
export function tagsOf(text: string) {
  const tags = [...text.matchAll(/(?:^|\s)#([a-z][\w-]{1,29})\b/gi)].map((m) => m[1].toLowerCase());
  const rest = text.replace(/(^|\s)#[a-z][\w-]{1,29}\b/gi, '$1').replace(/\s+/g, ' ').trim();
  return { text: rest.length >= 3 ? rest : text.trim(), tags: [...new Set(tags)].slice(0, 10) };
}
