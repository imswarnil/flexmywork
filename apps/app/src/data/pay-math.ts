// The sums and the comparing behind the Pay page. No network, no screen: tested in test/pay.test.mjs.
// Figures come only from packages/shared/pay-data.json (made by scripts/pay-data.mjs from published sources). Where there is
// none for a role and a country there is none here either: nothing is estimated, and one currency is never turned into another.
export type Parts = { fixed: number | null; bonus: number | null; stock: number | null; other: number | null };
export type Package = Parts & { currency: string; /** Goes for the fixed pay only: the rest is by the year. */ per: 'year' | 'month' };
export type Covers = 'fixed' | 'cash' | 'total';
export type Source = { name: string; by: string; year: string; url: string; licence: string; licenceUrl?: string; covers: Covers; says: string };
export type Family = { id: string; name: string; words: string[]; nco: number; titles: Record<string, string> };
export type Figure = { f?: string; d?: number; c: string; r?: string; s: string; per?: 'hour' | 'month'; y?: string; p10?: number; q1?: number; mid?: number; q3?: number; p90?: number; avg?: number; n?: number; t?: string };
export type PayData = { sources: Record<string, Source>; countries: Record<string, { name: string; currency: string }>; families: Family[]; rows: Figure[] };

export const YEAR_BANDS = ['0 to 2', '3 to 5', '6 to 10', '11 or more'] as const;
const HOURS = 2080;   // 40 hours a week, all year: how the US office itself turns an hour into a year
export const fixedYear = (p: Package) => (p.fixed ?? 0) * (p.per === 'month' ? 12 : 1);
/** What a source counts, out of a package, for a year. */
export const yearly = (p: Package, covers: Covers = 'total') => fixedYear(p) + (covers === 'fixed' ? 0 : p.bonus ?? 0) + (covers === 'total' ? (p.stock ?? 0) + (p.other ?? 0) : 0);
export const COVERS: Record<Covers, string> = { fixed: 'fixed pay', cash: 'fixed pay and bonus', total: 'whole package' };
export const percent = (from: number, to: number) => (from > 0 ? Math.round(((to - from) / from) * 1000) / 10 : null);
export const saidPercent = (n: number) => `${n > 0 ? '+' : n < 0 ? '-' : ''}${Math.abs(n)}%`;

export function money(n: number, currency: string, short = false): string {
  const small = Math.abs(n) < 1000 && n % 1 !== 0;
  if (currency === '$') return `$${n.toLocaleString('en-US', { maximumFractionDigits: small ? 2 : 0 })}`;
  try { return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-GB', { style: 'currency', currency, ...(short ? { notation: 'compact' as const, maximumFractionDigits: 1 } : { maximumFractionDigits: small ? 2 : 0, minimumFractionDigits: 0 }) }).format(n); }
  catch { return `${currency} ${Math.round(n).toLocaleString('en-GB')}`; }
}
/** "19.5 lakh", "120k", "12,00,000", "1.2 crore" as a number. Null for nothing, NaN for what is not an amount. */
export function readAmount(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/[\s,_]/g, '').replace(/^(?:[a-z]{3}(?=\d)|rs\.?(?=\d)|[a-z]{0,2}[$£€₹])/, '');
  if (!text.trim()) return null;
  const m = /^(\d+(?:\.\d+)?)(k|l|lpa|lakhs?|lacs?|cr|crores?)?$/.exec(t);
  if (!m || /^\s*-/.test(text)) return NaN;
  const by = !m[2] ? 1 : m[2] === 'k' ? 1e3 : m[2].startsWith('c') ? 1e7 : 1e5;
  return Math.round(Number(m[1]) * by * 100) / 100;
}

/** The nearest role in the list for a title, by the longest of its words found whole in the title. */
export function familyFor(title: string, families: Family[]): string {
  const t = ` ${title.toLowerCase().replace(/[^a-z0-9+#-]+/g, ' ').trim()} `;
  let best = '', most = 0;
  for (const f of families) for (const w of f.words) if (w.length > most && t.includes(` ${w} `)) { best = f.id; most = w.length; }
  return best;
}

export type Place = { family: string; country: string; region?: string; years?: string };
export type Compared = {
  id: string; source: Source; /** What the source calls the group. */ group: string; place: string; sample?: number; currency: string; unit: 'year' | 'month';
  p10?: number; q1?: number; mid?: number; q3?: number; p90?: number; avg?: number; /** A group of work far wider than a role. */ wide: boolean; hourly: boolean;
};
/** Every published figure for a role in a country, the closest first: the region, then the years of work, then the country. */
export function figuresFor(data: PayData, at: Place): Compared[] {
  const fam = data.families.find((f) => f.id === at.family), land = data.countries[at.country];
  if (!fam || !land) return [];
  const rows = data.rows.filter((r) => r.c === at.country && (r.f ? r.f === fam.id && (!r.r || r.r === at.region) && (!r.y || r.y === at.years) : r.d === fam.nco));
  const near = (r: Figure) => (r.d ? 9 : 0) + (r.r || r.y ? 0 : 1);
  return rows.sort((a, b) => near(a) - near(b)).map((r) => {
    const source = data.sources[r.s], by = r.per === 'hour' ? HOURS : 1, x = (n?: number) => (n === undefined ? undefined : Math.round(n * by));
    return { id: `${r.s}-${r.f ?? r.d}-${r.r ?? ''}-${r.y ?? ''}`, source, group: r.t ?? fam.titles[r.s] ?? fam.name, place: [r.r, land.name].filter(Boolean).join(', ') + (r.y ? `, ${r.y} years of work` : ''),
      sample: r.n, currency: land.currency, unit: r.per === 'month' ? 'month' as const : 'year' as const, p10: x(r.p10), q1: x(r.q1), mid: x(r.mid), q3: x(r.q3), p90: x(r.p90), avg: x(r.avg), wide: !!r.d, hourly: r.per === 'hour' };
  });
}
export const regionsOf = (data: PayData, country: string) => [...new Set(data.rows.filter((r) => r.c === country && r.r).map((r) => r.r!))].sort();
export const yearsMatter = (data: PayData, at: Place) => data.rows.some((r) => r.c === at.country && r.f === at.family && r.y);
/** The person's amount in the unit and with the parts that this source counts. Null in another currency. */
export const mineFor = (c: Compared, p: Package | null): number | null => (p && p.currency === c.currency ? yearly(p, c.source.covers) / (c.unit === 'month' ? 12 : 1) : null);
export type Spot = 'below' | 'lower' | 'upper' | 'above' | 'under-mid' | 'over-mid' | 'at-mid';
export function spotOf(c: Compared, n: number): Spot {
  const mid = c.mid ?? c.avg ?? 0;
  if (c.q1 !== undefined && c.q3 !== undefined) return n < c.q1 ? 'below' : n > c.q3 ? 'above' : n < mid ? 'lower' : n === mid ? 'at-mid' : 'upper';
  return n < mid ? 'under-mid' : n === mid ? 'at-mid' : 'over-mid';
}
/** Where the number falls, and nothing more: it is not a verdict on the person or the employer. */
export function saySpot(c: Compared, n: number, what = 'Your'): string {
  const it = `${what} ${COVERS[c.source.covers]}`, middle = c.mid === undefined ? 'the average' : 'the middle';
  switch (spotOf(c, n)) {
    case 'below': return `${it} is below the lower quarter mark. About three in four are paid above that mark.`;
    case 'lower': return `${it} is between the lower quarter mark and the middle.`;
    case 'upper': return `${it} is between the middle and the upper quarter mark.`;
    case 'above': return `${it} is above the upper quarter mark. About one in four are paid above that mark.`;
    case 'under-mid': return `${it} is below ${middle}.`;
    case 'over-mid': return `${it} is above ${middle}.`;
    default: return `${it} is at ${middle}.`;
  }
}
/** One word for the top of the page. The quarter marks decide; with only a middle, 10% to each side is "around". */
export function levelOf(c: Compared, n: number): 'Below' | 'Around' | 'Above' {
  const mid = c.mid ?? c.avg ?? 0;
  if (c.q1 !== undefined && c.q3 !== undefined) return n < c.q1 ? 'Below' : n > c.q3 ? 'Above' : 'Around';
  return n < mid * 0.9 ? 'Below' : n > mid * 1.1 ? 'Above' : 'Around';
}

/** Pay a posting states, for a year. */
export type Stated = { currency: string; per: 'year' | 'month' | 'hour'; low: number; high: number; quote: string };
export const statedYear = (s: Pick<Stated, 'per' | 'low' | 'high'>) => { const by = s.per === 'hour' ? HOURS : s.per === 'month' ? 12 : 1; return { low: s.low * by, high: s.high * by }; };
const DOLLARS = ['USD', 'CAD', 'AUD', 'NZD', 'SGD'];
export type Meets = 'all' | 'part' | 'none' | 'unsure';
/** How a stated range stands to what is enough. Unsure in another currency, or in dollars of a country it does not name. */
export function meets(s: Stated, enough: number, currency: string): Meets {
  if (s.currency !== currency) return 'unsure';
  const { low, high } = statedYear(s);
  return low >= enough ? 'all' : high >= enough ? 'part' : 'none';
}
export const mayBeSame = (s: Stated, currency: string) => s.currency === '$' && DOLLARS.includes(currency);

export type Step = { id: string; since: string; /** The day of the next change, in any currency. */ until: string; total: number; raise: number | null; role: string; company: string };
/** The history in one currency, oldest first, each with its rise over the one before. Another currency is left out, not converted. */
export function stepsOf(pays: (Package & { id: string; since: string; role: string; company: string })[], currency: string): Step[] {
  const all = [...pays].sort((a, b) => a.since.localeCompare(b.since));
  return all.map((p, i) => ({ p, before: all[i - 1] })).filter(({ p }) => p.currency === currency)
    .map(({ p, before }) => ({ id: p.id, since: p.since, until: all[all.indexOf(p) + 1]?.since ?? '', total: yearly(p), raise: before && before.currency === currency ? percent(yearly(before), yearly(p)) : null, role: p.role, company: p.company }));
}
