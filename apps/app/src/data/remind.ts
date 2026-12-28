// A reminder to write, kept in the person's own calendar: a file every calendar opens, or a page of Google Calendar filled in.
// We send nothing and know nothing of it. No imports, for the tests.
export type Remind = { days: number[]; /** "17:30" */ time: string };
export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const CODE = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'], TITLE = 'What did I do today? One line.', URL_TO = 'https://app.flexmywork.com/log';
const two = (n: number) => String(n).padStart(2, '0');
/** The first of the chosen days at or after now. Local time, without a zone: half past five stays half past five wherever they are. */
function first({ days, time }: Remind, now: Date) {
  const [h, m] = time.split(':').map(Number);
  for (let n = 0; n < 8; n++) { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, h, m); if (days.includes(d.getDay()) && d > now) return d; }
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, h, m);
}
const stamp = (d: Date) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}T${two(d.getHours())}${two(d.getMinutes())}00`;
const rule = (days: number[]) => `RRULE:FREQ=WEEKLY;BYDAY=${[...days].sort().map((d) => CODE[d]).join(',')}`;
const ends = (d: Date) => new Date(d.getTime() + 10 * 60000);

export function icsOf(r: Remind, now: Date): string {
  const at = first(r, now), made = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Flexmywork//Reminder//EN', 'BEGIN:VEVENT', `UID:write-${now.getTime()}@flexmywork.com`, `DTSTAMP:${made}`, `DTSTART:${stamp(at)}`, `DTEND:${stamp(ends(at))}`, rule(r.days),
    `SUMMARY:${TITLE}`, `DESCRIPTION:${URL_TO}`, `URL:${URL_TO}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${TITLE}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
export function googleOf(r: Remind, now: Date): string {
  const at = first(r, now);
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: TITLE, details: URL_TO, dates: `${stamp(at)}/${stamp(ends(at))}`, recur: rule(r.days) })}`;
}
