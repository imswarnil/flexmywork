// The resume document: what a resume is made of, the looks it can take, the fonts it can use, how one
// is built from a person's own data, and where the person's resumes are kept. No React in here.
//
// One rule runs through all of it: nothing is written for the person. A line on a resume is either
// typed by them, or it is one of their own log entries, word for word, with the day it was logged.
import { track } from '@/lib/analytics';

import type { Kind } from './sample';

// ---- What we know about the person (from the profile, companies, projects, skills and the log) ----

/** `name` is what the company is called outside the log: the alias when it is confidential. */
export type SrcCompany = { id: string; name: string; role: string; start: string; end: string; place: string; industry: string; confidential: boolean };
export type SrcProject = { id: string; name: string; companyId?: string; about: string; links: string[]; tech: string[] };
/** A log entry that may be shown to others. Private entries never get this far. */
export type SrcEntry = { id: string; date: string; text: string; kind: Kind; projectId?: string; tags: string[]; skills: string[] };
export type SrcSkill = { id: string; name: string; level?: string };
export type Source = {
  name: string; headline: string; place: string; about: string; links: string[];
  companies: SrcCompany[]; projects: SrcProject[]; skills: string[]; skillRows: SrcSkill[]; entries: SrcEntry[];
  /** How many entries were left out because they are private. */
  privateCount: number;
};

// ---- The document ----

/** `from` is the log entry a line was taken from, and the day of that entry. */
export type Bullet = { id: string; text: string; from?: { id: string; date: string } };
/** A job, a project or a degree. `start` and `end` are "2026-05", "2026" or free text; an empty `end` with a `start` means now. */
export type Item = { id: string; title: string; org: string; place: string; start: string; end: string; bullets: Bullet[]; ref?: { kind: 'company' | 'project'; id: string } };
export const SECTION_KINDS = ['summary', 'experience', 'projects', 'skills', 'education', 'certificates', 'links', 'custom'] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];
export type Column = 'main' | 'side';
/** `text` is for a summary or custom text, `items` for jobs, projects and degrees, `bullets` for lists. */
export type Sec = { id: string; kind: SectionKind; title: string; hidden?: boolean; column: Column; text: string; items: Item[]; bullets: Bullet[] };
export type Header = { name: string; title: string; contact: Bullet[] };

export type ThemeId = 'classic' | 'modern' | 'sidebar' | 'compact' | 'editorial' | 'mono' | 'bold' | 'minimal';
export type Paper = 'a4' | 'letter';
export type DateFormat = 'short' | 'long' | 'numbers' | 'year';
export type BulletStyle = 'dot' | 'dash' | 'square' | 'arrow' | 'none';
export type Design = {
  theme: ThemeId; paper: Paper; accent: string; fonts: string;
  /** Text size in points, line height as a number, margins in millimetres, space between sections in points. */
  size: number; line: number; margin: number; gap: number;
  dates: DateFormat; bullets: BulletStyle; icons: boolean; monogram: boolean;
};
export type Doc = { id: string; name: string; updatedAt: number; header: Header; sections: Sec[]; design: Design };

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
  { id: 'classic', name: 'EB Garamond', head: 'garamond', body: 'garamond', says: 'Traditional. Law, research, teaching.', scale: 1.12 },
];
export const pairing = (id: string) => PAIRINGS.find((p) => p.id === id) ?? PAIRINGS[0];
export const fontsOf = (id: string) => { const p = pairing(id); return { head: family(p.head).css, body: family(p.body).css, scale: p.scale }; };

// ---- Looks ----

export type Theme = { id: ThemeId; name: string; says: string; columns: 1 | 2; side?: 'left' | 'right'; set: Partial<Design> };
export const THEMES: Theme[] = [
  { id: 'classic', name: 'Classic', says: 'One column, centred name, ruled headings.', columns: 1, set: { fonts: 'classic', accent: '#14161a', bullets: 'dot', size: 10.5, line: 1.38, margin: 18, gap: 13 } },
  { id: 'modern', name: 'Modern', says: 'Two columns: work on the left, the rest beside it.', columns: 2, side: 'right', set: { fonts: 'studio', accent: '#c2410c', bullets: 'dot', size: 9.5, line: 1.42, margin: 14, gap: 13 } },
  { id: 'sidebar', name: 'Sidebar', says: 'A coloured band down the left holds who you are.', columns: 2, side: 'left', set: { fonts: 'plain', accent: '#1d3a4a', bullets: 'dot', size: 9.5, line: 1.42, margin: 14, gap: 13 } },
  { id: 'compact', name: 'Compact', says: 'Headings in the margin. Fits a long career on one page.', columns: 1, set: { fonts: 'calm', accent: '#2456c9', bullets: 'dot', size: 9, line: 1.32, margin: 13, gap: 9 } },
  { id: 'editorial', name: 'Editorial', says: 'Serif, generous, like a printed page.', columns: 1, set: { fonts: 'editorial', accent: '#8a1c3c', bullets: 'dash', size: 10, line: 1.46, margin: 20, gap: 15 } },
  { id: 'mono', name: 'Technical', says: 'Monospace, like a well kept readme.', columns: 1, set: { fonts: 'mono', accent: '#0f766e', bullets: 'dash', size: 10, line: 1.45, margin: 16, gap: 13 } },
  { id: 'bold', name: 'Bold header', says: 'A full-width band of colour with your name on it.', columns: 2, side: 'right', set: { fonts: 'bold', accent: '#2456c9', bullets: 'square', size: 9.5, line: 1.42, margin: 14, gap: 13 } },
  { id: 'minimal', name: 'Minimal', says: 'No rules, no colour. Only the words.', columns: 1, set: { fonts: 'warm', accent: '#475569', bullets: 'none', size: 10, line: 1.5, margin: 22, gap: 16 } },
];
export const themeOf = (id: ThemeId) => THEMES.find((t) => t.id === id) ?? THEMES[0];
export const ACCENTS = ['#14161a', '#475569', '#1d3a4a', '#2456c9', '#0f766e', '#2f6b3a', '#c2410c', '#ff5a1f', '#8a1c3c', '#6d3fb0'];
export const DATE_FORMATS: { id: DateFormat; label: string }[] = [{ id: 'short', label: 'May 2026' }, { id: 'long', label: 'May 2026, month in full' }, { id: 'numbers', label: '05/2026' }, { id: 'year', label: '2026' }];
export const BULLET_STYLES: { id: BulletStyle; label: string }[] = [{ id: 'dot', label: 'Dot' }, { id: 'dash', label: 'Dash' }, { id: 'square', label: 'Square' }, { id: 'arrow', label: 'Arrow' }, { id: 'none', label: 'None' }];
export const LIMITS = { size: [8, 12, 0.5], line: [1.15, 1.7, 0.01], margin: [8, 26, 1], gap: [6, 22, 1] } as const;

const BASE: Design = { theme: 'classic', paper: 'a4', accent: '#14161a', fonts: 'classic', size: 10.5, line: 1.38, margin: 18, gap: 13, dates: 'short', bullets: 'dot', icons: false, monogram: false };
/** A look with everything its theme sets. The paper, the date format and the two switches are kept. */
export const designFor = (theme: ThemeId, keep?: Design): Design => ({ ...BASE, ...(keep && { paper: keep.paper, dates: keep.dates, icons: keep.icons, monogram: keep.monogram }), ...themeOf(theme).set, theme });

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
  return a && b ? (a === b ? a : `${a} to ${b}`) : a || b;
}
/** "2026-03-03" as "3 Mar", with the year when it is not this year. */
export function traceDay(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  const now = new Date().getFullYear();
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1].slice(0, 3)}${Number(m[1]) === now ? '' : ` ${m[1]}`}`;
}
export const isoDay = (daysAgo: number) => { const d = new Date(Date.now() - daysAgo * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** What a contact line is, so the right small picture can sit beside it. */
export function contactKind(text: string): 'mail' | 'phone' | 'link' | 'place' {
  if (/@/.test(text)) return 'mail';
  if (/^[+()\d][\d\s()-]{6,}$/.test(text.trim())) return 'phone';
  if (/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(text.trim())) return 'link';
  return 'place';
}

export const TITLES: Record<SectionKind, string> = { summary: 'Summary', experience: 'Experience', projects: 'Projects', skills: 'Skills', education: 'Education', certificates: 'Certificates', links: 'Links', custom: 'More' };
export const KIND_SAYS: Record<SectionKind, string> = {
  summary: 'A few lines about you', experience: 'Where you have worked', projects: 'Company and side projects', skills: 'What you are good at',
  education: 'Degrees and courses', certificates: 'Certificates and training', links: 'Where to find your work', custom: 'Anything else, in your words',
};
const SIDE: SectionKind[] = ['skills', 'education', 'certificates', 'links'];
export const hasItems = (kind: SectionKind) => kind === 'experience' || kind === 'projects' || kind === 'education';
export const hasText = (kind: SectionKind) => kind === 'summary' || kind === 'custom';
export const hasBullets = (kind: SectionKind) => kind === 'skills' || kind === 'certificates' || kind === 'links' || kind === 'custom';

export const bullet = (text = '', from?: Bullet['from']): Bullet => ({ id: newId('b'), text, from });
export const section = (kind: SectionKind, title = TITLES[kind]): Sec => ({ id: newId('s'), kind, title, column: SIDE.includes(kind) ? 'side' : 'main', text: '', items: [], bullets: [] });
export const item = (part: Partial<Item> = {}): Item => ({ id: newId('i'), title: '', org: '', place: '', start: '', end: '', bullets: [], ...part });
/** True when a section has nothing to print. */
export const isEmpty = (s: Sec) => !s.text.trim() && !s.bullets.some((b) => b.text.trim()) && !s.items.some((i) => i.title.trim() || i.org.trim() || i.bullets.some((b) => b.text.trim()));

/** A log entry as a line: the person's own words, with where they came from. */
export const fromEntry = (e: SrcEntry): Bullet => bullet(e.text, { id: e.id, date: e.date });
/** The entries that belong to a job or a project, newest first. */
export function entriesFor(source: Source, ref: Item['ref']): SrcEntry[] {
  if (!ref) return [];
  if (ref.kind === 'project') return source.entries.filter((e) => e.projectId === ref.id);
  const mine = new Set(source.projects.filter((p) => p.companyId === ref.id).map((p) => p.id));
  return source.entries.filter((e) => e.projectId && mine.has(e.projectId));
}
/** Every entry already on the resume, so the picker can say so. */
export const usedEntries = (doc: Doc) => new Set(doc.sections.flatMap((s) => [...s.bullets, ...s.items.flatMap((i) => i.bullets)]).flatMap((b) => (b.from ? [b.from.id] : [])));

export const companyItem = (c: SrcCompany): Item => item({ title: c.role, org: c.name, place: c.place, start: toYm(c.start), end: toYm(c.end), ref: { kind: 'company', id: c.id } });
export function projectItem(p: SrcProject, source: Source): Item {
  const company = source.companies.find((c) => c.id === p.companyId);
  return item({ title: p.name, org: company ? company.name : p.links[0] ?? '', bullets: p.about.trim() ? [bullet(p.about.trim())] : [], ref: { kind: 'project', id: p.id } });
}

// ---- Starting points ----

const header = (source: Source): Header => ({ name: source.name, title: source.headline, contact: [source.place, ...source.links].filter((t) => t.trim()).map((t) => bullet(t)) });

/** An empty resume with the usual sections, ready to be typed into. Only the person's name is filled in. */
export function blankDoc(source: Source, theme: ThemeId = 'classic', name = 'Untitled resume'): Doc {
  return {
    id: newId('r'), name, updatedAt: Date.now(), design: designFor(theme),
    header: { name: source.name, title: '', contact: [] },
    sections: [section('summary'), section('experience'), section('skills'), section('education')],
  };
}

/** A resume filled from what the person has saved: their profile, companies, projects, skills, and for
 *  each job its newest log entries, word for word. `perJob` is how many entries each job starts with. */
export function docFromLog(source: Source, theme: ThemeId = 'modern', name = 'From my log', perJob = 4): Doc {
  const summary = section('summary');
  summary.text = source.about.trim();
  const work = section('experience');
  work.items = source.companies.map((c) => {
    const it = companyItem(c);
    it.bullets = entriesFor(source, it.ref).filter((e) => e.kind !== 'learned').slice(0, perJob).map(fromEntry);
    return it;
  });
  const side = section('projects', 'Side projects');
  side.items = source.projects.filter((p) => !p.companyId).map((p) => {
    const it = projectItem(p, source);
    it.bullets.push(...entriesFor(source, it.ref).slice(0, 2).map(fromEntry));
    return it;
  });
  const skills = section('skills');
  skills.bullets = source.skills.map((s) => bullet(s));
  const links = section('links');
  links.bullets = source.links.map((l) => bullet(l));
  const sections = [summary, work, side, skills, section('education'), links].filter((s) => s.kind === 'education' || s.kind === 'experience' || !isEmpty(s));
  return { id: newId('r'), name, updatedAt: Date.now(), design: designFor(theme), header: header(source), sections };
}

// ---- Changes that need care ----

/** Moves a section to stand before `beforeId` (or at the end) and, in a layout with two columns, into `column`. */
export function moveSection(doc: Doc, id: string, column: Column | null, beforeId: string | null) {
  const from = doc.sections.findIndex((s) => s.id === id);
  if (from < 0 || beforeId === id) return;
  const [sec] = doc.sections.splice(from, 1);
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
/** One step up or down among the sections that share its column (or among all of them). */
export function stepSection(doc: Doc, id: string, by: -1 | 1, twoColumns: boolean) {
  const sec = doc.sections.find((s) => s.id === id);
  if (!sec) return;
  const peers = doc.sections.filter((s) => !twoColumns || s.column === sec.column);
  const at = peers.indexOf(sec), next = peers[at + by];
  if (!next) return;
  if (by < 0) moveSection(doc, id, null, next.id);
  else moveSection(doc, id, null, peers[at + 2]?.id ?? null);
}

// ---- Plain text ----

export function toText(doc: Doc): string {
  const out: string[] = [];
  const h = doc.header;
  if (h.name.trim()) out.push(h.name.trim().toUpperCase());
  if (h.title.trim()) out.push(h.title.trim());
  const contact = h.contact.map((c) => c.text.trim()).filter(Boolean);
  if (contact.length) out.push(contact.join(' | '));
  for (const s of doc.sections) {
    if (s.hidden || isEmpty(s)) continue;
    out.push('', s.title.trim().toUpperCase(), '-'.repeat(Math.max(3, s.title.trim().length)));
    if (hasText(s.kind) && s.text.trim()) out.push(s.text.trim());
    if (hasItems(s.kind)) {
      s.items.forEach((it, n) => {
        const head = [it.title.trim(), it.org.trim()].filter(Boolean).join(', ');
        const meta = [it.place.trim(), showRange(it, doc.design.dates)].filter(Boolean).join(' | ');
        if (n) out.push('');
        if (head) out.push(head);
        if (meta) out.push(meta);
        for (const b of it.bullets) if (b.text.trim()) out.push(`- ${b.text.trim()}`);
      });
    }
    if (hasBullets(s.kind)) {
      const lines = s.bullets.map((b) => b.text.trim()).filter(Boolean);
      if (s.kind === 'skills') { if (lines.length) out.push(lines.join(', ')); }
      else for (const l of lines) out.push(`- ${l}`);
    }
  }
  return out.join('\n').trim() + '\n';
}
export const fileName = (doc: Doc) => (doc.name.trim() || 'resume').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'resume';

// ---- Where a person's resumes live, with undo ----
//
// TODO(api): the app API has no route for resume documents yet (`POST resume` keeps one imported text).
// Until it has, a signed-in person's resumes are kept in this browser only (localStorage, one key per
// person), so they do not follow the person to another device. A guest's are kept in memory and are
// gone on reload, like everything else in guest mode.

export type ResumeState = { list: Doc[]; openId: string | null; canUndo: boolean; canRedo: boolean; saved: boolean };
export type ResumeStore = {
  get: () => ResumeState; subscribe: (fn: () => void) => () => void;
  open: (id: string | null) => void;
  add: (doc: Doc) => void; duplicate: (id: string) => void; rename: (id: string, name: string) => void; remove: (id: string) => void;
  /** Changes the open resume. Changes with the same `key` made close together count as one step to undo. */
  change: (fn: (doc: Doc) => void, key?: string) => void;
  undo: () => void; redo: () => void;
};

const KEY = (person: string) => `fmw-resumes:${person}`;
const stores = new Map<string, ResumeStore>();
const copy = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function read(person: string): { list: Doc[]; openId: string | null } | null {
  try {
    const raw = globalThis.localStorage?.getItem(KEY(person));
    if (!raw) return null;
    const kept = JSON.parse(raw) as { v?: number; list?: Doc[]; openId?: string | null };
    if (kept.v !== 1 || !Array.isArray(kept.list)) return null;
    // A look that was saved before a setting existed gets that setting's usual value.
    const list = kept.list.filter((d) => d && d.id && d.header && Array.isArray(d.sections)).map((d) => ({ ...d, design: { ...designFor(d.design?.theme ?? 'classic'), ...d.design } }));
    return { list, openId: kept.openId ?? null };
  } catch { return null; }
}

/** One store per person. `keep` is false for a guest and the sample: nothing is written anywhere.
 *  `seed` makes the first resumes when there are none. */
export function resumeStore(person: string, keep: boolean, seed: () => Doc[]): ResumeStore {
  const known = stores.get(person);
  if (known) return known;
  const kept = keep ? read(person) : null;
  let list = kept?.list ?? seed();
  let openId: string | null = kept?.openId && list.some((d) => d.id === kept.openId) ? kept.openId : list[0]?.id ?? null;
  let past: Doc[] = [], future: Doc[] = [];
  let lastKey = '', lastAt = 0, saved = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let state: ResumeState = { list, openId, canUndo: false, canRedo: false, saved };
  const listeners = new Set<() => void>();

  const write = () => {
    timer = undefined;
    if (keep) { try { globalThis.localStorage?.setItem(KEY(person), JSON.stringify({ v: 1, list, openId })); } catch { /* storage is full or switched off: the page still works */ } }
    saved = true;
    emit(false);
  };
  const emit = (dirty = true) => {
    if (dirty) { saved = false; if (timer) clearTimeout(timer); timer = setTimeout(write, 500); }
    state = { list, openId, canUndo: past.length > 0, canRedo: future.length > 0, saved };
    listeners.forEach((fn) => fn());
  };
  const current = () => list.find((d) => d.id === openId);
  const put = (doc: Doc) => { list = list.map((d) => (d.id === doc.id ? doc : d)); };
  const forget = () => { past = []; future = []; lastKey = ''; };

  const store: ResumeStore = {
    get: () => state,
    subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    open: (id) => { if (id === openId) return; openId = id; forget(); emit(); },
    add: (doc) => { track('resume_created'); list = [doc, ...list]; openId = doc.id; forget(); emit(); },
    duplicate: (id) => {
      const doc = list.find((d) => d.id === id);
      if (!doc) return;
      const twin = { ...copy(doc), id: newId('r'), name: `${doc.name} (copy)`, updatedAt: Date.now() };
      track('resume_duplicated'); list = [twin, ...list]; openId = twin.id; forget(); emit();
    },
    rename: (id, name) => { list = list.map((d) => (d.id === id ? { ...d, name, updatedAt: Date.now() } : d)); emit(); },
    remove: (id) => { track('resume_removed'); list = list.filter((d) => d.id !== id); if (openId === id) { openId = list[0]?.id ?? null; forget(); } emit(); },
    change: (fn, key) => {
      const now = current();
      if (!now) return;
      const next = copy(now);
      fn(next);
      next.updatedAt = Date.now();
      const sameStep = !!key && key === lastKey && next.updatedAt - lastAt < 1500;
      if (!sameStep) { past = [...past.slice(-99), now]; }
      lastKey = key ?? ''; lastAt = next.updatedAt; future = [];
      put(next); emit();
    },
    undo: () => { const now = current(), back = past[past.length - 1]; if (!now || !back) return; past = past.slice(0, -1); future = [now, ...future]; lastKey = ''; put(back); emit(); },
    redo: () => { const now = current(), fwd = future[0]; if (!now || !fwd) return; future = future.slice(1); past = [...past, now]; lastKey = ''; put(fwd); emit(); },
  };
  stores.set(person, store);
  return store;
}
