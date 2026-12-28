// What can be put on a resume, one tile each: the sections, and the small blocks between them. A widget
// is a kind of section with the shape it lands in. It never brings words of its own: it holds what the
// person saved about themselves when that is not on the page yet, and otherwise empty places with a
// prompt that never prints.
import { KINDS, bullet, item, makeSection, plain, placeSection, projectItem, type Column, type Doc, type Sec, type SecStyle, type SectionKind, type Source } from './resume-doc';
import { layoutOf } from './resume-layout';

export const WIDGET_GROUPS = ['Text', 'Work', 'Skills', 'Proof', 'About you', 'Space'] as const;
export type WidgetGroup = (typeof WIDGET_GROUPS)[number];
export type Widget = { id: string; kind: SectionKind; variant?: string; name: string; /** The heading it lands with, when it is not the name of its kind. */ title?: string; says: string; icon: string; group: WidgetGroup; style?: SecStyle; /** The names of facts it starts with. They print only once they have an answer. */ labels?: string[] };

const of = (kind: SectionKind, group: WidgetGroup, more: Partial<Widget> = {}): Widget => ({ id: more.id ?? kind, kind, name: KINDS[kind].title, says: KINDS[kind].says, icon: KINDS[kind].icon, group, ...more });
export const WIDGETS: Widget[] = [
  of('summary', 'Text'),
  of('custom', 'Text', { name: 'Your own section', title: '', says: 'Any heading, any words' }),
  of('quote', 'Text'),
  of('experience', 'Work'), of('projects', 'Work'),
  of('projects', 'Work', { id: 'project-grid', name: 'Project grid', title: 'Selected projects', says: 'Two beside each other, to save room', icon: 'columns', style: { grid: true } }),
  of('side', 'Work'), of('opensource', 'Work'), of('volunteering', 'Work'), of('timeline', 'Work'),
  of('skills', 'Skills', { says: 'Names, one after the other', variant: 'tags' }),
  of('skills', 'Skills', { id: 'skill-groups', name: 'Skill groups', says: 'A name, then the skills in it', icon: 'layers', variant: 'groups' }),
  of('skills', 'Skills', { id: 'skill-words', name: 'Levels in words', says: 'Programs can read these', icon: 'bar-chart-2', variant: 'words' }),
  of('skills', 'Skills', { id: 'skill-bars', name: 'Levels as bars', says: 'Quiet bars, for people to read', icon: 'sliders', variant: 'bars' }),
  of('skills', 'Skills', { id: 'skill-years', name: 'Skills with years', says: 'Many forms ask how long', icon: 'clock', variant: 'years' }),
  of('achievements', 'Proof', { id: 'results', name: 'Key results', title: 'Key results', says: 'Numbers, and what they count', variant: 'tiles' }),
  of('education', 'Proof'), of('certificates', 'Proof'), of('awards', 'Proof'), of('publications', 'Proof'), of('talks', 'Proof'),
  of('languages', 'About you'), of('interests', 'About you'), of('links', 'About you'), of('references', 'About you'), of('facts', 'About you', { variant: 'columns' }),
  of('facts', 'About you', { id: 'terms', name: 'Availability', title: 'Availability', says: 'Notice, work permit and place, on one line', icon: 'calendar', variant: 'line', labels: ['Notice period', 'Work permit', 'Place of work', 'Open to moving'] }),
  of('divider', 'Space'), of('spacer', 'Space'),
];

const NOBODY: Source = { name: '', headline: '', place: '', about: '', links: [], companies: [], projects: [], skills: [], skillRows: [], entries: [], privateCount: 0 };
/** The section a widget puts on this resume. What the person saved is only brought in when no section of that kind holds it yet. */
export function makeWidget(w: Widget, doc: Doc, source: Source): Sec {
  const there = doc.sections.some((s) => s.kind === w.kind && !s.hidden), from = there ? NOBODY : source, empties = (n: number) => Array.from({ length: n }, () => bullet());
  const s = makeSection(w.kind, from);
  if (w.title !== undefined) s.title = w.title;
  if (w.variant) s.variant = w.variant;
  // Skills saved without a group or a level have nothing to show in those shapes.
  if (w.variant === 'groups') s.bullets = empties(3);
  if (w.variant === 'words' || w.variant === 'bars') { s.bullets = s.bullets.filter((b) => b.level && plain(b.text).trim()); if (!s.bullets.length) s.bullets = empties(3); }
  if (w.kind === 'quote') s.style = { title: 'none' };
  if (w.style) s.style = { ...s.style, ...w.style };
  if (w.labels) s.bullets = w.labels.map((label) => ({ ...bullet(), label }));
  // Side by side, both kinds of project may stand, each with its first line. Never what the page shows already.
  if (w.style?.grid) {
    const shown = doc.sections.some((x) => (x.kind === 'projects' || x.kind === 'side') && !x.hidden);
    s.items = shown ? [] : source.projects.slice(0, 4).map((p) => { const i = projectItem(p, source); return { ...i, bullets: i.bullets.slice(0, 1) }; });
    while (s.items.length < 2) s.items.push(item({ bullets: empties(1) }));
  }
  return s;
}
/** Puts it after the section the person is in, or at the end of the column its kind belongs to. */
export function addAfter(doc: Doc, s: Sec, after: string | null) {
  const two = layoutOf(doc.design).two, at = after ? doc.sections.find((x) => x.id === after) : undefined;
  if (!at) { placeSection(doc, s, two ? s.column : null, null); return; }
  const peers = doc.sections.filter((x) => !two || x.column === at.column), next = peers[peers.indexOf(at) + 1];
  placeSection(doc, s, two ? at.column : null, next?.id ?? null);
}
/** The same, for a place on the page where it was let go. */
export const addAt = (doc: Doc, s: Sec, list: string, beforeId: string | null) => placeSection(doc, s, layoutOf(doc.design).two && (list === 'main' || list === 'side') ? (list as Column) : null, beforeId);
