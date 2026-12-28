// What an application form asks for, what we can suggest from the profile, and the one packet the browser extension is given.
// Nothing is made up: a field we do not know stays empty. No imports, so that the tests can run it as it is.
export const TEXTS = ['firstName', 'lastName', 'email', 'phone', 'city', 'country', 'linkedin', 'github', 'website', 'notice', 'payNow', 'payWanted', 'permission', 'relocate'] as const;
export type FieldKey = (typeof TEXTS)[number];
export type Answer = { q: string; a: string };
export type Apply = Record<FieldKey, string> & { answers: Answer[] };
export const FIELD: Record<FieldKey, { label: string; hint?: string; max: number }> = {
  firstName: { label: 'First name', max: 80 }, lastName: { label: 'Last name', max: 80 }, email: { label: 'Email', max: 160 }, phone: { label: 'Phone', hint: 'With the country first, like +91', max: 40 },
  city: { label: 'City', max: 80 }, country: { label: 'Country', max: 80 }, linkedin: { label: 'LinkedIn', max: 300 }, github: { label: 'GitHub', max: 300 }, website: { label: 'Website or portfolio', max: 300 },
  notice: { label: 'Notice period', hint: '30 days', max: 80 }, payNow: { label: 'Pay now', hint: 'As you would write it on a form', max: 80 }, payWanted: { label: 'Pay you want', hint: 'As you would write it on a form', max: 80 },
  permission: { label: 'Permission to work', hint: 'Citizen of India, no visa needed there', max: 200 }, relocate: { label: 'Moving for a job', hint: 'Yes, within India', max: 120 },
};
export const EMPTY: Apply = { ...(Object.fromEntries(TEXTS.map((k) => [k, ''])) as Record<FieldKey, string>), answers: [] };

/** What the profile and the sign-in already say. Only shown as a suggestion: it counts once the person saved it. */
export function suggested(profile: { name: string; place?: string; links?: string[] }, email: string): Apply {
  const names = profile.name.trim().split(/\s+/).filter(Boolean), place = (profile.place ?? '').split(',').map((x) => x.trim()).filter(Boolean), links = profile.links ?? [];
  const on = (re: RegExp) => links.find((l) => re.test(l)) ?? '';
  const linkedin = on(/(^|[/.])linkedin\.com\//i), github = on(/(^|[/.])github\.com\//i);
  return { ...EMPTY, firstName: names.slice(0, Math.max(1, names.length - 1)).join(' '), lastName: names.length > 1 ? names[names.length - 1] : '', email, city: place[0] ?? '', country: place.length > 1 ? place[place.length - 1] : '',
    linkedin, github, website: links.find((l) => l !== linkedin && l !== github) ?? '' };
}
/** The details as rows to read or copy: the ones that have something, then the saved answers. */
export const filledRows = (a: Apply) => [...TEXTS.filter((k) => a[k]).map((k) => ({ label: FIELD[k].label, value: a[k] })), ...a.answers.map((x) => ({ label: x.q, value: x.a }))];
export const missingFields = (a: Apply) => TEXTS.filter((k) => !a[k]).map((k) => FIELD[k].label);

export type PacketFile = { name: string; type: string; data: string };
/** Where the person works now, from their companies: one without an end, and never one that is confidential. */
export function workNow(companies: { name: string; role: string; start: string; end: string; confidential: boolean }[]) {
  const c = companies.filter((x) => x.role && x.start && !x.end && !x.confidential).sort((a, b) => (a.start < b.start ? 1 : -1))[0];
  return c && !companies.some((x) => x.confidential && x.start && !x.end) ? { nowCompany: c.name.slice(0, 120), nowTitle: c.role.slice(0, 120) } : {};
}
/** For one job, once. The extension checks every part of it again (apps/extension/packet.js). */
export function packetOf(job: { title: string; company: string; url: string }, a: Apply, file: PacketFile | null, now: { nowCompany?: string; nowTitle?: string } = {}) {
  return { v: 1, url: job.url, title: job.title.slice(0, 200), company: job.company.slice(0, 200), fields: { ...Object.fromEntries(TEXTS.filter((k) => a[k]).map((k) => [k, a[k]])), ...now }, answers: a.answers.map(({ q, a: said }) => ({ q, a: said })), file };
}
export const canFill = (url: string) => /^https:\/\/[^/]+/i.test(url);
/** The hiring systems whose forms fill in by themselves. On any other page the person presses the extension's button. The same list as
 *  in apps/extension/packet.js, which a test checks. */
const ALONE = /^https:\/\/((job-boards|boards)(\.eu)?\.greenhouse\.io|jobs\.lever\.co|jobs\.ashbyhq\.com|(jobs|careers)\.smartrecruiters\.com|apply\.workable\.com|(?!(www|api|app|docs|support)\.)[a-z0-9-]+\.recruitee\.com)\//i;
export const fillsAlone = (url: string) => ALONE.test(url);
/** A file's name as every form takes it, with its ending. */
export const safeName = (name: string, end: string) => `${name.replace(/\.(docx|pdf)$/i, '').normalize('NFKD').replace(/[^\w ,.-]+/g, '').replace(/[ ,]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 100) || 'Resume'}.${end}`;
