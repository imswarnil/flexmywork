// How a resume is laid out, apart from its template: the columns, the head of the page, the headings, the
// photo and how many pages it should be. Every one of these is a choice on top of a template. A resume
// that never made the choice has no such field and is drawn as its template says. No React in here.
import type { Column, Design, Sec } from './resume-doc';
import { THEMES, onWhite, readable, themeOf, type Field, type Stage, type Theme, type ThemeId } from './resume-templates';

// ---- Columns ----

export const COLUMN_PLANS = ['one', 'right', 'left', 'equal'] as const;
export type ColumnPlan = (typeof COLUMN_PLANS)[number];
export const PLANS: { id: ColumnPlan; label: string; says: string; plain?: boolean }[] = [
  { id: 'one', label: 'One column', says: 'Everything in one line of reading, top to bottom.', plain: true },
  { id: 'right', label: 'Side column on the right', says: 'The work in the wide column, short facts beside it.' },
  { id: 'left', label: 'Side column on the left', says: 'Skills and details first, the work next to them.' },
  { id: 'equal', label: 'Two equal columns', says: 'Two halves of the same width. Good for many short sections.' },
];
/** How wide the side column may be, in percent of the page, and how wide it is when nothing was chosen. */
export const SPLIT = [24, 42, 1] as const;
const USUAL_SPLIT: Partial<Record<ThemeId, number>> = { octavo: 34, bifolium: 29 };

export type Layout = {
  plan: ColumnPlan; two: boolean;
  /** The columns are those the template was drawn with. */
  own: boolean;
  /** The contact details stand in the side column, not under the name. */
  beside: boolean;
  split: number;
  /** One column, plain headings: what a program reads best. */
  plain: boolean;
  names: Record<Column, string>;
};
export const planOf = (t: Theme): ColumnPlan => (t.columns === 1 ? 'one' : t.side === 'left' ? 'left' : 'right');
export function layoutOf(d: Pick<Design, 'theme' | 'columns' | 'split'>): Layout {
  const t = themeOf(d.theme), usual = planOf(t), plan = COLUMN_PLANS.find((p) => p === d.columns) ?? usual, side = plan === 'left' || plan === 'right';
  const split = typeof d.split === 'number' && Number.isFinite(d.split) ? Math.min(SPLIT[1], Math.max(SPLIT[0], d.split)) : USUAL_SPLIT[t.id] ?? 30;
  return {
    plan, two: plan !== 'one', own: plan === usual, beside: side && t.details === 'side', split, plain: plan === 'one' && t.plain,
    names: plan === 'equal' ? { main: 'Left column', side: 'Right column' } : { main: 'Wide column', side: 'Side column' },
  };
}
/** Takes another plan. When everything stood in one column, the short facts go beside the work, so the second column is not empty. */
export function takeColumns(doc: { sections: Sec[]; design: Design }, plan: ColumnPlan, sideKinds: (s: Sec) => boolean) {
  const was = logosFit(doc.design), { split, ...rest } = doc.design, own = planOf(themeOf(rest.theme)) === plan;
  doc.design = { ...rest, ...(split !== undefined && { split }), columns: plan };
  if (own) delete doc.design.columns;
  // Back to one plain column: the small pictures go, as when a plain template is taken.
  if (was && !logosFit(doc.design) && doc.design.icons) doc.design.icons = false;
  const seen = doc.sections.filter((s) => !s.hidden);
  if (plan !== 'one' && seen.length > 1 && !seen.some((s) => s.column === 'side')) for (const s of doc.sections) if (sideKinds(s)) s.column = 'side';
}

// ---- The head of the page and the headings ----

export const HEADERS = [
  { id: 'theme', label: 'As the template' }, { id: 'left', label: 'On the left' }, { id: 'centre', label: 'Centred' }, { id: 'split', label: 'Contact on the right' }, { id: 'band', label: 'Colour band' },
] as const;
export type HeaderStyle = (typeof HEADERS)[number]['id'];
export const HEADINGS = [
  { id: 'theme', label: 'As the template' }, { id: 'plain', label: 'Plain' }, { id: 'caps', label: 'Capitals' }, { id: 'rule', label: 'Line under' }, { id: 'band', label: 'Tinted band' }, { id: 'bar', label: 'Bar beside' },
] as const;
export type HeadingStyle = (typeof HEADINGS)[number]['id'];
/** What was chosen, or "theme" for anything we do not know. */
export const headerOf = (d: Pick<Design, 'top'>): HeaderStyle => HEADERS.find((h) => h.id === d.top)?.id ?? 'theme';
export const headingOf = (d: Pick<Design, 'heads'>): HeadingStyle => HEADINGS.find((h) => h.id === d.heads)?.id ?? 'theme';

// ---- Pages ----

export type Pages = 0 | 1 | 2;
export const LENGTHS: { id: Pages; label: string; says: string }[] = [
  { id: 1, label: 'One page', says: 'For a first job, or up to about ten years of work.' },
  { id: 2, label: 'Two pages', says: 'For longer histories. The first page should stand on its own.' },
  { id: 0, label: 'Any length', says: 'For academic records, and for forms that ask for everything.' },
];
/** How many pages the resume is meant to fill at most: what the person chose, else what the template is for. 0 is as many as it needs. */
export const pagesFor = (d: Pick<Design, 'theme' | 'pages'>): Pages => (d.pages === 0 || d.pages === 1 || d.pages === 2 ? d.pages : themeOf(d.theme).pages);

/** One step tighter, or null when there is nothing left to take that still reads well: never under 9 pt, 12 mm and a line height of 1.25. */
export function tighter(g: Pick<Design, 'gap' | 'line' | 'margin' | 'size'>): Partial<Design> | null {
  if (g.gap > 11) return { gap: g.gap - 1 };
  if (g.line > 1.34) return { line: Math.round((g.line - 0.02) * 100) / 100 };
  if (g.margin > 14) return { margin: g.margin - 1 };
  if (g.size > 9.5) return { size: g.size - 0.5 };
  if (g.line > 1.26) return { line: Math.round((g.line - 0.02) * 100) / 100 };
  if (g.margin > 12) return { margin: g.margin - 1 };
  if (g.size > 9) return { size: 9 };
  return g.gap > 8 ? { gap: g.gap - 1 } : null;
}

// ---- The photo: a small JPEG kept inside the resume itself ----

/** The longest a photo may be, as text. The server holds it to the same (services/app/src/limits.mjs). */
export const PHOTO_MAX = 60000;
export const isPhoto = (v: unknown): v is string => typeof v === 'string' && v.length <= PHOTO_MAX && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(v);

export const PHOTO_SHAPES = [{ id: 'tall', label: 'Upright' }, { id: 'square', label: 'Square' }, { id: 'round', label: 'Round' }] as const;
export type PhotoShape = (typeof PHOTO_SHAPES)[number]['id'];
export const PHOTO_SIDES = [{ id: 'left', label: 'On the left' }, { id: 'right', label: 'On the right' }] as const;
export type PhotoSide = (typeof PHOTO_SIDES)[number]['id'];
export const photoOf = (d: Pick<Design, 'photoShape' | 'photoSide'>): { shape: PhotoShape; side: PhotoSide } => ({ shape: PHOTO_SHAPES.find((s) => s.id === d.photoShape)?.id ?? 'tall', side: d.photoSide === 'left' ? 'left' : 'right' });

// ---- Small icons: of a company or a site, kept inside the resume as a PNG of 64 pixels ----

/** The longest one may be, as text, and how many a resume may hold. The server holds it to the same. */
export const MARK_MAX = 16000, MARKS_MOST = 30;
export const isMark = (v: unknown): v is string => typeof v === 'string' && v.length <= MARK_MAX && /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(v);
/** One plain column is kept free of logos: it is what applicant systems are given. */
export const logosFit = (d: Pick<Design, 'theme' | 'columns' | 'split'>) => !layoutOf(d).plain;

// ---- The width of a column ----

/** How wide a section stands on paper, in millimetres, so a picture of it alone breaks its lines in the same places. */
export function columnWidth(d: Pick<Design, 'theme' | 'columns' | 'split' | 'margin'>, column: Column, paper: number): number {
  const l = layoutOf(d), text = paper - d.margin * 2;
  if (!l.two) return text;
  if (l.plan === 'equal') return (text - 9) / 2;
  const side = l.beside ? (paper * l.split) / 100 - d.margin - 6 : (text * l.split) / 100;
  return column === 'side' ? side : l.beside ? paper - (paper * l.split) / 100 - 9 - d.margin : text - side - 8;
}

// ---- The colour ----

/** Whether a colour can be read as words on white paper, and what is used for words when it cannot. */
export function contrast(hex: string): { ratio: number; ok: boolean; used: string } {
  const used = readable(hex), ratio = Math.round(onWhite(hex) * 10) / 10;
  return { ratio, ok: used.toLowerCase() === hex.toLowerCase(), used };
}
export const HEX = /^#?[0-9a-f]{6}$/i;

// ---- Starting fresh: which templates answer what the person said ----

export type Choices = { field: Field | null; stage: Stage | null; columns: ColumnPlan; pages: Pages };
export type Suited = { t: Theme; /** Drawn with the columns asked for, which are not its own. */ recut: boolean; score: number };
/** The templates for these answers, the closest first. All twelve can take any columns, so none is ever
 *  left out: `best` says how many of them answer everything. */
export function suited(c: Choices): { all: Suited[]; best: number } {
  const all = THEMES.map((t) => {
    const recut = planOf(t) !== c.columns;
    const fits = [!c.field || t.fields.includes(c.field), !c.stage || t.stages.includes(c.stage), c.pages === 0 || (c.pages === 1 ? t.pages === 1 : t.pages === 2), !recut || (planOf(t) === 'one') === (c.columns === 'one')];
    // A template drawn in two columns loses the most when it is made one, and the other way round.
    return { t, recut, score: (fits[0] ? 4 : 0) + (fits[1] ? 4 : 0) + (fits[2] ? 2 : 0) + (recut ? (fits[3] ? 1 : 0) : 3) + (c.columns === 'one' && t.plain ? 1 : 0) };
  });
  const sorted = all.map((x, at) => ({ x, at })).sort((a, b) => b.x.score - a.x.score || a.at - b.at).map(({ x }) => x);
  const best = sorted.filter(({ t }) => (!c.field || t.fields.includes(c.field)) && (!c.stage || t.stages.includes(c.stage)) && !(c.columns === 'one' && t.columns === 2)).length;
  return { all: sorted, best: Math.max(3, Math.min(best, 6)) };
}
/** Where a person is in their work, read from when their first job began. */
export function stageFrom(starts: string[], year: number): Stage {
  const years = starts.map((s) => Number(/\d{4}/.exec(s)?.[0])).filter((y) => y > 1950 && y <= year), first = Math.min(...years);
  return !years.length || year - first < 3 ? 'start' : year - first >= 14 ? 'senior' : 'middle';
}
