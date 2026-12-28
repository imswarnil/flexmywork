// Where things stand on the canvas of the designer, and what happens to the order when one of them moves. Plain functions,
// tested in test/designer.test.mjs.
import type { PublicPage, SitePart } from '../site';

export type Box = { x: number; y: number; w: number; h: number };
/** What can be pressed on the page: its top, or one of its sections. */
export type Place = 'top' | SitePart;
export type Spot = { id: Place; box: Box };
/** A place between two rows. `before`: the section that comes after it, null at the end. */
export type Gap = { y: number; x: number; w: number; before: SitePart | null };

/** The whole order with one section put before another, or at the end. */
export function putBefore(order: readonly SitePart[], part: SitePart, before: SitePart | null): SitePart[] {
  if (part === before) return [...order];
  const rest = order.filter((p) => p !== part), at = before === null ? rest.length : rest.indexOf(before);
  rest.splice(at < 0 ? rest.length : at, 0, part);
  return rest;
}
/** One place up (-1) or down (1) among the sections that are on the page. The ones that are not keep out of the way. */
export function step(order: readonly SitePart[], shown: readonly SitePart[], part: SitePart, by: -1 | 1): SitePart[] {
  const at = shown.indexOf(part), to = at + by;
  if (at < 0 || to < 0 || to >= shown.length) return [...order];
  return putBefore(order, part, by < 0 ? shown[to] : shown[to + 1] ?? null);
}
/** The sections in the rows they stand in: two side by side are one row. */
export function rowsOf(spots: readonly Spot[]): Spot[][] {
  const rows: Spot[][] = [];
  for (const s of spots.filter((x) => x.id !== 'top')) {
    const row = rows[rows.length - 1], last = row?.[0];
    if (last && s.box.y < last.box.y + last.box.h - 4 && s.box.x >= last.box.x + last.box.w - 4) row.push(s); else rows.push([s]);
  }
  return rows;
}
/** The places a section can be put: above the first row, between the rows, and under the last. */
export function gapsOf(spots: readonly Spot[]): Gap[] {
  const rows = rowsOf(spots);
  if (!rows.length) return [];
  const edge = (row: Spot[]) => { const x = Math.min(...row.map((s) => s.box.x)); return { x, w: Math.max(...row.map((s) => s.box.x + s.box.w)) - x }; };
  const end = (row: Spot[]) => Math.max(...row.map((s) => s.box.y + s.box.h));
  return [
    ...rows.map((row, i) => ({ y: i ? (end(rows[i - 1]) + row[0].box.y) / 2 : row[0].box.y, ...edge(row), before: row[0].id as SitePart })),
    { y: end(rows[rows.length - 1]), ...edge(rows[rows.length - 1]), before: null },
  ];
}
export const nearest = (gaps: readonly Gap[], y: number): Gap | null => gaps.reduce<Gap | null>((best, g) => (!best || Math.abs(g.y - y) < Math.abs(best.y - y) ? g : best), null);

/** The sections the page really draws, in order: one that is on with nothing in it is not there. The same rule as `toModel` in public/p/model.js. */
export function drawn(page: Pick<PublicPage, 'about' | 'experience' | 'projects' | 'entries' | 'skills' | 'education' | 'certificates' | 'contact'>, order: readonly SitePart[]): SitePart[] {
  const has: Record<SitePart, boolean> = {
    about: !!page.about.trim(), experience: page.experience.length > 0, projects: page.projects.length > 0 || page.experience.some((j) => j.projects.some((p) => !!p.slug)),
    log: page.entries.length > 0, skills: page.skills.length > 0, education: page.education.length + page.certificates.length > 0, contact: page.contact,
  };
  return order.filter((p) => has[p]);
}
