// The Website page's data: what the person chose to show (`Site`), the page that comes out of it
// (`PublicPage`), and the calls that keep both for a signed-in person. The shapes are the ones in
// services/app/API.md, "Website". For a signed-in person the page is always the one the API made: the
// app never makes one of its own from their log. `sample-site.ts` makes a guest's, from made-up data.
import { api } from '@/lib/api';

import { RESERVED } from '../../../../../services/app/src/names.mjs';
import { without, type Design } from './design';
import type { SiteTheme } from './themes';

export { SITE_THEMES, THEME_INFO, type SiteTheme } from './themes';
export const SITE_FONTS = ['theme', 'grotesk', 'sans', 'space', 'serif', 'book', 'mono'] as const;
export type SiteFont = (typeof SITE_FONTS)[number];
export const FONT_NAME: Record<SiteFont, string> = { theme: 'From the theme', grotesk: 'Grotesk', sans: 'Plain', space: 'Space', serif: 'Serif', book: 'Book', mono: 'Mono' };
export const SITE_ACCENTS = ['theme', 'orange', 'teal', 'blue', 'violet', 'rose', 'green', 'gold'] as const;
export type SiteAccent = (typeof SITE_ACCENTS)[number];
export const ACCENT_COLOR: Record<Exclude<SiteAccent, 'theme'>, string> = { orange: '#c2410c', teal: '#0f766e', blue: '#2456c9', violet: '#6d3fc0', rose: '#b3264e', green: '#2f6f3a', gold: '#f2b705' };
export const SITE_ORDER = ['about', 'experience', 'projects', 'log', 'skills', 'education', 'contact'] as const;
export type SitePart = (typeof SITE_ORDER)[number];
export const PART_NAME: Record<SitePart, string> = { about: 'About', experience: 'Experience', projects: 'Projects', log: 'Recent work', skills: 'Skills', education: 'Education and certificates', contact: 'Contact' };
export const SITE_USES = ['about', 'experience', 'projects', 'skills', 'log', 'education'] as const;
export type SiteUse = (typeof SITE_USES)[number];

export type Pick = { show: boolean; items: 'all' | string[] };
export type Shown = { show: boolean };
export type Sections = {
  about: Shown; links: Shown; experience: Pick; projects: Pick; skills: Pick; log: { show: boolean; items: string[] };
  education: Shown; certificates: { show: boolean; items: string[] }; contact: Shown; open: { show: boolean; looking: string };
  /** Each project opens as a window. `story`: with the problem, the features and what was learned too. */ cases: Shown & { story?: boolean };
  photo: Shown & { /** What the picture shows, for people who cannot see it. */ alt?: string }; /** The wide picture at the top. */ cover: { show: boolean; fileId: string; alt?: string };
  /** File ids of the project pictures that may be copied to the public place. */ pictures: { show: boolean; items: string[]; /** File id to what it shows. */ alts?: Record<string, string> }; resume: { show: boolean; fileId: string };
};
export type Prepared = { q: string; a: string };
export type ChatSettings = { ask: boolean; write: boolean; /** Say an answer in a sentence or two, above the lines it stands on. */ words?: boolean; use: SiteUse[]; answers: Prepared[] };
export type Site = {
  handle: string; published: boolean; publishedAt: string; theme: SiteTheme; font: SiteFont; accent: SiteAccent; order: SitePart[]; design: Design;
  /** Search engines may list the page. */ find: boolean;
  sections: Sections; chat: ChatSettings; updatedAt: string; /** The page is public, and what is chosen here is not on it yet. */ changed?: boolean;
};
export type PublicProject = {
  name: string; about: string; tech: string[]; links: string[]; linkNames?: string[]; slug?: string; role?: string; summary?: string; highlights?: string[]; outcome?: string; results?: { label: string; value?: string; before?: string; after?: string; how?: string }[]; featureShots?: string[];
  start?: string; end?: string; status?: string; teamSize?: number; cover?: string; images?: { src: string; caption: string; alt?: string }[];
};
export type PublicPage = {
  handle: string; theme: SiteTheme; font: SiteFont; accent: SiteAccent; order: SitePart[]; find: boolean; design?: Design;
  name: string; headline: string; place: string; photo?: string; photoAlt?: string; top?: string; topAlt?: string; resume?: string; open?: { looking: string }; about: string; links: string[]; contact: boolean;
  experience: { company: string; role: string; industry: string; place: string; start: string; end: string; projects: PublicProject[] }[];
  projects: PublicProject[];
  skills: { name: string; level?: string; icon?: string }[];
  entries: { date: string; text: string; kind: string; tags: string[]; skills: string[]; project?: string }[];
  education: { school: string; degree: string; start: string; end: string }[]; certificates: { name: string; date: string }[];
  publishedAt: string;
};
/** What is switched on for everyone. */
export type Can = { pictures: boolean; chat: boolean; mail: boolean; /** Help with writing is on, so answers can be said in words. */ words?: boolean };
export const LOG_LIMIT = 30, ANSWER_LIMIT = 12, PICTURE_LIMIT = 24, CERTIFICATE_LIMIT = 20;
/** The page is at this address with the handle after it. */
export const HOST = 'flexmywork.com/';

export const emptySite = (): Site => ({
  handle: '', published: false, publishedAt: '', theme: 'paper', font: 'theme', accent: 'theme', order: [...SITE_ORDER], design: {}, find: false, updatedAt: '',
  sections: {
    about: { show: true }, links: { show: true }, experience: { show: true, items: 'all' }, projects: { show: true, items: 'all' }, skills: { show: true, items: 'all' }, log: { show: false, items: [] },
    education: { show: false }, certificates: { show: false, items: [] }, contact: { show: true }, open: { show: false, looking: '' }, cases: { show: true }, photo: { show: false }, cover: { show: false, fileId: '' }, pictures: { show: false, items: [] }, resume: { show: false, fileId: '' },
  },
  chat: { ask: false, write: false, use: [...SITE_USES], answers: [] },
});

/** A site as the API sent it, with what an older API leaves out. */
export const whole = (site: Site): Site => ({ ...site, design: site.design ?? {}, sections: { ...site.sections, cover: site.sections.cover ?? { show: false, fileId: '' } } });

// ---- What shows ----
/** A section shows when the person switched it on and the design does not hide it. */
export const isOn = (site: Site, part: SitePart): boolean => {
  const s = site.sections, on = part === 'education' ? s.education.show || s.certificates.show : s[part].show;
  return on && site.design.sections?.[part]?.show !== false;
};
/** Switches a section on or off. Both places that can hide it then say the same. */
export function flip(site: Site, part: SitePart, show: boolean): Site {
  const s = site.sections, design = without(site.design, part, 'show');
  const sections: Sections = part === 'education' ? { ...s, education: { show }, certificates: { ...s.certificates, show: show && s.certificates.items.length > 0 } } : { ...s, [part]: { ...s[part], show } };
  return { ...site, design, sections };
}
/** The page without the sections that are off, as the API makes it: for a change the API has not answered yet. */
export function hide(page: PublicPage, site: Site): PublicPage {
  const off = (part: SitePart) => !isOn(site, part), out = { ...page };
  if (off('about')) out.about = '';
  if (off('experience')) { out.projects = [...page.experience.flatMap((j) => j.projects), ...page.projects]; out.experience = []; }
  if (off('projects')) { out.projects = []; out.experience = out.experience.map((j) => ({ ...j, projects: [] })); }
  if (off('log')) out.entries = [];
  if (off('skills')) out.skills = [];
  if (off('education')) { out.education = []; out.certificates = []; }
  if (off('contact')) out.contact = false;
  return out;
}

export const RESERVED_SAYS = 'That address is not available.';
/** The handle as the API will keep it, and what is wrong with it, if anything. */
export function checkHandle(raw: string): { handle: string; problem: string | null } {
  const handle = raw.trim().toLowerCase();
  if (!handle) return { handle, problem: null };
  if (handle.length < 3 || handle.length > 30) return { handle, problem: 'Use 3 to 30 characters.' };
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(handle) || handle.includes('--')) return { handle, problem: 'Use small letters, numbers and single dashes. Start and end with a letter or a number.' };
  if (RESERVED.has(handle)) return { handle, problem: RESERVED_SAYS };
  return { handle, problem: null };
}

/** The ids a pick stands for, in the order to show. `all` is every id, in the order given. */
export const picked = (pick: { items: 'all' | string[] }, all: string[]) => (pick.items === 'all' ? all : pick.items.filter((id) => all.includes(id)));

/** The question with its spaces tidied, for telling two of them apart. */
export const sameQuestion = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

export type SiteChange = Partial<Omit<Site, 'sections' | 'chat' | 'published' | 'publishedAt' | 'updatedAt'>> & { sections?: Partial<Sections>; chat?: Partial<ChatSettings> };
/** What a person chooses, apart from the address. */
export type Choices = { [K in 'theme' | 'font' | 'accent' | 'order' | 'design' | 'find' | 'sections' | 'chat']: Site[K] };
export const choicesOf = (s: Site): Choices => ({ theme: s.theme, font: s.font, accent: s.accent, order: s.order, design: s.design, find: s.find, sections: s.sections, chat: s.chat });
/** `live`: what the public page was made from, sent while a draft waits beside it. */
export type SiteAnswer = { site: Site; preview: PublicPage; can?: Can; live?: Choices };
export type HandleAnswer = { handle: string; free: boolean; ideas: string[] };
export const siteApi = {
  load: () => api.get<SiteAnswer>('/site'),
  /** On a public page this is public at once. */ save: (change: SiteChange) => api.post<SiteAnswer>('/site', change),
  /** A public page stays as it is until it is published again. */ draft: (change: SiteChange) => api.post<SiteAnswer>('/site', { ...change, draft: true }),
  /** One project on the page or off it, at once, and nothing else of a waiting draft with it. */ project: (id: string, on: boolean) => api.post<SiteAnswer>('/site', { project: { id, on } }),
  look: (handle: string) => api.get<HandleAnswer>(`/site-handle?handle=${encodeURIComponent(handle)}`),
  publish: (published: boolean) => api.post<SiteAnswer>('/site-publish', { published }),
};
