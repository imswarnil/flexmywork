// Made-up words for the pictures in the gallery of sections, for a person who has nothing saved for that kind yet.
// They are only ever drawn in a picture. What lands on the page starts empty.
import { bullet, isBlock, isEmpty, item, type Bullet, type Doc, type Item, type Sec, type SectionKind, type Source } from '@/data/resume-doc';
import { makeWidget, type Widget } from '@/data/resume-widgets';

const LINE = 'A line about what you did, and what came of it';
const it = (title: string, org: string, start = '2023-04', end = '', more: Partial<Item> = {}) => item({ title, org, start, end, ...more });
const list = (...all: (string | [label: string, text: string, level?: number])[]): Bullet[] => all.map((a) => (typeof a === 'string' ? bullet(a) : { ...bullet(a[1]), ...(a[0] && { label: a[0] }), ...(a[2] && { level: a[2] }) }));
const WORDS: Partial<Record<SectionKind, Partial<Pick<Sec, 'title' | 'text' | 'items' | 'bullets'>>>> = {
  summary: { text: 'Who you are, what you do best and what you want next, in two or three calm lines.' },
  custom: { title: 'Your own heading', text: 'Anything that has no other place, in your own words.' },
  quote: { text: 'She finds the part nobody else had looked at.', bullets: list('A colleague, team lead') },
  experience: { items: [it('Your job', 'The company', '2022-05', '', { bullets: list(LINE, 'Another one, with a number in it') })] },
  projects: { items: [it('A project', 'Your part in it', '2024-02', '2024-09', { bullets: list(LINE), tech: 'Tools you used' })] },
  side: { items: [it('Something you made', 'On your own', '2024-02', '', { bullets: list('What it does, and who uses it') })] },
  opensource: { items: [it('A library', 'Maintainer', '2023-01', '', { bullets: list('What it is for') })] },
  volunteering: { items: [it('What you did', 'Who it was for', '2022-09', '', { bullets: list('What changed because of it') })] },
  timeline: { items: [it('A step forward', 'Where it was', '2024-03', '2024-03'), it('Where it began', 'The first place', '2019-09', '2019-09')] },
  skills: { bullets: list(['', 'Planning', 4], ['', 'Spreadsheets', 3], ['', 'Public speaking', 2]) },
  achievements: { bullets: list(['what it counts', '40%'], ['people helped', '1,200'], ['in a row', '3 years']) },
  education: { items: [it('Your degree', 'The school', '2016-09', '2019-06')] },
  certificates: { bullets: list('A certificate, 2024', 'A course, 2023') },
  awards: { items: [it('An award', 'Who gave it', '2024-06', '2024-06')] },
  publications: { items: [it('An article or a paper', 'Where it was published', '2023-10', '2023-10')] },
  talks: { items: [it('A talk you gave', 'The event', '2024-05', '2024-05')] },
  languages: { bullets: list(['First language', 'English'], ['Good', 'Spanish']) },
  interests: { bullets: list('Hiking', 'Chess', 'Baking bread') },
  links: { bullets: list(['Portfolio', 'yoursite.example'], ['Code', 'github.com/you']) },
  references: { text: 'Names on request.' },
  facts: { bullets: list(['Based in', 'Your city'], ['Notice', 'One month'], ['Work', 'Hybrid'], ['Languages', 'Two']) },
};
/** Widgets that share a kind with another but need words of their own. */
const BY_WIDGET: Record<string, Partial<Pick<Sec, 'items' | 'bullets'>>> = {
  'skill-years': { bullets: list(['8 years', 'Planning'], ['5 years', 'Spreadsheets'], ['2 years', 'Public speaking']) },
  terms: { bullets: list(['Notice period', 'One month'], ['Work permit', 'Not needed'], ['Place of work', 'Hybrid']) },
  'project-grid': { items: [it('A project', 'Your part in it', '2024-02', '2024-09', { bullets: list(LINE) }), it('Another project', 'Your part in it', '2023-01', '2023-08', { bullets: list(LINE) })] },
};
const GROUPS = list(['Everyday', 'Spreadsheets, Writing'], ['Learning', 'Design, Data']);

/** The section as it would look: with the person's own words when we have some for it, else with made-up ones. */
export function pictureOf(w: Widget, doc: Doc, source: Source): { sec: Sec; yours: boolean } {
  const made = makeWidget(w, { ...doc, sections: [] }, source);
  if (isBlock(made.kind) || !isEmpty(made)) return { sec: { ...made, items: made.items.slice(0, 2).map((i) => ({ ...i, bullets: i.bullets.slice(0, 2) })), bullets: made.bullets.slice(0, 8) }, yours: true };
  return { sec: { ...made, ...WORDS[w.kind], ...BY_WIDGET[w.id], ...(w.variant === 'groups' && { bullets: GROUPS }), ...(w.title ? { title: w.title } : {}) }, yours: false };
}
