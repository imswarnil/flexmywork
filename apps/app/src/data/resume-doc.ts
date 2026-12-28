// The resume document: what a resume is made of, the looks it can take, the fonts it can use, how one
// is built from a person's own data, and where the person's resumes are kept. No React in here.
//
// One rule runs through all of it: nothing is put on it for the person. A line on a resume is either
// typed by them, or it is one of their own log entries, word for word, with the day it was logged, or it
// is a suggestion they pressed to take (docs/writing.md).
import { track } from '@/lib/analytics';

import { detailHref, detailOf, isDetail, safeUrl, tidyDetail, type DetailKind } from './resume-details';
import { isMark, isPhoto, type ColumnPlan, type HeaderStyle, type HeadingStyle, type Pages, type PhotoShape, type PhotoSide } from './resume-layout';
import { arranged, themeId, themeOf, type ThemeId } from './resume-templates';
import type { Kind } from './sample';

export { contactKind, safeUrl } from './resume-details';
export { THEMES, arranged, inOrder, themeOf, type Theme, type ThemeId } from './resume-templates';

// ---- What we know about the person (from the profile, companies, projects, skills and the log) ----

/** `name` is what the company is called outside the log: the alias when it is confidential. */
export type SrcCompany = { id: string; name: string; role: string; start: string; end: string; place: string; industry: string; confidential: boolean; /** Its own site, and that site's small icon as the API read it. Neither is there for a confidential one. */ website?: string; icon?: string };
/** `role`, the dates, `summary` and `highlights` are there when the person filled them in on the Projects page. Pictures are never read: a resume prints none. */
export type SrcProject = { id: string; name: string; companyId?: string; about: string; links: string[]; tech: string[]; role?: string; start?: string; end?: string; summary?: string; highlights?: string[] };
/** A log entry that may be shown to others. Private entries never get this far. */
/** `date` is empty for an entry read from a resume: it has no day of its own. */
export type SrcEntry = { id: string; date: string; text: string; kind: Kind; projectId?: string; companyId?: string; tags: string[]; skills: string[] };
export type SrcSkill = { id: string; name: string; level?: string };
export type SrcSchool = { school: string; degree: string; start: string; end: string };
export type Source = {
  name: string; headline: string; place: string; about: string; links: string[];
  companies: SrcCompany[]; projects: SrcProject[]; skills: string[]; skillRows: SrcSkill[]; entries: SrcEntry[];
  education?: SrcSchool[]; languages?: string[]; certificates?: string[];
  /** How many entries were left out because they are private. */
  privateCount: number;
};

// ---- The document ----

/** One line, tag, row or tile. `from` is the log entry a line was taken from, and the day of that entry.
 *  `label` is the second piece some shapes have: the name of a group of skills, how well a language is
 *  spoken, what a number counts, the name of a fact or of a link. `level` is 1 to 4, for skills drawn
 *  as bars. `date` is there once the person gave the line a date. `logo` is the logo picked for a skill, by
 *  its file's name: "" is none, and with nothing picked it is found by the skill's name.
 *  At the top of the page: `as` is what the detail is, `label` the words shown instead of an address,
 *  `bare` leaves its icon out, `mark` is the icon of the site it leads to. */
export type Bullet = { id: string; text: string; from?: { id: string; date: string }; label?: string; level?: number; date?: string; hidden?: boolean; logo?: string; as?: DetailKind; bare?: boolean; mark?: string };
/** A job, a project, a degree, an award, a talk. `start` and `end` are "2026-05", "2026" or free text; an empty `end` with a `start` means now. `mark` is the company's small icon. */
export type Item = { id: string; title: string; org: string; place: string; start: string; end: string; bullets: Bullet[]; ref?: { kind: 'company' | 'project'; id: string }; tech?: string; link?: string; hidden?: boolean; mark?: string };
export const SECTION_KINDS = ['summary', 'experience', 'projects', 'side', 'skills', 'education', 'certificates', 'awards', 'publications', 'talks', 'opensource', 'volunteering', 'languages', 'interests', 'links', 'references', 'achievements', 'custom', 'facts', 'quote', 'timeline', 'divider', 'spacer'] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];
export type Column = 'main' | 'side';
export type TitleStyle = 'theme' | 'caps' | 'plain' | 'rule' | 'band' | 'none';
export type Spacing = 'tight' | 'normal' | 'loose';
/** What one section does differently from the rest of the page. Anything left out follows the layout. `logos` puts the logo beside each skill, or the icon beside each company. `grid` sets the entries two beside each other. */
export type SecStyle = { title?: TitleStyle; space?: Spacing; dates?: boolean; compact?: boolean; logos?: boolean; grid?: boolean };
/** `text` is for a summary or custom text, `items` for jobs, projects and degrees, `bullets` for lists.
 *  `variant` picks between the shapes a kind can take (skills as tags, groups or bars). `size` is the
 *  height of a spacer, in points. */
export type Sec = { id: string; kind: SectionKind; title: string; hidden?: boolean; column: Column; text: string; items: Item[]; bullets: Bullet[]; variant?: string; style?: SecStyle; size?: number };
/** `photo` is a small JPEG inside the resume itself. It is drawn only while the design has it switched on. */
export type Header = { name: string; title: string; contact: Bullet[]; photo?: string };

export type Paper = 'a4' | 'letter';
export type DateFormat = 'short' | 'long' | 'numbers' | 'year';
export type BulletStyle = 'dot' | 'dash' | 'square' | 'arrow' | 'none';
export type Design = {
  theme: ThemeId; paper: Paper; accent: string; fonts: string;
  /** Text size in points, line height as a number, margins in millimetres, space between sections in points. */
  size: number; line: number; margin: number; gap: number;
  dates: DateFormat; bullets: BulletStyle; icons: boolean; monogram: boolean;
  /** Choices on top of the template (resume-layout.ts). One that is missing is as the template has it.
   *  `split` is the width of the side column in percent, `pages` how many the resume should be: 0 is any. */
  columns?: ColumnPlan; split?: number; top?: HeaderStyle; heads?: HeadingStyle; photo?: boolean; photoShape?: PhotoShape; photoSide?: PhotoSide; pages?: Pages;
};
/** The job a version was made for. Its words are kept so the match can be seen again. */
export type ForJob = { id?: string; title: string; company: string; text: string; asks?: string[] };
/** `v` is the shape: 2 since the looks were redrawn, 3 since they became the templates (resume-templates.ts). An older one is brought up to date when it is read. */
export type Doc = { id: string; name: string; updatedAt: number; header: Header; sections: Sec[]; design: Design; job?: ForJob; v?: number };
/** What is picked on the page: a section (`sec` is "header" for the top of the page), a job in it, or one line. */
export type Sel = { sec: string; item?: string; line?: string };

// ---- Paper ----

export const PAPERS: Record<Paper, { label: string; w: number; h: number }> = {
  a4: { label: 'A4', w: 210, h: 297 },
  letter: { label: 'Letter', w: 215.9, h: 279.4 },
};

// ---- Fonts: free, open-licence files kept in public/fonts (licences beside them). Never from another site. ----

export type Family = { id: string; css: string; file: string; weights: string; italic?: string };
const SANS = 'ui-sans-serif, system-ui, sans-serif', SERIF = 'Georgia, serif', MONO = 'ui-monospace, Menlo, monospace';
export const FAMILIES: Family[] = [
  { id: 'bricolage', css: `'Bricolage Grotesque', ${SANS}`, file: 'bricolage-grotesque', weights: '200 800' },
  { id: 'hanken', css: `'Hanken Grotesk', ${SANS}`, file: 'hanken-grotesk', weights: '100 900' },
  { id: 'inter', css: `'Inter', ${SANS}`, file: 'inter', weights: '100 900' },
  { id: 'source-serif', css: `'Source Serif 4', ${SERIF}`, file: 'source-serif-4', weights: '200 900', italic: 'source-serif-4-italic' },
  { id: 'source-sans', css: `'Source Sans 3', ${SANS}`, file: 'source-sans-3', weights: '200 900' },
  { id: 'plex', css: `'IBM Plex Sans', ${SANS}`, file: 'ibm-plex-sans', weights: '100 700' },
  { id: 'jetbrains', css: `'JetBrains Mono', ${MONO}`, file: 'jetbrains-mono', weights: '100 800' },
  { id: 'fraunces', css: `'Fraunces', ${SERIF}`, file: 'fraunces', weights: '100 900' },
  { id: 'space', css: `'Space Grotesk', ${SANS}`, file: 'space-grotesk', weights: '300 700' },
  { id: 'lora', css: `'Lora', ${SERIF}`, file: 'lora', weights: '400 700' },
  { id: 'garamond', css: `'EB Garamond', ${SERIF}`, file: 'eb-garamond', weights: '400 800' },
];
const family = (id: string) => FAMILIES.find((f) => f.id === id) ?? FAMILIES[2];

/** `scale` evens out fonts that draw small or large at the same point size. */
export type Pairing = { id: string; name: string; head: string; body: string; says: string; scale: number };
export const PAIRINGS: Pairing[] = [
  { id: 'studio', name: 'Bricolage and Hanken', head: 'bricolage', body: 'hanken', says: 'Friendly and current. Our own pair.', scale: 1 },
  { id: 'plain', name: 'Inter', head: 'inter', body: 'inter', says: 'Neutral. Reads well anywhere.', scale: 0.97 },
  { id: 'calm', name: 'Source Serif and Source Sans', head: 'source-serif', body: 'source-sans', says: 'Calm and readable.', scale: 1.03 },
  { id: 'editorial', name: 'Fraunces and Source Serif', head: 'fraunces', body: 'source-serif', says: 'Editorial. Good for writing-heavy work.', scale: 1 },
  { id: 'technical', name: 'IBM Plex Sans', head: 'plex', body: 'plex', says: 'Technical and exact.', scale: 0.98 },
  { id: 'mono', name: 'JetBrains Mono', head: 'jetbrains', body: 'jetbrains', says: 'Plain text, for people who live in a terminal.', scale: 0.88 },
  { id: 'bold', name: 'Space Grotesk and Inter', head: 'space', body: 'inter', says: 'Confident headings, quiet text.', scale: 0.97 },
  { id: 'warm', name: 'Lora and Hanken', head: 'lora', body: 'hanken', says: 'Warm and personal.', scale: 1 },
  { id: 'serif', name: 'Source Serif', head: 'source-serif', body: 'source-serif', says: 'Formal and easy to read. One serif throughout.', scale: 1 },
  { id: 'sans', name: 'Source Sans', head: 'source-sans', body: 'source-sans', says: 'Open and quiet. One sans throughout.', scale: 1.04 },
  { id: 'classic', name: 'EB Garamond', head: 'garamond', body: 'garamond', says: 'Traditional. Law, research, teaching.', scale: 1.12 },
];
export const pairing = (id: string) => PAIRINGS.find((p) => p.id === id) ?? PAIRINGS[0];
export const fontsOf = (id: string) => { const p = pairing(id); return { head: family(p.head).css, body: family(p.body).css, scale: p.scale }; };

// ---- Templates (what each one is: resume-templates.ts) ----

/** How the head of a job is set: title over company, company over title, all on one line, or dates in a column of their own. */
export type HeadStyle = 'stack' | 'org' | 'line' | 'left';
/** The size, line height, margin and gap each look had before it was redrawn: a resume still on these takes the new ones. */
const FIRST_SETS: Record<string, [number, number, number, number]> = {
  classic: [10.5, 1.38, 18, 13], modern: [9.5, 1.42, 14, 13], sidebar: [9.5, 1.42, 14, 13], compact: [9, 1.32, 13, 9], editorial: [10, 1.46, 20, 15], mono: [10, 1.45, 16, 13], bold: [9.5, 1.42, 14, 13],
  minimal: [10, 1.5, 22, 16], timeline: [9.5, 1.42, 16, 14], executive: [10, 1.4, 19, 14], duo: [9.5, 1.44, 14, 13], cards: [9.3, 1.4, 12, 9], swiss: [9.5, 1.4, 16, 14],
};
export const ACCENT_PRESETS = [
  { name: 'Ink', color: '#14161a' }, { name: 'Graphite', color: '#2f3640' }, { name: 'Slate', color: '#475569' }, { name: 'Navy', color: '#1e2a5a' },
  { name: 'Deep sea', color: '#1d3a4a' }, { name: 'Cobalt', color: '#2456c9' }, { name: 'Teal', color: '#0f766e' }, { name: 'Forest', color: '#2f6b3a' },
  { name: 'Olive', color: '#5b6b1f' }, { name: 'Clay', color: '#9a4a2b' }, { name: 'Rust', color: '#c2410c' }, { name: 'Flex orange', color: '#ff5a1f' },
  { name: 'Wine', color: '#8a1c3c' }, { name: 'Plum', color: '#6d3fb0' },
] as const;
export const ACCENTS: string[] = ACCENT_PRESETS.map((a) => a.color);
/** Fonts and a colour that sit well together, for the shuffle. */
export const LOOKS: { fonts: string; accent: string }[] = [
  { fonts: 'studio', accent: '#c2410c' }, { fonts: 'studio', accent: '#1d3a4a' }, { fonts: 'plain', accent: '#2456c9' }, { fonts: 'plain', accent: '#14161a' },
  { fonts: 'calm', accent: '#1e2a5a' }, { fonts: 'calm', accent: '#2f6b3a' }, { fonts: 'editorial', accent: '#8a1c3c' }, { fonts: 'editorial', accent: '#2f3640' },
  { fonts: 'technical', accent: '#0f766e' }, { fonts: 'technical', accent: '#2456c9' }, { fonts: 'mono', accent: '#0f766e' }, { fonts: 'mono', accent: '#9a4a2b' },
  { fonts: 'bold', accent: '#ff5a1f' }, { fonts: 'bold', accent: '#6d3fb0' }, { fonts: 'warm', accent: '#9a4a2b' }, { fonts: 'warm', accent: '#475569' },
  { fonts: 'classic', accent: '#14161a' }, { fonts: 'classic', accent: '#5b6b1f' },
];
/** Another pair of fonts and colour than the one in use. `pick` is a number from 0 up to 1. */
export function shuffled(now: Design, pick: number): { fonts: string; accent: string } {
  const others = LOOKS.filter((l) => l.fonts !== now.fonts || l.accent !== now.accent.toLowerCase());
  return others[Math.min(others.length - 1, Math.floor(pick * others.length))];
}
export const DATE_FORMATS: { id: DateFormat; label: string }[] = [{ id: 'short', label: 'May 2026' }, { id: 'long', label: 'May 2026, month in full' }, { id: 'numbers', label: '05/2026' }, { id: 'year', label: '2026' }];
export const BULLET_STYLES: { id: BulletStyle; label: string }[] = [{ id: 'dot', label: 'Dot' }, { id: 'dash', label: 'Dash' }, { id: 'square', label: 'Square' }, { id: 'arrow', label: 'Arrow' }, { id: 'none', label: 'None' }];
export const LIMITS = { size: [8, 12, 0.5], line: [1.15, 1.7, 0.01], margin: [8, 26, 1], gap: [6, 22, 1] } as const;

const BASE: Design = { theme: 'wove', paper: 'a4', accent: '#14161a', fonts: 'classic', size: 10.5, line: 1.38, margin: 18, gap: 13, dates: 'short', bullets: 'dot', icons: false, monogram: false };
/** A template's own look. The paper, the switches and the number of pages are the person's and are kept, and so
 *  is the way dates are written once they chose one themselves. Its columns, head and headings are its own again. */
export function designFor(theme: ThemeId, keep?: Design): Design {
  const own = !!keep && keep.dates !== themeOf(keep.theme).set.dates;
  const same = keep && Object.fromEntries((['photo', 'photoShape', 'photoSide', 'pages'] as const).flatMap((k) => (keep[k] === undefined ? [] : [[k, keep[k]]])));
  // A plain template is for programs that read resumes: small pictures do not come along to it.
  return { ...BASE, ...themeOf(theme).set, ...(keep && { paper: keep.paper, icons: keep.icons && (!themeOf(theme).plain || themeOf(keep.theme).plain), monogram: keep.monogram, ...same }), ...(own && { dates: keep.dates }), theme };
}
/** Puts a resume in a template. The words stay as they are, and so does their order unless it is asked for. */
export function takeTemplate(doc: Doc, theme: ThemeId, order = false) {
  doc.design = designFor(theme, doc.design);
  if (order) doc.sections = arranged(doc.sections, theme);
}

// ---- Small helpers ----

let made = 0;
export const newId = (prefix = 'x') => `${prefix}${Date.now().toString(36)}${(++made).toString(36)}`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "05/2026", "2026-05" and "2026" all become "2026-05" or "2026". "now" and "Present" become "". Other text is kept. */
export function toYm(s: string): string {
  const t = s.trim();
  if (/^(now|present|current)$/i.test(t)) return '';
  let m = /^(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
  m = /^(\d{4})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}`;
  m = /^([a-z]{3,9})\.? (\d{4})$/i.exec(t);
  const month = m ? MONTHS.findIndex((x) => x.toLowerCase().startsWith(m![1].toLowerCase().slice(0, 3))) : -1;
  if (m && month >= 0) return `${m[2]}-${String(month + 1).padStart(2, '0')}`;
  return t;
}
export function showDate(ym: string, fmt: DateFormat): string {
  const m = /^(\d{4})(?:-(\d{2}))?$/.exec(ym.trim());
  if (!m) return ym;
  const month = m[2] ? MONTHS[Number(m[2]) - 1] : undefined;
  if (fmt === 'year' || !month) return m[1];
  if (fmt === 'numbers') return `${m[2]}/${m[1]}`;
  return `${fmt === 'long' ? month : month.slice(0, 3)} ${m[1]}`;
}
export function showRange(item: Pick<Item, 'start' | 'end'>, fmt: DateFormat): string {
  const a = showDate(item.start, fmt), b = item.end ? showDate(item.end, fmt) : item.start ? 'Present' : '';
  return a && b ? (a === b ? a : `${a} – ${b}`) : a || b;
}
/** "2026-03-03" as "3 Mar", with the year when it is not this year. */
export function traceDay(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  const now = new Date().getFullYear();
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1].slice(0, 3)}${Number(m[1]) === now ? '' : ` ${m[1]}`}`;
}
export const isoDay = (daysAgo: number) => { const d = new Date(Date.now() - daysAgo * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ---- Text with a little shape: **bold**, *italic* and [words](link). Nothing else is kept. ----

export type Run = { t: string; b?: boolean; i?: boolean; href?: string };
const MARK = /\[([^\]\n]+)\]\(([^)\s]+)\)|\*\*\*([^*\n]+)\*\*\*|\*\*([^*\n]+)\*\*|\*([^*\s][^*\n]*)\*/g;
export function runs(text: string, base: Omit<Run, 't'> = {}): Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const m of text.matchAll(MARK)) {
    const i = m.index ?? 0;
    if (i > at) out.push({ ...base, t: text.slice(at, i) });
    if (m[1] !== undefined) { const href = safeUrl(m[2]); out.push(...runs(m[1], href ? { ...base, href } : base)); }
    else if (m[3] !== undefined) out.push({ ...base, b: true, i: true, t: m[3] });
    else if (m[4] !== undefined) out.push(...runs(m[4], { ...base, b: true }));
    else out.push(...runs(m[5], { ...base, i: true }));
    at = i + m[0].length;
  }
  if (at < text.length) out.push({ ...base, t: text.slice(at) });
  return out;
}
/** The words alone, for the text file and for telling whether anything was written. */
export const plain = (text: string) => (/[*[]/.test(text) ? runs(text).map((r) => r.t).join('') : text);
/** What stands between a title and what follows it on one line: nothing more after a title that ends its own sentence. */
export const joint = (before: string) => (/[.?!:;,]$/.test(plain(before).trim()) ? ' ' : ', ');
const said = (text: string | undefined) => !!text && plain(text).trim() !== '';

// ---- The kinds of section ----

/** How the lines of a section are drawn. */
export type ListShape = 'lines' | 'tags' | 'groups' | 'bars' | 'words' | 'rows' | 'links' | 'tiles' | 'facts' | 'strip' | 'by';
export type KindGroup = 'Basics' | 'Work' | 'Proof' | 'About you' | 'Blocks';
/** `ph` are the short prompts shown where a person is about to type. They are never printed. */
export type KindInfo = {
  title: string; says: string; icon: string; group: KindGroup; side?: boolean; text?: boolean; items?: boolean; list?: ListShape;
  variants?: { id: string; label: string; list: ListShape }[];
  ph: { text?: string; title?: string; org?: string };
};
export const KINDS: Record<SectionKind, KindInfo> = {
  summary: { title: 'Summary', says: 'A few lines about you', icon: 'align-left', group: 'Basics', text: true, ph: { text: 'Who you are, what you do best and what you want next. Two or three lines.' } },
  experience: { title: 'Experience', says: 'Where you have worked', icon: 'briefcase', group: 'Work', items: true, ph: { title: 'Job title', org: 'Company' } },
  projects: { title: 'Projects', says: 'What you built at work', icon: 'folder', group: 'Work', items: true, ph: { title: 'Project', org: 'Your part, or the company' } },
  side: { title: 'Side projects', says: 'What you built on your own', icon: 'coffee', group: 'Work', items: true, ph: { title: 'Project', org: 'Your part' } },
  opensource: { title: 'Open source', says: 'Code you gave away', icon: 'git-branch', group: 'Work', items: true, ph: { title: 'Project or library', org: 'Maintainer, or contributor' } },
  volunteering: { title: 'Volunteering', says: 'Unpaid work that counts', icon: 'heart', group: 'Work', items: true, ph: { title: 'What you did', org: 'Who for' } },
  skills: { title: 'Skills', says: 'As names, in groups, or with levels', icon: 'zap', group: 'Basics', side: true, list: 'tags', variants: [{ id: 'tags', label: 'Tags', list: 'tags' }, { id: 'groups', label: 'Groups', list: 'groups' }, { id: 'words', label: 'Levels in words', list: 'words' }, { id: 'years', label: 'With years', list: 'rows' }, { id: 'bars', label: 'Levels as bars', list: 'bars' }], ph: {  } },
  education: { title: 'Education', says: 'Degrees and courses', icon: 'book', group: 'Basics', side: true, items: true, ph: { title: 'Degree or course', org: 'School' } },
  certificates: { title: 'Certificates', says: 'Certificates and training', icon: 'check-circle', group: 'Proof', side: true, list: 'lines', ph: {  } },
  awards: { title: 'Awards', says: 'What you were recognised for', icon: 'award', group: 'Proof', items: true, ph: { title: 'Award', org: 'Who gave it' } },
  publications: { title: 'Publications', says: 'Articles, papers and books', icon: 'book-open', group: 'Proof', items: true, ph: { title: 'Title', org: 'Where it was published' } },
  talks: { title: 'Talks', says: 'Where you have spoken', icon: 'mic', group: 'Proof', items: true, ph: { title: 'Talk', org: 'Event' } },
  achievements: { title: 'Key achievements', says: 'Numbers you typed, as tiles or lines', icon: 'trending-up', group: 'Proof', list: 'tiles', variants: [{ id: 'tiles', label: 'Tiles', list: 'tiles' }, { id: 'lines', label: 'Lines', list: 'lines' }], ph: {  } },
  languages: { title: 'Languages', says: 'What you speak, and how well', icon: 'globe', group: 'About you', side: true, list: 'rows', ph: {  } },
  interests: { title: 'Interests', says: 'What you do away from work', icon: 'compass', group: 'About you', side: true, list: 'tags', ph: {  } },
  links: { title: 'Links', says: 'Where to find your work', icon: 'link', group: 'About you', side: true, list: 'links', ph: {  } },
  references: { title: 'References', says: 'On request, or named', icon: 'users', group: 'About you', side: true, text: true, ph: { text: 'Who may be asked and how to reach them, or that you give names on request.' } },
  custom: { title: 'Text block', says: 'Anything else, in your words', icon: 'type', group: 'Blocks', text: true, list: 'lines', ph: { text: 'Write here.' } },
  facts: { title: 'At a glance', says: 'Short facts in two columns', icon: 'grid', group: 'Blocks', list: 'facts', variants: [{ id: 'columns', label: 'Two columns', list: 'facts' }, { id: 'line', label: 'On one line', list: 'strip' }], ph: {  } },
  quote: { title: 'Quote', says: 'What someone wrote about your work', icon: 'message-square', group: 'Blocks', text: true, list: 'by', ph: { text: 'Their words, exactly as they wrote them.' } },
  timeline: { title: 'Timeline', says: 'Dates down the side, a step each', icon: 'git-commit', group: 'Work', items: true, ph: { title: 'What happened', org: 'Where' } },
  divider: { title: 'Divider', says: 'A fine line across the column', icon: 'minus', group: 'Blocks', ph: {} },
  spacer: { title: 'Spacer', says: 'Empty room, as tall as you like', icon: 'maximize-2', group: 'Blocks', ph: {} },
};
export const KIND_GROUPS: KindGroup[] = ['Basics', 'Work', 'Proof', 'About you', 'Blocks'];
export const TITLES = Object.fromEntries(SECTION_KINDS.map((k) => [k, KINDS[k].title])) as Record<SectionKind, string>;
export const KIND_SAYS = Object.fromEntries(SECTION_KINDS.map((k) => [k, KINDS[k].says])) as Record<SectionKind, string>;
export const hasItems = (kind: SectionKind) => !!KINDS[kind].items;
export const hasText = (kind: SectionKind) => !!KINDS[kind].text;
export const hasBullets = (kind: SectionKind) => !!KINDS[kind].list;
export const isBlock = (kind: SectionKind) => kind === 'divider' || kind === 'spacer';
/** The shape this section's lines take now. */
export function shapeOf(s: Pick<Sec, 'kind' | 'variant'>): ListShape | null {
  const k = KINDS[s.kind];
  return k.variants?.find((v) => v.id === s.variant)?.list ?? k.list ?? null;
}
/** Shapes whose rows have a second piece of text. */
export const hasLabel = (shape: ListShape | null) => shape === 'groups' || shape === 'rows' || shape === 'links' || shape === 'tiles' || shape === 'facts' || shape === 'strip';
/** Kinds whose entries can carry the tools used and a link. */
export const isProject = (kind: SectionKind) => kind === 'projects' || kind === 'side' || kind === 'opensource';
export const TITLE_STYLES: { id: TitleStyle; label: string }[] = [{ id: 'theme', label: 'As the layout' }, { id: 'caps', label: 'Capitals' }, { id: 'plain', label: 'Plain' }, { id: 'rule', label: 'Ruled' }, { id: 'band', label: 'Band' }, { id: 'none', label: 'No title' }];
export const SPACINGS: { id: Spacing; label: string }[] = [{ id: 'tight', label: 'Tight' }, { id: 'normal', label: 'Normal' }, { id: 'loose', label: 'Loose' }];
export const LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Expert'] as const;
const levelOf = (name?: string) => { const at = LEVELS.findIndex((l) => l.toLowerCase() === (name ?? '').toLowerCase()); return at < 0 ? undefined : at + 1; };

export const bullet = (text = '', from?: Bullet['from']): Bullet => ({ id: newId('b'), text, from });
export const section = (kind: SectionKind, title = TITLES[kind]): Sec => ({ id: newId('s'), kind, title, column: KINDS[kind].side ? 'side' : 'main', text: '', items: [], bullets: [] });
export const item = (part: Partial<Item> = {}): Item => ({ id: newId('i'), title: '', org: '', place: '', start: '', end: '', bullets: [], ...part });
const bulletSaid = (b: Bullet) => !b.hidden && (said(b.text) || said(b.label));
/** Whether one row of a section prints. On one line, the name of a fact without its answer says nothing, so it waits for the answer. */
export const rowSaid = (shape: ListShape | null, b: Bullet) => bulletSaid(b) && (shape !== 'strip' || said(b.text));
export const itemSaid = (i: Item) => !i.hidden && (said(i.title) || said(i.org) || i.bullets.some(bulletSaid));
/** True when a section has nothing to print. A divider and a spacer always print. */
export const isEmpty = (s: Sec) => !isBlock(s.kind) && !said(s.text) && !s.bullets.some((b) => rowSaid(shapeOf(s), b)) && !s.items.some(itemSaid);

/** A log entry as a line: the person's own words, with where they came from. */
export const fromEntry = (e: SrcEntry): Bullet => bullet(e.text, { id: e.id, date: e.date });
/** The entries that belong to a job or a project, newest first. */
export function entriesFor(source: Source, ref: Item['ref']): SrcEntry[] {
  if (!ref) return [];
  if (ref.kind === 'project') return source.entries.filter((e) => e.projectId === ref.id);
  const mine = new Set(source.projects.filter((p) => p.companyId === ref.id).map((p) => p.id));
  return source.entries.filter((e) => e.companyId === ref.id || (e.projectId && mine.has(e.projectId)));
}
/** Every entry already on the resume, so the picker can say so. */
export const usedEntries = (doc: Doc) => new Set(doc.sections.flatMap((s) => [...s.bullets, ...s.items.flatMap((i) => i.bullets)]).flatMap((b) => (b.from ? [b.from.id] : [])));

export const companyItem = (c: SrcCompany): Item => item({ title: c.role, org: c.name, place: c.place, start: toYm(c.start), end: toYm(c.end), ref: { kind: 'company', id: c.id } });
/** A project as the person saved it: its name, their part in it, when, what it is, what they did, the tools and the first link. */
export function projectItem(p: SrcProject, source: Source): Item {
  const company = source.companies.find((c) => c.id === p.companyId);
  const about = (p.summary ?? '').trim() || p.about.trim();
  const lines = [about, ...(p.highlights ?? []).map((h) => h.trim())].filter(Boolean);
  return item({
    title: p.name, org: (p.role ?? '').trim() || (company ? company.name : ''), start: toYm(p.start ?? ''), end: toYm(p.end ?? ''),
    bullets: lines.map((l) => bullet(l)), tech: p.tech.join(', '), link: p.links[0] ?? '', ref: { kind: 'project', id: p.id },
  });
}

/** A new section of one kind, as it lands on the page: filled with what the person has saved when
 *  there is any, and otherwise with empty places that show an example in grey until they are typed in. */
export function makeSection(kind: SectionKind, source: Source): Sec {
  const s = section(kind);
  if (kind === 'achievements') s.variant = 'lines';
  const empties = (n: number) => Array.from({ length: n }, () => bullet());
  const one = () => [item({ bullets: empties(1) })];
  if (kind === 'summary') s.text = source.about.trim();
  else if (kind === 'experience') {
    s.items = source.companies.map((c) => { const it = companyItem(c); it.bullets = entriesFor(source, it.ref).filter((e) => e.kind !== 'learned').slice(0, 3).map(fromEntry); return it; });
    if (!s.items.length) s.items = [item({ bullets: empties(2) })];
  } else if (kind === 'projects' || kind === 'side') {
    s.items = source.projects.filter((p) => (kind === 'side' ? !p.companyId : !!p.companyId)).map((p) => projectItem(p, source));
    if (!s.items.length) s.items = one();
  } else if (kind === 'education') {
    s.items = (source.education ?? []).filter((e) => e.school.trim() || e.degree.trim()).map((e) => item({ title: e.degree, org: e.school, start: toYm(e.start), end: toYm(e.end) }));
    if (!s.items.length) s.items = [item()];
  } else if (kind === 'skills') {
    s.bullets = source.skillRows.length ? source.skillRows.map((r) => ({ ...bullet(r.name), level: levelOf(r.level) })) : source.skills.map((x) => bullet(x));
    if (!s.bullets.length) s.bullets = empties(3);
  } else if (kind === 'links') { s.bullets = source.links.filter((l) => l.trim()).map((l) => bullet(l)); if (!s.bullets.length) s.bullets = empties(2); }
  else if (kind === 'quote') s.bullets = empties(1);
  else if (kind === 'facts') s.bullets = empties(4);
  else if (kind === 'achievements' || kind === 'interests') s.bullets = empties(3);
  else if (kind === 'certificates') { s.bullets = (source.certificates ?? []).map((t) => bullet(t)); if (!s.bullets.length) s.bullets = empties(2); }
  else if (kind === 'languages') {
    // "Portuguese (basic)" is a language and how well it is spoken.
    s.bullets = (source.languages ?? []).map((t) => { const m = /^(.+?)\s*\((.+)\)$/.exec(t.trim()); return m ? { ...bullet(m[1]), label: m[2] } : bullet(t); });
    if (!s.bullets.length) s.bullets = empties(2);
  }
  else if (kind === 'timeline') s.items = [item(), item()];
  else if (kind === 'spacer') s.size = 18;
  else if (KINDS[kind].items) s.items = one();
  return s;
}

// ---- Starting points ----

// Under the name goes what they do in a few words: their own line when it is short, else the role they hold now.
const role = (source: Source) => { const own = source.headline.trim(); return own && own.length <= 60 ? own : source.companies.find((c) => !c.end)?.role || source.companies[0]?.role || own; };
/** One detail for the top of the page: what it is, and its address the short way. */
export const detail = (text: string, as: DetailKind = detailOf(undefined, text)): Bullet => ({ ...bullet(tidyDetail(as, text)), as });
const header = (source: Source): Header => ({ name: source.name, title: role(source), contact: [...(source.place.trim() ? [detail(source.place, 'place')] : []), ...source.links.filter((t) => t.trim()).map((t) => detail(t))] });
/** What stands on the page for a detail, and where it leads. */
export function detailShown(c: Bullet): { kind: DetailKind; text: string; name: string; href: string } {
  const text = plain(c.text).trim(), kind = detailOf(c.as, text), href = detailHref(kind, text);
  return { kind, text, name: href && plain(c.label ?? '').trim(), href };
}

/** An empty resume with the sections its template starts with, ready to be typed into. Only who the person is comes filled in. */
export function blankDoc(source: Source, theme: ThemeId = 'wove', name = 'Untitled resume', paper: Paper = 'a4'): Doc {
  const t = themeOf(theme), empties = (n: number) => Array.from({ length: n }, () => bullet());
  const sections = t.starts.map((kind) => {
    const s = section(kind, t.titles?.[kind]);
    if (kind === 'achievements') s.variant = 'lines';
    if (kind === 'skills' && (theme === 'plumbline' || theme === 'gatefold')) s.variant = 'groups';
    if (KINDS[kind].items) s.items = [item(kind === 'education' ? {} : { bullets: empties(kind === 'experience' ? 2 : 1) })];
    else if (KINDS[kind].list && !KINDS[kind].text) s.bullets = empties(kind === 'skills' || kind === 'achievements' ? 3 : 2);
    return s;
  });
  return { id: newId('r'), name, updatedAt: Date.now(), design: { ...designFor(theme), paper }, header: { ...header(source), contact: source.place || source.links.length ? header(source).contact : [bullet()] }, sections: arranged(sections, theme), v: 3 };
}

/** The entries that say the most, in the order they were given: those with a number first, then those of a readable length. */
function bestOf(entries: SrcEntry[], n: number): SrcEntry[] {
  const worth = (e: SrcEntry) => (/\d/.test(e.text) ? 2 : 0) + (e.text.length > 40 && e.text.length < 200 ? 1 : 0) + (e.kind === 'shipped' ? 1 : 0);
  const best = new Set([...entries].sort((a, b) => worth(b) - worth(a)).slice(0, n));
  return entries.filter((e) => best.has(e));
}

/** A resume filled from what the person has saved: their profile, companies, projects, skills, and for
 *  each job the log entries that say the most, word for word. `perJob` is how many entries each job starts with. */
export function docFromLog(source: Source, theme: ThemeId = 'wove', name = 'From my log', perJob = 4, paper: Paper = 'a4'): Doc {
  const summary = section('summary');
  summary.text = source.about.trim();
  const work = section('experience');
  work.items = source.companies.map((c) => {
    const it = companyItem(c);
    it.bullets = bestOf(entriesFor(source, it.ref).filter((e) => e.kind !== 'learned'), perJob).map(fromEntry);
    return it;
  });
  const side = section('side');
  side.items = source.projects.filter((p) => !p.companyId).map((p) => {
    const it = projectItem(p, source);
    it.bullets.push(...entriesFor(source, it.ref).slice(0, 2).map(fromEntry));
    return it;
  });
  const skills = section('skills');
  skills.bullets = source.skills.map((s) => bullet(s));
  const edu = makeSection('education', source);
  const sections = [summary, work, side, skills, edu, makeSection('certificates', source), makeSection('languages', source)].filter((s) => s.kind === 'education' || s.kind === 'experience' || !isEmpty(s));
  return { id: newId('r'), name, updatedAt: Date.now(), design: { ...designFor(theme), paper }, header: header(source), sections: arranged(sections, theme), v: 3 };
}
/** A version of a resume for one job, named after it. */
export function versionFor(doc: Doc, job: ForJob): Doc {
  return { ...copy(doc), id: newId('r'), name: [job.title, job.company].map((t) => t.trim()).filter(Boolean).join(', ') || 'For a job', updatedAt: Date.now(), job };
}

// ---- Changes that need care ----

/** Moves a section to stand before `beforeId` (or at the end) and, in a layout with two columns, into `column`. */
export function moveSection(doc: Doc, id: string, column: Column | null, beforeId: string | null) {
  const from = doc.sections.findIndex((s) => s.id === id);
  if (from < 0 || beforeId === id) return;
  const [sec] = doc.sections.splice(from, 1);
  placeSection(doc, sec, column, beforeId);
}
/** Puts a section that is not on the page yet before `beforeId`, or at the end of `column`. */
export function placeSection(doc: Doc, sec: Sec, column: Column | null, beforeId: string | null) {
  if (column) sec.column = column;
  let to = beforeId ? doc.sections.findIndex((s) => s.id === beforeId) : -1;
  if (to < 0) {
    // The end of its column: after the last section that stands there.
    to = doc.sections.length;
    if (column) { for (let i = doc.sections.length - 1; i >= 0; i--) if (doc.sections[i].column === column) { to = i + 1; break; } }
  }
  doc.sections.splice(to, 0, sec);
}
export function moveIn<T extends { id: string }>(list: T[], id: string, beforeId: string | null) {
  const from = list.findIndex((x) => x.id === id);
  if (from < 0 || beforeId === id) return;
  const [one] = list.splice(from, 1);
  const to = beforeId ? list.findIndex((x) => x.id === beforeId) : -1;
  list.splice(to < 0 ? list.length : to, 0, one);
}
const putIn = <T extends { id: string }>(list: T[], one: T, beforeId: string | null) => { const to = beforeId ? list.findIndex((x) => x.id === beforeId) : -1; list.splice(to < 0 ? list.length : to, 0, one); };
/** Moves a job or a project to stand before `beforeId` in section `toSec`, which may be another section. */
export function moveItem(doc: Doc, id: string, toSec: string, beforeId: string | null) {
  const home = doc.sections.find((s) => s.items.some((i) => i.id === id)), to = doc.sections.find((s) => s.id === toSec);
  if (!home || !to || beforeId === id) return;
  const [one] = home.items.splice(home.items.findIndex((i) => i.id === id), 1);
  putIn(to.items, one, beforeId);
}
/** The list a line stands in: a job's lines, a section's own, or the contact lines of the header. */
export function linesAt(doc: Doc, sec: string, itemId?: string | null): Bullet[] | undefined {
  if (sec === 'header') return doc.header.contact;
  const s = doc.sections.find((x) => x.id === sec);
  return itemId ? s?.items.find((i) => i.id === itemId)?.bullets : s?.bullets;
}
/** Moves a line to stand before `beforeId` in another list of lines, or in its own. */
export function moveBullet(doc: Doc, id: string, toSec: string, toItem: string | null, beforeId: string | null) {
  const lists = [doc.header.contact, ...doc.sections.flatMap((s) => [s.bullets, ...s.items.map((i) => i.bullets)])];
  const home = lists.find((l) => l.some((b) => b.id === id)), to = linesAt(doc, toSec, toItem);
  if (!home || !to || beforeId === id) return;
  const [one] = home.splice(home.findIndex((b) => b.id === id), 1);
  putIn(to, one, beforeId);
}
/** Puts a line that is not on the page yet before `beforeId`, or at the end of that list. Places that were still empty are used up. */
export function placeLine(doc: Doc, line: Bullet, sec: string, itemId: string | null, beforeId: string | null) {
  const list = linesAt(doc, sec, itemId);
  if (!list) return;
  putIn(list, line, beforeId);
  list.splice(0, list.length, ...list.filter((b) => b === line || b.hidden || said(b.text) || said(b.label)));
}
/** One step up or down among the sections that share its column (or among all of them). */
export function stepSection(doc: Doc, id: string, by: -1 | 1, twoColumns: boolean) {
  const sec = doc.sections.find((s) => s.id === id);
  if (!sec) return;
  const peers = doc.sections.filter((s) => !s.hidden && (!twoColumns || s.column === sec.column));
  const at = peers.indexOf(sec), next = peers[at + by];
  if (!next) return;
  if (by < 0) moveSection(doc, id, null, next.id);
  else moveSection(doc, id, null, peers[at + 2]?.id ?? null);
}

// ---- What the small toolbar on the page does to whatever is picked ----

const stepIn = <T extends { id: string; hidden?: boolean }>(list: T[], id: string, by: -1 | 1) => {
  const seen = list.filter((x) => !x.hidden || x.id === id), at = seen.findIndex((x) => x.id === id), next = seen[at + by];
  if (at < 0 || !next) return;
  moveIn(list, id, by < 0 ? next.id : seen[at + 2]?.id ?? null);
};
const fresh = (b: Bullet): Bullet => ({ ...b, id: newId('b') });
const freshItem = (i: Item): Item => ({ ...i, id: newId('i'), bullets: i.bullets.map(fresh) });
/** Whether the picked thing can go one step that way. */
export function canStep(doc: Doc, sel: Sel, by: -1 | 1, twoColumns: boolean): boolean {
  if (sel.line) { const l = (linesAt(doc, sel.sec, sel.item) ?? []).filter((b) => !b.hidden); const at = l.findIndex((b) => b.id === sel.line); return at >= 0 && !!l[at + by]; }
  const s = doc.sections.find((x) => x.id === sel.sec);
  if (!s) return false;
  if (sel.item) { const l = s.items.filter((i) => !i.hidden); const at = l.findIndex((i) => i.id === sel.item); return at >= 0 && !!l[at + by]; }
  const peers = doc.sections.filter((x) => !x.hidden && (!twoColumns || x.column === s.column));
  return !!peers[peers.indexOf(s) + by];
}
export function stepEl(doc: Doc, sel: Sel, by: -1 | 1, twoColumns: boolean) {
  if (sel.line) { const l = linesAt(doc, sel.sec, sel.item); if (l) stepIn(l, sel.line, by); return; }
  if (sel.item) { const s = doc.sections.find((x) => x.id === sel.sec); if (s) stepIn(s.items, sel.item, by); return; }
  stepSection(doc, sel.sec, by, twoColumns);
}
/** Makes a copy right after the picked thing. Answers what to pick next: the copy. */
export function duplicateEl(doc: Doc, sel: Sel): Sel {
  if (sel.line) {
    const l = linesAt(doc, sel.sec, sel.item), at = l?.findIndex((b) => b.id === sel.line) ?? -1;
    if (!l || at < 0) return sel;
    const twin = fresh(l[at]);
    l.splice(at + 1, 0, twin);
    return { ...sel, line: twin.id };
  }
  const at = doc.sections.findIndex((x) => x.id === sel.sec), s = doc.sections[at];
  if (!s) return sel;
  if (sel.item) {
    const i = s.items.findIndex((x) => x.id === sel.item);
    if (i < 0) return sel;
    const twin = freshItem(s.items[i]);
    s.items.splice(i + 1, 0, twin);
    return { sec: s.id, item: twin.id };
  }
  const twin: Sec = { ...s, id: newId('s'), items: s.items.map(freshItem), bullets: s.bullets.map(fresh), style: s.style && { ...s.style } };
  doc.sections.splice(at + 1, 0, twin);
  return { sec: twin.id };
}
/** Hides the picked thing from the page and from print. It stays in the outline, where it can be shown again. */
export function hideEl(doc: Doc, sel: Sel) {
  if (sel.line) { const b = linesAt(doc, sel.sec, sel.item)?.find((x) => x.id === sel.line); if (b) b.hidden = true; return; }
  const s = doc.sections.find((x) => x.id === sel.sec);
  if (!s) return;
  if (sel.item) { const i = s.items.find((x) => x.id === sel.item); if (i) i.hidden = true; } else s.hidden = true;
}
export function removeEl(doc: Doc, sel: Sel) {
  if (sel.line) { const l = linesAt(doc, sel.sec, sel.item), at = l?.findIndex((b) => b.id === sel.line) ?? -1; if (l && at >= 0) l.splice(at, 1); return; }
  if (sel.item) { const s = doc.sections.find((x) => x.id === sel.sec); if (s) s.items = s.items.filter((i) => i.id !== sel.item); return; }
  doc.sections = doc.sections.filter((s) => s.id !== sel.sec);
}

// ---- Plain text ----

export function toText(doc: Doc): string {
  const out: string[] = [];
  const h = doc.header;
  const p = (t: string | undefined) => plain(t ?? '').trim();
  if (p(h.name)) out.push(p(h.name).toUpperCase());
  if (p(h.title)) out.push(p(h.title));
  const contact = h.contact.filter((c) => !c.hidden).map(detailShown).filter((c) => c.text).map((c) => (c.name ? `${c.name}: ${c.text}` : c.text));
  if (contact.length) out.push(contact.join(' | '));
  for (const s of doc.sections) {
    if (s.hidden || isEmpty(s)) continue;
    if (s.kind === 'spacer') continue;
    if (s.kind === 'divider') { out.push('', '----------'); continue; }
    const shape = shapeOf(s), showDates = s.style?.dates !== false;
    if (s.style?.title !== 'none' && p(s.title)) out.push('', p(s.title).toUpperCase(), '-'.repeat(Math.max(3, p(s.title).length)));
    else out.push('');
    if (hasText(s.kind) && p(s.text)) out.push(p(s.text));
    if (hasItems(s.kind)) {
      s.items.filter(itemSaid).forEach((it, n) => {
        const head = [p(it.title), p(it.org)].filter(Boolean).join(joint(it.title));
        const meta = [p(it.place), showDates ? showRange(it, doc.design.dates) : ''].filter(Boolean).join(' | ');
        if (n) out.push('');
        if (head) out.push(head);
        if (meta) out.push(meta);
        for (const b of it.bullets) if (bulletSaid(b) && p(b.text)) out.push(`- ${p(b.text)}`);
        if (p(it.tech)) out.push(`  ${p(it.tech)}`);
        if (p(it.link)) out.push(`  ${p(it.link)}`);
      });
    }
    const rows = s.bullets.filter((b) => rowSaid(shape, b));
    if (!shape || !rows.length) continue;
    if (shape === 'tags') out.push(rows.map((b) => p(b.text)).join(', '));
    else if (shape === 'strip') out.push(rows.map((b) => [p(b.label), p(b.text)].filter(Boolean).join(': ')).join(' | '));
    else if (shape === 'groups') for (const b of rows) out.push([p(b.label), p(b.text)].filter(Boolean).join(': '));
    else if (shape === 'bars' || shape === 'words') for (const b of rows) out.push(`- ${p(b.text)}${b.level ? ` (${LEVELS[b.level - 1]})` : ''}`);
    else if (shape === 'by') for (const b of rows) out.push(p(b.text));
    else if (shape === 'rows') for (const b of rows) out.push(`- ${[p(b.text), p(b.label)].filter(Boolean).join(', ')}`);
    else if (shape === 'links' || shape === 'facts') for (const b of rows) out.push(`- ${[p(b.label), p(b.text)].filter(Boolean).join(': ')}`);
    else if (shape === 'tiles') for (const b of rows) out.push(`- ${[p(b.text), p(b.label)].filter(Boolean).join(' ')}`);
    else for (const b of rows) out.push(`- ${[p(b.text), p(b.date)].filter(Boolean).join(', ')}`);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
/** What the file is called: whose it is, then which one. "Asha Rao, Staff Engineer". */
export const printName = (doc: Doc) => [plain(doc.header.name).trim(), /^(untitled|from my log|general|my resume)\b/i.test(doc.name) ? 'resume' : doc.name.trim()].filter(Boolean).join(', ').replace(/[\\/:*?"<>|]+/g, ' ') || 'Resume';
export const fileName = (doc: Doc) => (doc.name.trim() || 'resume').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'resume';

// ---- Where a person's resumes live, with undo ----
//
// A signed-in person's resumes are saved to their account (`data/resume-api.ts`), a few seconds after
// the last change. A copy is also kept in this browser (localStorage, one key per person): it is what
// opens at once, and what is worked on when the account cannot be reached. Changes made then are sent
// when it can. Resumes found in this browser that the account has never seen are sent to it on the
// first load. A guest's resumes are kept in memory and are gone on reload, like everything else in
// guest mode.

/** How the account's copy is reached. `id` and `rev` are the server's: the id it gave the resume and
 *  the count of its saves. `save` and `make` throw `{ status }`: 409 when it was saved somewhere else. */
export type Remote = {
  list: () => Promise<{ id: string; rev: number }[]>;
  read: (id: string) => Promise<{ id: string; rev: number; doc: Doc }>;
  make: (doc: Doc) => Promise<{ id: string; rev: number }>;
  save: (id: string, rev: number, doc: Doc) => Promise<{ id: string; rev: number }>;
  remove: (id: string) => Promise<void>;
};
/** `local`: kept in this browser only (a guest: in memory). `loading`: reading the account's copy.
 *  `waiting`: changed, about to be sent. `offline`: the account could not be reached, we try again.
 *  `error`: the account would not take it, `note` says why. */
export type Sync = 'local' | 'loading' | 'waiting' | 'saving' | 'saved' | 'offline' | 'error';
export type ResumeState = {
  list: Doc[]; openId: string | null; canUndo: boolean; canRedo: boolean; saved: boolean;
  sync: Sync; note: string;
  /** The open resume was saved somewhere else since it was read here: the person chooses which to keep. */
  conflict: boolean;
};
export type ResumeStore = {
  get: () => ResumeState; subscribe: (fn: () => void) => () => void;
  open: (id: string | null) => void;
  add: (doc: Doc) => void; duplicate: (id: string) => void; rename: (id: string, name: string) => void; remove: (id: string) => void;
  /** Changes the open resume. Changes with the same `key` made close together count as one step to undo. */
  change: (fn: (doc: Doc) => void, key?: string) => void;
  undo: () => void; redo: () => void;
  /** After a conflict on the open resume: `theirs` loads the copy that was saved somewhere else, `mine` saves this one over it. */
  resolve: (keep: 'theirs' | 'mine') => void;
  /** Sends what is waiting now, and reads the account again. */
  retry: () => void;
};

const KEY = (person: string) => `fmw-resumes:${person}`;
const stores = new Map<string, ResumeStore>();
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
type Link = { id: string; rev: number };
type Kept = { list: Doc[]; openId: string | null; remote: Record<string, Link>; dirty: string[]; gone: string[] };

/** A resume read from storage or from the account, made whole: a look saved before a setting existed
 *  gets that setting's usual value, and anything that is not a resume answers null. */
export function wholeDoc(d: unknown): Doc | null {
  const x = d as Partial<Doc> | null;
  if (!x || typeof x !== 'object' || !x.header || !Array.isArray(x.sections)) return null;
  const kinds = new Set<string>(SECTION_KINDS), old: unknown = x.design?.theme, theme = themeId(old), was = { ...x.design } as Partial<Design>;
  // The looks were redrawn at new sizes. Whatever the person had not changed moves with its look.
  const first = !x.v && typeof old === 'string' && Object.hasOwn(FIRST_SETS, old) ? FIRST_SETS[old] : null;
  if (first) { const [size, line, margin, gap] = first; if (was.size === size) delete was.size; if (was.line === line) delete was.line; if (was.margin === margin) delete was.margin; if (was.gap === gap) delete was.gap; }
  // Pictures are only ever small ones of a kind we know. Anything else is dropped, the words beside it stay.
  const marked = <T extends { mark?: string }>(o: T): T => { if (o.mark === undefined || isMark(o.mark)) return o; const { mark: _, ...rest } = o; return rest as T; };
  const contact = (Array.isArray(x.header.contact) ? x.header.contact : []).map((c) => { const { as, ...rest } = marked(c); return (as === undefined || isDetail(as) ? { ...rest, ...(as && { as }) } : rest) as Bullet; });
  const job = x.job && typeof x.job === 'object' ? { id: x.job.id, title: x.job.title ?? '', company: x.job.company ?? '', text: x.job.text ?? '', asks: Array.isArray(x.job.asks) ? x.job.asks : undefined } : undefined;
  return {
    v: 3, ...(job && { job }),
    id: typeof x.id === 'string' && x.id ? x.id : newId('r'), name: typeof x.name === 'string' ? x.name : 'Resume', updatedAt: Number(x.updatedAt) || Date.now(),
    header: { name: x.header.name ?? '', title: x.header.title ?? '', contact, ...(isPhoto(x.header.photo) && { photo: x.header.photo }) },
    sections: x.sections.filter((s) => s && kinds.has(s.kind)).map((s) => ({ ...s, title: s.title ?? '', text: s.text ?? '', items: (s.items ?? []).map((i) => ({ ...marked(i), bullets: i.bullets ?? [] })), bullets: s.bullets ?? [], column: s.column === 'side' ? 'side' : 'main' })),
    design: { ...designFor(theme), ...was, theme },
  };
}

function read(person: string): Kept | null {
  try {
    const raw = globalThis.localStorage?.getItem(KEY(person));
    if (!raw) return null;
    const kept = JSON.parse(raw) as Partial<Kept> & { v?: number };
    if (kept.v !== 1 || !Array.isArray(kept.list)) return null;
    const list = kept.list.map(wholeDoc).filter((d): d is Doc => !!d);
    return { list, openId: kept.openId ?? null, remote: kept.remote ?? {}, dirty: kept.dirty ?? [], gone: kept.gone ?? [] };
  } catch { return null; }
}
const statusOf = (e: unknown) => Number((e as { status?: unknown } | null)?.status) || 0;
const sayOf = (e: unknown) => { const m = (e as { message?: unknown } | null)?.message; return typeof m === 'string' ? m : ''; };

/** One store per person. `keep` is false for a guest and the sample: nothing is written anywhere.
 *  `seed` makes the first resumes when there are none. `remote` is the account's copy, when there is one. */
export function resumeStore(person: string, keep: boolean, seed: () => Doc[], remote?: Remote): ResumeStore {
  const known = stores.get(person);
  if (known) return known;
  const kept = keep ? read(person) : null;
  let list = kept?.list ?? seed();
  let openId: string | null = kept?.openId && list.some((d) => d.id === kept.openId) ? kept.openId : list[0]?.id ?? null;
  let past: Doc[] = [], future: Doc[] = [];
  let lastKey = '', lastAt = 0, saved = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // The account's side: which server resume each of ours is, what is waiting to be sent, what is waiting to be removed.
  const links: Record<string, Link> = kept?.remote ?? {};
  const dirty = new Set<string>(kept?.dirty ?? []);
  let gone: string[] = kept?.gone ?? [];
  const clash = new Set<string>();
  let sync: Sync = remote ? 'loading' : 'local', note = '';
  let pushTimer: ReturnType<typeof setTimeout> | undefined, busy = false, again = false;
  let state: ResumeState = { list, openId, canUndo: false, canRedo: false, saved, sync, note, conflict: false };
  const listeners = new Set<() => void>();

  const write = () => {
    timer = undefined;
    if (keep) { try { globalThis.localStorage?.setItem(KEY(person), JSON.stringify({ v: 1, list, openId, remote: links, dirty: [...dirty], gone })); } catch { /* storage is full or switched off: the page still works */ } }
    saved = true;
    emit(false);
  };
  const emit = (changed = true) => {
    if (changed) { saved = false; if (timer) clearTimeout(timer); timer = setTimeout(write, 500); }
    state = { list, openId, canUndo: past.length > 0, canRedo: future.length > 0, saved, sync, note, conflict: !!openId && clash.has(openId) };
    listeners.forEach((fn) => fn());
  };
  const current = () => list.find((d) => d.id === openId);
  const put = (doc: Doc) => { list = list.map((d) => (d.id === doc.id ? doc : d)); };
  const forget = () => { past = []; future = []; lastKey = ''; };

  // ---- The account's copy ----
  const set = (next: Sync, why = '') => { sync = next; note = why; };
  const touch = (id: string) => {
    if (!remote) return;
    dirty.add(id);
    if (sync !== 'offline' && sync !== 'loading') set('waiting');
    if (pushTimer) clearTimeout(pushTimer);
    pushTimer = setTimeout(() => { void push(); }, 2500);
  };
  const failed = (e: unknown, id?: string) => {
    const status = statusOf(e);
    if (status === 409 && id) { clash.add(id); dirty.delete(id); return; }
    // No answer at all, or the server is having a bad moment: keep the change and try again shortly.
    if (status === 0 || status >= 500 || status === 429) { set('offline'); if (pushTimer) clearTimeout(pushTimer); pushTimer = setTimeout(() => { void push(); }, 20000); throw e; }
    if (id) dirty.delete(id);
    set('error', sayOf(e) || 'We could not save this resume to your account.');
  };
  async function push() {
    if (!remote) return;
    if (busy) { again = true; return; }
    if (pushTimer) { clearTimeout(pushTimer); pushTimer = undefined; }
    busy = true;
    if (dirty.size || gone.length) { set('saving'); emit(false); }
    try {
      for (const id of [...gone]) { try { await remote.remove(id); gone = gone.filter((x) => x !== id); } catch (e) { failed(e); } }
      for (const id of [...dirty]) {
        const doc = list.find((d) => d.id === id);
        if (!doc || clash.has(id)) { dirty.delete(id); continue; }
        const sent = doc.updatedAt, link = links[id];
        try {
          links[id] = link ? await remote.save(link.id, link.rev, doc) : await remote.make(doc);
          // Changed again while it was on its way: it stays waiting and goes out on the next round.
          if ((list.find((d) => d.id === id)?.updatedAt ?? sent) === sent) dirty.delete(id); else again = true;
        } catch (e) { failed(e, id); }
      }
      if (sync === 'saving' || sync === 'waiting') set('saved');
    } catch { /* offline: `failed` has set the state and the next try */ }
    busy = false;
    write();
    if (again) { again = false; if (dirty.size) touch([...dirty][0]); }
  }
  /** Reads the account: takes what is newer there, sends what it has never seen, drops what was removed elsewhere. */
  async function pull() {
    if (!remote) return;
    try {
      const metas = await remote.list();
      const there = new Map(metas.map((m) => [m.id, m.rev]));
      const mine = new Map(Object.entries(links).map(([docId, l]) => [l.id, docId]));
      // Removed somewhere else: gone here too, unless it has changes that never left this browser.
      for (const [docId, l] of Object.entries(links)) {
        if (there.has(l.id) || gone.includes(l.id)) continue;
        delete links[docId];
        if (!dirty.has(docId)) { list = list.filter((d) => d.id !== docId); clash.delete(docId); }
      }
      for (const m of metas) {
        if (gone.includes(m.id)) continue;
        const docId = mine.get(m.id);
        if (docId && links[docId]?.rev === m.rev && list.some((d) => d.id === docId)) continue;
        if (docId && dirty.has(docId)) { clash.add(docId); dirty.delete(docId); continue; }
        if (docId && clash.has(docId)) continue;
        const got = await remote.read(m.id);
        const doc = wholeDoc(got.doc);
        if (!doc) continue;
        // The id inside the document is the editor's own: two saved resumes must not share one here.
        doc.id = docId ?? (list.some((d) => d.id === doc.id) ? newId('r') : doc.id);
        links[doc.id] = { id: got.id, rev: got.rev };
        list = list.some((d) => d.id === doc.id) ? list.map((d) => (d.id === doc.id ? doc : d)) : [...list, doc];
        if (doc.id === openId) forget();
      }
      // In this browser but never saved to the account: send them.
      for (const d of list) if (!links[d.id]) dirty.add(d.id);
      if (!list.some((d) => d.id === openId)) { openId = list[0]?.id ?? null; forget(); }
      set(dirty.size || gone.length ? 'waiting' : 'saved');
      emit();
      if (dirty.size || gone.length) await push();
    } catch (e) {
      const status = statusOf(e);
      set(status === 0 || status >= 500 || status === 429 ? 'offline' : 'error', status === 0 ? '' : sayOf(e));
      emit(false);
    }
  }

  const store: ResumeStore = {
    get: () => state,
    subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    open: (id) => { if (id === openId) return; openId = id; forget(); emit(); },
    add: (doc) => { track('resume_created'); list = [doc, ...list]; openId = doc.id; forget(); touch(doc.id); emit(); },
    duplicate: (id) => {
      const doc = list.find((d) => d.id === id);
      if (!doc) return;
      const twin = { ...copy(doc), id: newId('r'), name: `${doc.name} (copy)`, updatedAt: Date.now() };
      track('resume_duplicated'); list = [twin, ...list]; openId = twin.id; forget(); touch(twin.id); emit();
    },
    rename: (id, name) => { list = list.map((d) => (d.id === id ? { ...d, name, updatedAt: Date.now() } : d)); touch(id); emit(); },
    remove: (id) => {
      track('resume_removed');
      list = list.filter((d) => d.id !== id);
      if (links[id]) { gone = [...gone, links[id].id]; delete links[id]; }
      dirty.delete(id); clash.delete(id);
      if (openId === id) { openId = list[0]?.id ?? null; forget(); }
      if (remote && gone.length) { if (pushTimer) clearTimeout(pushTimer); pushTimer = setTimeout(() => { void push(); }, 600); }
      emit();
    },
    change: (fn, key) => {
      const now = current();
      if (!now) return;
      const next = copy(now);
      fn(next);
      next.updatedAt = Math.max(Date.now(), now.updatedAt + 1);
      const sameStep = !!key && key === lastKey && next.updatedAt - lastAt < 1500;
      if (!sameStep) { past = [...past.slice(-99), now]; }
      lastKey = key ?? ''; lastAt = next.updatedAt; future = [];
      put(next); if (!clash.has(next.id)) touch(next.id); emit();
    },
    undo: () => { const now = current(), back = past[past.length - 1]; if (!now || !back) return; past = past.slice(0, -1); future = [now, ...future]; lastKey = ''; put({ ...back, updatedAt: Math.max(Date.now(), now.updatedAt + 1) }); if (!clash.has(now.id)) touch(now.id); emit(); },
    redo: () => { const now = current(), fwd = future[0]; if (!now || !fwd) return; future = future.slice(1); past = [...past, now]; lastKey = ''; put({ ...fwd, updatedAt: Math.max(Date.now(), now.updatedAt + 1) }); if (!clash.has(now.id)) touch(now.id); emit(); },
    resolve: (keepWhich) => {
      const id = openId, link = id ? links[id] : undefined;
      if (!remote || !id || !link || !clash.has(id)) return;
      set('saving'); emit(false);
      const done = keepWhich === 'theirs'
        ? remote.read(link.id).then((got) => {
          const doc = wholeDoc(got.doc);
          if (doc) { doc.id = id; put(doc); forget(); }
          links[id] = { id: got.id, rev: got.rev }; clash.delete(id); dirty.delete(id); set('saved');
        })
        // Saving ours over theirs: with the count the account has now.
        : remote.list().then((metas) => {
          const there = metas.find((m) => m.id === link.id);
          clash.delete(id);
          if (there) links[id] = { id: link.id, rev: there.rev }; else delete links[id];
          dirty.add(id);
          return push();
        });
      done.then(() => emit(), (e) => { set(statusOf(e) === 0 ? 'offline' : 'error', sayOf(e)); emit(false); });
    },
    retry: () => { if (!remote) return; if (sync === 'offline' || sync === 'error') { set('loading'); emit(false); } void pull(); },
  };
  stores.set(person, store);
  if (remote) {
    void pull();
    // Leaving the page: what is waiting is in this browser already (`write`), and goes out next time.
    if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (timer) { clearTimeout(timer); write(); } });
  }
  return store;
}
