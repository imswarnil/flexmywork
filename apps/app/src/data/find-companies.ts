// Finding a company in the list while somebody types its name, and making sense of what they typed when it is not there. Plain code
// without the app around it, so it can be tested. The list: apps/app/public/companies.json, made by scripts/companies.mjs.
export type Known = { name: string; /** "stripe.com" */ site: string; /** Its open list of openings, at its hiring system. */ url: string; /** What it does, in a word or two. */ about: string };
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const tight = (s: string) => plain(s).replace(/[^a-z0-9]/g, '');

export const companiesFrom = (raw: [string, string, string, string][]): Known[] => raw.map(([name, site, url, about]) => ({ name, site, url, about }));

/** The closest few: names that start with what was typed, then a word inside the name or its site, then what it does. */
export function findCompanies(all: Known[], typed: string, most = 6): Known[] {
  const q = plain(typed), t = tight(typed);
  if (!t) return [];
  const rank = (c: Known) => { const n = plain(c.name); return n === q ? 0 : n.startsWith(q) || tight(c.name).startsWith(t) ? 1 : c.site.startsWith(t) || n.includes(` ${q}`) ? 2 : t.length > 2 && plain(c.about).startsWith(q) ? 3 : 9; };
  return all.map((c) => ({ c, r: rank(c) })).filter((x) => x.r < 9).sort((a, b) => a.r - b.r).slice(0, most).map((x) => x.c);
}
/** What the companies of the list do, the largest groups first: to look around when no name comes to mind. */
export function fieldsOf(all: Known[], most = 9): string[] {
  const n = new Map<string, number>();
  for (const c of all) n.set(c.about, (n.get(c.about) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, most).map(([name]) => name);
}

/** "acme.com/careers" or "https://acme.com": an address, not a name. Answers it with https, and a name made from it. */
export function asAddress(typed: string): { url: string; name: string } | null {
  const t = typed.trim();
  if (/\s/.test(t) || !/^(?:https?:\/\/)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#].*)?$/i.test(t)) return null;
  const url = `https://${t.replace(/^https?:\/\//i, '')}`, parts = new URL(url).hostname.replace(/^(?:www|careers|jobs)\./, '').split('.'), word = parts[0];
  return { url, name: word.charAt(0).toUpperCase() + word.slice(1) };
}
const SYSTEMS: [RegExp, string][] = [[/greenhouse\.io/, 'Greenhouse'], [/lever\.co/, 'Lever'], [/ashbyhq\.com/, 'Ashby'], [/smartrecruiters\.com/, 'SmartRecruiters'], [/workable\.com/, 'Workable'], [/recruitee\.com/, 'Recruitee']];
/** The hiring system behind a link, by the name it goes by, or "". */
export const systemOf = (url: string) => SYSTEMS.find(([re]) => re.test(url))?.[1] ?? '';
