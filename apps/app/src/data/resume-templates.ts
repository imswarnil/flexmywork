// The resume templates: twelve formats people really send, each with a name of its own. A template is a look
// (letters, sizes, room, columns), the order its sections usually stand in, how dates are written and how
// long the page should be. It never holds words for the person. No React and nothing from the app is loaded
// here, so the tests can read it as it is.
//
// The conventions behind them come from university career offices, the USAJOBS help pages (two pages at most,
// month and year on every job) and the Europass guidance: plain headings, one column where a program reads
// first, contact details in the page and not in a header, newest work first, 10 to 12 point text.
import type { DateFormat, Design, Doc, HeadStyle, Sec, SectionKind } from './resume-doc';

export const THEME_IDS = ['wove', 'chancery', 'ledgerline', 'plumbline', 'imprimatur', 'firstproof', 'gatefold', 'offprint', 'octavo', 'bifolium', 'specimen', 'docket'] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const FIELDS = [
  { id: 'business', label: 'Business' }, { id: 'finance', label: 'Finance and consulting' }, { id: 'law', label: 'Law' }, { id: 'software', label: 'Software and data' },
  { id: 'design', label: 'Design and product' }, { id: 'research', label: 'Research and teaching' }, { id: 'public', label: 'Government' }, { id: 'health', label: 'Health and care' },
] as const;
export type Field = (typeof FIELDS)[number]['id'];
export const STAGES = [{ id: 'start', label: 'Starting out' }, { id: 'middle', label: 'Some years in' }, { id: 'senior', label: 'Senior' }, { id: 'change', label: 'Changing careers' }] as const;
export type Stage = (typeof STAGES)[number]['id'];

export type Theme = {
  id: ThemeId; name: string;
  /** Who it is for, in a few words, and what it is. */
  forWhom: string; says: string;
  /** What people who hire in this field expect to find, shown beside the large preview. */
  tips: string[];
  fields: readonly Field[]; stages: readonly Stage[];
  /** One column, plain headings, and text that stands in the order it is read. */
  plain: boolean;
  /** How many pages it is meant to fill at most. 0: as many as the work needs. */
  pages: 0 | 1 | 2;
  columns: 1 | 2; side?: 'left' | 'right'; head: HeadStyle;
  /** The contact details stand in the side column, not under the name. */
  details?: 'side';
  /** The name and the page number at the foot of every page after the first. */
  folio?: boolean;
  /** How the head of the page and the headings are set, for the Word file. */
  word: { centre?: boolean; caps?: boolean; rule?: boolean; band?: boolean };
  /** What usually comes first, in order. Every other section follows in the usual order. */
  first: readonly SectionKind[];
  /** What stands in the narrow column when its order is used. */
  beside?: readonly SectionKind[];
  /** The sections an empty resume starts with, and what a few of them are called here. */
  starts: readonly SectionKind[]; titles?: Partial<Record<SectionKind, string>>;
  set: Partial<Design> & { dates: DateFormat };
};

const ALL_FIELDS = FIELDS.map((f) => f.id);
export const THEMES: Theme[] = [
  {
    id: 'wove', name: 'Wove', forWhom: 'Almost any job', says: 'One sans serif column, newest work first. The safe choice when you apply online.',
    tips: ['Newest job first, with month and year.', 'One page for up to about ten years of work, two after that.', 'Plain headings that a program and a person both know.'],
    fields: ALL_FIELDS, stages: ['start', 'middle', 'senior'], plain: true, pages: 2, columns: 1, head: 'stack', word: { caps: true },
    first: ['summary', 'experience', 'skills', 'education'], starts: ['summary', 'experience', 'skills', 'education'],
    set: { fonts: 'sans', accent: '#1f3a5f', bullets: 'dot', size: 10.5, line: 1.38, margin: 19, gap: 15, dates: 'short' },
  },
  {
    id: 'chancery', name: 'Chancery', forWhom: 'Law, public bodies, established firms', says: 'One serif column with ruled headings. Formal, with the employer named first.',
    tips: ['The employer stands above your title.', 'Admissions and licences go under Certificates, with the year.', 'Black ink. No pictures, no colour.'],
    fields: ['law', 'business', 'public', 'research'], stages: ['middle', 'senior'], plain: true, pages: 2, columns: 1, head: 'org', word: { rule: true },
    first: ['summary', 'experience', 'education', 'certificates', 'publications', 'skills'], starts: ['summary', 'experience', 'education', 'certificates', 'skills'],
    set: { fonts: 'serif', accent: '#14161a', bullets: 'dot', size: 10, line: 1.4, margin: 21, gap: 15, dates: 'short' },
  },
  {
    id: 'ledgerline', name: 'Ledgerline', forWhom: 'Banking, consulting, business school', says: 'One tight page. Centred name, ruled headings, education first.',
    tips: ['One page, whatever your experience.', 'Education first when you studied recently. Move it down once your work says more.', 'Lines that carry a number: size of the deal, the saving, the team.', 'Languages and interests close the page.'],
    fields: ['finance', 'business'], stages: ['start', 'middle'], plain: true, pages: 1, columns: 1, head: 'org', word: { centre: true, caps: true, rule: true },
    first: ['summary', 'education', 'experience', 'volunteering', 'awards', 'certificates', 'skills', 'languages', 'interests'], starts: ['education', 'experience', 'volunteering', 'skills', 'interests'], titles: { volunteering: 'Leadership and volunteering' },
    set: { fonts: 'classic', accent: '#14161a', bullets: 'dot', size: 10.5, line: 1.25, margin: 17, gap: 12, dates: 'short' },
  },
  {
    id: 'plumbline', name: 'Plumbline', forWhom: 'Software, data and infrastructure', says: 'One dense page. Links under the name, skills in groups, the tools under each project.',
    tips: ['Links to your code stand under your name.', 'Skills in short groups: languages, data, infrastructure.', 'Each project names its tools on a line of its own.', 'Early in your career, move Education up.'],
    fields: ['software'], stages: ['start', 'middle', 'senior'], plain: true, pages: 1, columns: 1, head: 'line', word: { rule: true },
    first: ['summary', 'skills', 'experience', 'projects', 'side', 'opensource', 'education'], starts: ['skills', 'experience', 'side', 'education'], titles: { side: 'Projects' },
    set: { fonts: 'technical', accent: '#0b5c63', bullets: 'dot', size: 10.5, line: 1.32, margin: 16, gap: 13, dates: 'short' },
  },
  {
    id: 'imprimatur', name: 'Imprimatur', forWhom: 'Directors and executives', says: 'A summary and key results before the history. Two calm pages.',
    tips: ['Open with a short summary, then four to six results.', 'Two pages. The first should stand on its own.', 'Older roles can be one line each.', 'Board seats go under Volunteering or a section you name.'],
    fields: ['business', 'finance', 'public', 'health'], stages: ['senior'], plain: true, pages: 2, columns: 1, head: 'org', folio: true, word: { centre: true, caps: true },
    first: ['summary', 'achievements', 'experience', 'volunteering', 'education', 'awards'], starts: ['summary', 'achievements', 'experience', 'education'], titles: { achievements: 'Key results' },
    set: { fonts: 'calm', accent: '#1e2a5a', bullets: 'dot', size: 10.5, line: 1.42, margin: 21, gap: 17, dates: 'year' },
  },
  {
    id: 'firstproof', name: 'First Proof', forWhom: 'Students, graduates, first jobs', says: 'Education and projects first, with room for what you did outside work.',
    tips: ['Education first, with your main subjects or a thesis.', 'Projects count. Say what you made and who used it.', 'One page.', 'Part-time and unpaid work belongs here too.'],
    fields: ALL_FIELDS, stages: ['start'], plain: true, pages: 1, columns: 1, head: 'stack', word: {},
    first: ['summary', 'education', 'projects', 'side', 'experience', 'volunteering', 'skills', 'awards'], starts: ['education', 'side', 'experience', 'volunteering', 'skills'], titles: { side: 'Projects' },
    set: { fonts: 'warm', accent: '#2f5d3a', bullets: 'dot', size: 10.5, line: 1.4, margin: 20, gap: 16, dates: 'short' },
  },
  {
    id: 'gatefold', name: 'Gatefold', forWhom: 'A change of career', says: 'What you can do first, then a full dated history that backs it up.',
    tips: ['Three or four groups of skills the new job asks for.', 'Keep the dated history. Pages without one raise questions.', 'Use the summary to say where you are going.'],
    fields: ALL_FIELDS, stages: ['change', 'middle'], plain: true, pages: 2, columns: 1, head: 'stack', word: {},
    first: ['summary', 'skills', 'achievements', 'projects', 'side', 'experience', 'certificates', 'education'], starts: ['summary', 'skills', 'experience', 'certificates', 'education'],
    set: { fonts: 'studio', accent: '#7a3b1e', bullets: 'dot', size: 10, line: 1.42, margin: 19, gap: 16, dates: 'short' },
  },
  {
    id: 'offprint', name: 'Offprint', forWhom: 'Academic posts, grants, fellowships', says: 'A full academic CV. Years stand in the margin, every page after the first is numbered.',
    tips: ['As long as your record needs. Follow a page limit when the call sets one.', 'Education and appointments first, then publications.', 'Newest first in every section.', 'Your name and the page number are on every page after the first.'],
    fields: ['research'], stages: ['start', 'middle', 'senior'], plain: false, pages: 0, columns: 1, head: 'left', folio: true, word: {},
    first: ['summary', 'education', 'experience', 'publications', 'awards', 'talks', 'projects', 'volunteering', 'certificates', 'languages', 'skills'], starts: ['education', 'experience', 'publications', 'awards', 'talks', 'references'], titles: { experience: 'Appointments', awards: 'Grants and awards' },
    set: { fonts: 'classic', accent: '#14161a', bullets: 'none', size: 10, line: 1.34, margin: 24, gap: 17, dates: 'year' },
  },
  {
    id: 'octavo', name: 'Octavo', forWhom: 'Applications across Europe', says: 'Your details, languages and skills in a side column, the work beside them.',
    tips: ['Two A4 pages are usually enough.', 'Give each language its level, from A1 to C2.', 'Leave out your age, your photo and your marital status unless the notice asks.'],
    fields: ['business', 'public', 'health', 'design', 'research'], stages: ['start', 'middle', 'senior'], plain: false, pages: 2, columns: 2, side: 'left', head: 'stack', details: 'side', word: {},
    first: ['summary', 'experience', 'education', 'projects', 'skills', 'languages', 'certificates', 'interests'], beside: ['skills', 'languages', 'certificates', 'links', 'interests', 'facts'], starts: ['summary', 'experience', 'education', 'languages', 'skills'], titles: { experience: 'Work experience', education: 'Education and training' },
    set: { fonts: 'sans', accent: '#1d3a4a', bullets: 'dot', size: 10, line: 1.42, margin: 17, gap: 16, dates: 'numbers' },
  },
  {
    id: 'bifolium', name: 'Bifolium', forWhom: 'People who read it: a referral, a small team', says: 'Two quiet columns. The work on the left, the short facts beside it.',
    tips: ['Good when a person opens it first, by email or at an interview.', 'For online forms, take one of the single column templates.', 'Keep the side column shorter than the work.'],
    fields: ['business', 'design', 'software', 'health'], stages: ['middle', 'senior'], plain: false, pages: 2, columns: 2, side: 'right', head: 'stack', word: {},
    first: ['summary', 'experience', 'projects', 'side', 'skills', 'education', 'certificates', 'languages'], beside: ['skills', 'education', 'certificates', 'languages', 'links', 'interests', 'facts', 'achievements', 'awards', 'references'], starts: ['summary', 'experience', 'skills', 'education', 'languages'],
    set: { fonts: 'calm', accent: '#3d4654', bullets: 'dot', size: 10.5, line: 1.44, margin: 18, gap: 17, dates: 'short' },
  },
  {
    id: 'specimen', name: 'Specimen', forWhom: 'Design, product and brand', says: 'A large name on a clear grid, with the headings standing in the margin.',
    tips: ['Put your portfolio first in the line under your name.', 'Three or four projects say more than a list of tools.', 'The page is a sample of your work. Leave room on it.'],
    fields: ['design', 'software'], stages: ['start', 'middle', 'senior'], plain: false, pages: 2, columns: 1, head: 'stack', word: { rule: true },
    first: ['summary', 'experience', 'projects', 'side', 'awards', 'talks', 'skills', 'education'], starts: ['summary', 'experience', 'projects', 'skills', 'education'], titles: { projects: 'Selected work' },
    set: { fonts: 'bold', accent: '#b23c0e', bullets: 'dash', size: 10, line: 1.44, margin: 18, gap: 17, dates: 'year' },
  },
  {
    id: 'docket', name: 'Docket', forWhom: 'Government, care and detailed applications', says: 'Every role in full under clear bands, with room for hours, grade and licences.',
    tips: ['Month and year on every job, start and end.', 'For US federal jobs: hours per week on every role, two pages at most.', 'Add grade and supervisor as lines where the notice asks.', 'Use the words of the notice for what you really did.'],
    fields: ['public', 'health', 'research'], stages: ['middle', 'senior', 'change'], plain: true, pages: 2, columns: 1, head: 'stack', folio: true, word: { band: true },
    first: ['summary', 'facts', 'experience', 'education', 'certificates', 'skills', 'awards', 'volunteering', 'languages', 'references'], starts: ['summary', 'experience', 'education', 'certificates', 'skills', 'references'], titles: { experience: 'Work experience', certificates: 'Licences and certificates' },
    set: { fonts: 'plain', accent: '#26415e', bullets: 'dot', size: 10, line: 1.4, margin: 18, gap: 14, dates: 'numbers' },
  },
];

/** The looks there were before the templates, and the template each one became. A saved resume keeps its own
 *  letters, colour, sizes and order; only the drawing of the page moves to the nearest template. */
export const WAS: Record<string, ThemeId> = {
  classic: 'ledgerline', modern: 'bifolium', sidebar: 'octavo', compact: 'plumbline', editorial: 'chancery', mono: 'plumbline', bold: 'bifolium',
  minimal: 'wove', timeline: 'offprint', executive: 'imprimatur', duo: 'octavo', cards: 'docket', swiss: 'specimen',
};
/** The template of any id, old or new. One we do not know gets the plainest. */
export const themeId = (id: unknown): ThemeId => THEME_IDS.find((t) => t === id) ?? (typeof id === 'string' && Object.hasOwn(WAS, id) ? WAS[id] : 'wove');
export const themeOf = (id: unknown): Theme => { const at = themeId(id); return THEMES.find((t) => t.id === at)!; };

// ---- The order of sections ----

const USUAL: SectionKind[] = ['summary', 'achievements', 'facts', 'experience', 'projects', 'side', 'opensource', 'skills', 'education', 'certificates', 'awards', 'publications', 'talks', 'volunteering', 'languages', 'links', 'interests', 'references'];
/** The sections in the order a template sets them. Each keeps all of its words, hidden ones too. What the
 *  person named themselves (a text block), a divider and a spacer stay behind the section they follow. */
export function arranged(sections: Sec[], id: ThemeId): Sec[] {
  const t = themeOf(id), order = [...t.first, ...USUAL.filter((k) => !t.first.includes(k))];
  const groups: { rank: number; at: number; all: Sec[] }[] = [];
  sections.forEach((s, at) => {
    const rank = order.indexOf(s.kind);
    if (rank < 0) { if (groups.length) groups[groups.length - 1].all.push(s); else groups.push({ rank: -1, at, all: [s] }); } else groups.push({ rank, at, all: [s] });
  });
  const moved = groups.sort((a, b) => a.rank - b.rank || a.at - b.at).flatMap((g) => g.all.map((s) => ({ s, lead: g.all[0] })));
  return moved.map(({ s, lead }) => {
    const column = t.columns === 1 || order.indexOf(lead.kind) < 0 ? s.column : t.beside?.includes(lead.kind) ? 'side' : 'main';
    return column === s.column ? s : { ...s, column };
  });
}
/** Whether a resume already stands in the order its template would give it. Hidden sections do not count. */
export function inOrder(doc: Pick<Doc, 'sections'>, id: ThemeId): boolean {
  const two = themeOf(id).columns === 2, sign = (all: Sec[]) => {
    const seen = all.filter((s) => !s.hidden), key = (s: Sec) => s.id;
    return two ? [seen.filter((s) => s.column !== 'side').map(key), seen.filter((s) => s.column === 'side').map(key)] : [seen.map(key)];
  };
  return JSON.stringify(sign(doc.sections)) === JSON.stringify(sign(arranged(doc.sections, id)));
}

// ---- Finding one ----

export type Wanted = { field?: Field | null; stage?: Stage | null; plain?: boolean };
export const templatesFor = ({ field, stage, plain }: Wanted) => THEMES.filter((t) => (!field || t.fields.includes(field)) && (!stage || t.stages.includes(stage)) && (!plain || t.plain));
export const pagesSaid = (t: Theme) => (t.pages === 1 ? 'One page' : t.pages === 2 ? 'Up to two pages' : 'As long as it needs');

// ---- Colour that can be read ----

const parts = (hex: string) => { const h = /^#?([0-9a-f]{6})$/i.exec(hex.trim())?.[1]; return h ? [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) : null; };
/** How strongly a colour stands out from white, as WCAG counts it. */
export function onWhite(hex: string): number {
  const c = parts(hex);
  if (!c) return 1;
  const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}
/** The person's colour for words: itself when it reads well on paper, else the same colour a little darker. */
export function readable(hex: string): string {
  let c = parts(hex);
  if (!c) return '#14161a';
  const say = () => `#${c!.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  while (onWhite(say()) < 5.2) c = c.map((v) => v * 0.96);
  return say();
}
